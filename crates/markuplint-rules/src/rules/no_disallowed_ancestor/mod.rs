//! `no-disallowed-ancestor` rule: an element inside an ancestor its content model forbids.
//!
//! Ports `packages/@markuplint/rules/src/no-disallowed-ancestor/`. The content model of the
//! element holds its ancestors in two forms that are read together: `forbiddenAncestors`, a deny
//! list (an ancestor that matches any selector violates; `address` must not have an `address`
//! ancestor), and `permittedAncestors`, an allow list (an ancestor that matches no entry
//! violates; the ancestors of `main` are limited to `html`, `body`, `div`, a `form` without an
//! accessible name and custom elements). The nearest ancestor that violates is reported, once per
//! element.
//!
//! The spec is looked up for an element of the HTML namespace only, as TS looks it up with the
//! namespace and no element of another namespace has these fields: an SVG `main` is not judged.
//!
//! The walk stops at an HTML `template` element: the elements in its content belong to a separate
//! `DocumentFragment` and have no ancestors in the document. It skips, without judging, a node that
//! is not an element of the output (a fragment, a `template` that a template engine drops).
//!
//! @see <https://html.spec.whatwg.org/multipage/scripting.html#the-template-element>

use std::sync::Arc;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::DomNode;
use markuplint_selector::ast::SelectorList;
use markuplint_selector::matcher;
use markuplint_types::spec::types::MLMLSpec;

use markuplint_dom::helpers::get_html_attr_from_el;
use markuplint_types::spec::aria::ARIAVersion;

use crate::aria::accname;
use crate::aria_resolver_impl::SpecAriaResolver;
use crate::diagnostic;
use crate::helpers::{
    ancestor_elements, attribute_may_be_set_by_code, content_model_field, is_attr_unknown, is_html_template_element,
    is_rendered_away,
};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoDisallowedAncestor;

/// An entry of `permittedAncestors`: `#custom` is not a selector but a custom element, which the
/// element decides as the `:model()` pseudo-class does for the `#custom` of a category. In
/// `forbiddenAncestors` every entry is a selector, so `#custom` there would be an id selector.
enum PermittedAncestor {
    Custom,
    Selector(Entry),
}

/// An entry that is a selector, with the selector read with `:aria(has name)` and
/// `:aria(has no name)` swapped (see [`swap_name_query`]) when it asks for the name.
struct Entry {
    selector: Arc<SelectorList>,
    swapped: Option<Arc<SelectorList>>,
}

impl Entry {
    fn parse(origin: &str, source: &str) -> Option<Self> {
        let selector = diagnostic::parse_selector(origin, source)?;
        let swapped_source = swap_name_query(source);
        let swapped = if swapped_source == source {
            None
        } else {
            diagnostic::parse_selector(origin, &swapped_source)
        };
        Some(Self { selector, swapped })
    }

    /// The readings of the entry for an ancestor: as it is, and, when the name of the ancestor is
    /// not known until it is rendered, swapped. An entry that does not ask for the name reads the
    /// same in both.
    fn readings(&self, name_unknown: bool) -> impl Iterator<Item = &SelectorList> {
        std::iter::once(&*self.selector).chain(self.swapped.as_deref().filter(|_| name_unknown))
    }
}

/// TS `swapNameQuery`: swaps `:aria(has name)` and `:aria(has no name)` of a selector, with or
/// without a version (`:aria(has name|1.2)`). It swaps every such query of the selector at once,
/// so it reads an entry that asks for the name once: that is what the entries of the content models
/// are (`form:aria(has no name)`), and an entry that combines two queries is read as its opposite,
/// not as each of the outcomes.
fn swap_name_query(selector: &str) -> String {
    use crate::aria_check::is_js_whitespace;
    /// `rest` without a leading `word` in any ASCII case.
    fn strip_word<'a>(rest: &'a str, word: &str) -> Option<&'a str> {
        let head = rest.get(..word.len())?;
        head.eq_ignore_ascii_case(word).then(|| &rest[word.len()..])
    }
    /// `rest` without one or more leading white space characters (JS `\s+`).
    fn strip_space(rest: &str) -> Option<&str> {
        let trimmed = rest.trim_start_matches(is_js_whitespace);
        (trimmed.len() < rest.len()).then_some(trimmed)
    }
    /// The length of `:aria(\s*has\s+(no\s+)?name` at the start of `rest`, and whether it has `no`.
    fn query(rest: &str) -> Option<(usize, bool)> {
        let after = strip_word(rest, ":aria(")?.trim_start_matches(is_js_whitespace);
        let after = strip_space(strip_word(after, "has")?)?;
        let (after, no) = match strip_word(after, "no").and_then(strip_space) {
            Some(after) => (after, true),
            None => (after, false),
        };
        let after = strip_word(after, "name")?;
        Some((rest.len() - after.len(), no))
    }
    let mut out = String::with_capacity(selector.len());
    let mut rest = selector;
    while let Some(index) = rest.find(':') {
        out.push_str(&rest[..index]);
        rest = &rest[index..];
        if let Some((len, no)) = query(rest) {
            out.push_str(if no { ":aria(has name" } else { ":aria(has no name" });
            rest = &rest[len..];
        } else {
            out.push(':');
            rest = &rest[1..];
        }
    }
    out.push_str(rest);
    out
}

/// TS `isNameUnknown`: whether the name of `ancestor` is not known until it is rendered. It is when
///
/// - `aria-labelledby` is not known ([`is_attr_unknown`]: a value known only when it is rendered, a prop that a component
///   may take for itself, a value that a spread may override), or it is not written but code may set it
///   ([`attribute_may_be_set_by_code`]) and name the element first, or
/// - `aria-label` is not known and `aria-labelledby` is not there to name the element first, or `title` is not known and
///   neither of them is: the computation reads the value that is there as a name, and it may be empty at runtime or not
///   be there, or
/// - the name is empty as written and may be in a branch of a conditional block or in an element that `aria-labelledby`
///   refers to ([`accname::may_have_accessible_name`]).
fn is_name_unknown(spec: &MLMLSpec, arena: &DomArena, ancestor: NodeId) -> bool {
    let Some(el) = arena.get(ancestor).and_then(DomNode::as_element) else {
        return false;
    };
    let labelledby = get_html_attr_from_el(el, "aria-labelledby");
    let label = get_html_attr_from_el(el, "aria-label");
    if labelledby.map_or_else(
        || attribute_may_be_set_by_code(el, "aria-labelledby"),
        |attr| is_attr_unknown(el, attr),
    ) {
        return true;
    }
    if labelledby.is_none() && label.is_some_and(|attr| is_attr_unknown(el, attr)) {
        return true;
    }
    if labelledby.is_none()
        && label.is_none()
        && get_html_attr_from_el(el, "title").is_some_and(|attr| is_attr_unknown(el, attr))
    {
        return true;
    }
    let version = ARIAVersion::RECOMMENDED;
    accname::get_accname(spec, arena, ancestor, version)
        .name
        .trim_ascii()
        .is_empty()
        && accname::may_have_accessible_name(spec, arena, ancestor, version)
}

fn selectors(spec: &MLMLSpec, local_name: &str, key: &str) -> Option<Vec<serde_json::Value>> {
    match content_model_field(spec, local_name, key) {
        Some(serde_json::Value::Array(entries)) => Some(entries.clone()),
        _ => None,
    }
}

impl Rule for NoDisallowedAncestor {
    fn id(&self) -> &'static str {
        "no-disallowed-ancestor"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let resolver = SpecAriaResolver { spec };
        let mut violations = Vec::new();
        let tr = config.translator();
        for (node_id, el) in arena.elements() {
            if !matches!(el.namespace, NamespaceURI::XHTML) {
                continue;
            }
            let name = el.base.node_name.as_str();
            let forbidden: Vec<Entry> = selectors(spec, name, "forbiddenAncestors")
                .unwrap_or_default()
                .iter()
                .filter_map(serde_json::Value::as_str)
                .filter_map(|s| Entry::parse("spec content model forbiddenAncestors", s))
                .collect();
            let permitted: Option<Vec<PermittedAncestor>> =
                selectors(spec, name, "permittedAncestors").map(|entries| {
                    entries
                        .iter()
                        .filter_map(serde_json::Value::as_str)
                        .filter_map(|s| {
                            if s == "#custom" {
                                Some(PermittedAncestor::Custom)
                            } else {
                                Entry::parse("spec content model permittedAncestors", s)
                                    .map(PermittedAncestor::Selector)
                            }
                        })
                        .collect()
                });
            if forbidden.is_empty() && permitted.is_none() {
                continue;
            }
            let matches = |sel: &SelectorList, ancestor: NodeId| {
                matcher::matches(sel, arena, ancestor, None, Some(spec), Some(&resolver))
            };
            // The name of an ancestor is computed only for an element whose entries ask for it
            let asks_name = forbidden.iter().any(|entry| entry.swapped.is_some())
                || permitted.as_ref().is_some_and(|entries| {
                    entries
                        .iter()
                        .any(|entry| matches!(entry, PermittedAncestor::Selector(e) if e.swapped.is_some()))
                });
            // A forbidden ancestor is one under every reading of the name; a permitted one, under any
            let violates = |ancestor: NodeId| {
                let name_unknown = asks_name && is_name_unknown(spec, arena, ancestor);
                forbidden
                    .iter()
                    .any(|entry| entry.readings(name_unknown).all(|sel| matches(sel, ancestor)))
                    || permitted.as_ref().is_some_and(|entries| {
                        !entries.iter().any(|entry| match entry {
                            PermittedAncestor::Custom => matcher::is_custom_element_node(arena, ancestor),
                            // An entry that the markup does not decide may permit the ancestor (TS `mayMatch`)
                            PermittedAncestor::Selector(entry) => entry
                                .readings(name_unknown)
                                .any(|sel| matcher::may_match(sel, arena, ancestor, None, Some(spec), Some(&resolver))),
                        })
                    })
            };
            let ancestor_data = |id: NodeId| arena.get(id).and_then(DomNode::as_element);
            let Some(ancestor) = ancestor_elements(arena, node_id)
                .take_while(|&id| !ancestor_data(id).is_some_and(|a| is_html_template_element(a, spec)))
                .filter(|&id| !ancestor_data(id).is_some_and(is_rendered_away))
                .find(|&ancestor| violates(ancestor))
            else {
                continue;
            };
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let ancestor_name = arena
                .get(ancestor)
                .and_then(DomNode::as_element)
                .map_or("", |a| a.base.node_name.as_str());
            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "{0} must not appear as a descendant of {1}",
                    &[
                        Kw::S(&tr.t("the \"{0}\" {1}", &[Kw::S(&el.base.node_name), Kw::S("element")])),
                        Kw::S(&tr.t("the \"{0}\" {1}", &[Kw::S(ancestor_name), Kw::S("element")])),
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
}
