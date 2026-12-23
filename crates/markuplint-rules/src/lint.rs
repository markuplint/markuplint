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

use crate::diagnostic::{self, ConfigFailure, Diagnostic};
use crate::parse_error_channel::{self, PARSE_ERROR_RULE_ID, SeverityOptions};
use crate::pretending;
use crate::rule::{Rule, RuleCommonSettings, RuleConfigSet};
use crate::rule_mapper::{NodeRuleEntry, NodeRuleMapping, Undecided};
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
use crate::ruleset::Ruleset;
use crate::violation::{Severity, Violation};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LintConfig {
    /// What each rule is set to: `{ "rule-id": value | { severity, value, options } }` (see [`crate::rule_value`]).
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
    /// Selectors of the spec and options of the rules that the engine could not read. See
    /// [`crate::diagnostic`]. Those of the spec are among the `violations` as well. Omitted from the serialized
    /// form when empty.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub diagnostics: Vec<Diagnostic>,
    /// Whether the document could not be built, so that no rule ran: the one violation says why. It is the `parse-error`
    /// of a document that does not parse (one of [`crate::parse_error_channel`] is an error in a document that was
    /// built), or the `config-error` of a selector or a regular expression literal of the configuration that cannot be
    /// read, which is its `raw` ([`crate::diagnostic::ConfigFailure`]).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub is_unparsable: bool,
}

impl LintResult {
    /// The first option of a rule that the engine could not use ([`Diagnostic::fatal`]), as the message of the error
    /// of TS (an `InvalidSelectorError` for a selector). TS fails the whole file on it, so the caller does too.
    #[must_use]
    pub fn fatal_error(&self) -> Option<String> {
        self.diagnostics.iter().find(|d| d.fatal).map(|d| match &d.message {
            Some(message) => message.clone(),
            None if d.reason_names_selector() => format!("InvalidSelectorError: {}", d.reason),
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
    // TS: if (this.#document instanceof ParserError) { return parse-error only }
    // When the document has a parse error (e.g., unclosed formatting elements
    // causing "Broke mapping nodes" in TS), return only a parse-error violation
    // and skip all rules, matching TS behavior.
    if let Some(parse_error) = get_parse_error(arena) {
        return unparsable(parse_error);
    }
    let (reported, diagnostics) = diagnostic::collect(|| run_rules(arena, spec, config, rules));
    let Reported {
        parse_errors,
        config_errors,
        of_rules,
    } = match reported {
        Ok(reported) => reported,
        Err(ConfigFailure { written, message }) => {
            return unparsable(Violation {
                severity: Severity::Error,
                raw: written,
                ..config_error(message)
            });
        }
    };
    let spec_errors = unreadable_spec_selectors(&diagnostics);
    // The order of TS `MLCore#verify`
    let violations = parse_errors
        .into_iter()
        .chain(config_errors)
        .chain(spec_errors)
        .chain(of_rules)
        .collect();
    LintResult {
        violations,
        diagnostics,
        is_unparsable: false,
    }
}

/// The result of a document that could not be built.
fn unparsable(reason: Violation) -> LintResult {
    LintResult {
        violations: vec![reason],
        diagnostics: Vec::new(),
        is_unparsable: true,
    }
}

/// TS `createConfigErrorViolations`.
fn config_error(message: String) -> Violation {
    Violation {
        spec_conformance: None,
        rule_id: "config-error".to_string(),
        name: None,
        severity: Severity::Warning,
        message,
        line: 1,
        col: 1,
        raw: String::new(),
        reason: None,
        fix: None,
    }
}

/// One warning for each selector of the spec that could not be read, whichever rules came to it.
fn unreadable_spec_selectors(diagnostics: &[Diagnostic]) -> Vec<Violation> {
    let mut seen = std::collections::HashSet::new();
    diagnostics
        .iter()
        .filter(|diagnostic| !diagnostic.fatal && seen.insert((&diagnostic.origin, &diagnostic.selector)))
        .map(|diagnostic| {
            let Diagnostic {
                origin,
                selector,
                reason,
                message,
                ..
            } = diagnostic;
            config_error(if message.is_some() || diagnostic.reason_names_selector() {
                format!("{reason} in the {origin}")
            } else {
                format!("Invalid selector: \"{selector}\" ({reason}) in the {origin}")
            })
        })
        .collect()
}

/// The document the rules run on, and the one [`crate::inspect`] describes: the arena with the
/// pretenders applied.
///
/// TS applies pretenders while building the document, before rule mapping, so that `nodeRules`
/// selectors see the pretender identity. The caller's arena is left as built; only a document
/// with pretenders pays for the copy.
///
/// # Errors
///
/// As [`pretending::apply_pretenders`].
pub(crate) fn pretended_document<'a>(
    arena: &'a DomArena,
    spec: &MLMLSpec,
    config: &LintConfig,
) -> Result<std::borrow::Cow<'a, DomArena>, ConfigFailure> {
    if pretending::may_pretend(arena, &config.pretenders) {
        let mut copy = arena.clone();
        pretending::apply_pretenders(&mut copy, &config.pretenders, &config.literal_rendering, spec)?;
        Ok(std::borrow::Cow::Owned(copy))
    } else {
        Ok(std::borrow::Cow::Borrowed(arena))
    }
}

/// What a document that was built has to report.
struct Reported {
    parse_errors: Vec<Violation>,
    /// The errors of mapping the node rules: one for each element that an entry matches, ahead of what the rules report.
    config_errors: Vec<Violation>,
    of_rules: Vec<Violation>,
}

/// TS `MLCore#runAllRules`, on the document built from `arena`.
///
/// The rules run once with a selector of `nodeRules` or `childNodeRules` that the markup does not decide as not met. When
/// there is one they run again with it as met, and a violation is kept only when both runs report it: the markup does not
/// tell which configuration the element has.
fn run_rules(
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &LintConfig,
    rules: &[Box<dyn Rule>],
) -> Result<Reported, ConfigFailure> {
    let arena = &*pretended_document(arena, spec, config)?;
    let ruleset = Ruleset::new(&config.rules, &config.node_rules, &config.child_node_rules, rules);
    let mapping = NodeRuleMapping::read(&ruleset, arena, spec)?;

    let run = |undecided| run_rules_once(arena, spec, config, &ruleset, &mapping, undecided);
    let mut of_rules = run(Undecided::Unmet);
    if mapping.has_undecided() {
        keep_common(&mut of_rules, &run(Undecided::Met));
    }
    convert_fixes_to_utf16(arena, &mut of_rules);

    let is_mentioned = |rule: &dyn Rule| {
        ruleset
            .runs
            .iter()
            .any(|run| run.rule.id() == rule.id() && ruleset.mentions(run))
    };
    Ok(Reported {
        parse_errors: parse_error_channel::violations(arena, &config.severity, rules, is_mentioned),
        config_errors: mapping
            .namespace_wildcard_messages()
            .into_iter()
            .map(config_error)
            .collect(),
        of_rules,
    })
}

/// Keeps the violations that `others` has as well. A fix that is not the same in both is dropped.
fn keep_common(violations: &mut Vec<Violation>, others: &[Violation]) {
    fn key(v: &Violation) -> (&str, Option<&str>, Severity, u32, u32, &str, &str) {
        (
            &v.rule_id,
            v.name.as_deref(),
            v.severity,
            v.line,
            v.col,
            &v.message,
            &v.raw,
        )
    }
    let fixes: std::collections::HashMap<_, _> = others.iter().map(|v| (key(v), &v.fix)).collect();
    violations.retain_mut(|v| {
        let Some(&fix) = fixes.get(&key(v)) else {
            return false;
        };
        if v.fix != *fix {
            v.fix = None;
        }
        true
    });
}

/// TS `MLCore#runRulesOnce`.
fn run_rules_once(
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &LintConfig,
    ruleset: &Ruleset<'_>,
    mapping: &NodeRuleMapping<'_>,
    undecided: Undecided,
) -> Vec<Violation> {
    let common_settings = config.rule_common_settings.clone().unwrap_or_default();
    ruleset
        .runs
        .iter()
        .filter(|run| !ruleset.is_idle(run))
        .flat_map(|run| {
            let config_set = mapping
                .configs_of(run, undecided)
                .with_common_settings(common_settings.clone());
            let mut violations = verify_rule(run.rule, run.rule.id(), arena, spec, &config_set);
            if let Some(wrapped) = &run.wrapped {
                for violation in &mut violations {
                    violation.rule_id = wrapped.base.to_string();
                    violation.name = Some(run.name.to_string());
                    violation.spec_conformance = wrapped.spec_conformance.map(str::to_owned);
                }
            }
            violations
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

/// TS `MLRuleContext#report`: a rule that reports the same thing of the same place again in one run says it once. What a
/// pretender gives is all at the element, so two of its attributes may be reported alike, and an element whose start tag is
/// omitted (it has no `raw`) is where the next one begins. Another rule, and the same rule run by a named group or entry,
/// reports for itself.
fn drop_repeated_reports(violations: &mut Vec<Violation>) {
    let mut seen: std::collections::HashMap<_, Vec<String>> = std::collections::HashMap::new();
    violations.retain(|v| {
        let raws = seen.entry((v.line, v.col, v.message.clone())).or_default();
        let is_repeated = raws
            .iter()
            .any(|raw| *raw == v.raw || raw.is_empty() || v.raw.is_empty());
        if !is_repeated {
            raws.push(v.raw.clone());
        }
        !is_repeated
    });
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
    drop_repeated_reports(&mut violations);
    for violation in &mut violations {
        if let Some(reason) = violation.reason.take_if(|reason| reason.is_message()) {
            violation.message = reason.into();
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

// One registration per rule, so the length follows the number of rules. They are in the order of their names, which
// is that of TS (`@markuplint/rules`): the violations come out in this order.
#[allow(clippy::too_many_lines)]
fn get_all_rules() -> Vec<Box<dyn Rule>> {
    vec![
        Box::new(AriaPropRequiresRole),
        Box::new(AttrOrder),
        Box::new(AttrValueQuotes),
        Box::new(CaseSensitiveAttrName),
        Box::new(CaseSensitiveTagName),
        Box::new(ClassNaming),
        Box::new(ConsistentTableRowLength),
        Box::new(ElementSupportsAriaProp),
        Box::new(FormAttrReferencesForm),
        Box::new(HeadElementOrder),
        Box::new(HeadingLevelsMatchAria),
        Box::new(InputListReferencesDatalist),
        Box::new(ItempropRequiresItemscope),
        Box::new(LabelForReferencesLabelable),
        Box::new(LabelHasControl),
        Box::new(LabelNoMultipleControls),
        Box::new(LinkTypes),
        Box::new(MapIdNameMatch),
        Box::new(MetaCharsetPosition),
        Box::new(MeterValueBounds),
        Box::new(NoAbstractRole),
        Box::new(NoAlwaysMatchingSource),
        Box::new(NoAmbiguousNavigableTargetNames),
        Box::new(NoAriaHiddenOnHiddenUntilFound),
        Box::new(NoAriaOnPresentationalChildren),
        Box::new(NoAriaOnUnsupportedElement),
        Box::new(NoAriaOwnsOnPresentationalChildren),
        Box::new(NoBooleanAttrValue),
        Box::new(NoBrokenFragmentLink),
        Box::new(NoCircularAriaOwns),
        Box::new(NoConsecutiveBr),
        Box::new(NoContentAfterBody),
        Box::new(NoContradictoryAriaProp),
        Box::new(NoDefaultAriaValue),
        Box::new(NoDefaultValue),
        Box::new(NoDeprecatedAriaProp),
        Box::new(NoDeprecatedAttr),
        Box::new(NoDeprecatedElement),
        Box::new(NoDeprecatedRole),
        Box::new(NoDisallowedAncestor),
        Box::new(NoDisallowedAttr),
        Box::new(NoDuplicateAriaOwns),
        Box::new(NoDuplicateAttr),
        Box::new(NoDuplicateAutofocus),
        Box::new(NoDuplicateDt),
        Box::new(NoDuplicateH1),
        Box::new(NoDuplicateId),
        Box::new(NoDuplicateSiblingAttr),
        Box::new(NoDuplicateVisibleMain),
        Box::new(NoEmptyPalpableContent),
        Box::new(NoEmptyTableTrack),
        Box::new(NoEventHandlerAttr),
        Box::new(NoExperimentalFeatures),
        Box::new(NoExtraSelectedOptions),
        Box::new(NoFocusableInAriaHidden),
        Box::new(NoHardcodedId),
        Box::new(NoIneffectiveAttr),
        Box::new(NoInputFileValue),
        Box::new(NoInvalidAriaPropValue),
        Box::new(NoInvalidAttrValue),
        Box::new(NoMalformedCharacterReference),
        Box::new(NoMismatchedAspectRatio),
        Box::new(NoMixedSrcsetDescriptors),
        Box::new(NoNestedTopLevelLandmark),
        Box::new(NoNonstandardFeatures),
        Box::new(NoObsoleteAttr),
        Box::new(NoObsoleteDoctype),
        Box::new(NoObsoleteElement),
        Box::new(NoOrphanedEndTag),
        Box::new(NoProhibitedNaming),
        Box::new(NoPseudoList),
        Box::new(NoRedundantAccessibleName),
        Box::new(NoRedundantAriaProp),
        Box::new(NoRedundantRole),
        Box::new(NoReferToNonExistentId),
        Box::new(NoRestrictedAttr),
        Box::new(NoRestrictedElement),
        Box::new(NoSkippedHeadingLevel),
        Box::new(NoStrayHeadOrBodyTag),
        Box::new(NoTableCellOverlap),
        Box::new(NoTableSpanOverflow),
        Box::new(NoUnclosedElementAtEof),
        Box::new(NoUnescapedChar),
        Box::new(NoUnknownAttr),
        Box::new(NoUnknownRole),
        Box::new(NoUnpairedSrcsetSizes),
        Box::new(NoUnsupportedBrowserFeatures),
        Box::new(PermittedContents),
        Box::new(PermittedRoles),
        Box::new(PlaceholderLabelOption),
        Box::new(ProgressValueBounds),
        Box::new(RequireAccessibleName),
        Box::new(RequireAdjacentPopover),
        Box::new(RequireAncestor),
        Box::new(RequireAriaProp),
        Box::new(RequireAttr),
        Box::new(RequireDatetime),
        Box::new(RequireDialogAutofocus),
        Box::new(RequireDoctype),
        Box::new(RequireElement),
        Box::new(RequireEndTag),
        Box::new(RequireH1),
        Box::new(RequireLandmarkLabel),
        Box::new(RequireOwnedElements),
        Box::new(RequireParentRole),
        Box::new(RoleSupportsAriaProp),
        Box::new(SizesAutoRequiresLazyLoading),
        Box::new(TabRequiresTabpanel),
        Box::new(UsemapReferencesMap),
        Box::new(ValidImportmap),
        Box::new(ValidSpeculationRules),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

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
    /// attributed to the rule that was running, once however many elements are tried, and as one
    /// `config-error` warning ahead of the violations of the rules, which go on.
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

        let rule_ids: Vec<&str> = result.violations.iter().map(|v| v.rule_id.as_str()).collect();
        assert_eq!(
            rule_ids,
            ["config-error", "no-empty-palpable-content", "no-empty-palpable-content"]
        );
        assert_eq!(result.violations[0].severity, Severity::Warning);
        assert_eq!(
            result.violations[0].message,
            "Invalid selector: \"x-foo:not-a-supported-pseudo\" \
             (Unsupported pseudo :not-a-supported-pseudo selector.) in the spec content model #palpable"
        );
        assert!(!result.is_unparsable);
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

    /// A `nodeRules` selector the parser rejects fails the document, as TS fails to build it: it is
    /// read before any rule runs.
    #[test]
    fn v6_lint_diagnostics_002_fails_the_document_on_a_rejected_node_rules_selector() {
        let spec = load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap();
        let arena = crate::test_util::html_arena("<div></div>");
        let config: LintConfig = serde_json::from_value(serde_json::json!({
            "nodeRules": [{ "selector": "div:not-a-supported-pseudo", "rules": { "no-empty-palpable-content": true } }]
        }))
        .unwrap();

        let result = lint(&arena, &spec, &config);

        assert!(result.is_unparsable);
        assert_eq!(result.violations.len(), 1);
        assert_eq!(result.violations[0].rule_id, "config-error");
        assert_eq!(result.violations[0].severity, Severity::Error);
        assert_eq!(result.violations[0].raw, "div:not-a-supported-pseudo");
        assert_eq!(
            result.violations[0].message,
            "Unsupported pseudo :not-a-supported-pseudo selector."
        );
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
    fn v6_lint_severity_name_001_lint_pipeline_name_of_a_severity_is_a_value() {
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
        assert_eq!(result.violations[0].severity, Severity::Error);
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
    fn v6_lint_severity_name_002_node_rules_name_of_a_severity_is_a_value() {
        // no-duplicate-attr is "error" by default, and "warning" is what its value is for <main>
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
        for violation in &result.violations {
            assert_eq!(violation.severity, Severity::Error);
            assert_eq!(violation.raw, "id");
        }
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
        // The base rule and the named group each report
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
        assert_eq!(as_string[0].severity, Severity::Warning);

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

    fn violation(col: u32, message: &str, raw: &str, fix: Option<&str>) -> Violation {
        Violation {
            spec_conformance: None,
            rule_id: "a".to_owned(),
            name: None,
            severity: Severity::Error,
            message: message.to_owned(),
            line: 1,
            col,
            raw: raw.to_owned(),
            reason: None,
            fix: fix.map(|text| crate::fix::Fix::replace_range(0, 1, text.to_owned())),
        }
    }

    #[test]
    fn v6_lint_repeated_reports_001() {
        let mut violations = vec![
            violation(1, "m", "<a>", None),
            violation(1, "m", "<a>", None),
            // Another place, another message, another text
            violation(2, "m", "<a>", None),
            violation(1, "n", "<a>", None),
            violation(1, "m", "a", None),
            // An element whose start tag is omitted is where the next one begins
            violation(1, "m", "", None),
            violation(5, "m", "", None),
            violation(5, "m", "<b>", None),
        ];
        drop_repeated_reports(&mut violations);
        let left: Vec<_> = violations
            .iter()
            .map(|v| (v.col, v.message.as_str(), v.raw.as_str()))
            .collect();
        assert_eq!(
            left,
            [
                (1, "m", "<a>"),
                (2, "m", "<a>"),
                (1, "n", "<a>"),
                (1, "m", "a"),
                (5, "m", "")
            ]
        );
    }

    /// What the two runs of a `nodeRules` entry that the markup does not decide have in common.
    #[test]
    fn v6_lint_keep_common_001() {
        let mut violations = vec![
            violation(1, "m", "<a>", Some("x")),
            violation(2, "m", "<a>", Some("x")),
            violation(3, "m", "<a>", None),
        ];
        let others = [
            violation(1, "m", "<a>", Some("x")),
            violation(2, "m", "<a>", Some("y")),
            violation(3, "n", "<a>", None),
        ];
        keep_common(&mut violations, &others);
        assert_eq!(
            violations.iter().map(|v| (v.col, v.fix.is_some())).collect::<Vec<_>>(),
            [(1, true), (2, false)]
        );
    }

    #[test]
    fn rule_common_settings_default_to_nothing() {
        let violations = run("<div></div>", serde_json::json!({ "rules": { "test-probe": true } }));
        assert_eq!(violations[0].message, "None");
    }
}
