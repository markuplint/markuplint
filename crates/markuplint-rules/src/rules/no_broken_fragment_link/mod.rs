//! `no-broken-fragment-link` rule: a hyperlink to a fragment (`href="#foo"`) refers to an
//! existing ID (or, with `fragmentRefersNameAttr`, a `name`).
//!
//! Split out of the former `no-refer-to-non-existent-id`. HTML LS does not make a broken
//! fragment a conformance error — scrolling to a missing fragment does nothing
//! (§ Scrolling to a fragment) — hence the `warning` default.
//!
//! @see <https://html.spec.whatwg.org/multipage/browsing-the-web.html#scrolling-to-a-fragment>

use markuplint_core::i18n::Primitive as Kw;
use std::collections::HashSet;

use markuplint_core::mlast::MLASTHTMLAttr;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::aria_check::{attr_name, element_local_name, html_attrs};
use crate::decode::{decode_entities, decode_href};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees, dom_value};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoBrokenFragmentLink;

impl Rule for NoBrokenFragmentLink {
    fn id(&self) -> &'static str {
        "no-broken-fragment-link"
    }

    /// Matches TS `createRule({ defaultSeverity: 'warning' })`.
    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let mut violations = Vec::new();
        let tr = config.translator();

        // A preprocessor block may generate any ID, so the document cannot be judged, and neither can a file that
        // is a part of a page (a component, a partial: TS `MLDocument#isFragment`), which the file that completes
        // it may hold the target of (as `has_element_of_unknown_id` takes it).
        let is_mutable = (0..arena.len()).any(|id| matches!(arena.get(id), Some(DomNode::PSBlock(_))));
        if is_mutable || arena.is_fragment() {
            return violations;
        }

        // The target of a fragment link is an element of the document tree: the content of a
        // `template` element and a shadow root are not where the navigation scrolls to. So the ids
        // and names are the ones of the document, and a link in any tree is checked against them.
        let trees = Trees::new(arena, spec);
        let document_elements = trees.elements_of(TreeRoot::Document);
        let (ids, has_dynamic_id) = collect_values(arena, document_elements, "id");
        // A dynamic ID may be any fragment.
        if has_dynamic_id {
            return violations;
        }
        let (names, has_dynamic_name) = collect_values(arena, document_elements, "name");

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let refers_name = rule_config
                .options
                .get("fragmentRefersNameAttr")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            if refers_name && has_dynamic_name {
                continue;
            }

            // TS `el.matches('a[href], area[href]')`.
            if !matches!(element_local_name(el).as_str(), "a" | "area") {
                continue;
            }
            let Some(href) = attr_node(el, "href") else {
                continue;
            };

            // TS `MLAttr#value` is the value the DOM has: its character references are decoded
            let href_value = dom_value(href).unwrap_or_else(|| attr_value(href).to_owned());
            let Some(raw_fragment) = fragment_of(&href_value) else {
                continue;
            };
            let decoded = decode_href(raw_fragment);

            // > 2. If fragment is the empty string, then return the special value top of the document.
            // >
            // > 9. If decodedFragment is an ASCII case-insensitive match for the string top, then return the top of the document.
            if decoded.is_empty() || decoded.eq_ignore_ascii_case("top") {
                continue;
            }

            if !ids.contains(&decoded) && (!refers_name || !names.contains(&decoded)) {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t("Missing {0}", &[Kw::S(&tr.t("\"{0*}\" ID", &[Kw::S(&decoded)]))])),
                    line: href.value.line,
                    col: href.value.col,
                    raw: href.value.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}

/// TS `el.getAttrNode(name)`: the first attribute of that name. Unlike
/// `getAttrValue`, it compares the name as written, case-sensitively, so neither
/// `<div ID="x">` nor `<a HREF="#x">` takes part.
fn attr_node<'a>(el: &'a ElementData, name: &str) -> Option<&'a MLASTHTMLAttr> {
    html_attrs(el).find(|attr| attr_name(attr) == name)
}

/// TS `attr.value`: the value the parser resolved, otherwise the value as written
/// (character references are not decoded).
fn attr_value(attr: &MLASTHTMLAttr) -> &str {
    attr.potential_value.as_deref().unwrap_or(&attr.value.raw)
}

/// The entity-decoded values of the `attr_name` attribute of every element (TS
/// `querySelectorAll('[id]')` / `'[name]'`), and whether any of them is dynamic.
///
/// TS leaves out values whose `valueType` is `code` (a value the framework resolves is kept) and
/// does not decode an expression (`id={"a&amp;b"}`). A decoded value holding an unpaired surrogate is left out: no decoded
/// fragment can equal it (`decodeURIComponent` never yields one).
fn collect_values(arena: &DomArena, elements: &[NodeId], attr_name: &str) -> (HashSet<String>, bool) {
    let mut values = HashSet::new();
    let mut has_dynamic = false;
    for el in elements
        .iter()
        .filter_map(|&id| arena.get(id).and_then(DomNode::as_element))
    {
        let Some(attr) = attr_node(el, attr_name) else {
            continue;
        };
        if attr.is_dynamic_value == Some(true) {
            has_dynamic = true;
        }
        // TS `attr.valueType !== 'code'`, which a value the framework resolves is not
        if attr.value_type.as_deref() == Some("code") && attr.potential_value.is_none() {
            continue;
        }
        // An expression is code, not markup: its string has no character reference to decode
        if attr.is_expression_value == Some(true) {
            values.insert(attr_value(attr).to_owned());
        } else if let Some(decoded) = decode_entities(attr_value(attr)) {
            values.insert(decoded);
        }
    }
    (values, has_dynamic)
}

/// TS `href.match(/^#(.+)/)?.[1]`: what follows a leading `#`, up to the first line
/// terminator (which `.` does not match), when that is not empty.
fn fragment_of(href: &str) -> Option<&str> {
    let rest = href.strip_prefix('#')?;
    let end = rest.find(['\n', '\r', '\u{2028}', '\u{2029}']).unwrap_or(rest.len());
    (end > 0).then(|| &rest[..end])
}
