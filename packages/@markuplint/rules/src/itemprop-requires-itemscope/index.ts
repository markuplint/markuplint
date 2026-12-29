import { createRule } from '@markuplint/ml-core';
import { splitOnAsciiWhitespace } from '@markuplint/shared';

import { closestMayMatch, getDOMValue, isAttrUnknown } from '../helpers.js';

import meta from './meta.js';

/**
 * Rule that requires every `itemprop` to belong to an item.
 *
 * The `itemprop` attribute is defined in HTML LS §5.2.3 ("Names: the
 * itemprop attribute"). The conformance constraint behind this rule sits
 * under §5.2.5: a document must not contain an `itemprop` element that
 * would not be found to be a property of any of its items. Practically,
 * an element with `itemprop` belongs to an item when one of the following
 * is true:
 *
 * - it has an ancestor element with an `itemscope` attribute, or
 * - its `id` is referenced by some `itemscope` element's `itemref` token list.
 *
 * Either path makes the element part of an item; without either, the
 * `itemprop` is orphaned and contributes no property to any item.
 *
 * @see https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute
 * @see https://html.spec.whatwg.org/multipage/microdata.html#associating-names-with-items
 */
/** An element that may be an item with an `itemref`, the IDs it lists, and whether it may list others */
type ItemrefHost = {
	readonly host: object;
	readonly ids: ReadonlySet<string>;
	readonly unknown: boolean;
};

export default createRule<boolean, null>({
	meta,
	verify({ document, report, t }) {
		// Build the set of element ids referenced by some `[itemscope] [itemref]`.
		// HTML LS does not require `itemref` to point to a descendant — any
		// element in the same tree may be claimed via id, so we collect ids
		// once and then check each `[itemprop]` against the union set.
		// `itemref="  "` (whitespace-only) yields zero tokens and contributes
		// no entries to the set; orphans referencing such a host stay orphans.
		// The ids are collected by tree: the content of a `template` element and a declarative shadow
		// root are trees of their own, which an `itemref` does not reach out of, and the elements of
		// every tree are checked.
		// An `itemref` that the markup does not tell (`isAttrUnknown`: a value known only when it is rendered, a prop
		// that a component may take for itself, a value that a spread may override), or one that is not written on an
		// element that may be an item but that code may set (`MLElement#attributeMayBeSetByCode`), may reach any
		// element of its tree that has an id, so those are not checked.
		// The element that is an item is not one of its own properties: an item and the elements that its `itemref`
		// lists are what make an element a property, so the element itself is not counted
		const hostsOfTree = new Map<object, ItemrefHost[]>();
		const hostsOf = (root: object) => {
			let hosts = hostsOfTree.get(root);
			if (!hosts) {
				hosts = [];
				hostsOfTree.set(root, hosts);
			}
			return hosts;
		};
		for (const el of document.deepQuerySelectorAll('*')) {
			if (!el.hasAttribute('itemref') && el.attributeMayBeSetByCode('itemref') && el.mayMatch('[itemscope]')) {
				hostsOf(el.getRootNode()).push({ host: el, ids: new Set(), unknown: true });
			}
		}
		// An `itemscope` that code may set (`Element#mayMatch`) may make an element with a written `itemref` an item
		for (const host of document.deepQuerySelectorAll('[itemref]')) {
			if (!host.mayMatch('[itemscope]')) continue;
			const itemref = host.getAttributeNode('itemref');
			const ids = new Set<string>();
			for (const token of splitOnAsciiWhitespace(itemref?.value ?? '')) {
				const id = getDOMValue(itemref, token);
				if (id != null) ids.add(id);
			}
			hostsOf(host.getRootNode()).push({ host, ids, unknown: !!itemref && isAttrUnknown(itemref) });
		}

		const itempropEls = document.deepQuerySelectorAll('[itemprop]');
		for (const el of itempropEls) {
			if (el.rule.disabled) {
				continue;
			}
			// An ancestor, not the element itself: its own `itemscope` makes it an item, not a property of one
			const parent = el.treeParentElement;
			const hasAncestorScope = !!parent && closestMayMatch(parent, '[itemscope]');
			const otherHosts = (hostsOfTree.get(el.getRootNode()) ?? []).filter(({ host }) => host !== el);
			const idAttr = el.getAttributeNode('id');
			const id = getDOMValue(idAttr);
			const isItemrefTarget = id != null && id !== '' && otherHosts.some(({ ids }) => ids.has(id));
			// Only an element with an id can be what an `itemref` refers to: one whose id the markup does not tell
			// (`isAttrUnknown`, or not written but code may set it) may have an id that any `itemref` lists
			const idIsUnknown = idAttr ? isAttrUnknown(idAttr) : el.attributeMayBeSetByCode('id');
			const mayBeItemrefTarget =
				(idAttr != null || idIsUnknown) &&
				otherHosts.some(({ ids, unknown }) => unknown || (idIsUnknown && ids.size > 0));
			// What is rendered in another place than the one where it is written may be in an item there
			if (!hasAncestorScope && !isItemrefTarget && !mayBeItemrefTarget && !el.isRenderedElsewhere) {
				report({
					scope: el,
					message: t(
						'{0} must belong to an item via an ancestor `itemscope` or be referenced by an `itemref`',
						t('the {0}', 'element'),
					),
				});
			}
		}
	},
});
