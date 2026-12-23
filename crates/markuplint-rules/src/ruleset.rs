//! The rules that a configuration runs, and what it sets each of them to: TS `Ruleset` as the constructor of `MLCore`
//! makes it (`virtual-rule.ts`: `expandNamedRules`, `expandNamedNodeRules`).
//!
//! A named entry (a named rule group of `rules`, or an entry of `nodeRules` or `childNodeRules` that has a `name`) becomes a
//! rule of its own, a virtual rule: it runs the rule that it wraps, under its own name. The configuration sets a virtual
//! rule by that name as it sets any other, so the names of the entries are rewritten to it.
//!
//! What is wrong with a named entry (a name without a namespace, one that is used twice) is left out here without a word:
//! the caller of the engine reports it, with the rules that are not found (TS `createConfigViolationsOf`).

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value};

use crate::rule::Rule;
use crate::rule_mapper::NodeRuleEntry;
use crate::violation::Severity;

pub(crate) static FALSE: Value = Value::Bool(false);

/// What a rule is set to, by the name of the rule.
type Settings<'a> = Vec<(Cow<'a, str>, &'a Value)>;

/// A rule to run (TS `MLRule`).
pub(crate) struct RuleRun<'a> {
    pub rule: &'a dyn Rule,
    /// The name that the configuration sets the rule under.
    pub name: Cow<'a, str>,
    pub default_severity: Severity,
    pub wrapped: Option<Wrapped<'a>>,
}

/// What a virtual rule has of the entry that makes it.
#[derive(Clone)]
pub(crate) struct Wrapped<'a> {
    /// TS `baseRuleId`: the name of the rule that is wrapped, which is the `ruleId` of the violations.
    pub base: Cow<'a, str>,
    /// The name of the entry, when it wraps more than one rule.
    group: Option<&'a str>,
    pub spec_conformance: Option<&'a str>,
    by: WrappedBy,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum WrappedBy {
    /// A named rule group of `rules`: it has no selector, and applies wherever the rule that it wraps does.
    Group,
    /// A named entry of `nodeRules` or `childNodeRules`: it applies where its own selector matches.
    NodeRule,
}

/// An entry of `nodeRules` or `childNodeRules`.
pub(crate) struct Entry<'a> {
    pub source: &'a NodeRuleEntry,
    pub is_child_rule: bool,
    /// TS makes an entry for each rule that a named entry wraps. They have the same selector, and come one after the
    /// other, so they are the same as one that sets all of them in that order.
    pub settings: Settings<'a>,
}

/// How an entry of `nodeRules` or `childNodeRules` sets a rule where it matches (TS `Document#ruleMapping`).
#[derive(Clone, Copy)]
pub(crate) enum Setting<'a> {
    /// The value goes on top of the one of the document.
    To(&'a Value),
    Off,
}

pub(crate) struct Ruleset<'a> {
    /// TS `resolvedRules`.
    rules: HashMap<Cow<'a, str>, &'a Value>,
    /// The order of TS `MLCore#rules`: the rules, those that the named groups of `rules` make, then those of the named
    /// entries of `nodeRules` and of `childNodeRules`.
    pub runs: Vec<RuleRun<'a>>,
    /// Those of `nodeRules`, then those of `childNodeRules`.
    pub entries: Vec<Entry<'a>>,
}

impl<'a> Ruleset<'a> {
    pub fn new(
        rules: &'a Map<String, Value>,
        node_rules: &'a [NodeRuleEntry],
        child_node_rules: &'a [NodeRuleEntry],
        all_rules: &'a [Box<dyn Rule>],
    ) -> Self {
        let mut runs: Vec<RuleRun<'a>> = all_rules
            .iter()
            .map(|rule| RuleRun {
                rule: rule.as_ref(),
                name: Cow::Borrowed(rule.id()),
                default_severity: rule.default_severity(),
                wrapped: None,
            })
            .collect();
        let resolved = expand_named_rules(rules, &mut runs);

        let known = runs.len();
        let mut entries = Vec::new();
        for (sources, is_child_rule) in [(node_rules, false), (child_node_rules, true)] {
            entries.extend(expand_named_node_rules(sources, is_child_rule, known, &mut runs));
        }
        Self {
            rules: resolved,
            runs,
            entries,
        }
    }

    /// What the configuration sets the rule to for the whole document. `None` when it does not set it.
    pub fn of_document(&self, name: &str) -> Option<&'a Value> {
        self.rules.get(name).copied().filter(|value| !value.is_null())
    }

    /// Whether the configuration has something to say of the rule or, for a virtual one, of the rule that it wraps.
    pub fn mentions(&self, run: &RuleRun<'_>) -> bool {
        self.rules.contains_key(&*run.name)
            || run
                .wrapped
                .as_ref()
                .is_some_and(|wrapped| self.rules.contains_key(&*wrapped.base))
    }

    /// Whether the rule has nothing to do whatever the document is (TS `MLCore#runRulesOnce`): it is a virtual rule that
    /// the configuration turns off by its name, by that of its group or by its namespace (`"a11y/*": false`), or nothing
    /// turns it on.
    pub fn is_idle(&self, run: &RuleRun<'_>) -> bool {
        let is_false = |name: &str| self.rules.get(name) == Some(&&FALSE);
        if let Some(wrapped) = &run.wrapped
            && (is_false(&run.name) || wrapped.group.is_some_and(is_false) || self.is_namespace_off(&run.name))
        {
            return true;
        }
        let turns_on = |value: &Value| !value.is_null() && *value != FALSE;
        !self.of_document(&run.name).is_some_and(turns_on)
            && !self
                .entries
                .iter()
                .flat_map(|entry| &entry.settings)
                .any(|(name, value)| *name == run.name && turns_on(value))
    }

    fn is_namespace_off(&self, name: &str) -> bool {
        self.rules
            .iter()
            .any(|(key, value)| **value == FALSE && covers(key, name))
    }

    /// How each of [`Self::entries`] sets the rule, in the order in which it does: the last one stands.
    pub fn settings_of(&self, run: &RuleRun<'_>) -> Vec<Vec<Setting<'a>>> {
        // The rules that a virtual rule of this name wraps. Two entries may have the same name, one of `nodeRules` and one of
        // `childNodeRules`, and what is said of the name is said of both.
        let wrapped: Vec<&Wrapped<'_>> = self
            .runs
            .iter()
            .filter(|other| other.name == run.name)
            .filter_map(|other| other.wrapped.as_ref())
            .collect();
        let is_set = self.rules.contains_key(&*run.name);
        let setting = |name: &str, value: &'a Value| {
            if value.is_null() {
                None
            } else if is_wildcard(name) {
                (*value == FALSE && is_set && covers(name, &run.name)).then_some(Setting::Off)
            } else if name == run.name {
                Some(Setting::To(value))
            } else {
                // A named node rule has a selector of its own, so what another entry says of the rule that it wraps is not
                // for the elements that its selector does not match, unless it is that the rule is off
                wrapped
                    .iter()
                    .filter(|wrapped| wrapped.base == name)
                    .find_map(|wrapped| match wrapped.by {
                        WrappedBy::Group => Some(Setting::To(value)),
                        WrappedBy::NodeRule => (*value == FALSE).then_some(Setting::Off),
                    })
            }
        };
        self.entries
            .iter()
            .map(|entry| {
                entry
                    .settings
                    .iter()
                    .filter_map(|(name, value)| setting(name, value))
                    .collect()
            })
            .collect()
    }
}

/// Whether the name is a namespace wildcard (`"a11y/*"`).
pub(crate) fn is_wildcard(name: &str) -> bool {
    name.ends_with("/*")
}

/// Whether `key` is a namespace wildcard, and `name` is in the namespace.
fn covers(key: &str, name: &str) -> bool {
    is_wildcard(key) && name.starts_with(&key[..key.len() - 1])
}

type Properties = Map<String, Value>;

/// TS `isNamedRuleGroup`: a value of `rules` that has `rules` of its own.
fn rules_of_group(value: &Value) -> Option<(&Properties, &Properties)> {
    let group = value.as_object()?;
    Some((group, group.get("rules")?.as_object()?))
}

fn severity_of(value: Option<&Value>) -> Option<Severity> {
    match value?.as_str()? {
        "error" => Some(Severity::Error),
        "warning" => Some(Severity::Warning),
        "info" => Some(Severity::Info),
        _ => None,
    }
}

/// The entries that are not `false`.
fn enabled(rules: &Map<String, Value>) -> Vec<(&String, &Value)> {
    rules.iter().filter(|(_, value)| **value != FALSE).collect()
}

/// TS `expandNamedRules`: `rules` with the groups replaced by the virtual rules that they make, which go into `runs`.
fn expand_named_rules<'a>(
    rules: &'a Map<String, Value>,
    runs: &mut Vec<RuleRun<'a>>,
) -> HashMap<Cow<'a, str>, &'a Value> {
    let known = runs.len();
    let mut resolved: HashMap<Cow<'a, str>, &'a Value> = HashMap::new();
    let mut used: HashSet<Cow<'a, str>> = HashSet::new();
    for (key, value) in rules {
        let group = rules_of_group(value).filter(|_| key.contains('/') && !is_wildcard(key));
        let Some((group, inner)) = group else {
            resolved.insert(Cow::Borrowed(key), value);
            continue;
        };
        let entries = enabled(inner);
        if entries.is_empty() || !used.insert(Cow::Borrowed(key)) {
            continue;
        }
        let wrap = Wrap {
            name: key,
            has_many: entries.len() > 1,
            spec_conformance: group.get("specConformance").and_then(Value::as_str),
            severity: severity_of(group.get("severity")),
            by: WrappedBy::Group,
        };
        for (base, setting) in entries {
            if let Some(run) = wrap.of(base, &runs[..known], &mut used) {
                resolved.insert(run.name.clone(), setting);
                runs.push(run);
            }
        }
    }
    // A rule that is `false` is off in the groups too
    for run in &runs[known..] {
        if let Some(wrapped) = &run.wrapped
            && resolved.get(&wrapped.base) == Some(&&FALSE)
        {
            resolved.insert(run.name.clone(), &FALSE);
        }
    }
    resolved
}

/// TS `expandNamedNodeRules`: the entries, a named one with the rules that it sets renamed to the virtual rules that it
/// makes, which go into `runs`. The first `known` of `runs` are the rules that it can wrap.
///
/// A rule that a named entry sets to `false` is not wrapped: it is off where the selector matches.
fn expand_named_node_rules<'a>(
    sources: &'a [NodeRuleEntry],
    is_child_rule: bool,
    known: usize,
    runs: &mut Vec<RuleRun<'a>>,
) -> Vec<Entry<'a>> {
    let mut used: HashSet<Cow<'a, str>> = HashSet::new();
    let mut expanded = Vec::new();
    for source in sources {
        let Some(name) = source.name.as_deref().filter(|name| !name.is_empty()) else {
            if let Some(rules) = &source.rules {
                expanded.push(Entry {
                    source,
                    is_child_rule,
                    settings: rules
                        .iter()
                        .map(|(name, value)| (Cow::Borrowed(name.as_str()), value))
                        .collect(),
                });
            }
            continue;
        };
        let Some(rules) = source.rules.as_ref().filter(|_| has_namespace(name)) else {
            continue;
        };
        let entries = enabled(rules);
        if entries.is_empty() || !used.insert(Cow::Borrowed(name)) || runs[..known].iter().any(|run| run.name == name) {
            continue;
        }
        let mut settings: Settings<'a> = rules
            .iter()
            .filter(|(_, value)| **value == FALSE)
            .map(|(name, value)| (Cow::Borrowed(name.as_str()), value))
            .collect();
        let wrap = Wrap {
            name,
            has_many: entries.len() > 1,
            spec_conformance: source.spec_conformance.as_deref(),
            severity: None,
            by: WrappedBy::NodeRule,
        };
        for (base, setting) in entries {
            if let Some(run) = wrap.of(base, &runs[..known], &mut used) {
                settings.push((run.name.clone(), setting));
                runs.push(run);
            }
        }
        if !settings.is_empty() {
            expanded.push(Entry {
                source,
                is_child_rule,
                settings,
            });
        }
    }
    expanded
}

/// TS `NAMED_NODE_RULE_PATTERN` (`/^[^/]+\/.+$/`).
fn has_namespace(name: &str) -> bool {
    name.split_once('/')
        .is_some_and(|(namespace, rest)| !namespace.is_empty() && !rest.is_empty())
}

/// A named entry, as what makes the virtual rules of it.
struct Wrap<'a> {
    name: &'a str,
    has_many: bool,
    spec_conformance: Option<&'a str>,
    severity: Option<Severity>,
    by: WrappedBy,
}

impl<'a> Wrap<'a> {
    /// The virtual rule that runs `base`, one of `known`: under the name of the entry or, when the entry wraps more than one
    /// rule, under a name derived from it. `None` when there is no such rule or the name is taken.
    fn of(&self, base: &str, known: &[RuleRun<'a>], used: &mut HashSet<Cow<'a, str>>) -> Option<RuleRun<'a>> {
        let base = known.iter().find(|run| run.name == base)?;
        let name = if self.has_many {
            Cow::Owned(format!("{}/{}", self.name, base.name))
        } else {
            Cow::Borrowed(self.name)
        };
        if known.iter().any(|run| run.name == name) || (self.has_many && !used.insert(name.clone())) {
            return None;
        }
        Some(RuleRun {
            rule: base.rule,
            name,
            default_severity: self.severity.unwrap_or(base.default_severity),
            wrapped: Some(Wrapped {
                base: base.name.clone(),
                group: self.has_many.then_some(self.name),
                spec_conformance: self.spec_conformance,
                by: self.by,
            }),
        })
    }
}

#[cfg(test)]
mod tests;
