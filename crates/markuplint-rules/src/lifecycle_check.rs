//! Lifecycle checks shared by the rules `deprecated-attr` and `deprecated-element`
//! were split into: `no-obsolete-attr` / `no-deprecated-attr` and
//! `no-obsolete-element` / `no-deprecated-element`.
//!
//! Each pair walks the same nodes and reads the same spec entries; the two rules of
//! a pair differ only in which flag (`obsolete` or `deprecated`) they report. A node
//! carrying both flags is reported by both rules.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::{ElementType, MLASTAttr};
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::attr_name;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::{element_local_name, spec_of};
use crate::attr_name_key::{attr_specs_of, find_attr_spec};
use crate::matching::{AskedOf, MatchState, spec_condition_state};
use crate::rule::RuleConfigSet;
use crate::violation::Violation;

/// Which spec flag a lifecycle rule reports.
#[derive(Clone, Copy)]
pub(crate) enum Lifecycle {
    Obsolete,
    Deprecated,
}

impl Lifecycle {
    /// The spec field name, also the adjective of the message.
    fn key(self) -> &'static str {
        match self {
            Self::Obsolete => "obsolete",
            Self::Deprecated => "deprecated",
        }
    }
}

/// Reports every attribute whose merged spec (TS `getAttrSpecs()`) carries the
/// `lifecycle` flag. The spec is the one the attribute names as the DOM names it (TS
/// `findAttrSpec`): `ALIGN` on a `<div>` is `align`, and `ID` on an `<svg>` whose attributes
/// code sets is not `id`.
///
/// An attribute is `deprecated` as well when the element matches a selector of its
/// `deprecatedWhen`: the "obsolete but conforming" features of the HTML Standard depend on the
/// value of the attribute or on another attribute.
///
/// The message names the attribute as written for `deprecated` (TS `attr.name`) and as the spec
/// spells it for `obsolete` (TS `attrSpec.name`), unless the spec is a family of names (`old-*`), whose
/// key is no name: then as written (TS `nameOf` of `no-obsolete-attr`).
pub(crate) fn verify_attr_lifecycle(
    rule_id: &str,
    lifecycle: Lifecycle,
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &RuleConfigSet,
) -> Vec<Violation> {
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
            let Some(attr_spec) = find_attr_spec(&attr_specs, el, html_attr) else {
                continue;
            };
            let flagged = match lifecycle {
                Lifecycle::Obsolete => attr_spec.obsolete == Some(true),
                Lifecycle::Deprecated => {
                    attr_spec.deprecated == Some(true)
                        || attr_spec.deprecated_when.as_ref().is_some_and(|when| {
                            spec_condition_state(
                                "spec attribute deprecatedWhen",
                                when,
                                arena,
                                (node_id, AskedOf::AttrOwner),
                                spec,
                            ) == MatchState::Matched
                        })
                }
            };
            if !flagged {
                continue;
            }
            let name = match lifecycle {
                Lifecycle::Obsolete if crate::attr_name_key::name_pattern_of(attr_spec).is_none() => {
                    attr_spec.name.as_deref().unwrap_or_default()
                }
                Lifecycle::Obsolete | Lifecycle::Deprecated => attr_name(html_attr),
            };
            violations.push(Violation {
                spec_conformance: None,
                rule_id: rule_id.to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "{0} is {1:c}",
                    &[
                        Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S("attribute")])),
                        Kw::S(lifecycle.key()),
                    ],
                )),
                line: html_attr.name.line,
                col: html_attr.name.col,
                raw: html_attr.name.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }
    }

    violations
}

/// Reports every HTML, SVG or `MathML` element whose spec carries the `lifecycle` flag.
///
/// TS reports `obsolete` when the field is present at all (`spec.obsolete != null`)
/// and `deprecated` when it is truthy. Custom and authored elements are out of scope, unless they
/// pretend to be an element (TS `isFlagCheckedElement`).
///
/// TS looks the pretender name up in `el.namespaceURI`, which follows the pretender as
/// `localName` does.
pub(crate) fn verify_element_lifecycle(
    rule_id: &str,
    lifecycle: Lifecycle,
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &RuleConfigSet,
) -> Vec<Violation> {
    let mut violations = Vec::new();
    let tr = config.translator();

    for (node_id, el) in arena.elements() {
        let rule_config = config.get(node_id);
        if rule_config.disabled || (el.element_type != ElementType::Html && el.pretended().is_none()) {
            continue;
        }
        let local_name = element_local_name(el);
        let Some(el_spec) = spec_of(spec, el) else {
            continue;
        };
        let flagged = match lifecycle {
            Lifecycle::Obsolete => el_spec.obsolete.is_some(),
            Lifecycle::Deprecated => el_spec.deprecated == Some(true),
        };
        if !flagged {
            continue;
        }
        violations.push(Violation {
            spec_conformance: None,
            rule_id: rule_id.to_string(),
            name: None,
            severity: rule_config.severity,
            message: tr.finish(&tr.t(
                "{0} is {1:c}",
                &[
                    Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(local_name), Kw::S("element")])),
                    Kw::S(lifecycle.key()),
                ],
            )),
            line: el.base.line,
            col: el.base.col,
            raw: el.base.raw.clone(),
            reason: rule_config.reason.clone(),
            fix: None,
        });
    }

    violations
}
