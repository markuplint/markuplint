//! `no-default-value` rule: an attribute set to its default value. Port of
//! `packages/@markuplint/rules/src/no-default-value/`.
//!
//! The attribute is looked up in the specs of the element, global ones merged (TS
//! `getAttrSpecs`), by the name the DOM gives it (TS `findAttrSpec`), and the value and the
//! default value are compared as the spec normalizes them (TS `toNormalizedValue`).
//!
//! The default is `defaultValue` where the spec data writes one, and otherwise the keyword that an
//! enumerated attribute's missing value default names ([`default_values`]).

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::MLASTAttr;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::{Attribute, MLMLSpec};

use crate::attr_check::attr_match_state;
use crate::attr_name_key::{attr_specs_of, find_attr_spec, to_normalized_value};
use crate::fix::Fix;
use crate::matching::{AskedOf, MatchState, spec_condition_state};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

pub struct NoDefaultValue;

/// TS `getDefaultValues`: `defaultValue` where the spec data writes one. Otherwise the keyword that
/// an enumerated attribute's missing value default names, with the keywords that are the same state
/// (`autocorrect=""` is the On state, as `on` is): a state with no keyword (`No CORS` of
/// `crossorigin`) is not one, and neither is the empty string as the missing value default.
///
/// The missing value default of an enumerated attribute that the data marks `provisionalDefaults`
/// is not read: the values of a proposal are open, so a keyword that it calls the default may stop
/// being one. `experimental` is BCD's implementation status, not a statement about the
/// specification, so it is not what is read.
///
/// > These special states are the invalid value default, the missing value default, and the empty
/// > value default.
///
/// @see <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute>
fn default_values(spec: &Attribute) -> Vec<String> {
    if let Some(default_value) = spec.default_value.as_deref().filter(|v| !v.is_empty()) {
        return vec![default_value.to_owned()];
    }
    // TS `isPlainEnum`: an enum with at least one keyword
    let Some(enum_type) = spec.attr_type.as_object() else {
        return Vec::new();
    };
    let Some(keywords) = enum_type
        .get("enum")
        .and_then(serde_json::Value::as_array)
        .filter(|keywords| !keywords.is_empty())
    else {
        return Vec::new();
    };
    if enum_type
        .get("provisionalDefaults")
        .and_then(serde_json::Value::as_bool)
        .unwrap_or(false)
    {
        return Vec::new();
    }
    let Some(state) = enum_type
        .get("missingValueDefault")
        .and_then(serde_json::Value::as_str)
        .filter(|state| !state.is_empty())
    else {
        return Vec::new();
    };
    if !keywords.iter().any(|keyword| keyword.as_str() == Some(state)) {
        return Vec::new();
    }
    let mut values = vec![state.to_owned()];
    if let Some(aliases) = enum_type
        .get("sameStates")
        .and_then(|same| same.get(state))
        .and_then(serde_json::Value::as_array)
    {
        values.extend(aliases.iter().filter_map(serde_json::Value::as_str).map(str::to_owned));
    }
    values
}

impl Rule for NoDefaultValue {
    fn id(&self) -> &'static str {
        "no-default-value"
    }

    /// Matches TS `createRule({ defaultSeverity: 'warning' })`.
    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let Some(attr_specs) = attr_specs_of(spec, el) else {
                continue;
            };

            for attr in &el.attributes {
                let MLASTAttr::HTMLAttr(html_attr) = attr else {
                    continue;
                };
                // A prop that the component may take for itself is not an attribute that the markup
                // tells (TS `MLAttr#mayBeConsumed`)
                if crate::helpers::attr_may_be_consumed(el, html_attr) {
                    continue;
                }
                // The value of an attribute that is not known, or that is not output, is not the
                // default value
                if html_attr.is_dynamic_value == Some(true) || markuplint_dom::helpers::is_absent(html_attr) {
                    continue;
                }
                // Of two attributes of one name, the element has the other one (`no-duplicate-attr`
                // reports this one)
                if markuplint_dom::helpers::is_overridden(el, html_attr) {
                    continue;
                }
                let Some(attr_spec) = find_attr_spec(&attr_specs, el, html_attr) else {
                    continue;
                };

                // Where the condition of the attribute does not hold it has no meaning, so there is
                // no default to be the same as (`no-disallowed-attr` reports it). A condition that
                // the markup does not decide counts as holding.
                if attr_match_state(arena, (node_id, AskedOf::AttrOwner), spec, attr_spec.condition.as_ref())
                    == MatchState::Unmatched
                {
                    continue;
                }

                // An attribute that the data says has no effect on the element (`ineffective`) is one
                // that `no-ineffective-attr` reports; the specification does not say that leaving it
                // out is the same as its default value. A selector that the markup does not decide
                // does not say it has no effect.
                if attr_spec.ineffective.as_ref().is_some_and(|ineffective| {
                    spec_condition_state(
                        "spec attribute ineffective condition",
                        ineffective,
                        arena,
                        (node_id, AskedOf::AttrOwner),
                        spec,
                    ) == MatchState::Matched
                }) {
                    continue;
                }

                // An element that leaves out an inherited property takes its parent's value, not the
                // default value, so a value equal to the default value is not redundant:
                // `<g color="red"><path color="CanvasText" /></g>`
                if attr_spec.inherited == Some(true) {
                    continue;
                }

                let defaults = default_values(attr_spec);
                if defaults.is_empty() {
                    continue;
                }

                let value = to_normalized_value(markuplint_dom::helpers::attr_value(html_attr), attr_spec);
                if !defaults
                    .iter()
                    .any(|default_value| to_normalized_value(default_value, attr_spec) == value)
                {
                    continue;
                }
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t("It is {0}", &[Kw::S(&tr.t("the {0}", &[Kw::S("default value")]))])),
                    line: html_attr.value.line,
                    col: html_attr.value.col,
                    raw: html_attr.value.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: Fix::remove_attr(html_attr),
                });
            }
        }

        violations
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;
    use crate::test_util::brief;
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    fn fixed(html: &str) -> String {
        crate::test_util::fixed_code(html, &serde_json::json!({ "rules": { "no-default-value": true } }))
    }

    /// TS: `[no-default-value-005]` — remove default value attribute
    /// (`no-default-value-006` is a Pug parser case, which the Rust engine does not have.)
    #[test]
    fn no_default_value_005() {
        const _ID: &str = "no-default-value-005";
        assert_eq!(
            fixed(r#"<canvas width="300" height="150"></canvas>"#),
            "<canvas></canvas>"
        );
    }

    #[test]
    fn v6_no_default_value_001() {
        assert_eq!(
            fixed("<p>日本語😀</p><input\ttype = 'text' name=a>"),
            "<p>日本語😀</p><input name=a>"
        );
    }

    /// TS: `[no-default-value-001]` — a violation points at the value, not the attribute
    #[test]
    fn no_default_value_001() {
        const _ID: &str = "no-default-value-001";
        assert_eq!(
            crate::test_util::lint_brief(
                "no-default-value",
                r#"<canvas width="300" height="150"></canvas>"#,
                serde_json::json!({ "rules": { "no-default-value": true } }),
            ),
            vec![
                brief(Severity::Warning, 1, 16, "It is the default value", "300"),
                brief(Severity::Warning, 1, 29, "It is the default value", "150"),
            ]
        );
    }

    /// TS: `[no-default-value-003]` — `hidden` has no default value to be reported
    #[test]
    fn no_default_value_003() {
        const _ID: &str = "no-default-value-003";
        for html in [
            "<div hidden></div>",
            r#"<div hidden=""></div>"#,
            r#"<div hidden="hidden"></div>"#,
            r#"<div hidden="until-found"></div>"#,
        ] {
            assert_eq!(
                crate::test_util::lint_brief(
                    "no-default-value",
                    html,
                    serde_json::json!({ "rules": { "no-default-value": true } }),
                ),
                vec![],
                "{html}"
            );
        }
    }

    #[test]
    fn v6_no_default_value_002() {
        // The value is what the violation points at whatever the quote around it is.
        assert_eq!(
            crate::test_util::lint_brief(
                "no-default-value",
                "<input type='text'>\n<input type=text>",
                serde_json::json!({ "rules": { "no-default-value": true } }),
            ),
            vec![
                brief(Severity::Warning, 1, 14, "It is the default value", "text"),
                brief(Severity::Warning, 2, 13, "It is the default value", "text"),
            ]
        );
    }

    #[test]
    fn default_value_violation() {
        // <input> has type attribute with default "text"
        let arena = make_element_with_attrs("input", &[("type", "text")]);
        let s = spec();
        let rule = NoDefaultValue;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].message, "It is the default value");
    }

    #[test]
    fn non_default_value_no_violation() {
        let arena = make_element_with_attrs("input", &[("type", "password")]);
        let s = spec();
        let rule = NoDefaultValue;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn no_default_in_spec_no_violation() {
        let arena = make_element_with_attrs("div", &[("class", "foo")]);
        let s = spec();
        let rule = NoDefaultValue;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn non_matching_value_no_violation() {
        // <input type="email"> — default for type is "text", "email" is not the default
        let arena = make_element_with_attrs("input", &[("type", "email")]);
        let s = spec();
        let rule = NoDefaultValue;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }
}
