//! `no-redundant-accessible-name` rule: detects elements with multiple accessible name sources
//! where a higher-priority source overrides a lower-priority one.

use markuplint_core::i18n::{Primitive as Kw, Translator};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::aria::accname::resolver::rendered_child_nodes;
use crate::aria::accname::{AccnameSource, get_host_language_label_source, get_referenced_text_alternative};
use crate::aria::computed_role::get_computed_role;
use crate::aria::is_exposed::is_exposed;
use crate::aria::value::has_text;
use crate::conditional_block::{expand_conditional_blocks, may_be_absent_with};
use crate::helpers::{accname_may_be_mutable, get_owned_label, referenced_text_may_be_unknown};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{element_by_id_of, root_of};
use crate::violation::Violation;

pub struct NoRedundantAccessibleName;

impl Rule for NoRedundantAccessibleName {
    fn id(&self) -> &'static str {
        "no-redundant-accessible-name"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let version = ARIAVersion::V1_2;
        let tr = config.translator();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }

            // Mutable elements (template expressions etc.): the name is not known statically.
            if accname_may_be_mutable(arena, spec, node_id) {
                continue;
            }

            if !is_exposed(spec, arena, node_id, version) {
                continue;
            }

            let computed = get_computed_role(spec, arena, node_id, version, false);

            // A role whose name is prohibited cannot have a redundant name.
            if let Some(role) = &computed.role {
                let aria_spec = &spec.def.aria.v1_2;
                let role_spec = aria_spec
                    .roles
                    .iter()
                    .chain(aria_spec.graphics_roles.iter())
                    .chain(aria_spec.dpub_roles.iter())
                    .find(|r| r.name == role.name);
                if role_spec.is_some_and(|rs| rs.accessible_name_prohibited == Some(true)) {
                    continue;
                }
            }

            let check_title = rule_config
                .options
                .get("checkTitleFallback")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let check_placeholder = rule_config
                .options
                .get("checkPlaceholderFallback")
                .and_then(Value::as_bool)
                .unwrap_or(false);

            let tag = el.base.node_name.as_str();
            let sources = collect_naming_sources(arena, spec, node_id, tag, &computed, check_title, check_placeholder);

            if sources.len() >= 2 {
                let winner = &sources[0];
                for loser in &sources[1..] {
                    violations.push(Violation {
                        spec_conformance: None,
                        rule_id: self.id().to_string(),
                        name: None,
                        severity: rule_config.severity,
                        message: tr.finish(&tr.t(
                            "The accessible name from \"{0*}\" overrides \"{1*}\"",
                            &[Kw::S(&show_label(tr, winner)), Kw::S(&show_label(tr, loser))],
                        )),
                        line: el.base.line,
                        col: el.base.col,
                        raw: el.base.raw.clone(),
                        reason: rule_config.reason.clone(),
                        fix: None,
                    });
                }
            }
        }

        violations
    }
}

/// Labels are names (shown as written, `{n*}`) except `content`, which is a word and is translated.
fn show_label(tr: Translator<'_>, label: &str) -> String {
    if label == "content" {
        tr.t("content", &[])
    } else {
        label.to_owned()
    }
}

fn collect_naming_sources(
    arena: &DomArena,
    spec: &MLMLSpec,
    node_id: NodeId,
    tag: &str,
    computed: &crate::aria::computed_role::ComputedRole,
    check_title: bool,
    check_placeholder: bool,
) -> Vec<&'static str> {
    // TS `ARIA_RECOMMENDED_VERSION`, which the rule reads the references and the host language label in
    let version = ARIAVersion::V1_2;
    let mut sources = Vec::new();
    let Some(el) = arena.get(node_id).and_then(|n| n.as_element()) else {
        return sources;
    };

    // 1. aria-labelledby
    if let Some(attr) = helpers::get_attr_node_from_el(el, "aria-labelledby") {
        // An ID reference list is split on ASCII white space; U+00A0 is a character of an id
        let ids: Vec<&str> = helpers::attr_value(attr).split_ascii_whitespace().collect();
        if !ids.is_empty() {
            // The ids are resolved in the tree of the element. An IDREF resolves to the first element
            // with that id, so with duplicate ids a reference only counts as self-referencing when
            // this element is that first match.
            let root = root_of(arena, spec, node_id);
            let targets: Vec<Option<NodeId>> = ids.iter().map(|id| element_by_id_of(arena, spec, root, id)).collect();
            let is_self_referencing = targets.contains(&Some(node_id));
            // Step 2B goes on to the next step when the text of the references is empty, so a reference that gives
            // no text is not a source; what a pretender declares, or any other element whose text is not known,
            // is not counted either
            let gives_text = targets
                .iter()
                .flatten()
                .any(|&target| labelledby_target_gives_known_text(arena, spec, target, version));
            if gives_text && !is_self_referencing {
                sources.push("aria-labelledby");
            }
        }
    }

    // 2. aria-label
    if let Some(val) = helpers::get_attr_value_from_el(el, "aria-label")
        && has_text(Some(val))
    {
        sources.push("aria-label");
    }

    // 3. label (explicit or implicit) — only for labelable elements
    if is_labelable(tag, el) && get_owned_label(arena, spec, node_id).is_some() {
        sources.push("label");
    }

    // 4. alt — img, area, input[type=image]
    if (matches!(tag, "img" | "area") || is_input_type(el, "image"))
        && let Some(alt) = helpers::get_attr_value_from_el(el, "alt")
        && has_text(Some(alt))
    {
        sources.push("alt");
    }

    // 5. content — role allows nameFromContent
    // An element whose name the user agent gives (the `default` source of step 2E: `install`, whose content is
    // fallback content) has no name from its content.
    if let Some(role) = &computed.role
        && get_host_language_label_source(spec, arena, node_id, version) != Some(AccnameSource::Default)
    {
        let aria_spec = &spec.def.aria.v1_2;
        let role_spec = aria_spec
            .roles
            .iter()
            .chain(aria_spec.graphics_roles.iter())
            .chain(aria_spec.dpub_roles.iter())
            .find(|r| r.name == role.name);
        if role_spec.is_some_and(|rs| rs.accessible_name_from_content == Some(true))
            && has_text(Some(&rendered_text(arena, spec, node_id)))
        {
            sources.push("content");
        }
    }

    // 6. value — input[type=button/submit/reset]
    if (is_input_type(el, "button") || is_input_type(el, "submit") || is_input_type(el, "reset"))
        && let Some(val) = helpers::get_attr_value_from_el(el, "value")
        && has_text(Some(val))
    {
        sources.push("value");
    }

    // 7. legend — fieldset, and toolbar (the first child legend names it:
    // https://open-ui.org/components/toolbar.explainer/#naming), direct child only, in any branch of a
    // conditional block
    if matches!(tag, "fieldset" | "toolbar") && has_first_legend_with_text(arena, spec, node_id) {
        sources.push("legend");
    }

    // 8. caption — table direct child only, in any branch of a conditional block
    if tag == "table" && has_child_with_text(arena, spec, node_id, "caption") {
        sources.push("caption");
    }

    // 9. title (optional)
    if check_title
        && let Some(val) = helpers::get_attr_value_from_el(el, "title")
        && has_text(Some(val))
    {
        sources.push("title");
    }

    // 10. placeholder (optional)
    if check_placeholder
        && let Some(val) = helpers::get_attr_value_from_el(el, "placeholder")
        && has_text(Some(val))
    {
        sources.push("placeholder");
    }

    sources
}

fn is_labelable(tag: &str, el: &markuplint_dom::node::ElementData) -> bool {
    matches!(
        tag,
        "input" | "select" | "textarea" | "button" | "meter" | "output" | "progress"
    ) && !is_input_type(el, "hidden")
}

fn is_input_type(el: &markuplint_dom::node::ElementData, type_val: &str) -> bool {
    el.base.node_name == "input"
        && helpers::get_attr_value_from_el(el, "type").is_some_and(|t| t.eq_ignore_ascii_case(type_val))
}

/// The children that the computation of the accessible name reads. TS reads the children as they are written here, so it
/// says that `aria-label` overrides the content of a component that does not render what it is given (`slots: null`, or
/// a shadow root without a `slot`), which gives no name.
fn rendered_children(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> Vec<NodeId> {
    rendered_child_nodes(spec, arena, node_id).unwrap_or_else(|| arena.child_nodes(node_id))
}

/// The text of [`rendered_children`], of every branch of a conditional block: a branch is content when it is rendered.
fn rendered_text(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> String {
    expand_conditional_blocks(arena, &rendered_children(arena, spec, node_id))
        .into_iter()
        .map(|child| match arena.get(child) {
            Some(DomNode::Element(_)) => rendered_text(arena, spec, child),
            Some(DomNode::Text(_)) => crate::decode::text_data(arena, child).into_owned(),
            _ => String::new(),
        })
        .collect()
}

/// TS `hasChildWithText`: whether a child element named `local_name`, in any branch of a conditional
/// block, has text.
fn has_child_with_text(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId, local_name: &str) -> bool {
    expand_conditional_blocks(arena, &rendered_children(arena, spec, node_id))
        .into_iter()
        .any(|child| {
            arena
                .get(child)
                .and_then(DomNode::as_element)
                .is_some_and(|el| el.base.node_name == local_name)
                && has_text(Some(&rendered_text(arena, spec, child)))
        })
}

/// TS `hasFirstLegendWithText`: whether the `legend` that names the element has text. It is the first child
/// `legend`, or a later one that every earlier one may be absent with (a branch of a conditional block): an
/// empty first `legend` is still the one that names the element, so a later one with text does not count.
fn has_first_legend_with_text(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    let mut earlier: Vec<NodeId> = Vec::new();
    for child in expand_conditional_blocks(arena, &rendered_children(arena, spec, node_id)) {
        let is_legend = arena
            .get(child)
            .and_then(DomNode::as_element)
            .is_some_and(|el| el.base.node_name == "legend");
        if !is_legend {
            continue;
        }
        if earlier.iter().all(|&other| may_be_absent_with(arena, other, child))
            && has_text(Some(&rendered_text(arena, spec, child)))
        {
            return true;
        }
        earlier.push(child);
    }
    false
}

/// TS `labelledbyTargetGivesKnownText`: whether the text that an element referred to by `aria-labelledby` gives
/// is known and not empty.
///
/// > Return the accumulated text if it is not the empty string ("").
///
/// It is `false` for an element whose text is not known until it is rendered (a mutable attribute or child,
/// unknown content of a component): markuplint does not decide what it cannot know, so the caller counts neither
/// a name nor an empty one.
///
/// @see <https://w3c.github.io/accname/#comp_labelledby>
fn labelledby_target_gives_known_text(arena: &DomArena, spec: &MLMLSpec, target: NodeId, version: ARIAVersion) -> bool {
    if referenced_text_may_be_unknown(arena, spec, target) || accname_may_be_mutable(arena, spec, target) {
        return false;
    }
    !get_referenced_text_alternative(spec, arena, target, version).is_empty()
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::violation::Severity;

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

    fn html_spec() -> MLMLSpec {
        markuplint_types::spec::load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json"))
            .unwrap()
    }

    fn run(html: &str) -> Vec<Violation> {
        let arena = html_arena(html);
        let spec = html_spec();
        let config = RuleConfigSet::global_only(RuleConfig {
            severity: Severity::Warning,
            ..Default::default()
        });
        NoRedundantAccessibleName.verify(&arena, &spec, &config)
    }

    fn run_with_options(html: &str, options: Value) -> Vec<Violation> {
        let arena = html_arena(html);
        let spec = html_spec();
        let config = RuleConfigSet::global_only(RuleConfig {
            severity: Severity::Warning,
            options,
            ..Default::default()
        });
        NoRedundantAccessibleName.verify(&arena, &spec, &config)
    }

    // --- No violations (single source) ---

    #[test]
    fn content_only_button() {
        assert!(run(r#"<button>Click</button>"#).is_empty());
    }

    #[test]
    fn alt_only_img() {
        assert!(run(r#"<img alt="Photo">"#).is_empty());
    }

    #[test]
    fn aria_label_only() {
        assert!(run(r#"<input type="text" aria-label="X">"#).is_empty());
    }

    #[test]
    fn aria_labelledby_only() {
        assert!(run(r#"<input type="text" aria-labelledby="y"><span id="y">Y</span>"#).is_empty());
    }

    #[test]
    fn hidden_input_skipped() {
        assert!(run(r#"<input type="hidden">"#).is_empty());
    }

    #[test]
    fn aria_hidden_skipped() {
        assert!(run(r#"<div aria-hidden="true" aria-label="X">Text</div>"#).is_empty());
    }

    #[test]
    fn no_name_at_all() {
        assert!(run(r#"<input type="text">"#).is_empty());
    }

    // --- Violations (override detected) ---

    #[test]
    fn aria_label_plus_content_button() {
        let v = run(r#"<button aria-label="X">Click</button>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("content"));
    }

    #[test]
    fn aria_labelledby_plus_content_button() {
        let v = run(r#"<button aria-labelledby="y">Click</button><span id="y">Y</span>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-labelledby"));
        assert!(v[0].message.contains("content"));
    }

    #[test]
    fn aria_label_plus_alt_img() {
        let v = run(r#"<img alt="Photo" aria-label="X">"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("alt"));
    }

    #[test]
    fn aria_labelledby_plus_alt_img() {
        let v = run(r#"<img alt="Photo" aria-labelledby="y"><span id="y">Y</span>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-labelledby"));
        assert!(v[0].message.contains("alt"));
    }

    #[test]
    fn aria_labelledby_plus_aria_label() {
        let v = run(r#"<input type="text" aria-labelledby="y" aria-label="X"><span id="y">Y</span>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-labelledby"));
        assert!(v[0].message.contains("aria-label"));
    }

    #[test]
    fn three_sources() {
        let v = run(r#"<button aria-labelledby="y" aria-label="X">Click</button><span id="y">Y</span>"#);
        assert_eq!(v.len(), 2);
    }

    #[test]
    fn aria_label_plus_legend_fieldset() {
        let v = run(r#"<fieldset aria-label="X"><legend>Group</legend></fieldset>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("legend"));
    }

    #[test]
    fn aria_label_plus_caption_table() {
        let v = run(r#"<table aria-label="X"><caption>Title</caption><tr><td>Data</td></tr></table>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("caption"));
    }

    #[test]
    fn aria_label_plus_value_input_submit() {
        let v = run(r#"<input type="submit" value="Go" aria-label="X">"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("value"));
    }

    #[test]
    fn aria_label_plus_explicit_label() {
        let v = run(r#"<input id="x" type="text" aria-label="X"><label for="x">L</label>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("label"));
    }

    #[test]
    fn aria_label_plus_implicit_label() {
        let v = run(r#"<label><input type="text" aria-label="X">L</label>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("label"));
    }

    #[test]
    fn aria_labelledby_plus_explicit_label() {
        let v = run(r#"<input id="x" type="text" aria-labelledby="y"><label for="x">L</label><span id="y">Y</span>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-labelledby"));
        assert!(v[0].message.contains("label"));
    }

    // --- Options ---

    #[test]
    fn title_default_no_violation() {
        assert!(run(r#"<input id="x" type="text" title="Hint"><label for="x">L</label>"#).is_empty());
    }

    #[test]
    fn title_option_true_violation() {
        let v = run_with_options(
            r#"<input id="x" type="text" title="Hint"><label for="x">L</label>"#,
            serde_json::json!({ "checkTitleFallback": true }),
        );
        assert_eq!(v.len(), 1);
    }

    #[test]
    fn placeholder_default_no_violation() {
        assert!(run(r#"<input id="x" type="text" placeholder="Hint"><label for="x">L</label>"#).is_empty());
    }

    #[test]
    fn placeholder_option_true_violation() {
        let v = run_with_options(
            r#"<input id="x" type="text" placeholder="Hint"><label for="x">L</label>"#,
            serde_json::json!({ "checkPlaceholderFallback": true }),
        );
        assert_eq!(v.len(), 1);
    }

    // --- Edge cases ---

    #[test]
    fn empty_aria_label_not_counted() {
        assert!(run(r#"<button aria-label="">Click</button>"#).is_empty());
    }

    #[test]
    fn empty_aria_labelledby_not_counted() {
        assert!(run(r#"<button aria-labelledby="">Click</button>"#).is_empty());
    }

    #[test]
    fn aria_labelledby_nonexistent_id() {
        assert!(run(r#"<button aria-labelledby="nonexistent">Click</button>"#).is_empty());
    }

    #[test]
    fn nested_fieldset_legend_belongs_to_inner() {
        // aria-label on outer, legend inside inner → only 1 source (aria-label)
        assert!(run(r#"<fieldset aria-label="X"><fieldset><legend>Inner</legend></fieldset></fieldset>"#).is_empty());
    }

    #[test]
    fn nested_table_caption_belongs_to_inner() {
        assert!(
            run(r#"<table aria-label="X"><tr><td><table><caption>Inner</caption><tr><td>D</td></tr></table></td></tr></table>"#)
                .is_empty()
        );
    }

    #[test]
    fn name_prohibited_role_generic_skipped() {
        assert!(run(r#"<div role="generic" aria-label="X">Text</div>"#).is_empty());
    }

    #[test]
    fn name_prohibited_role_presentation_skipped() {
        assert!(run(r#"<div role="presentation" aria-label="X">Text</div>"#).is_empty());
    }

    #[test]
    fn name_prohibited_role_none_skipped() {
        assert!(run(r#"<div role="none" aria-label="X">Text</div>"#).is_empty());
    }

    #[test]
    fn empty_explicit_label_not_counted_as_source() {
        // <label for="x"></label> (empty) should not count as a naming source
        let v = run(r#"<input id="x" type="text" aria-label="X"><label for="x"></label>"#);
        // label is empty → only aria-label as source → no redundancy
        // Note: has_owned_label checks label existence, not content.
        // This is consistent with TS behavior where label presence is enough.
        assert_eq!(v.len(), 1);
    }

    #[test]
    fn aria_labelledby_with_mixed_existing_and_missing_ids() {
        // aria-labelledby="existing missing" → at least one resolves → counts as source
        let v = run(r#"<button aria-labelledby="y missing">Click</button><span id="y">Y</span>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-labelledby"));
        assert!(v[0].message.contains("content"));
    }

    #[test]
    fn summary_with_aria_label() {
        let v = run(r#"<details><summary aria-label="X">Details</summary></details>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].message.contains("aria-label"));
        assert!(v[0].message.contains("content"));
    }

    /// Rust-only: an element with a dynamic attribute (Vue `:class`) is skipped, as TS skips
    /// what `accnameMayBeMutable`, because the name it ends up with is not known statically.
    fn messages(html: &str) -> Vec<String> {
        run(html).into_iter().map(|v| v.message).collect()
    }

    /// TS: `[no-redundant-accessible-name-073]` an id that holds U+00A0 is one token
    #[test]
    fn no_redundant_accessible_name_073() {
        const _ID: &str = "no-redundant-accessible-name-073";
        assert_eq!(
            messages(
                "<span id=\"a\u{00A0}b\">Name</span><button aria-label=\"Save\" aria-labelledby=\"a\u{00A0}b\" type=\"button\"></button>"
            ),
            ["The accessible name from \"aria-labelledby\" overrides \"aria-label\""]
        );
    }

    /// TS: `[no-redundant-accessible-name-078]` an aria-label of U+00A0 only is a source beside the content
    #[test]
    fn no_redundant_accessible_name_078() {
        const _ID: &str = "no-redundant-accessible-name-078";
        assert_eq!(
            messages("<button aria-label=\"\u{00A0}\" type=\"button\">Save</button>"),
            ["The accessible name from \"aria-label\" overrides \"content\""]
        );
    }

    /// TS: `[no-redundant-accessible-name-079]` every source of U+00A0 only is a source
    #[test]
    fn no_redundant_accessible_name_079() {
        const _ID: &str = "no-redundant-accessible-name-079";
        let cases = [
            (
                "content",
                "<button aria-label=\"Save\" type=\"button\">\u{00A0}</button>",
            ),
            ("alt", "<img aria-label=\"Save\" alt=\"\u{00A0}\">"),
            (
                "value",
                "<input aria-label=\"Save\" type=\"button\" value=\"\u{00A0}\">",
            ),
            (
                "legend",
                "<fieldset aria-label=\"Save\"><legend>\u{00A0}</legend></fieldset>",
            ),
            (
                "caption",
                "<table aria-label=\"Save\"><caption>\u{00A0}</caption></table>",
            ),
        ];
        for (source, html) in cases {
            assert_eq!(
                messages(html),
                [format!(
                    "The accessible name from \"aria-label\" overrides \"{source}\""
                )],
                "{html}"
            );
        }
        let with_options = |html: &str| {
            run_with_options(
                html,
                serde_json::json!({ "checkTitleFallback": true, "checkPlaceholderFallback": true }),
            )
            .len()
        };
        assert_eq!(
            with_options("<button aria-label=\"Save\" type=\"button\" title=\"\u{00A0}\"></button>"),
            1
        );
        assert_eq!(
            with_options("<input aria-label=\"Save\" type=\"text\" placeholder=\"\u{00A0}\">"),
            1
        );
    }

    /// TS: `[no-redundant-accessible-name-080]` the fallback content of install is not a name that aria-label
    /// overrides
    #[test]
    fn no_redundant_accessible_name_080() {
        const _ID: &str = "no-redundant-accessible-name-080";
        assert!(run(r#"<install aria-label="Install app">Get the app</install>"#).is_empty());
        assert!(run(r#"<install role="link" aria-label="Install app">Get the app</install>"#).is_empty());
    }

    /// TS: `[no-redundant-accessible-name-081]` a label of the host names the element that the reference target of
    /// its shadow root forwards to
    #[test]
    fn no_redundant_accessible_name_081() {
        const _ID: &str = "no-redundant-accessible-name-081";
        assert_eq!(
            messages(
                r#"<label for="n">Name</label><x-a id="n"><template shadowrootmode="open" shadowrootreferencetarget="i"><input id="i" aria-label="Name"></template></x-a>"#
            ),
            ["The accessible name from \"aria-label\" overrides \"label\""]
        );
    }

    /// TS: `[no-redundant-accessible-name-082]` aria-label + legend (toolbar, whose first child legend names it)
    #[test]
    fn no_redundant_accessible_name_082() {
        const _ID: &str = "no-redundant-accessible-name-082";
        let v = run(r#"<toolbar aria-label="Main"><legend>Formatting</legend><button>Bold</button></toolbar>"#);
        assert_eq!(v.len(), 1);
        assert_eq!((v[0].line, v[0].col), (1, 1));
        assert_eq!(
            v[0].message,
            "The accessible name from \"aria-label\" overrides \"legend\""
        );
        assert_eq!(v[0].raw, r#"<toolbar aria-label="Main">"#);
        assert!(run(r#"<toolbar aria-label="Main"><button>Bold</button></toolbar>"#).is_empty());
    }

    /// TS: `[no-redundant-accessible-name-083]` an empty first legend is the legend that names the element
    #[test]
    fn no_redundant_accessible_name_083() {
        const _ID: &str = "no-redundant-accessible-name-083";
        assert!(run(r#"<fieldset aria-label="X"><legend></legend><legend>Name</legend></fieldset>"#).is_empty());
        assert!(run(r#"<toolbar aria-label="X"><legend></legend><legend>Name</legend></toolbar>"#).is_empty());
    }

    #[test]
    fn v6_skips_an_element_with_a_dynamic_attribute() {
        let run_mlast = |attrs: &[(&str, &str, Value)]| {
            let json = crate::test_util::mlast_element("img", attrs, &serde_json::json!({ "endTag": "xml" }));
            let arena = markuplint_dom::builder::build_from_json(&json).unwrap();
            let config = RuleConfigSet::global_only(RuleConfig {
                severity: Severity::Warning,
                ..Default::default()
            });
            NoRedundantAccessibleName.verify(&arena, &html_spec(), &config)
        };
        let named = || {
            [
                ("alt", "x", serde_json::json!({})),
                ("aria-label", "y", serde_json::json!({})),
            ]
        };
        let v = run_mlast(&named());
        assert_eq!(v.len(), 1);
        assert_eq!(
            v[0].message,
            "The accessible name from \"aria-label\" overrides \"alt\""
        );

        let bound = serde_json::json!({ "potentialName": "class", "isDynamicValue": true });
        let [alt, label] = named();
        assert!(run_mlast(&[alt, label, (":class", "c", bound)]).is_empty());
    }
}
