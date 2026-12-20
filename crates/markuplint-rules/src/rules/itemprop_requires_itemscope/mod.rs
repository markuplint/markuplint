//! `itemprop-requires-itemscope` rule: every `itemprop` must belong to an item.
//!
//! A document must not contain an `itemprop` element that is not a property of any of its
//! items (HTML LS §5.2.5). An element with `itemprop` belongs to an item when it, or an
//! ancestor, has `itemscope`, or when its `id` is a token of the `itemref` of some
//! `itemscope` element — anywhere in the tree, not only an ancestor.
//!
//! The ids are collected by tree ([`Trees`]): the content of a `template` element and a
//! declarative shadow root are trees of their own, which an `itemref` does not reach out of, and
//! the elements of every tree are checked. An `itemref` that the markup does not tell may reach any element of its
//! tree that has an id, so those are not checked, and an ancestor that code may give `itemscope` (a spread
//! attribute) may be the item. The element itself is not its own item: only an ancestor counts, and an element with
//! an `itemref` is not a property of itself.
//!
//! Unlike the reference rules, TS has no pretender guard here: the selectors match a
//! pretended element with either identity (as TS `matches()` does), while the attribute
//! values are read from the pretended attributes (TS `getAttrValue()`).
//!
//! <https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute>
//! <https://html.spec.whatwg.org/multipage/microdata.html#associating-names-with-items>

use std::collections::{HashMap, HashSet};

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::get_attr_node_from_el;
use markuplint_selector::ast::SelectorList;
use markuplint_selector::{matcher, parser};
use markuplint_types::spec::types::MLMLSpec;

use crate::create_message::Kw;
use crate::helpers::{attribute_may_be_set_by_code, is_attr_unknown};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees, dom_value, dom_value_of};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct ItempropRequiresItemscope;

/// TS `ItemrefHost`: an element that may be an item with an `itemref`, the IDs it lists, and whether it may list others.
struct ItemrefHost {
    host: NodeId,
    ids: HashSet<String>,
    unknown: bool,
}

impl Rule for ItempropRequiresItemscope {
    fn id(&self) -> &'static str {
        "itemprop-requires-itemscope"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let parse = |selector| parser::parse(selector).expect("a valid built-in selector");
        let itemref_sel = parse("[itemref]");
        let itemprop = parse("[itemprop]");
        let itemscope = parse("[itemscope]");
        let matches_sel =
            |selector: &SelectorList, id: NodeId| matcher::matches(selector, arena, id, None, Some(spec), None);
        // TS `Element#mayMatch('[itemscope]')`: the element has `itemscope`, or code may give it
        let may_have_scope = |id: NodeId| matcher::may_match(&itemscope, arena, id, None, Some(spec), None);

        let trees = Trees::new(arena, spec);

        // The `itemref` hosts by tree. "The itemref attribute, if specified, must have a value that is an
        // unordered set of unique space-separated tokens" (split on ASCII whitespace, TS `splitOnAsciiWhitespace`):
        // an id that holds U+00A0 is one token, and a whitespace-only value yields none.
        //
        // An `itemref` that the markup does not tell (`is_attr_unknown`: a value known only when it is rendered, a
        // prop that a component may take for itself, a value that a spread may override), or one that is not written
        // on an element that may be an item but that code may set (`attribute_may_be_set_by_code`), may reach any
        // element of its tree that has an id, so those are not checked. The element that is an item is not one of
        // its own properties, so a host is not counted for itself.
        let mut hosts_of_tree: HashMap<TreeRoot, Vec<ItemrefHost>> = HashMap::new();
        for (el_id, el) in arena.elements() {
            if get_attr_node_from_el(el, "itemref").is_none()
                && attribute_may_be_set_by_code(el, "itemref")
                && may_have_scope(el_id)
            {
                hosts_of_tree
                    .entry(trees.root_of(el_id))
                    .or_default()
                    .push(ItemrefHost {
                        host: el_id,
                        ids: HashSet::new(),
                        unknown: true,
                    });
            }
        }
        // An `itemscope` that code may set may make an element with a written `itemref` an item
        for (host_id, host) in arena.elements() {
            if !matches_sel(&itemref_sel, host_id) || !may_have_scope(host_id) {
                continue;
            }
            let itemref = get_attr_node_from_el(host, "itemref");
            let ids = itemref.map_or_else(HashSet::new, |itemref| {
                markuplint_dom::helpers::attr_value(itemref)
                    .split(|c: char| c.is_ascii_whitespace())
                    .filter(|token| !token.is_empty())
                    .filter_map(|token| dom_value_of(itemref, token))
                    .collect()
            });
            hosts_of_tree
                .entry(trees.root_of(host_id))
                .or_default()
                .push(ItemrefHost {
                    host: host_id,
                    ids,
                    unknown: itemref.is_some_and(|itemref| is_attr_unknown(host, itemref)),
                });
        }

        let mut violations = Vec::new();
        for (node_id, el) in arena.elements() {
            if !matches_sel(&itemprop, node_id) {
                continue;
            }
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            // TS `closestMayMatch(parent, '[itemscope]')`: an ancestor, not the element itself (its own `itemscope`
            // makes it an item, not a property of one), in its tree, that has `itemscope` or that the markup does
            // not decide has it (code may give it, a spread attribute), as the markup does not tell that there is
            // no item.
            if trees.tree_ancestor_elements(node_id).any(may_have_scope) {
                continue;
            }
            let root = trees.root_of(node_id);
            let other_hosts = || {
                hosts_of_tree
                    .get(&root)
                    .into_iter()
                    .flatten()
                    .filter(|host| host.host != node_id)
            };
            let id_attr = get_attr_node_from_el(el, "id");
            let is_itemref_target = id_attr
                .and_then(dom_value)
                .is_some_and(|id| !id.is_empty() && other_hosts().any(|host| host.ids.contains(&id)));
            // Only an element with an id can be what an `itemref` refers to: one whose id the markup does not tell
            // (`is_attr_unknown`, or not written but code may set it) may have an id that any `itemref` lists
            let id_is_unknown = id_attr.map_or_else(
                || attribute_may_be_set_by_code(el, "id"),
                |id_attr| is_attr_unknown(el, id_attr),
            );
            let may_be_itemref_target = (id_attr.is_some() || id_is_unknown)
                && other_hosts().any(|host| host.unknown || (id_is_unknown && !host.ids.is_empty()));
            if is_itemref_target || may_be_itemref_target {
                continue;
            }

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: tr.finish(&tr.t(
                    "{0} must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`",
                    &[Kw::S(&tr.t("the {0}", &[Kw::S("element")]))],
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
