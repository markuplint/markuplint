//! Top-level lint function: MLAST JSON + config → violations.

use markuplint_core::literal::LiteralRendering;
use markuplint_core::pretender::Pretender;
use markuplint_core::utf16::Utf16Index;
use markuplint_dom::arena::DomArena;
use markuplint_dom::builder;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::diagnostic::{self, Diagnostic};
use crate::parse_error_channel::{self, PARSE_ERROR_RULE_ID, SeverityOptions};
use crate::pretending;
use crate::rule::{Rule, RuleCommonSettings, RuleConfig, RuleConfigSet};
use crate::rule_mapper::{self, NodeRuleEntry};
use crate::rules::aria_prop_requires_role::AriaPropRequiresRole;
use crate::rules::attr_order::AttrOrder;
use crate::rules::attr_value_quotes::AttrValueQuotes;
use crate::rules::case_sensitive_attr_name::CaseSensitiveAttrName;
use crate::rules::case_sensitive_tag_name::CaseSensitiveTagName;
use crate::rules::class_naming::ClassNaming;
use crate::rules::consistent_table_row_length::ConsistentTableRowLength;
use crate::rules::element_supports_aria_prop::ElementSupportsAriaProp;
use crate::rules::form_attr_references_form::FormAttrReferencesForm;
use crate::rules::head_element_order::HeadElementOrder;
use crate::rules::heading_levels_match_aria::HeadingLevelsMatchAria;
use crate::rules::input_list_references_datalist::InputListReferencesDatalist;
use crate::rules::itemprop_requires_itemscope::ItempropRequiresItemscope;
use crate::rules::label_for_references_labelable::LabelForReferencesLabelable;
use crate::rules::label_has_control::LabelHasControl;
use crate::rules::label_no_multiple_controls::LabelNoMultipleControls;
use crate::rules::link_types::LinkTypes;
use crate::rules::map_id_name_match::MapIdNameMatch;
use crate::rules::meta_charset_position::MetaCharsetPosition;
use crate::rules::meter_value_bounds::MeterValueBounds;
use crate::rules::no_abstract_role::NoAbstractRole;
use crate::rules::no_always_matching_source::NoAlwaysMatchingSource;
use crate::rules::no_ambiguous_navigable_target_names::NoAmbiguousNavigableTargetNames;
use crate::rules::no_aria_hidden_on_hidden_until_found::NoAriaHiddenOnHiddenUntilFound;
use crate::rules::no_aria_on_presentational_children::NoAriaOnPresentationalChildren;
use crate::rules::no_aria_on_unsupported_element::NoAriaOnUnsupportedElement;
use crate::rules::no_aria_owns_on_presentational_children::NoAriaOwnsOnPresentationalChildren;
use crate::rules::no_boolean_attr_value::NoBooleanAttrValue;
use crate::rules::no_broken_fragment_link::NoBrokenFragmentLink;
use crate::rules::no_circular_aria_owns::NoCircularAriaOwns;
use crate::rules::no_consecutive_br::NoConsecutiveBr;
use crate::rules::no_content_after_body::NoContentAfterBody;
use crate::rules::no_contradictory_aria_prop::NoContradictoryAriaProp;
use crate::rules::no_default_aria_value::NoDefaultAriaValue;
use crate::rules::no_default_value::NoDefaultValue;
use crate::rules::no_deprecated_aria_prop::NoDeprecatedAriaProp;
use crate::rules::no_deprecated_attr::NoDeprecatedAttr;
use crate::rules::no_deprecated_element::NoDeprecatedElement;
use crate::rules::no_deprecated_role::NoDeprecatedRole;
use crate::rules::no_disallowed_ancestor::NoDisallowedAncestor;
use crate::rules::no_disallowed_attr::NoDisallowedAttr;
use crate::rules::no_duplicate_aria_owns::NoDuplicateAriaOwns;
use crate::rules::no_duplicate_attr::NoDuplicateAttr;
use crate::rules::no_duplicate_autofocus::NoDuplicateAutofocus;
use crate::rules::no_duplicate_dt::NoDuplicateDt;
use crate::rules::no_duplicate_h1::NoDuplicateH1;
use crate::rules::no_duplicate_id::NoDuplicateId;
use crate::rules::no_duplicate_sibling_attr::NoDuplicateSiblingAttr;
use crate::rules::no_duplicate_visible_main::NoDuplicateVisibleMain;
use crate::rules::no_empty_palpable_content::NoEmptyPalpableContent;
use crate::rules::no_empty_table_track::NoEmptyTableTrack;
use crate::rules::no_event_handler_attr::NoEventHandlerAttr;
use crate::rules::no_experimental_features::NoExperimentalFeatures;
use crate::rules::no_extra_selected_options::NoExtraSelectedOptions;
use crate::rules::no_focusable_in_aria_hidden::NoFocusableInAriaHidden;
use crate::rules::no_hardcoded_id::NoHardcodedId;
use crate::rules::no_ineffective_attr::NoIneffectiveAttr;
use crate::rules::no_input_file_value::NoInputFileValue;
use crate::rules::no_invalid_aria_prop_value::NoInvalidAriaPropValue;
use crate::rules::no_invalid_attr_value::NoInvalidAttrValue;
use crate::rules::no_malformed_character_reference::NoMalformedCharacterReference;
use crate::rules::no_mismatched_aspect_ratio::NoMismatchedAspectRatio;
use crate::rules::no_mixed_srcset_descriptors::NoMixedSrcsetDescriptors;
use crate::rules::no_nested_top_level_landmark::NoNestedTopLevelLandmark;
use crate::rules::no_nonstandard_features::NoNonstandardFeatures;
use crate::rules::no_obsolete_attr::NoObsoleteAttr;
use crate::rules::no_obsolete_doctype::NoObsoleteDoctype;
use crate::rules::no_obsolete_element::NoObsoleteElement;
use crate::rules::no_orphaned_end_tag::NoOrphanedEndTag;
use crate::rules::no_prohibited_naming::NoProhibitedNaming;
use crate::rules::no_pseudo_list::NoPseudoList;
use crate::rules::no_redundant_accessible_name::NoRedundantAccessibleName;
use crate::rules::no_redundant_aria_prop::NoRedundantAriaProp;
use crate::rules::no_redundant_role::NoRedundantRole;
use crate::rules::no_refer_to_non_existent_id::NoReferToNonExistentId;
use crate::rules::no_restricted_attr::NoRestrictedAttr;
use crate::rules::no_restricted_element::NoRestrictedElement;
use crate::rules::no_skipped_heading_level::NoSkippedHeadingLevel;
use crate::rules::no_stray_head_or_body_tag::NoStrayHeadOrBodyTag;
use crate::rules::no_table_cell_overlap::NoTableCellOverlap;
use crate::rules::no_table_span_overflow::NoTableSpanOverflow;
use crate::rules::no_unclosed_element_at_eof::NoUnclosedElementAtEof;
use crate::rules::no_unescaped_char::NoUnescapedChar;
use crate::rules::no_unknown_attr::NoUnknownAttr;
use crate::rules::no_unknown_role::NoUnknownRole;
use crate::rules::no_unpaired_srcset_sizes::NoUnpairedSrcsetSizes;
use crate::rules::no_unsupported_browser_features::NoUnsupportedBrowserFeatures;
use crate::rules::permitted_contents::PermittedContents;
use crate::rules::permitted_roles::PermittedRoles;
use crate::rules::placeholder_label_option::PlaceholderLabelOption;
use crate::rules::progress_value_bounds::ProgressValueBounds;
use crate::rules::require_accessible_name::RequireAccessibleName;
use crate::rules::require_adjacent_popover::RequireAdjacentPopover;
use crate::rules::require_ancestor::RequireAncestor;
use crate::rules::require_aria_prop::RequireAriaProp;
use crate::rules::require_attr::RequireAttr;
use crate::rules::require_datetime::RequireDatetime;
use crate::rules::require_dialog_autofocus::RequireDialogAutofocus;
use crate::rules::require_doctype::RequireDoctype;
use crate::rules::require_element::RequireElement;
use crate::rules::require_end_tag::RequireEndTag;
use crate::rules::require_h1::RequireH1;
use crate::rules::require_landmark_label::RequireLandmarkLabel;
use crate::rules::require_owned_elements::RequireOwnedElements;
use crate::rules::require_parent_role::RequireParentRole;
use crate::rules::role_supports_aria_prop::RoleSupportsAriaProp;
use crate::rules::sizes_auto_requires_lazy_loading::SizesAutoRequiresLazyLoading;
use crate::rules::tab_requires_tabpanel::TabRequiresTabpanel;
use crate::rules::usemap_references_map::UsemapReferencesMap;
use crate::rules::valid_importmap::ValidImportmap;
use crate::rules::valid_speculation_rules::ValidSpeculationRules;
use crate::violation::{Severity, Violation};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LintConfig {
    /// Rule configurations: `{ "rule-id": true | "error" | { severity, value, options } }`.
    #[serde(default)]
    pub rules: serde_json::Map<String, Value>,

    /// Overrides applied to elements matching a selector.
    #[serde(default, alias = "node_rules")]
    pub node_rules: Vec<NodeRuleEntry>,

    /// Overrides applied to children of elements matching a selector.
    #[serde(default, alias = "child_node_rules")]
    pub child_node_rules: Vec<NodeRuleEntry>,

    /// Settings shared by several rules (`ruleCommonSettings`), e.g. `ariaVersion`.
    #[serde(default, alias = "rule_common_settings")]
    pub rule_common_settings: Option<RuleCommonSettings>,

    /// Resolved pretenders (TS `Pretender[]`), applied to the DOM before rules run.
    #[serde(default)]
    pub pretenders: Vec<Pretender>,

    /// How a framework renders a literal that a pretender writes as code (`{ expression }`).
    #[serde(default)]
    pub literal_rendering: LiteralRendering,

    /// `parserOptions.documentMode` of the HTML parser: whether the source is the whole document, a part of
    /// a page, or decided by what it opens with. Read where the source is parsed (`lint_html` of
    /// `markuplint-builder`); a document that another parser built says it itself (`MLASTDocument#isFragment`).
    #[serde(default, alias = "document_mode")]
    pub document_mode: DocumentMode,

    /// The severities of what no rule reports (TS `Config['severity']`).
    #[serde(default)]
    pub severity: SeverityOptions,
}

/// TS `ParserOptions['documentMode']` of `@markuplint/ml-ast`, which `@markuplint/html-parser` reads: `auto`
/// decides by what the source opens with (`isDocumentFragment`), `document` parses it as the whole document and
/// `fragment` as a part of a page.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DocumentMode {
    #[default]
    Auto,
    Document,
    Fragment,
}

#[derive(Debug, Serialize)]
pub struct LintResult {
    pub violations: Vec<Violation>,
    /// Selectors from the spec or the config that the engine could not read and so
    /// did not apply. See [`crate::diagnostic`]. Omitted from the serialized form when empty,
    /// so a consumer that reads only `violations` sees the shape it always had.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub diagnostics: Vec<Diagnostic>,
    /// Whether the document could not be built: the one violation is the `parse-error` that says so, and no rule ran.
    /// A `parse-error` of [`crate::parse_error_channel`] is an error in a document that was built.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub is_unparsable: bool,
}

impl LintResult {
    /// The first selector of a rule's options that the engine could not read
    /// ([`Diagnostic::fatal`]), as the message of TS's `InvalidSelectorError`. TS fails the whole
    /// file on it, so the caller does too.
    #[must_use]
    pub fn fatal_error(&self) -> Option<String> {
        self.diagnostics.iter().find(|d| d.fatal).map(|d| match &d.message {
            Some(message) => message.clone(),
            None => format!("InvalidSelectorError: {} ({})", d.reason, d.selector),
        })
    }
}

pub fn lint(arena: &DomArena, spec: &MLMLSpec, config: &LintConfig) -> LintResult {
    lint_with_rules(arena, spec, config, &get_all_rules())
}

/// [`lint`] over an explicit rule set. Exists so the engine's own behavior (how a
/// rule's `default_severity()` is applied, say) can be tested with a purpose-built
/// rule instead of depending on whichever built-in rule happens to exercise it.
fn lint_with_rules(arena: &DomArena, spec: &MLMLSpec, config: &LintConfig, rules: &[Box<dyn Rule>]) -> LintResult {
    let (violations, diagnostics) = diagnostic::collect(|| run_rules(arena, spec, config, rules));
    LintResult {
        violations,
        diagnostics,
        is_unparsable: get_parse_error(arena).is_some(),
    }
}

/// The document the rules run on, and the one [`crate::inspect`] describes: the arena with the
/// pretenders applied.
///
/// TS applies pretenders while building the document, before rule mapping, so that `nodeRules`
/// selectors see the pretender identity. The caller's arena is left as built; only a document
/// with pretenders pays for the copy.
pub(crate) fn pretended_document<'a>(
    arena: &'a DomArena,
    spec: &MLMLSpec,
    config: &LintConfig,
) -> std::borrow::Cow<'a, DomArena> {
    if pretending::may_pretend(arena, &config.pretenders) {
        let mut copy = arena.clone();
        pretending::apply_pretenders(&mut copy, &config.pretenders, &config.literal_rendering, spec);
        std::borrow::Cow::Owned(copy)
    } else {
        std::borrow::Cow::Borrowed(arena)
    }
}

#[allow(clippy::too_many_lines)]
fn run_rules(arena: &DomArena, spec: &MLMLSpec, config: &LintConfig, rules: &[Box<dyn Rule>]) -> Vec<Violation> {
    // TS: if (this.#document instanceof ParserError) { return parse-error only }
    // When the document has a parse error (e.g., unclosed formatting elements
    // causing "Broke mapping nodes" in TS), return only a parse-error violation
    // and skip all rules, matching TS behavior.
    if let Some(parse_error) = get_parse_error(arena) {
        return vec![parse_error];
    }

    let arena = &*pretended_document(arena, spec, config);

    let mut violations = Vec::new();

    let common_settings = config.rule_common_settings.clone().unwrap_or_default();

    // The index must accept plain keys ("no-duplicate-attr"), namespaced keys
    // ("html-standard/no-duplicate-attr"), and NamedRuleGroup entries
    // ("a11y/no-accesskey": { rules: { "no-restricted-attr": { options: ... } } }).
    // NamedRuleGroups are expanded inline: the inner rules are indexed by their
    // base rule ID, with the alias name preserved for violation ruleIds.

    let mut expanded_entries: Vec<ExpandedEntry> = Vec::new();
    let mut config_index: std::collections::HashMap<&str, Vec<(&str, &Value)>> = std::collections::HashMap::new();

    for (key, value) in &config.rules {
        // A rule that is `false` globally is not configured globally: it runs only where a
        // `nodeRules` entry enables it (#4173), as a rule with no entry does below.
        if matches!(value, Value::Bool(false)) {
            continue;
        }
        if is_named_rule_group(value) {
            if let Value::Object(obj) = value {
                expand_named_rule_group(key, obj, &mut expanded_entries);
            }
        } else if key.contains('/') {
            // TS reads a key with a namespace whose value is not a named rule group as the name of a
            // rule, and the only such rules are the virtual ones a group makes. So this runs no rule:
            // the config says it is not found.
        } else {
            config_index
                .entry(key.as_str())
                .or_default()
                .push((key.as_str(), value));
        }
    }

    // Separate loop: the expanded_entries borrows must outlive the index inserts.
    let is_off = |rule: &str| matches!(config.rules.get(rule), Some(Value::Bool(false)));
    for ExpandedEntry {
        alias: alias_name,
        base_rule: base_rule_name,
        config: config_value,
        ..
    } in &expanded_entries
    {
        // TS `expandNamedRules`: a rule that is `false` globally is off in the groups too
        if matches!(config_value, Value::Bool(false))
            || is_off(base_rule_name)
            || is_disabled_alias(&config.rules, alias_name, None)
        {
            continue;
        }
        config_index
            .entry(base_rule_name.as_str())
            .or_default()
            .push((alias_name.as_str(), config_value));
    }

    // What each named rule group declares, by the name of its rule: the violations of the rule carry it.
    let conformance_of: std::collections::HashMap<&str, &str> = expanded_entries
        .iter()
        .filter_map(|entry| Some((entry.alias.as_str(), entry.spec_conformance.as_deref()?)))
        .collect();

    for rule in rules {
        let base_id = rule.id();

        let matching_entries = config_index.get(base_id);

        let in_node_rules = rule_mapper::maps_rule(&config.node_rules, &config.child_node_rules, base_id, None);

        if matching_entries.is_none() && !in_node_rules {
            continue;
        }

        let Some(entries) = matching_entries else {
            // No matching config entries but rule appears in nodeRules — run once with the global
            // config disabled: only the elements a nodeRule matches have the rule enabled, as in TS.
            let global_config = RuleConfig {
                disabled: true,
                ..Default::default()
            };
            let config_set = if in_node_rules {
                rule_mapper::build_rule_config_set(
                    base_id,
                    None,
                    &global_config,
                    &config.node_rules,
                    &config.child_node_rules,
                    arena,
                    spec,
                    rule.default_severity(),
                )
            } else {
                RuleConfigSet::global_only(global_config)
            }
            .with_common_settings(common_settings.clone());
            let rule_violations = verify_rule(rule.as_ref(), base_id, arena, spec, &config_set);
            violations.extend(rule_violations);
            continue;
        };

        // When all config entries are NamedRuleGroups (have '/') and the rule
        // appears in unnamed nodeRules, run an additional base pass (name=None).
        // The global config is DISABLED — only unnamed-nodeRule-matched elements
        // get the rule enabled, matching TS behavior where the base rule is not
        // globally enabled but activates through nodeRule overrides.
        let all_namespaced = entries.iter().all(|(key, _)| key.contains('/'));
        if all_namespaced && in_node_rules {
            let disabled_global = RuleConfig {
                disabled: true,
                ..Default::default()
            };
            let config_set = rule_mapper::build_rule_config_set(
                base_id,
                None,
                &disabled_global,
                &config.node_rules,
                &config.child_node_rules,
                arena,
                spec,
                rule.default_severity(),
            )
            .with_common_settings(common_settings.clone());
            let rule_violations = verify_rule(rule.as_ref(), base_id, arena, spec, &config_set);
            violations.extend(rule_violations);
        }

        for (config_key, config_value) in entries {
            let Some(mut global_config) = parse_rule_config(config_value) else {
                continue;
            };
            // Apply rule's default severity if config didn't specify one.
            // TS: each rule has `defaultSeverity` (e.g., class-naming = 'warning').
            // parse_rule_config defaults to Error; override if config had no explicit severity.
            // A string like "warning"/"error"/"info" IS an explicit severity — don't override.
            let has_explicit_severity = config_value
                .as_str()
                .is_some_and(|s| matches!(s, "error" | "warning" | "info"))
                || config_value.as_object().is_some_and(|o| o.get("severity").is_some());
            if !has_explicit_severity {
                global_config.severity = rule.default_severity();
            }

            let maps_node_rules =
                rule_mapper::maps_rule(&config.node_rules, &config.child_node_rules, base_id, Some(config_key));
            let config_set = if maps_node_rules {
                rule_mapper::build_rule_config_set(
                    base_id,
                    Some(config_key),
                    &global_config,
                    &config.node_rules,
                    &config.child_node_rules,
                    arena,
                    spec,
                    rule.default_severity(),
                )
            } else {
                RuleConfigSet::global_only(global_config)
            }
            .with_common_settings(common_settings.clone());

            let mut rule_violations = verify_rule(rule.as_ref(), base_id, arena, spec, &config_set);

            // If the config key has a namespace prefix, set the alias name
            // (TS keeps ruleId as the base rule name, alias goes in the `name` field)
            if config_key.contains('/') {
                for v in &mut rule_violations {
                    v.name = Some((*config_key).to_string());
                    if let Some(level) = conformance_of.get(config_key) {
                        v.spec_conformance = Some((*level).to_owned());
                    }
                }
            }

            violations.extend(rule_violations);
        }
    }

    // Each named nodeRule runs its base rule independently, scoped to matching
    // nodes only, to match TS's virtual rule behavior where each named nodeRule
    // is expanded into a separate rule execution.
    let rule_lookup: std::collections::HashMap<&str, &dyn Rule> = rules.iter().map(|r| (r.id(), r.as_ref())).collect();

    run_named_entries(
        &config.node_rules,
        &config.rules,
        false,
        &rule_lookup,
        arena,
        spec,
        &common_settings,
        &mut violations,
    );
    run_named_entries(
        &config.child_node_rules,
        &config.rules,
        true,
        &rule_lookup,
        arena,
        spec,
        &common_settings,
        &mut violations,
    );

    dedup_keeping_order(&mut violations);
    convert_fixes_to_utf16(arena, &mut violations);

    // The errors of mapping the node rules, which TS reports once for each element and puts ahead of
    // the rule violations: so they are not among the violations that are deduplicated.
    let mapping_errors =
        rule_mapper::namespace_wildcard_messages(&config.node_rules, &config.child_node_rules, arena, spec)
            .into_iter()
            .map(|message| Violation {
                spec_conformance: None,
                rule_id: "config-error".to_string(),
                name: None,
                severity: crate::violation::Severity::Warning,
                message,
                line: 1,
                col: 1,
                raw: String::new(),
                reason: None,
                fix: None,
            });
    // TS `MLCore#verify` puts the errors of the parser before everything else
    let is_mentioned = |rule: &dyn Rule| {
        config.rules.contains_key(rule.id())
            || expanded_entries.iter().any(|entry| entry.base_rule == rule.id())
            || config
                .node_rules
                .iter()
                .chain(&config.child_node_rules)
                .flat_map(aliases_of_named_entry)
                .any(|(alias, base_rule)| base_rule == rule.id() && config.rules.contains_key(&alias))
    };
    let parse_errors = parse_error_channel::violations(arena, &config.severity, rules, is_mentioned);
    violations.splice(0..0, parse_errors.into_iter().chain(mapping_errors));
    violations
}

/// The rules that a named node rule runs, each as the alias its violations carry and the name of the rule. An entry
/// that has no name runs none of its own.
fn aliases_of_named_entry(entry: &NodeRuleEntry) -> Vec<(String, &str)> {
    let (Some(name), Some(rules)) = (&entry.name, &entry.rules) else {
        return Vec::new();
    };
    let enabled: Vec<&String> = rules
        .iter()
        .filter(|(_, v)| !matches!(v, Value::Bool(false)))
        .map(|(rule, _)| rule)
        .collect();
    let use_derived = enabled.len() > 1;
    enabled
        .into_iter()
        .map(|rule| {
            let alias = if use_derived {
                format!("{name}/{rule}")
            } else {
                name.clone()
            };
            (alias, rule.as_str())
        })
        .collect()
}

/// Rules build fixes in byte offsets; the TS side applies them to a JavaScript string,
/// so they leave the engine in UTF-16 code units (see [`crate::fix`]). The index is built
/// only when some violation carries a fix, and not at all for an ASCII source.
///
/// An arena that was not built from a document (a test that puts one together) has no source, and there is nothing to
/// convert.
fn convert_fixes_to_utf16(arena: &DomArena, violations: &mut [Violation]) {
    if !violations.iter().any(|v| v.fix.is_some()) {
        return;
    }
    let Some(source) = arena.source() else {
        return;
    };
    let index = Utf16Index::new(source);
    for fix in violations.iter_mut().filter_map(|v| v.fix.as_mut()) {
        fix.convert_with(&index);
    }
}

/// Matches TS behavior where documents that fail to parse return only a
/// parse-error violation.
///
/// The error message format from `tree_construction/mod.rs` is:
/// `"The {tag} is invalid element ({line}:{col}): Broke mapping nodes."`;
/// the `({line}:{col})` is parsed out for the violation position.
pub(crate) fn get_parse_error(arena: &DomArena) -> Option<Violation> {
    if let Some(DomNode::Document(doc)) = arena.get(0)
        && let Some(error_msg) = &doc.unknown_parse_error
    {
        let (line, col, raw) = parse_error_position(error_msg, arena);

        return Some(Violation {
            spec_conformance: None,
            rule_id: PARSE_ERROR_RULE_ID.to_string(),
            name: None,
            severity: crate::violation::Severity::Error,
            message: error_msg.clone(),
            line,
            col,
            raw,
            reason: None,
            fix: None,
        });
    }
    None
}

/// Expected message format:
/// `"The {tag} is invalid element ({line}:{col}): Broke mapping nodes."`
fn parse_error_position(msg: &str, arena: &DomArena) -> (u32, u32, String) {
    if let Some(start) = msg.find('(')
        && let Some(end) = msg[start..].find(')')
    {
        let coords = &msg[start + 1..start + end];
        if let Some((line_str, col_str)) = coords.split_once(':')
            && let Ok(line) = line_str.parse::<u32>()
            && let Ok(col) = col_str.parse::<u32>()
        {
            let raw = arena
                .elements()
                .find(|(_, el)| el.base.line == line && el.base.col == col)
                .map_or(String::new(), |(_, el)| el.base.raw.clone());
            return (line, col, raw);
        }
    }
    (1, 1, String::new())
}

/// TS does not deduplicate violations at all — each `VirtualRule` (`NamedRuleGroup`)
/// produces its own violations independently. Rust includes `name` in the dedup
/// key so that violations from different `NamedRuleGroup`s sharing the same base
/// rule are preserved (matching TS behavior).
fn dedup_keeping_order(violations: &mut Vec<Violation>) {
    // No sort: TS `MLCore` returns violations in the order the rules ran, each rule
    // in the order it reported (`#runAllRules` concatenates `rule.verify()` results).
    // Name is part of the dedup key because TS VirtualRules have distinct
    // identities — each NamedRuleGroup runs independently and its violations
    // are separate. The first occurrence stays where it was.
    let mut seen = std::collections::HashSet::new();
    violations.retain(|v| seen.insert((v.rule_id.clone(), v.name.clone(), v.line, v.col, v.message.clone())));
}

/// Whether the configuration turns off a rule that a named group or a named node rule runs (TS `#runRulesOnce`): by its
/// alias, by the name of the entry when the entry runs more than one, or by the namespace (`"a11y/*": false`).
fn is_disabled_alias(rules: &serde_json::Map<String, Value>, alias: &str, entry_name: Option<&str>) -> bool {
    let is_false = |key: &str| matches!(rules.get(key), Some(Value::Bool(false)));
    is_false(alias)
        || entry_name.is_some_and(is_false)
        || rules.iter().any(|(key, value)| {
            matches!(value, Value::Bool(false))
                && key
                    .strip_suffix('*')
                    .is_some_and(|namespace| namespace.ends_with('/') && alias.starts_with(namespace))
        })
}

#[allow(clippy::too_many_arguments)]
fn run_named_entries(
    entries: &[NodeRuleEntry],
    global_rules: &serde_json::Map<String, Value>,
    is_child_rule: bool,
    rule_lookup: &std::collections::HashMap<&str, &dyn Rule>,
    arena: &DomArena,
    spec: &MLMLSpec,
    common_settings: &RuleCommonSettings,
    violations: &mut Vec<Violation>,
) {
    for entry in entries {
        for (alias_name, base_rule_id) in aliases_of_named_entry(entry) {
            if is_disabled_alias(global_rules, &alias_name, entry.name.as_deref()) {
                continue;
            }
            let Some(&rule) = rule_lookup.get(base_rule_id) else {
                continue;
            };

            let Some(config_set) = rule_mapper::build_named_rule_config_set(
                base_rule_id,
                entry,
                is_child_rule,
                arena,
                spec,
                rule.default_severity(),
            ) else {
                continue;
            };
            let config_set = config_set.with_common_settings(common_settings.clone());

            let mut rule_violations = verify_rule(rule, base_rule_id, arena, spec, &config_set);
            for v in &mut rule_violations {
                v.name = Some(alias_name.clone());
                v.spec_conformance.clone_from(&entry.spec_conformance);
            }
            violations.extend(rule_violations);
        }
    }
}

/// Runs `rule` and resolves the `reason` of each violation as TS `resolveMessageAndReason` does:
/// with `reasonOnly`, the reason is the message and does not go with it.
fn verify_rule(
    rule: &dyn Rule,
    rule_id: &str,
    arena: &DomArena,
    spec: &MLMLSpec,
    config_set: &RuleConfigSet,
) -> Vec<Violation> {
    let mut violations = diagnostic::in_rule(rule_id, || rule.verify(arena, spec, config_set));
    for violation in &mut violations {
        if let Some(reason) = violation.reason.take_if(|reason| config_set.is_reason_only(reason)) {
            violation.message = reason;
        }
    }
    violations
}

/// # Errors
///
/// Returns an error string if MLAST, spec, or config JSON parsing fails.
pub fn lint_from_json(mlast_json: &str, config_json: &str, spec_json: &str) -> Result<String, String> {
    let arena = builder::build_from_json(mlast_json).map_err(|e| format!("MLAST parse error: {e}"))?;
    let spec = load_spec(spec_json).map_err(|e| format!("Spec parse error: {e}"))?;
    let config: LintConfig = serde_json::from_str(config_json).map_err(|e| format!("Config parse error: {e}"))?;

    let result = lint(&arena, &spec, &config);
    serde_json::to_string(&result).map_err(|e| format!("Serialization error: {e}"))
}

/// A `NamedRuleGroup` is an object with a `rules` key whose value is also an object.
/// Example: `{ "specConformance": "normative", "severity": "warning", "rules": { "no-duplicate-id": true } }`
fn is_named_rule_group(value: &Value) -> bool {
    match value {
        Value::Object(obj) => obj.get("rules").is_some_and(|v| matches!(v, Value::Object(_))),
        _ => false,
    }
}

/// A rule that a named rule group expands to.
struct ExpandedEntry {
    /// The name its violations carry (`a11y/no-accesskey`).
    alias: String,
    /// The rule that runs.
    base_rule: String,
    config: Value,
    /// The `specConformance` of the group.
    spec_conformance: Option<String>,
}

/// For a `NamedRuleGroup` entry like `"a11y/no-accesskey": { rules: { "no-restricted-attr": { options: ... } } }`:
/// - Single non-false inner rule: alias = outer key (`a11y/no-accesskey`), base = inner key (`no-restricted-attr`)
/// - Multiple non-false inner rules: alias = `outer_key/inner_key`, base = inner key
///
/// The group-level `severity` is inherited by inner rules that don't specify their own.
fn expand_named_rule_group<'a>(
    outer_key: &'a str,
    group: &'a serde_json::Map<String, Value>,
    expanded: &mut Vec<ExpandedEntry>,
) {
    let Some(Value::Object(inner_rules)) = group.get("rules") else {
        return;
    };

    let group_severity = group.get("severity").and_then(|v| v.as_str());
    let group_conformance = group.get("specConformance").and_then(|v| v.as_str());

    let non_false_entries: Vec<(&String, &Value)> = inner_rules
        .iter()
        .filter(|(_, v)| !matches!(v, Value::Bool(false)))
        .collect();

    let use_derived_name = non_false_entries.len() > 1;

    for (base_rule_name, rule_config) in inner_rules {
        if matches!(rule_config, Value::Bool(false)) {
            continue;
        }

        let alias_name = if use_derived_name {
            format!("{outer_key}/{base_rule_name}")
        } else {
            outer_key.to_string()
        };

        let effective_config = if let Some(group_sev) = group_severity {
            apply_group_severity(rule_config, group_sev)
        } else {
            rule_config.clone()
        };

        expanded.push(ExpandedEntry {
            alias: alias_name,
            base_rule: base_rule_name.clone(),
            config: effective_config,
            spec_conformance: group_conformance.map(str::to_owned),
        });
    }
}

fn apply_group_severity(config: &Value, group_severity: &str) -> Value {
    match config {
        // `value: true` is emitted explicitly to avoid coupling to
        // parse_rule_config()'s default of Bool(true) for a missing "value".
        Value::Bool(true) => serde_json::json!({ "severity": group_severity, "value": true }),
        Value::Object(obj) if !obj.contains_key("severity") => {
            let mut new_obj = obj.clone();
            new_obj.insert("severity".to_string(), Value::String(group_severity.to_string()));
            Value::Object(new_obj)
        }
        _ => config.clone(),
    }
}

/// Accepted config-value formats:
/// - `true` → enabled with default severity (error)
/// - `false` → disabled
/// - `"error"` / `"warning"` / `"info"` → severity only
/// - `{ "severity": "warning", "value": ..., "options": ... }` → full config
pub fn parse_rule_config(value: &Value) -> Option<RuleConfig> {
    match value {
        Value::Bool(false) => None,
        Value::Bool(true) => Some(RuleConfig::default()),
        Value::String(s) => {
            if let Some(severity) = match s.as_str() {
                "error" => Some(Severity::Error),
                "warning" => Some(Severity::Warning),
                "info" => Some(Severity::Info),
                _ => None,
            } {
                Some(RuleConfig {
                    severity,
                    ..Default::default()
                })
            } else {
                // Non-severity string → treated as the rule value
                Some(RuleConfig {
                    value: Value::String(s.clone()),
                    ..Default::default()
                })
            }
        }
        Value::Object(obj) => {
            let severity = obj
                .get("severity")
                .and_then(|v| v.as_str())
                .map_or(Severity::Error, |s| match s {
                    "warning" => Severity::Warning,
                    "info" => Severity::Info,
                    _ => Severity::Error,
                });
            let rule_value = obj.get("value").cloned().unwrap_or(Value::Bool(true));
            let options = obj.get("options").cloned().unwrap_or(Value::Null);
            let reason = obj.get("reason").and_then(|v| v.as_str()).map(String::from);
            let reason_only = obj.get("reasonOnly").and_then(Value::as_bool);
            Some(RuleConfig {
                severity,
                value: rule_value,
                options,
                disabled: false,
                reason,
                reason_only,
            })
        }
        // Arrays and other JSON values are treated as the rule value
        other => Some(RuleConfig {
            value: other.clone(),
            ..Default::default()
        }),
    }
}

// One registration per rule, so the length follows the number of rules.
#[allow(clippy::too_many_lines)]
fn get_all_rules() -> Vec<Box<dyn Rule>> {
    vec![
        Box::new(NoDuplicateAttr),
        Box::new(AttrValueQuotes),
        Box::new(CaseSensitiveAttrName),
        Box::new(CaseSensitiveTagName),
        Box::new(NoMalformedCharacterReference),
        Box::new(NoUnescapedChar),
        Box::new(ClassNaming),
        Box::new(NoObsoleteAttr),
        Box::new(NoDeprecatedAttr),
        Box::new(NoObsoleteElement),
        Box::new(NoDeprecatedElement),
        Box::new(NoRestrictedElement),
        Box::new(RequireDoctype),
        Box::new(NoObsoleteDoctype),
        Box::new(RequireEndTag),
        Box::new(NoSkippedHeadingLevel),
        Box::new(NoDuplicateId),
        Box::new(NoIneffectiveAttr),
        Box::new(LabelHasControl),
        Box::new(NoNestedTopLevelLandmark),
        Box::new(RequireLandmarkLabel),
        Box::new(LinkTypes),
        Box::new(RequireAdjacentPopover),
        Box::new(NoAmbiguousNavigableTargetNames),
        Box::new(NoBooleanAttrValue),
        Box::new(NoConsecutiveBr),
        Box::new(NoDefaultValue),
        Box::new(NoDuplicateDt),
        Box::new(NoEmptyPalpableContent),
        Box::new(NoHardcodedId),
        Box::new(NoOrphanedEndTag),
        Box::new(NoReferToNonExistentId),
        Box::new(NoUnsupportedBrowserFeatures),
        Box::new(NoExperimentalFeatures),
        Box::new(NoNonstandardFeatures),
        Box::new(NoEventHandlerAttr),
        Box::new(PermittedContents),
        Box::new(PlaceholderLabelOption),
        Box::new(NoRedundantAccessibleName),
        Box::new(RequireAccessibleName),
        Box::new(RequireDatetime),
        Box::new(RequireDialogAutofocus),
        Box::new(NoUnpairedSrcsetSizes),
        Box::new(NoMixedSrcsetDescriptors),
        Box::new(NoMismatchedAspectRatio),
        Box::new(SizesAutoRequiresLazyLoading),
        Box::new(NoAlwaysMatchingSource),
        Box::new(RequireAttr),
        Box::new(RequireElement),
        Box::new(RequireH1),
        Box::new(NoDuplicateH1),
        Box::new(NoTableCellOverlap),
        Box::new(NoTableSpanOverflow),
        Box::new(NoEmptyTableTrack),
        Box::new(ConsistentTableRowLength),
        Box::new(NoPseudoList),
        Box::new(NoUnknownAttr),
        Box::new(NoDisallowedAttr),
        Box::new(NoInvalidAttrValue),
        Box::new(NoRestrictedAttr),
        Box::new(NoAriaOnUnsupportedElement),
        Box::new(NoUnknownRole),
        Box::new(NoAbstractRole),
        Box::new(NoDeprecatedRole),
        Box::new(NoRedundantRole),
        Box::new(PermittedRoles),
        Box::new(NoDeprecatedAriaProp),
        Box::new(NoInvalidAriaPropValue),
        Box::new(NoDefaultAriaValue),
        Box::new(AriaPropRequiresRole),
        Box::new(NoProhibitedNaming),
        Box::new(ElementSupportsAriaProp),
        Box::new(RoleSupportsAriaProp),
        Box::new(NoRedundantAriaProp),
        Box::new(NoContradictoryAriaProp),
        Box::new(RequireAriaProp),
        Box::new(RequireParentRole),
        Box::new(RequireOwnedElements),
        Box::new(TabRequiresTabpanel),
        Box::new(NoAriaOnPresentationalChildren),
        Box::new(NoAriaOwnsOnPresentationalChildren),
        Box::new(NoCircularAriaOwns),
        Box::new(NoDuplicateAriaOwns),
        Box::new(NoFocusableInAriaHidden),
        Box::new(MeterValueBounds),
        Box::new(ProgressValueBounds),
        Box::new(NoExtraSelectedOptions),
        Box::new(NoInputFileValue),
        Box::new(NoDuplicateAutofocus),
        Box::new(NoDuplicateSiblingAttr),
        Box::new(FormAttrReferencesForm),
        Box::new(InputListReferencesDatalist),
        Box::new(LabelForReferencesLabelable),
        Box::new(LabelNoMultipleControls),
        Box::new(MapIdNameMatch),
        Box::new(UsemapReferencesMap),
        Box::new(ItempropRequiresItemscope),
        Box::new(AttrOrder),
        Box::new(NoBrokenFragmentLink),
        Box::new(ValidImportmap),
        Box::new(ValidSpeculationRules),
        Box::new(HeadElementOrder),
        Box::new(HeadingLevelsMatchAria),
        Box::new(MetaCharsetPosition),
        Box::new(NoContentAfterBody),
        Box::new(NoStrayHeadOrBodyTag),
        Box::new(NoUnclosedElementAtEof),
        Box::new(NoDuplicateVisibleMain),
        Box::new(NoDisallowedAncestor),
        Box::new(RequireAncestor),
        Box::new(NoAriaHiddenOnHiddenUntilFound),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_rule_config_true() {
        let config = parse_rule_config(&Value::Bool(true));
        assert!(config.is_some());
        assert_eq!(config.unwrap().severity, Severity::Error);
    }

    #[test]
    fn parse_rule_config_false() {
        assert!(parse_rule_config(&Value::Bool(false)).is_none());
    }

    #[test]
    fn parse_rule_config_severity_string() {
        let config = parse_rule_config(&Value::String("warning".to_string()));
        assert!(config.is_some());
        assert_eq!(config.unwrap().severity, Severity::Warning);
    }

    #[test]
    fn parse_rule_config_object() {
        let value = serde_json::json!({
            "severity": "info",
            "value": true,
            "options": { "allowDataAttrs": true }
        });
        let config = parse_rule_config(&value);
        assert!(config.is_some());
        let config = config.unwrap();
        assert_eq!(config.severity, Severity::Info);
        assert_eq!(config.value, Value::Bool(true));
    }

    #[test]
    fn v6_lint_config_pretenders_default_empty() {
        let config: LintConfig = serde_json::from_value(serde_json::json!({ "rules": {} })).unwrap();
        assert!(config.pretenders.is_empty());
    }

    #[test]
    fn v6_lint_config_pretenders() {
        use markuplint_core::pretender::PretenderAs;

        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "pretenders": [
                { "selector": "x-btn", "as": "button" },
                { "selector": "x-img", "as": { "element": "img", "slots": null } }
            ]
        }))
        .unwrap();
        assert_eq!(config.pretenders.len(), 2);
        assert_eq!(config.pretenders[0].as_, Some(PretenderAs::Name("button".into())));
        assert!(matches!(config.pretenders[1].as_, Some(PretenderAs::Node(_))));
    }

    // --- Integration test: full pipeline ---

    /// #4222: a spec selector the parser rejects comes back in `LintResult.diagnostics`,
    /// attributed to the rule that was running, once however many elements are tried.
    #[test]
    fn v6_lint_diagnostics_001_reports_a_rejected_spec_selector_with_its_rule() {
        let mut spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        spec.def
            .content_models
            .get_mut("#palpable")
            .unwrap()
            .push("x-foo:not-a-supported-pseudo".to_string());
        let arena = crate::test_util::html_arena("<div></div><div></div>");
        let config: LintConfig =
            serde_json::from_value(serde_json::json!({ "rules": { "no-empty-palpable-content": true } })).unwrap();

        let result = lint(&arena, &spec, &config);

        assert_eq!(result.violations.len(), 2);
        assert_eq!(
            result.diagnostics,
            vec![Diagnostic {
                rule_id: Some("no-empty-palpable-content".to_string()),
                origin: "spec content model #palpable".to_string(),
                selector: "x-foo:not-a-supported-pseudo".to_string(),
                reason: result.diagnostics[0].reason.clone(),
                fatal: false,
                message: None,
            }]
        );
        assert!(!result.diagnostics[0].reason.is_empty());
    }

    /// A `nodeRules` selector the parser rejects is reported with no rule: it is read before
    /// any rule runs.
    #[test]
    fn v6_lint_diagnostics_002_reports_a_rejected_node_rules_selector() {
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let arena = crate::test_util::html_arena("<div></div>");
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "nodeRules": [{ "selector": "div:not-a-supported-pseudo", "rules": { "no-empty-palpable-content": true } }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);

        assert_eq!(result.diagnostics.len(), 1);
        assert_eq!(result.diagnostics[0].origin, "config nodeRules selector");
        assert_eq!(result.diagnostics[0].selector, "div:not-a-supported-pseudo");
    }

    #[test]
    fn v6_lint_diagnostics_003_a_clean_run_reports_nothing() {
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let arena = crate::test_util::html_arena("<div></div>");
        let config: LintConfig =
            serde_json::from_value(serde_json::json!({ "rules": { "no-empty-palpable-content": true } })).unwrap();

        assert!(lint(&arena, &spec, &config).diagnostics.is_empty());
    }

    #[test]
    fn lint_pipeline_finds_duplicate_attrs() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("class", "a"), ("class", "b")]);
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let config = LintConfig {
            rules: [("no-duplicate-attr".to_string(), Value::Bool(true))]
                .into_iter()
                .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        assert_eq!(result.violations.len(), 1);
        assert_eq!(result.violations[0].rule_id, "no-duplicate-attr");
        assert_eq!(result.violations[0].severity, Severity::Error);
        assert_eq!(result.violations[0].line, 1);
    }

    #[test]
    fn lint_pipeline_disabled_rule_no_violations() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("class", "a"), ("class", "b")]);
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let config = LintConfig {
            rules: [("no-duplicate-attr".to_string(), Value::Bool(false))]
                .into_iter()
                .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        assert!(result.violations.is_empty());
    }

    #[test]
    fn lint_pipeline_severity_override() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let config = LintConfig {
            rules: [("no-duplicate-attr".to_string(), Value::String("warning".to_string()))]
                .into_iter()
                .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        assert_eq!(result.violations.len(), 1);
        assert_eq!(result.violations[0].severity, Severity::Warning);
    }

    // --- nodeRules / childNodeRules integration tests ---

    fn html_arena(html: &str) -> DomArena {
        let as_doc = markuplint_html_parser::should_parse_as_document(html);
        let is_fragment = !as_doc;
        let parser_arena = if is_fragment {
            markuplint_html_parser::parse_fragment(html)
        } else {
            markuplint_html_parser::parse_document(html)
        };
        markuplint_dom::html_builder::build_from_html_arena(html, &parser_arena, is_fragment)
    }

    fn html_spec() -> markuplint_types::spec::types::MLMLSpec {
        load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    #[test]
    fn node_rules_disable_rule_for_specific_element() {
        // class-naming enabled globally, but disabled for <main> via nodeRules
        let arena = html_arena(r#"<div class="INVALID"><main class="ALSO_INVALID"></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^[a-z][a-z0-9-]*$/"
            },
            "nodeRules": [
                {
                    "selector": "main",
                    "rules": { "class-naming": false }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // Only <div> should have a violation, <main> is disabled
        assert_eq!(result.violations.len(), 1);
        assert_eq!(result.violations[0].raw, "INVALID");
    }

    /// #4173: a rule that is `false` globally runs where a `nodeRules` entry enables it, for a rule
    /// of every walker (attributes, ARIA elements, the whole document) and a rule of a plain list.
    #[test]
    fn v6_node_rules_enable_a_rule_that_is_false_globally() {
        let spec = html_spec();
        let raws = |html: &str, rules: serde_json::Value, node_rule: serde_json::Value| -> Vec<String> {
            let config: LintConfig = serde_json::from_value(serde_json::json!({
                "rules": rules,
                "nodeRules": [{ "selector": "main", "rules": node_rule }],
            }))
            .unwrap();
            lint(&html_arena(html), &spec, &config)
                .violations
                .into_iter()
                .map(|v| v.raw)
                .collect()
        };

        // `walk_attrs`
        assert_eq!(
            raws(
                r#"<div id="a" id="b"><main id="c" id="d"></main></div>"#,
                serde_json::json!({ "no-duplicate-attr": false }),
                serde_json::json!({ "no-duplicate-attr": true }),
            ),
            ["id"]
        );
        assert_eq!(
            raws(
                r#"<div id="a" id="b"></div>"#,
                serde_json::json!({ "no-duplicate-attr": false }),
                serde_json::json!({ "no-duplicate-attr": true }),
            ),
            Vec::<String>::new()
        );
        // `walk_elements` of the ARIA rules
        assert_eq!(
            raws(
                r#"<div role="widget"><main role="widget"></main></div>"#,
                serde_json::json!({ "no-abstract-role": false }),
                serde_json::json!({ "no-abstract-role": true }),
            ),
            ["widget"]
        );
        // The element walk of a rule that is not an attribute rule
        assert_eq!(
            raws(
                r#"<div></div><main></main>"#,
                serde_json::json!({ "no-empty-palpable-content": false }),
                serde_json::json!({ "no-empty-palpable-content": true }),
            ),
            ["<main>"]
        );
    }

    #[test]
    fn node_rules_severity_override() {
        // no-duplicate-attr is "error" by default, but "warning" for <main>
        let arena = html_arena(r#"<div id="a" id="b"><main id="c" id="d"></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "no-duplicate-attr": true
            },
            "nodeRules": [
                {
                    "selector": "main",
                    "rules": { "no-duplicate-attr": "warning" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert_eq!(result.violations.len(), 2);
        // Find violations by their severity
        let div_v = result
            .violations
            .iter()
            .find(|v| v.severity == Severity::Error)
            .unwrap();
        let main_v = result
            .violations
            .iter()
            .find(|v| v.severity == Severity::Warning)
            .unwrap();
        assert_eq!(div_v.raw, "id");
        assert_eq!(main_v.raw, "id");
    }

    #[test]
    fn child_node_rules_apply_to_children() {
        // class-naming enabled globally, but disabled for children of <main>
        let arena = html_arena(r#"<div class="INVALID"><main><span class="INVALID"></span></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^[a-z][a-z0-9-]*$/"
            },
            "childNodeRules": [
                {
                    "selector": "main",
                    "rules": { "class-naming": false }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // <div> should still have a violation, <span> inside <main> should be disabled
        assert_eq!(result.violations.len(), 1);
    }

    #[test]
    fn child_node_rules_inheritance_applies_to_descendants() {
        // With inheritance=true, rule override applies to all descendants
        let arena = html_arena(r#"<main><section><span class="INVALID"></span></section></main>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^[a-z][a-z0-9-]*$/"
            },
            "childNodeRules": [
                {
                    "selector": "main",
                    "inheritance": true,
                    "rules": { "class-naming": false }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // <span> is a deep descendant of <main>, should be disabled with inheritance
        assert_eq!(result.violations.len(), 0);
    }

    #[test]
    fn node_rules_only_no_global_rule() {
        // Rule is not in global rules, only in nodeRules
        let arena = html_arena(r#"<div class="INVALID"><main class="INVALID"></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [
                {
                    "selector": "main",
                    "rules": { "class-naming": "/^[a-z][a-z0-9-]*$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // Only <main> should be checked (nodeRule enables it), <div> has no rule enabled
        assert_eq!(result.violations.len(), 1);
    }

    #[test]
    fn node_rules_value_override() {
        // Global class-naming pattern, nodeRule changes the pattern for <main>
        let arena = html_arena(r#"<div class="valid"><main class="valid"></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^[a-z]+$/"
            },
            "nodeRules": [
                {
                    "selector": "main",
                    "rules": { "class-naming": "/^[A-Z]+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // <div class="valid"> matches ^[a-z]+$ → no violation
        // <main class="valid"> doesn't match ^[A-Z]+$ → violation
        assert_eq!(result.violations.len(), 1);
    }

    #[test]
    fn node_rules_attr_duplication_disable_for_span() {
        // Port of TS test: no-duplicate-attr nodeRules disable
        // <div><span attr attr></span></div> with nodeRule selector:"span" rule:false → 0 violations
        let arena = html_arena(r#"<div><span attr attr></span></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "no-duplicate-attr": true
            },
            "nodeRules": [
                {
                    "selector": "span",
                    "rules": { "no-duplicate-attr": false }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert_eq!(
            result.violations.len(),
            0,
            "no-duplicate-attr should be disabled for <span> via nodeRules, got: {:?}",
            result.violations
        );
    }

    #[test]
    fn node_rules_class_naming_value_override_unmatched() {
        // Port of TS test: class-naming nodeRule value override (unmatched class name)
        // Global value: /^c-[a-z]+/
        // nodeRule for [class^="c-"]:not([class*="__"]): value /^c-[a-z]+__[a-z0-9]+/
        // "c-root" matches the nodeRule selector → checked against override pattern → fails
        let arena = html_arena(
            r#"<div class="c-root">
    <div class="c-root__el"></div>
    <div class="c-root__el2"></div>
</div>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^c-[a-z]+/"
            },
            "nodeRules": [
                {
                    "selector": "[class^=\"c-\"]:not([class*=\"__\"])",
                    "rules": { "class-naming": "/^c-[a-z]+__[a-z0-9]+/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // "c-root" matches the nodeRule selector but doesn't match /^c-[a-z]+__[a-z0-9]+/
        // "c-root__el" and "c-root__el2" don't match the nodeRule selector, checked against global /^c-[a-z]+/
        // "c-root__el" matches /^c-[a-z]+/ → OK
        // "c-root__el2" matches /^c-[a-z]+/ → OK
        // So 1 violation for "c-root"
        assert_eq!(
            result.violations.len(),
            1,
            "Expected 1 violation for 'c-root' not matching override pattern, got: {:?}",
            result.violations
        );
        assert!(
            result.violations[0].message.contains("c-root"),
            "Violation should be about 'c-root', got: {}",
            result.violations[0].message
        );
    }

    #[test]
    fn child_node_rules_class_naming_value_override() {
        // Port of TS test: class-naming childNodeRules
        // Global value: /^c-[a-z]+/
        // childNodeRule for [class^="c-"]:not([class*="__"]): value /^c-[a-z]+__[a-z0-9]+/
        // Children of "c-root" div are checked against /^c-[a-z]+__[a-z0-9]+/
        let arena = html_arena(
            r#"<div class="c-root">
    <div class="c-root_x"></div>
</div>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^c-[a-z]+/"
            },
            "childNodeRules": [
                {
                    "selector": "[class^=\"c-\"]:not([class*=\"__\"])",
                    "rules": { "class-naming": "/^c-[a-z]+__[a-z0-9]+/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // "c-root" is checked against global /^c-[a-z]+/ → matches → OK
        // "c-root_x" is a child of the matched element → checked against /^c-[a-z]+__[a-z0-9]+/ → fails
        assert_eq!(
            result.violations.len(),
            1,
            "Expected 1 violation for 'c-root_x' not matching child override pattern, got: {:?}",
            result.violations
        );
        assert!(
            result.violations[0].message.contains("c-root_x"),
            "Violation should be about 'c-root_x', got: {}",
            result.violations[0].message
        );
    }

    #[test]
    fn config_json_with_node_rules_deserializes() {
        let json = r#"{
            "rules": { "class-naming": true },
            "nodeRules": [
                { "selector": "main", "rules": { "class-naming": false } }
            ],
            "childNodeRules": [
                { "selector": "section", "inheritance": true, "rules": { "class-naming": "warning" } }
            ]
        }"#;
        let config: LintConfig = serde_json::from_str(json).unwrap();
        assert_eq!(config.node_rules.len(), 1);
        assert_eq!(config.child_node_rules.len(), 1);
        assert_eq!(config.child_node_rules[0].inheritance, Some(true));
    }

    #[test]
    fn child_node_rules_regex_selector_capture_groups() {
        // Port of TS test: class-naming regexSelector with capture groups
        // BlockName is captured from parent's class, used in child pattern
        let arena = html_arena(
            r#"<section class="Card">
<div class="Card__header">
<div class="Heading"><h3 class="Heading__lv3">Title</h3></div>
</div>
<div class="Card__body">
<div class="List">
<ul class="List__group">
<li>...</li>
</ul>
</div>
</div>
</section>
<section class="Card">
<div class="Card__header">
<h3 class="Heading__lv3">Title</h3>
</div>
<div class="Card__body">
<div class="Card__body-el">...</div>
<ul class="List__group">
<li>...</li>
</ul>
<div class="List">
<ul class="Card__list">
<li>...</li>
</ul>
</div>
</div>
</section>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/.+/"
            },
            "childNodeRules": [
                {
                    "regexSelector": {
                        "attrName": "class",
                        "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                    },
                    "rules": {
                        "class-naming": {
                            "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"]
                        }
                    }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // Heading__lv3 in Card scope (not matching /^Card__.../ or /^[A-Z][a-z0-9]+$/)
        // List__group in Card scope (not matching /^Card__.../ or /^[A-Z][a-z0-9]+$/)
        // Card__list in List scope (not matching /^List__.../ or /^[A-Z][a-z0-9]+$/)
        let violation_classes: Vec<&str> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming")
            .map(|v| {
                // Extract class name from message: "\"ClassName\" is unmatched..."
                let msg = &v.message;
                let start = msg.find('"').unwrap() + 1;
                let end = msg[start..].find('"').unwrap() + start;
                &msg[start..end]
            })
            .collect();
        assert!(
            violation_classes.contains(&"Heading__lv3"),
            "Expected Heading__lv3 violation, got: {violation_classes:?}"
        );
        assert!(
            violation_classes.contains(&"List__group"),
            "Expected List__group violation, got: {violation_classes:?}"
        );
        assert!(
            violation_classes.contains(&"Card__list"),
            "Expected Card__list violation, got: {violation_classes:?}"
        );
    }

    #[test]
    fn child_node_rules_regex_selector_issue_1263() {
        // Port of TS test: #1263 - Carousel pattern should have 0 violations
        let arena = html_arena(
            r#"<div class="Carousel">
<div class="Carousel__slides" aria-live="off">
<div class="Carousel__slide">
<p class="Carousel__label">slide 1</p>
</div>
</div>
</div>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/.+/"
            },
            "childNodeRules": [
                {
                    "regexSelector": {
                        "attrName": "class",
                        "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                    },
                    "rules": {
                        "class-naming": {
                            "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"]
                        }
                    }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let class_naming_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming")
            .collect();
        assert_eq!(
            class_naming_violations.len(),
            0,
            "Expected 0 class-naming violations for Carousel pattern, got: {class_naming_violations:?}"
        );
    }

    #[test]
    fn child_node_rules_regex_selector_inheritance() {
        // Port of TS test: regexSelector inheritance
        let arena = html_arena(
            r#"<html>
<body class="Card">
<div class="Card__heading">
<div class="Heading">
<div class="Heading__text"></div>
</div>
</div>
<div class="Card__text"></div>
<div class="Heading_text"></div>
<div class="Card_text"></div>
</body>
</html>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/.+/"
            },
            "childNodeRules": [
                {
                    "regexSelector": {
                        "attrName": "class",
                        "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
                    },
                    "inheritance": true,
                    "rules": {
                        "class-naming": {
                            "value": ["/^{{BlockName}}__[a-z][a-z0-9-]+$/", "/^([A-Z][a-z0-9]+)$/"]
                        }
                    }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let violation_classes: Vec<&str> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming")
            .map(|v| {
                let msg = &v.message;
                let start = msg.find('"').unwrap() + 1;
                let end = msg[start..].find('"').unwrap() + start;
                &msg[start..end]
            })
            .collect();
        // Heading_text and Card_text should be violations (not matching Card__... or ^[A-Z][a-z0-9]+$)
        assert!(
            violation_classes.contains(&"Heading_text"),
            "Expected Heading_text violation, got: {violation_classes:?}"
        );
        assert!(
            violation_classes.contains(&"Card_text"),
            "Expected Card_text violation, got: {violation_classes:?}"
        );
    }

    // --- require-attr nodeRules tests ---

    #[test]
    fn node_rules_required_attr_img_alt() {
        // Port of TS: <img src="photo.png"> with nodeRule selector "img", value "alt"
        let arena = html_arena(r#"<img src="/path/to/image.png">"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [{
                "selector": "img",
                "rules": { "require-attr": { "severity": "error", "value": "alt" } }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ra_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-attr")
            .collect();
        assert_eq!(
            ra_violations.len(),
            1,
            "Expected 1 require-attr violation, got: {ra_violations:?}"
        );
        assert!(
            ra_violations[0].message.contains("alt"),
            "Message should mention 'alt', got: {}",
            ra_violations[0].message
        );
    }

    #[test]
    fn node_rules_required_attr_multiple() {
        // Port of TS: <img src="photo.png"> with nodeRule value ["width", "height", "alt"]
        let arena = html_arena(r#"<img src="/path/to/image.png">"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [{
                "selector": "img",
                "rules": { "require-attr": { "severity": "error", "value": ["width", "height", "alt"] } }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ra_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-attr")
            .collect();
        assert_eq!(
            ra_violations.len(),
            3,
            "Expected 3 require-attr violations, got: {ra_violations:?}"
        );
    }

    #[test]
    fn node_rules_required_attr_svg_viewbox() {
        // Port of TS: <svg></svg> with nodeRule selector "svg", value "viewBox"
        let arena = html_arena(r#"<svg></svg>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [{
                "selector": "svg",
                "rules": { "require-attr": { "severity": "error", "value": "viewBox" } }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ra_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-attr")
            .collect();
        assert_eq!(
            ra_violations.len(),
            1,
            "Expected 1 require-attr violation for svg viewBox, got: {ra_violations:?}"
        );
        assert!(ra_violations[0].message.contains("viewBox"));
    }

    #[test]
    fn node_rules_required_attr_img_src_svg_role() {
        // Port of TS: <img src="path/to.svg" alt="text" /> with nodeRule selector "img[src$=.svg]", value "role"
        let arena = html_arena(r#"<img src="path/to.svg" alt="text" />"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [{
                "selector": "img[src$=\".svg\"]",
                "rules": { "require-attr": "role" }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ra_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-attr")
            .collect();
        assert_eq!(
            ra_violations.len(),
            1,
            "Expected 1 require-attr violation for role, got: {ra_violations:?}"
        );
        assert!(ra_violations[0].message.contains("role"));
    }

    // --- no-invalid-attr-value / no-restricted-attr nodeRules tests ---

    #[test]
    fn node_rules_no_invalid_attr_value_custom_element_allow_with_type() {
        // Port of TS: custom element with allowAttrs { "any-attr": "Int" }
        let arena = html_arena(r#"<custom-element any-attr="any-string"></custom-element>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "no-invalid-attr-value": true },
            "nodeRules": [{
                "selector": "custom-element",
                "rules": {
                    "no-invalid-attr-value": {
                        "options": {
                            "allowAttrs": { "any-attr": "Int" }
                        }
                    }
                }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ia_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-invalid-attr-value")
            .collect();
        // "any-string" is not a valid Int → violation
        assert_eq!(
            ia_violations.len(),
            1,
            "Expected 1 no-invalid-attr-value violation, got: {ia_violations:?}"
        );
    }

    #[test]
    fn node_rules_no_restricted_attr_viewport_disallow_pattern() {
        // Port of TS: #716 — disallow user-scalable=no in viewport meta
        let arena =
            html_arena(r#"<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "no-restricted-attr": true },
            "nodeRules": [{
                "selector": "meta[name='viewport' i]",
                "rules": {
                    "no-restricted-attr": {
                        "options": {
                            "disallowAttrs": [{
                                "name": "content",
                                "value": {
                                    "pattern": "/user-scalable\\s*=\\s*(no|0)\\b/i"
                                }
                            }]
                        }
                    }
                }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ia_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-restricted-attr")
            .collect();
        assert_eq!(
            ia_violations.len(),
            1,
            "Expected 1 violation for user-scalable=no, got: {ia_violations:?}"
        );
        assert!(
            ia_violations[0].message.contains("disallowed pattern"),
            "Message should mention disallowed pattern, got: {}",
            ia_violations[0].message
        );
    }

    #[test]
    fn node_rules_no_restricted_attr_viewport_no_violation_when_allowed() {
        // No user-scalable in content → no violation
        let arena = html_arena(r#"<meta name="viewport" content="width=device-width, initial-scale=1">"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "no-restricted-attr": true },
            "nodeRules": [{
                "selector": "meta[name='viewport' i]",
                "rules": {
                    "no-restricted-attr": {
                        "options": {
                            "disallowAttrs": [{
                                "name": "content",
                                "value": {
                                    "pattern": "/user-scalable\\s*=\\s*(no|0)\\b/i"
                                }
                            }]
                        }
                    }
                }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let ia_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-restricted-attr")
            .collect();
        assert_eq!(ia_violations.len(), 0, "Expected 0 violations, got: {ia_violations:?}");
    }

    // --- ARIA rule nodeRules tests ---

    #[test]
    fn node_rules_disable_no_redundant_role() {
        // Safari + VoiceOver need `role="img"` on `img[src$=.svg]`, so a config turns
        // `no-redundant-role` off for those elements only.
        let arena =
            html_arena(r#"<img src="path/to.svg" alt="text" role="img" /><img src="a.png" alt="text" role="img" />"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "no-redundant-role": true },
            "nodeRules": [{
                "selector": "img[src$=\".svg\"]",
                "rules": { "no-redundant-role": false }
            }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-redundant-role")
            .collect();
        assert_eq!(
            violations.len(),
            1,
            "Expected only the .png img to be reported, got: {violations:?}"
        );
        assert_eq!(violations[0].col, 82);
        assert_eq!(violations[0].raw, "img");
    }

    // --- class-naming: :where() pseudo-class test ---

    #[test]
    fn child_node_rules_class_naming_where_selector() {
        // Port of TS: childNodeRules multi selectors with :where()
        let arena = html_arena(
            r#"<div class="c-root">
<div class="c-root__x">
<div class="c-root__y"></div>
<main>
<div class="hoge"></div>
</main>
</div>
</div>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^c-[a-z]+/"
            },
            "childNodeRules": [
                {
                    "selector": ":where([class^=\"c-\"]:not([class*=\"__\"]))",
                    "inheritance": true,
                    "rules": { "class-naming": "/^c-[a-z]+__[a-z0-9]+/" }
                },
                {
                    "selector": "main",
                    "inheritance": true,
                    "rules": { "class-naming": "hoge2" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let cn_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming")
            .collect();
        // "hoge" inside <main> is checked against exact match "hoge2" → violation
        assert_eq!(
            cn_violations.len(),
            1,
            "Expected 1 class-naming violation for 'hoge', got: {cn_violations:?}"
        );
        assert!(
            cn_violations[0].message.contains("hoge"),
            "Message should mention 'hoge', got: {}",
            cn_violations[0].message
        );
    }

    #[test]
    fn child_node_rules_class_naming_where_no_error() {
        // Port of TS: childNodeRules multi selectors (No error) with :where()
        let arena = html_arena(
            r#"<div class="c-root">
<div class="c-root__x">
<div class="c-root__y"></div>
<main>
<div class="hoge"></div>
</main>
</div>
</div>"#,
        );
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "class-naming": "/^c-[a-z]+/"
            },
            "childNodeRules": [
                {
                    "selector": ":where([class^=\"c-\"]:not([class*=\"__\"]))",
                    "inheritance": true,
                    "rules": { "class-naming": "/^c-[a-z]+__[a-z0-9]+/" }
                },
                {
                    "selector": "main",
                    "inheritance": true,
                    "rules": { "class-naming": "/^(?!c-).+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let cn_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming")
            .collect();
        // "hoge" matches /^(?!c-).+$/ → no violation
        assert_eq!(
            cn_violations.len(),
            0,
            "Expected 0 class-naming violations, got: {cn_violations:?}"
        );
    }

    // --- require-datetime integration tests ---

    #[test]
    fn require_datetime_valid_content() {
        // <time>2000-01-01</time> → valid datetime → no violation
        let arena = html_arena("<time>2000-01-01</time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 0, "Valid datetime text should not trigger violation: {v:?}");
    }

    #[test]
    fn require_datetime_slash_suggests_candidate() {
        // <time>2000/01/01</time> → Need datetime="2000-01-01"
        let arena = html_arena("<time>2000/01/01</time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 1, "Slash date should trigger violation: {v:?}");
        assert_eq!(v[0].message, "Need datetime=\"2000-01-01\"");
    }

    #[test]
    fn require_datetime_japanese_era() {
        // <time>令和5年1月3日</time> → Need datetime="2023-01-03"
        let arena = html_arena("<time>令和5年1月3日</time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 1, "Japanese era date should trigger violation: {v:?}");
        assert_eq!(v[0].message, "Need datetime=\"2023-01-03\"");
    }

    #[test]
    fn require_datetime_unparseable() {
        // <time>Content</time> → Need the "datetime" attribute
        let arena = html_arena("<time>Content</time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 1, "Unparseable text should trigger violation: {v:?}");
        assert_eq!(v[0].message, "Need the \"datetime\" attribute");
    }

    #[test]
    fn require_datetime_with_attr() {
        // <time datetime="2000-01-01">anything</time> → no violation
        let arena = html_arena(r#"<time datetime="2000-01-01">anything</time>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(
            v.len(),
            0,
            "Element with datetime attr should not trigger violation: {v:?}"
        );
    }

    #[test]
    fn require_datetime_english_date() {
        // <time>January 1, 2024</time> → Need datetime="2024-01-01"
        let arena = html_arena("<time>January 1, 2024</time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 1, "English date should trigger violation: {v:?}");
        assert_eq!(v[0].message, "Need datetime=\"2024-01-01\"");
    }

    #[test]
    fn require_datetime_empty_time_element() {
        // <time></time> → empty text is not a datetime → violation
        let arena = html_arena("<time></time>");
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": { "require-datetime": true }
        }))
        .unwrap();
        let result = lint(&arena, &spec, &config);
        let v: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "require-datetime")
            .collect();
        assert_eq!(v.len(), 1, "Empty time element should be reported: {v:?}");
    }

    // --- Namespaced rule ID tests ---

    #[test]
    fn namespaced_key_that_is_not_a_group_runs_no_rule() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("class", "a"), ("class", "b")]);
        let spec = html_spec();
        let config = LintConfig {
            rules: [("html-standard/no-duplicate-attr".to_string(), Value::Bool(true))]
                .into_iter()
                .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        // TS reads the key as the name of a rule, and only a named rule group makes one: not found.
        assert_eq!(result.violations.len(), 0);
    }

    #[test]
    fn multiple_namespaced_keys_that_are_not_groups_run_no_rule() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        // Two namespaced entries for the same base rule — both should produce violations
        let config = LintConfig {
            rules: [
                ("html-standard/no-duplicate-attr".to_string(), Value::Bool(true)),
                (
                    "a11y/no-duplicate-attr".to_string(),
                    Value::String("warning".to_string()),
                ),
            ]
            .into_iter()
            .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        // TS reads each key as the name of a rule, and only a named rule group makes one: not found.
        let all_dup: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-duplicate-attr")
            .collect();
        assert_eq!(all_dup.len(), 0);
    }

    // --- NamedRuleGroup expansion tests ---

    #[test]
    fn named_rule_group_single_entry_expands() {
        // "a11y/no-accesskey" is a NamedRuleGroup wrapping no-restricted-attr with disallowAttrs
        let arena = html_arena(r#"<body accesskey="x"></body>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "a11y/no-accesskey": {
                    "specConformance": "non-normative",
                    "rules": {
                        "no-restricted-attr": {
                            "options": {
                                "disallowAttrs": ["accesskey"]
                            }
                        }
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert!(
            !result.violations.is_empty(),
            "Expected violation for disallowed accesskey attr"
        );
        assert_eq!(
            result.violations[0].rule_id, "no-restricted-attr",
            "ruleId should be the base rule name"
        );
        assert_eq!(
            result.violations[0].name.as_deref(),
            Some("a11y/no-accesskey"),
            "name field should carry the alias"
        );
    }

    #[test]
    fn named_rule_group_multi_entry_expands() {
        // Multi-entry group: each inner rule gets alias = outer_key/base_rule_name
        let arena = html_arena(r#"<div class="INVALID" id="a" id="b"></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "custom/multi": {
                    "rules": {
                        "no-duplicate-attr": true,
                        "class-naming": "/^[a-z]+$/"
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let duplication: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-duplicate-attr" && v.name.as_deref() == Some("custom/multi/no-duplicate-attr"))
            .collect();
        let naming: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming" && v.name.as_deref() == Some("custom/multi/class-naming"))
            .collect();
        assert_eq!(duplication.len(), 1, "no-duplicate-attr should fire once");
        assert_eq!(naming.len(), 1, "class-naming should fire once");
    }

    #[test]
    fn named_rule_group_severity_inherited() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "a11y/dup": {
                    "severity": "warning",
                    "rules": {
                        "no-duplicate-attr": true
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert_eq!(result.violations.len(), 1);
        assert_eq!(result.violations[0].severity, Severity::Warning);
        assert_eq!(result.violations[0].rule_id, "no-duplicate-attr");
        assert_eq!(result.violations[0].name.as_deref(), Some("a11y/dup"));
    }

    #[test]
    fn named_rule_group_false_disables() {
        // false value for a NamedRuleGroup key should disable it
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "a11y/dup": false
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert!(result.violations.is_empty());
    }

    #[test]
    fn named_rule_group_inner_false_skipped() {
        // Inner rule set to false should be skipped
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "test/group": {
                    "rules": {
                        "no-duplicate-attr": false,
                        "class-naming": "/^[a-z]+$/"
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // no-duplicate-attr is false → no violation from it
        // class-naming → no class attr on test element → no violation
        let duplication: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id.contains("no-duplicate-attr"))
            .collect();
        assert!(
            duplication.is_empty(),
            "no-duplicate-attr should be disabled within the group"
        );
    }

    #[test]
    fn named_rule_group_coexists_with_plain_rule() {
        // Both a NamedRuleGroup and a plain rule for the same base rule
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "no-duplicate-attr": true,
                "html-standard/dup": {
                    "severity": "warning",
                    "rules": {
                        "no-duplicate-attr": true
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // TS does not deduplicate — base rule and NamedRuleGroup produce separate
        // violations. Name is included in the dedup key, so violations with
        // name=None (base) and name=Some("html-standard/dup") are preserved.
        let all: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-duplicate-attr")
            .collect();
        assert_eq!(
            all.len(),
            2,
            "Base rule and NamedRuleGroup violations should be preserved"
        );
        let names: Vec<_> = all.iter().map(|v| v.name.as_deref()).collect();
        assert!(names.contains(&None), "base rule violation should have no name");
        assert!(
            names.contains(&Some("html-standard/dup")),
            "NamedRuleGroup violation should have alias name"
        );
    }

    #[test]
    fn is_named_rule_group_detection() {
        // Positive cases
        assert!(is_named_rule_group(&serde_json::json!({
            "rules": { "no-duplicate-id": true }
        })));
        assert!(is_named_rule_group(&serde_json::json!({
            "specConformance": "normative",
            "rules": { "no-duplicate-id": true }
        })));
        assert!(is_named_rule_group(&serde_json::json!({
            "severity": "warning",
            "rules": { "no-restricted-attr": { "options": {} } }
        })));

        // Negative cases
        assert!(!is_named_rule_group(&Value::Bool(true)));
        assert!(!is_named_rule_group(&Value::Bool(false)));
        assert!(!is_named_rule_group(&Value::String("error".to_string())));
        // Object with "options" but no "rules" key → regular rule config
        assert!(!is_named_rule_group(&serde_json::json!({
            "severity": "warning",
            "options": { "foo": true }
        })));
        // Object with "rules" as array (not object) → not a NamedRuleGroup
        assert!(!is_named_rule_group(&serde_json::json!({
            "rules": ["a", "b"]
        })));
    }

    #[test]
    fn named_rule_group_empty_rules_no_crash() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "a11y/empty": {
                    "rules": {}
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // Empty rules dict → nothing to expand, no violations
        assert!(result.violations.is_empty());
    }

    #[test]
    fn named_rule_group_all_false_rules_no_violations() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("id", "a"), ("id", "b")]);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "test/all-false": {
                    "rules": {
                        "no-duplicate-attr": false
                    }
                }
            }
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // All inner rules are false → nothing expanded
        assert!(result.violations.is_empty());
    }

    #[test]
    fn plain_rule_id_still_works() {
        use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;

        let arena = make_element_with_attrs("div", &[("class", "a"), ("class", "b")]);
        let spec = html_spec();
        let config = LintConfig {
            rules: [("no-duplicate-attr".to_string(), Value::Bool(true))]
                .into_iter()
                .collect(),
            node_rules: vec![],
            child_node_rules: vec![],
            rule_common_settings: None,
            pretenders: vec![],
            literal_rendering: LiteralRendering::default(),
            document_mode: DocumentMode::default(),
            severity: SeverityOptions::default(),
        };

        let result = lint(&arena, &spec, &config);
        assert_eq!(result.violations.len(), 1);
        assert_eq!(
            result.violations[0].rule_id, "no-duplicate-attr",
            "Plain ruleId without namespace must be preserved"
        );
    }

    // --- Named nodeRule independent execution tests ---

    #[test]
    fn named_node_rule_produces_alias_rule_id() {
        // A named nodeRule should run independently and tag violations with its alias
        let arena = html_arena(r#"<div class="INVALID"></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [
                {
                    "name": "custom/div-naming",
                    "selector": "div",
                    "rules": { "class-naming": "/^[a-z]+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert_eq!(
            result.violations.len(),
            1,
            "Expected 1 violation, got: {:?}",
            result.violations
        );
        assert_eq!(
            result.violations[0].rule_id, "class-naming",
            "ruleId should be the base rule name"
        );
        assert_eq!(
            result.violations[0].name.as_deref(),
            Some("custom/div-naming"),
            "name field should carry the alias"
        );
    }

    #[test]
    fn named_node_rule_coexists_with_global_rule() {
        // Named nodeRule runs independently alongside the global rule
        let arena = html_arena(r#"<div class="INVALID" id="a" id="b"></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "no-duplicate-attr": true
            },
            "nodeRules": [
                {
                    "name": "custom/div-naming",
                    "selector": "div",
                    "rules": { "class-naming": "/^[a-z]+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let dup: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "no-duplicate-attr")
            .collect();
        let naming: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.rule_id == "class-naming" && v.name.as_deref() == Some("custom/div-naming"))
            .collect();
        assert_eq!(dup.len(), 1, "Global rule should produce 1 violation");
        assert_eq!(naming.len(), 1, "Named nodeRule should produce 1 violation");
    }

    #[test]
    fn named_node_rule_with_where_not_selector() {
        // Test `:where(:not(dialog, dialog *))` selector from a11y preset
        let arena = html_arena(r#"<input type="text" autofocus>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "nodeRules": [
                {
                    "name": "a11y/no-autofocus-outside-dialog",
                    "selector": ":where(:not(dialog, dialog *))",
                    "rules": {
                        "no-restricted-attr": {
                            "options": {
                                "disallowAttrs": ["autofocus"]
                            }
                        }
                    }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        let named: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.name.as_deref() == Some("a11y/no-autofocus-outside-dialog"))
            .collect();
        assert!(
            !named.is_empty(),
            "Expected violations with name 'a11y/no-autofocus-outside-dialog', got: {:?}",
            result
                .violations
                .iter()
                .map(|v| (&v.rule_id, &v.name))
                .collect::<Vec<_>>()
        );
        assert_eq!(
            named[0].rule_id, "no-restricted-attr",
            "ruleId should be base rule name"
        );
    }

    #[test]
    fn named_child_node_rule_produces_alias_rule_id() {
        // A named childNodeRule should run independently
        let arena = html_arena(r#"<main><div class="INVALID"></div></main>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {},
            "childNodeRules": [
                {
                    "name": "custom/main-children-naming",
                    "selector": "main",
                    "rules": { "class-naming": "/^[a-z]+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        assert_eq!(
            result.violations.len(),
            1,
            "Expected 1 violation, got: {:?}",
            result.violations
        );
        assert_eq!(
            result.violations[0].rule_id, "class-naming",
            "ruleId should be the base rule name"
        );
        assert_eq!(
            result.violations[0].name.as_deref(),
            Some("custom/main-children-naming"),
            "name field should carry the alias"
        );
    }

    #[test]
    fn get_parse_error_returns_violation_for_unknown_parse_error() {
        // Build an arena with a document that has unknown_parse_error set
        use markuplint_dom::arena::DomArenaBuilder;
        use markuplint_dom::node::{DocumentData, DomNode};

        let mut builder = DomArenaBuilder::new();
        builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: Some("The b is invalid element (2:5): Broke mapping nodes.".to_string()),
            children: vec![],
        }));
        let arena = builder.finish();

        let violation = get_parse_error(&arena);
        assert!(violation.is_some(), "Expected a parse-error violation");
        let v = violation.unwrap();
        assert_eq!(v.rule_id, "parse-error");
        assert_eq!(v.severity, Severity::Error);
        assert_eq!(v.line, 2);
        assert_eq!(v.col, 5);
        assert!(v.message.contains("Broke mapping nodes"));

        let config: LintConfig = serde_json::from_str("{}").unwrap();
        let result = lint(&arena, &html_spec(), &config);
        assert!(
            serde_json::to_string(&result)
                .unwrap()
                .contains("\"is_unparsable\":true")
        );
        let built = lint(&html_arena("<p>"), &html_spec(), &config);
        assert!(!serde_json::to_string(&built).unwrap().contains("unparsable"));
    }

    #[test]
    fn all_namespaced_with_unnamed_node_rules_produces_base_violations() {
        // When all config entries are NamedRuleGroups (contain '/') and the rule
        // also appears in unnamed nodeRules, the base pass should run with a
        // disabled global config but enable via nodeRule overrides.
        let arena = html_arena(r#"<div class="INVALID"><main class="ALSO_INVALID"></main></div>"#);
        let spec = html_spec();
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "rules": {
                "custom/my-naming": {
                    "rules": { "class-naming": "/^[a-z][a-z0-9-]*$/" }
                }
            },
            "nodeRules": [
                {
                    "selector": "main",
                    "rules": { "class-naming": "/^[A-Z]+$/" }
                }
            ]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);
        // The NamedRuleGroup "custom/my-naming" triggers class-naming globally
        // for both <div> and <main>, producing violations with name="custom/my-naming".
        // The unnamed nodeRule for <main> also triggers a base pass (all_namespaced path),
        // where global is disabled but <main> gets enabled via the nodeRule override.
        // <main class="ALSO_INVALID"> doesn't match /^[A-Z]+$/ → violation from base pass.
        let named_violations: Vec<_> = result
            .violations
            .iter()
            .filter(|v| v.name.as_deref() == Some("custom/my-naming"))
            .collect();
        assert!(
            !named_violations.is_empty(),
            "Expected violations from the NamedRuleGroup pass, got: {:?}",
            result.violations
        );

        let base_violations: Vec<_> = result.violations.iter().filter(|v| v.name.is_none()).collect();
        assert!(
            !base_violations.is_empty(),
            "Expected base violations from the all_namespaced+nodeRule path, got: {:?}",
            result.violations
        );
    }
}

#[cfg(test)]
mod engine_tests {
    use super::*;

    /// Reports once per element, with the severity and `ariaVersion` the engine handed it.
    struct ProbeRule;

    impl Rule for ProbeRule {
        fn id(&self) -> &'static str {
            "test-probe"
        }

        fn default_severity(&self) -> Severity {
            Severity::Warning
        }

        fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
            arena
                .elements()
                .filter(|(node_id, _)| !config.get(*node_id).disabled)
                .map(|(node_id, el)| Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: config.get(node_id).severity,
                    message: format!("{:?}", config.common_settings().aria_version),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: None,
                    fix: None,
                })
                .collect()
        }
    }

    /// Removes every `<b>` through a fix built, as a rule builds it, in byte offsets.
    struct FixProbeRule;

    impl Rule for FixProbeRule {
        fn id(&self) -> &'static str {
            "test-fix-probe"
        }

        fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, _config: &RuleConfigSet) -> Vec<Violation> {
            arena
                .elements()
                .filter(|(_, el)| el.base.node_name == "b")
                .map(|(_, el)| Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: Severity::Error,
                    message: String::new(),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: None,
                    fix: Some(crate::fix::Fix::remove(
                        el.base.offset,
                        el.base.offset + el.base.raw.len(),
                    )),
                })
                .collect()
        }
    }

    fn run_with(rule: Box<dyn Rule>, html: &str, config: serde_json::Value) -> Vec<Violation> {
        let as_doc = markuplint_html_parser::should_parse_as_document(html);
        let parser_arena = if as_doc {
            markuplint_html_parser::parse_document(html)
        } else {
            markuplint_html_parser::parse_fragment(html)
        };
        let arena = markuplint_dom::html_builder::build_from_html_arena(html, &parser_arena, !as_doc);
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let config: LintConfig = serde_json::from_value(config).unwrap();
        lint_with_rules(&arena, &spec, &config, &[rule]).violations
    }

    #[test]
    fn v6_lint_fix_001_ascii_source_keeps_the_byte_offsets() {
        let violations = run_with(
            Box::new(FixProbeRule),
            "<p>ab<b></b></p>",
            serde_json::json!({ "rules": { "test-fix-probe": true } }),
        );
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].fix.as_ref().unwrap().edits[0].range, [5, 8]);
    }

    #[test]
    fn v6_lint_fix_002_multibyte_source_returns_utf16_offsets() {
        // "日本" is 6 bytes and 2 UTF-16 units: `<b>` is bytes 9..12, units 5..8.
        let violations = run_with(
            Box::new(FixProbeRule),
            "<p>日本<b></b></p>",
            serde_json::json!({ "rules": { "test-fix-probe": true } }),
        );
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].fix.as_ref().unwrap().edits[0].range, [5, 8]);
    }

    fn run(html: &str, config: serde_json::Value) -> Vec<Violation> {
        let as_doc = markuplint_html_parser::should_parse_as_document(html);
        let parser_arena = if as_doc {
            markuplint_html_parser::parse_document(html)
        } else {
            markuplint_html_parser::parse_fragment(html)
        };
        let arena = markuplint_dom::html_builder::build_from_html_arena(html, &parser_arena, !as_doc);
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let config: LintConfig = serde_json::from_value(config).unwrap();
        lint_with_rules(&arena, &spec, &config, &[Box::new(ProbeRule)]).violations
    }

    #[test]
    fn rule_default_severity_applies_to_a_bare_true() {
        let violations = run("<div></div>", serde_json::json!({ "rules": { "test-probe": true } }));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].severity, Severity::Warning);
    }

    #[test]
    fn rule_default_severity_applies_to_an_object_without_severity() {
        let violations = run(
            "<div></div>",
            serde_json::json!({ "rules": { "test-probe": { "value": true } } }),
        );
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].severity, Severity::Warning);
    }

    #[test]
    fn explicit_severity_overrides_the_rule_default() {
        let as_string = run("<div></div>", serde_json::json!({ "rules": { "test-probe": "error" } }));
        assert_eq!(as_string[0].severity, Severity::Error);

        let as_object = run(
            "<div></div>",
            serde_json::json!({ "rules": { "test-probe": { "severity": "info" } } }),
        );
        assert_eq!(as_object[0].severity, Severity::Info);
    }

    #[test]
    fn rule_default_severity_applies_to_a_node_rule() {
        let violations = run(
            "<div></div>",
            serde_json::json!({
                "nodeRules": [{ "selector": "div", "rules": { "test-probe": true } }]
            }),
        );
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].severity, Severity::Warning);
    }

    /// A rule of a named entry runs for the entry alone, and the entry's `false` beside others is for the rule itself.
    #[test]
    fn a_named_node_rule_does_not_run_the_rule_itself() {
        let named = |value: serde_json::Value| {
            serde_json::json!({
                "rules": { "no-restricted-attr": { "options": { "disallowAttrs": ["a"] } } },
                "nodeRules": [{ "name": "x/foo", "selector": "p", "rules": { "no-restricted-attr": value } }]
            })
        };
        let names = |value: serde_json::Value| -> Vec<Option<String>> {
            crate::test_util::lint_html("<p a b></p>", named(value))
                .into_iter()
                .map(|v| v.name)
                .collect()
        };
        assert_eq!(
            names(serde_json::json!({ "options": { "disallowAttrs": ["b"] } })),
            [None, Some("x/foo".to_owned())]
        );
        // An entry that only turns rules off is an error of the configuration in TS, and does nothing
        assert_eq!(names(serde_json::json!(false)), [None]);

        let turned_off = crate::test_util::lint_html(
            "<p a>&<</p><b a></b>",
            serde_json::json!({
                "rules": { "no-restricted-attr": { "options": { "disallowAttrs": ["a"] } } },
                "nodeRules": [{
                    "name": "x/foo",
                    "selector": "p",
                    "rules": { "no-restricted-attr": false, "require-attr": "title" }
                }]
            }),
        );
        let found: Vec<_> = turned_off
            .iter()
            .map(|v| (v.rule_id.as_str(), v.name.as_deref()))
            .collect();
        assert_eq!(found, [("no-restricted-attr", None), ("require-attr", Some("x/foo"))]);
    }

    /// TS `#runRulesOnce`: by the alias, by the namespace, or by the rule that a group of `rules` runs.
    #[test]
    fn a_named_rule_is_turned_off_in_rules() {
        let html = "<p a></p>";
        let entry = serde_json::json!({ "no-restricted-attr": { "options": { "disallowAttrs": ["a"] } } });
        let count = |rules: serde_json::Value| {
            crate::test_util::lint_html(
                html,
                serde_json::json!({ "rules": rules, "nodeRules": [{ "name": "x/foo", "selector": "p", "rules": entry }] }),
            )
            .len()
        };
        assert_eq!(count(serde_json::json!({})), 1);
        assert_eq!(count(serde_json::json!({ "x/foo": false })), 0);
        assert_eq!(count(serde_json::json!({ "x/*": false })), 0);
        assert_eq!(count(serde_json::json!({ "y/*": false })), 1);
        assert_eq!(count(serde_json::json!({ "no-restricted-attr": false })), 1);

        let group = |rule: serde_json::Value| {
            crate::test_util::lint_html(
                html,
                serde_json::json!({ "rules": { "x/foo": { "rules": entry }, "no-restricted-attr": rule } }),
            )
            .len()
        };
        assert_eq!(group(serde_json::json!(false)), 0);
    }

    #[test]
    fn rule_common_settings_reach_the_rules() {
        for key in ["ruleCommonSettings", "rule_common_settings"] {
            let violations = run(
                "<div></div>",
                serde_json::json!({
                    "rules": { "test-probe": true },
                    key: { "ariaVersion": "1.2" }
                }),
            );
            assert_eq!(violations.len(), 1, "{key}");
            assert_eq!(violations[0].message, "Some(\"1.2\")", "{key}");
        }
    }

    #[test]
    fn rule_common_settings_reach_node_rules() {
        let violations = run(
            "<div></div>",
            serde_json::json!({
                "nodeRules": [{ "selector": "div", "rules": { "test-probe": true } }],
                "ruleCommonSettings": { "ariaVersion": "1.1" }
            }),
        );
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "Some(\"1.1\")");
    }

    #[test]
    fn rule_common_settings_default_to_nothing() {
        let violations = run("<div></div>", serde_json::json!({ "rules": { "test-probe": true } }));
        assert_eq!(violations[0].message, "None");
    }
}
