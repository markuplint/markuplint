//! Mirrors the TS `RuleMapper` + `Document#ruleMapping()` logic:
//! 1. Global rules apply to all nodes with specificity `[0,0,0]`
//! 2. `nodeRules` match elements by CSS/regex selector and override with an equal or a higher specificity
//! 3. `childNodeRules` match parent elements and apply overrides to their children/descendants
//!
//! What a selector says of an element may not be decided by the markup (a value known only when it is rendered): see
//! [`SelectorMatch::is_decided`].

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_selector::ast::{SelectorList, Specificity};
use markuplint_selector::matcher::{self, MatchState};
use markuplint_selector::regex_selector::{self, RegexSelector};
use markuplint_types::spec::types::MLMLSpec;
use serde::Deserialize;
use serde_json::Value;

use crate::aria_resolver_impl::SpecAriaResolver;
use crate::diagnostic::{ConfigFailure, parse_config_selector};
use crate::rule::{RuleConfig, RuleConfigSet};
use crate::rule_value;
use crate::ruleset::{Entry, FALSE, RuleRun, Ruleset, Setting, is_wildcard};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeRuleEntry {
    /// The name of a named entry (`"a11y/no-autofocus-outside-dialog"`), which runs its rules by itself
    /// ([`crate::ruleset`]).
    #[serde(default)]
    pub name: Option<String>,
    /// TS `NodeRule#specConformance` of a named entry: what its violations report.
    #[serde(default)]
    pub spec_conformance: Option<String>,
    #[serde(default)]
    pub selector: Option<String>,
    #[serde(default)]
    pub regex_selector: Option<RegexSelector>,
    #[serde(default)]
    pub rules: Option<serde_json::Map<String, Value>>,
    /// (`childNodeRules` only) Whether to apply to all descendants, not just direct children.
    #[serde(default)]
    pub inheritance: Option<bool>,
}

#[derive(Debug, Clone)]
struct MappingLayer {
    specificity: Specificity,
    config: EntryConfig,
}

/// The configuration that an entry gives the nodes it is for.
#[derive(Debug, Clone)]
struct EntryConfig {
    config: RuleConfig,
    /// Whether the entry writes the value, and not the document alone.
    has_value: bool,
}

/// Compare two specificities lexicographically.
fn compare_specificity(a: &Specificity, b: &Specificity) -> std::cmp::Ordering {
    a[0].cmp(&b[0]).then(a[1].cmp(&b[1])).then(a[2].cmp(&b[2]))
}

/// How the mapping reads a selector that the markup does not decide for an element: a condition on a value known only
/// when it is rendered, or on an attribute that a spread attribute may set.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Undecided {
    Unmet,
    Met,
}

/// An element that the selector of an entry matches, or may match.
struct EntryMatch {
    /// The index in [`Ruleset::entries`].
    entry: usize,
    element: NodeId,
    by: SelectorMatch,
}

struct SelectorMatch {
    specificity: Specificity,
    /// What a `regexSelector` captured.
    captured: HashMap<String, String>,
    is_decided: bool,
}

/// What the selectors of `nodeRules` and `childNodeRules` say of the elements of a document (TS
/// `MLDocument#ruleMapping`), read once for all the rules.
///
/// The matches are in the order in which TS maps them: by the element in document order, and for each element the
/// entries of `nodeRules` before those of `childNodeRules`. Of two entries of the same specificity the later one sets the
/// rule, so an entry of `nodeRules` that matches an element wins over one of `childNodeRules` that matches its parent.
pub(crate) struct NodeRuleMapping<'a> {
    arena: &'a DomArena,
    ruleset: &'a Ruleset<'a>,
    matches: Vec<EntryMatch>,
}

impl<'a> NodeRuleMapping<'a> {
    /// # Errors
    ///
    /// When an element comes to an entry whose selector cannot be read: TS throws there, and the document fails.
    pub fn read(ruleset: &'a Ruleset<'a>, arena: &'a DomArena, spec: &MLMLSpec) -> Result<Self, ConfigFailure> {
        let selectors: Vec<EntrySelector<'a>> = ruleset
            .entries
            .iter()
            .map(|entry| EntrySelector::of(entry.source, spec))
            .collect();
        let mut matches = Vec::new();
        for (element, _) in arena.elements() {
            for (entry, selector) in selectors.iter().enumerate() {
                if let Some(by) = selector.match_element(arena, element, spec)? {
                    matches.push(EntryMatch { entry, element, by });
                }
            }
        }
        Ok(Self {
            arena,
            ruleset,
            matches,
        })
    }

    /// TS `MLDocument#hasUndecidedRuleSelector`.
    pub fn has_undecided(&self) -> bool {
        self.matches.iter().any(|found| !found.by.is_decided)
    }

    fn matches(&self, undecided: Undecided) -> impl Iterator<Item = &EntryMatch> {
        self.matches
            .iter()
            .filter(move |found| found.by.is_decided || undecided == Undecided::Met)
    }

    /// The nodes that the entry of `found` sets the rules of.
    fn targets(&self, found: &EntryMatch) -> Vec<NodeId> {
        let Entry {
            source, is_child_rule, ..
        } = &self.ruleset.entries[found.entry];
        if !is_child_rule {
            return vec![found.element];
        }
        let mut targets = self.arena.child_nodes(found.element);
        if source.inheritance.unwrap_or(false) {
            // TS `syncWalk` over `childNodes`
            let mut next = 0;
            while let Some(&node) = targets.get(next) {
                targets.extend(self.arena.child_nodes(node));
                next += 1;
            }
        }
        targets
    }

    /// The configuration of a rule for each node (TS `MLNode#rule`): the one of the document, and that of the entries
    /// that match.
    pub fn configs_of(&self, run: &RuleRun<'_>, undecided: Undecided) -> RuleConfigSet {
        let of_document = self.ruleset.of_document(&run.name);
        let read = |setting: &Setting<'_>, captured: &HashMap<String, String>| {
            let written = match setting {
                Setting::Off => FALSE.clone(),
                Setting::To(value) => rule_value::exchange(value, captured)?,
            };
            let value = match of_document {
                Some(base) => &rule_value::merge(base, &written),
                None => &written,
            };
            Some(EntryConfig {
                config: rule_value::resolve(Some(value), run.default_severity),
                has_value: rule_value::has_value(&written),
            })
        };
        // Of what an entry says of the rule, the last one that says anything stands
        let read_last = |settings: &[Setting<'_>], captured: &HashMap<String, String>| {
            settings.iter().rev().find_map(|setting| read(setting, captured))
        };
        let settings = self.ruleset.settings_of(run);
        let captured_nothing = HashMap::new();
        let configs: Vec<Option<EntryConfig>> = settings
            .iter()
            .map(|settings| read_last(settings, &captured_nothing))
            .collect();

        let mut node_map: HashMap<NodeId, MappingLayer> = HashMap::new();
        for found in self.matches(undecided) {
            let config = if found.by.captured.is_empty() {
                configs[found.entry].clone()
            } else {
                read_last(&settings[found.entry], &found.by.captured)
            };
            let Some(config) = config else {
                continue;
            };
            for target in self.targets(found) {
                set_if_higher(&mut node_map, target, found.by.specificity, config.clone());
            }
        }
        let valued: HashSet<NodeId> = node_map
            .iter()
            .filter_map(|(&id, layer)| layer.config.has_value.then_some(id))
            .collect();
        RuleConfigSet::new(
            rule_value::resolve(of_document, run.default_severity),
            node_map
                .into_iter()
                .map(|(id, layer)| (id, layer.config.config))
                .collect(),
        )
        .with_valued(valued)
    }

    /// The messages of the namespace wildcards of `nodeRules` and `childNodeRules` that are not `false`,
    /// one for each element the entry matches and each such wildcard: TS `Document#ruleMapping()` puts
    /// `mappingErrors` there while it maps the rules onto the document, and `MLCore.verify()` reports
    /// them as `config-error` warnings. A wildcard (`"a11y/*"`) only accepts `false`.
    ///
    /// They are those of the configuration, so an entry that is not known to match says nothing.
    pub fn namespace_wildcard_messages(&self) -> Vec<String> {
        self.matches(Undecided::Unmet)
            .flat_map(|found| &self.ruleset.entries[found.entry].settings)
            .filter(|(name, value)| is_wildcard(name) && !value.is_null() && **value != FALSE)
            .map(|(name, _)| {
                format!("Namespace wildcard \"{name}\" only accepts false; use a specific rule name for options")
            })
            .collect()
    }
}

/// The selector of an entry. TS reads `selector ?? regexSelector`.
enum EntrySelector<'a> {
    /// The entry matches nothing.
    None,
    Css(Arc<SelectorList>),
    Regex(&'a RegexSelector),
    Unreadable(ConfigFailure),
}

impl<'a> EntrySelector<'a> {
    fn of(entry: &'a NodeRuleEntry, spec: &MLMLSpec) -> Self {
        match (&entry.selector, &entry.regex_selector) {
            (Some(selector), _) => match parse_config_selector(selector, spec) {
                Ok(parsed) => parsed.map_or(Self::None, Self::Css),
                Err(failure) => Self::Unreadable(failure),
            },
            (None, Some(selector)) => Self::Regex(selector),
            (None, None) => Self::None,
        }
    }

    /// `None` when the element does not match.
    fn match_element(
        &self,
        arena: &DomArena,
        element: NodeId,
        spec: &MLMLSpec,
    ) -> Result<Option<SelectorMatch>, ConfigFailure> {
        let found = |specificity, captured, is_decided| {
            Some(SelectorMatch {
                specificity,
                captured,
                is_decided,
            })
        };
        Ok(match self {
            Self::None => None,
            Self::Unreadable(failure) => return Err(failure.clone()),
            Self::Css(selector) => {
                let aria = SpecAriaResolver { spec };
                match matcher::match_state(selector, arena, element, None, Some(spec), Some(&aria)) {
                    MatchState::Matched(specificity) => found(specificity, HashMap::new(), true),
                    MatchState::Unknown(specificity) => found(specificity, HashMap::new(), false),
                    MatchState::Unmatched => None,
                }
            }
            Self::Regex(selector) => {
                let result =
                    regex_selector::regex_select(arena, element, selector).map_err(|unreadable| ConfigFailure {
                        written: unreadable.written,
                        message: unreadable.reason,
                    })?;
                if result.matched {
                    found(result.specificity, result.data, true)
                } else if result.unknown {
                    found([0, 0, 0], HashMap::new(), false)
                } else {
                    None
                }
            }
        })
    }
}

/// Set a node's config if the new specificity is >= current.
fn set_if_higher(
    map: &mut HashMap<NodeId, MappingLayer>,
    node_id: NodeId,
    specificity: Specificity,
    config: EntryConfig,
) {
    if let Some(existing) = map.get(&node_id)
        && compare_specificity(&existing.specificity, &specificity) == std::cmp::Ordering::Greater
    {
        return;
    }
    map.insert(node_id, MappingLayer { specificity, config });
}
