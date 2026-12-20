//! `require-dialog-autofocus` rule: requires that `<dialog>` elements referenced
//! by a `show-modal` command have an `autofocus` attribute on themselves or a descendant.
//!
//! The dialog is looked for in the tree of the trigger ([`Trees`]), so the triggers of every tree
//! are checked, and a descendant in the content of a `template` element in the dialog is not one of
//! its descendants. A `dialog` that a pretender declares is not judged: its content is not declared, so an
//! element with `autofocus` may be in it; nor is one with a descendant that code may give `autofocus` (a spread).
//!
//! @see <https://html.spec.whatwg.org/multipage/interactive-elements.html#dialog-focusing-steps>

use std::collections::HashSet;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_types::spec::types::MLMLSpec;

use crate::declared_elements::declared_origin;
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{Trees, attribute_may_be_set_by_code, is_expression};
use crate::violation::Violation;

pub struct RequireDialogAutofocus;

impl Rule for RequireDialogAutofocus {
    fn id(&self) -> &'static str {
        "require-dialog-autofocus"
    }

    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();
        let trees = Trees::new(arena, spec);
        let mut reported_dialogs: HashSet<NodeId> = HashSet::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if el.is_ghost {
                continue;
            }

            if el.base.node_name != "button" {
                continue;
            }

            // A prop that the component may take for itself, or a value that a spread after it may override, does not
            // tell what the trigger does or which element it controls (`is_attr_unknown`)
            if ["command", "commandfor"].iter().any(|name| {
                helpers::get_attr_node_from_el(el, name).is_some_and(|attr| crate::helpers::is_attr_unknown(el, attr))
            }) {
                continue;
            }

            let Some(command) = helpers::get_attr_value_from_el(el, "command") else {
                continue;
            };

            if !command.eq_ignore_ascii_case("show-modal") {
                continue;
            }

            let Some(commandfor) = helpers::get_attr_node_from_el(el, "commandfor") else {
                continue;
            };
            let target_id = helpers::attr_value(commandfor);

            if target_id.is_empty() {
                continue;
            }

            let Some(target_node_id) = trees.element_by_id_in_tree(node_id, target_id, is_expression(commandfor))
            else {
                continue;
            };
            // What a pretender declares has no content declared, so an element with `autofocus` may be in it
            if declared_origin(arena, target_node_id).is_some() {
                continue;
            }

            if reported_dialogs.contains(&target_node_id) {
                continue;
            }

            let Some(target_el) = arena.get(target_node_id).and_then(|n| n.as_element()) else {
                continue;
            };

            if target_el.base.node_name != "dialog" {
                continue;
            }

            if helpers::get_attr_value_from_el(target_el, "autofocus").is_some() {
                continue;
            }

            // An `autofocus` that code may set (a spread, the component that an `as` attribute makes stand for the
            // dialog) is not read as absent
            if attribute_may_be_set_by_code(target_el, "autofocus") {
                continue;
            }

            if trees.descendant_elements_in_tree(target_node_id).into_iter().any(|id| {
                // TS `someDescendantMayMatch(target, '[autofocus]')`: one has it, or code may set it
                helpers::has_attr(arena, id, "autofocus")
                    || arena
                        .get(id)
                        .and_then(markuplint_dom::node::DomNode::as_element)
                        .is_some_and(|el| attribute_may_be_set_by_code(el, "autofocus"))
            }) {
                continue;
            }

            reported_dialogs.insert(target_node_id);

            // Report on the dialog element, not the trigger
            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                    name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "The \"{0*}\" element referenced by a \"{1*}\" command requires an element with the \"{2*}\" attribute",
                    &[Kw::S("dialog"), Kw::S("show-modal"), Kw::S("autofocus")],
                )),
                line: target_el.base.line,
                col: target_el.base.col,
                raw: target_el.base.raw.clone(),
            reason: rule_config.reason.clone(),
            fix: None,
        });
        }

        violations
    }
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
        RequireDialogAutofocus.verify(&arena, &spec, &config)
    }

    // --- Violations ---

    #[test]
    fn dialog_without_autofocus_descendant() {
        let v =
            run(r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>"#);
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].severity, Severity::Warning);
        assert!(v[0].raw.contains("dialog"));
    }

    #[test]
    fn case_insensitive_show_modal() {
        let v =
            run(r#"<button command="SHOW-MODAL" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>"#);
        assert_eq!(v.len(), 1);
    }

    #[test]
    fn mixed_case_show_modal() {
        let v =
            run(r#"<button command="Show-Modal" commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>"#);
        assert_eq!(v.len(), 1);
    }

    #[test]
    fn multiple_dialogs_one_with_autofocus() {
        let v = run(r#"<button command="show-modal" commandfor="d1">Open 1</button>
<button command="show-modal" commandfor="d2">Open 2</button>
<dialog id="d1"><input autofocus /></dialog>
<dialog id="d2"><p>No autofocus</p></dialog>"#);
        assert_eq!(v.len(), 1);
        assert!(v[0].raw.contains("d2"));
    }

    #[test]
    fn empty_dialog() {
        let v = run(r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"></dialog>"#);
        assert_eq!(v.len(), 1);
    }

    // --- No violations ---

    #[test]
    fn dialog_descendant_has_autofocus() {
        let v = run(
            r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus /></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn dialog_itself_has_autofocus() {
        let v = run(
            r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d" autofocus><p>Content</p></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn dialog_not_referenced_by_show_modal() {
        let v = run(r#"<dialog id="d"><p>Content</p></dialog>"#);
        assert!(v.is_empty());
    }

    #[test]
    fn command_is_close() {
        let v = run(r#"<button command="close" commandfor="d">Close</button><dialog id="d"><p>Content</p></dialog>"#);
        assert!(v.is_empty());
    }

    #[test]
    fn command_is_toggle_popover() {
        let v =
            run(r#"<button command="toggle-popover" commandfor="d">Toggle</button><div id="d" popover>Popover</div>"#);
        assert!(v.is_empty());
    }

    #[test]
    fn commandfor_references_non_dialog() {
        let v = run(r#"<button command="show-modal" commandfor="d">Open</button><div id="d"><p>Content</p></div>"#);
        assert!(v.is_empty());
    }

    #[test]
    fn commandfor_references_nonexistent_id() {
        let v = run(
            r#"<button command="show-modal" commandfor="missing">Open</button><dialog id="d"><p>Content</p></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn deeply_nested_autofocus() {
        let v = run(
            r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"><div><div><input autofocus /></div></div></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn autofocus_empty_string_value() {
        let v = run(
            r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus="" /></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn autofocus_with_redundant_value() {
        let v = run(
            r#"<button command="show-modal" commandfor="d">Open</button><dialog id="d"><input autofocus="autofocus" /></dialog>"#,
        );
        assert!(v.is_empty());
    }

    #[test]
    fn duplicate_triggers_report_once() {
        let v = run(r#"<button command="show-modal" commandfor="d">Open 1</button>
<button command="show-modal" commandfor="d">Open 2</button>
<dialog id="d"><p>Content</p></dialog>"#);
        assert_eq!(v.len(), 1);
    }

    #[test]
    fn command_without_commandfor() {
        let v = run(r#"<button command="show-modal">Open</button><dialog id="d"><p>Content</p></dialog>"#);
        assert!(v.is_empty());
    }

    #[test]
    fn commandfor_without_command() {
        let v = run(r#"<button commandfor="d">Open</button><dialog id="d"><p>Content</p></dialog>"#);
        assert!(v.is_empty());
    }
}

#[cfg(test)]
mod unknown_attr_tests {
    /// TS `[require-dialog-autofocus-029]`: an autofocus attribute that a spread may set is not read as absent. Rust-only input: the spread attribute is put on the element of the HTML.
    #[test]
    fn v6_require_dialog_autofocus_001() {
        let html = r#"<button command="show-modal" commandfor="d"></button><dialog id="d"><p>a</p></dialog>"#;
        let config = serde_json::json!({ "rules": { "require-dialog-autofocus": true } });
        let written = crate::test_util::lint_arena_brief(
            "require-dialog-autofocus",
            &crate::test_util::html_arena(html),
            config.clone(),
        );
        assert_eq!(written.len(), 1, "{written:?}");
        let mut arena = crate::test_util::html_arena(html);
        crate::test_util::push_spread_attr(&mut arena, "dialog", 0);
        let spread = crate::test_util::lint_arena_brief("require-dialog-autofocus", &arena, config);
        assert!(spread.is_empty(), "{spread:?}");
    }
}
