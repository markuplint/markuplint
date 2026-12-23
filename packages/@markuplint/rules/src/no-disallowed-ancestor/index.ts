import type { PlainData } from '@markuplint/ml-config';
import type { Element, RuleConfigValue } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, getSpecByTagName } from '@markuplint/ml-spec';

import { isAttrUnknown } from '../helpers.js';

import meta from './meta.js';

import { hasText } from '@markuplint/shared';

/**
 * Checks the ancestors of an element against its content model, which holds them in two forms
 * that this rule reads together: `forbiddenAncestors` (a deny list, any one match is a violation)
 * and `permittedAncestors` (an allow list, an ancestor that matches none is a violation).
 * The walk goes up from the parent and reports the nearest ancestor that violates, once.
 *
 * It does not enter the content of a `template` element, and it does not judge a node that is not
 * an element of the document (a fragment, a `template` that a template engine drops): see
 * {@link getAncestorKind}.
 *
 * An entry that uses `:aria(has no name)` or `:aria(has name)` is judged by the name of the ancestor.
 * Where the name is not known until it is rendered (an `aria-label` or `title` that the markup does not
 * tell: a value known only when it is rendered, a prop that a component may take for itself, one that a spread may
 * override or set; an `aria-labelledby` that may refer to an element the markup does not tell, or that a spread may
 * set; a name in a branch of a conditional block), the ancestor may have a name or not, and markuplint does not
 * decide what it cannot know: an entry of `permittedAncestors` matches it when it matches under either reading, and
 * an entry of `forbiddenAncestors` when it matches under both. So `<form aria-label={x}><main>` and
 * `<form aria-labelledby={id}><main>` are not reported, as `x` or the element of `id` may be empty at
 * runtime and the form then has no name.
 */
export default createRule({
	meta: meta,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			const contentModel = getSpecByTagName(document.specs.specs, el.localName, el.namespaceURI)?.contentModel;
			const forbiddenAncestors = contentModel?.forbiddenAncestors ?? [];
			const permittedAncestors = contentModel?.permittedAncestors;
			if (forbiddenAncestors.length === 0 && !permittedAncestors) {
				return;
			}
			// The name of an ancestor is computed only for an element whose entries ask for it
			const asksName = [...forbiddenAncestors, ...(permittedAncestors ?? [])].some(selector =>
				/:aria\(/i.test(selector),
			);
			let ancestor = el.parentElement;
			while (ancestor) {
				const kind = getAncestorKind(ancestor);
				if (kind === 'template-content') {
					break;
				}
				if (kind === 'transparent') {
					ancestor = ancestor.parentElement;
					continue;
				}
				const current = ancestor;
				const reads = asksName ? readingsOfName(current) : [asIs];
				if (
					forbiddenAncestors.some(selector =>
						reads.every(read => current.renderedMatchState(read(selector)) === 'matched'),
					) ||
					(permittedAncestors &&
						!permittedAncestors.some(selector =>
							reads.some(read => matchesPermitted(current, read(selector))),
						))
				) {
					report({
						scope: el,
						message: t(
							'{0} must not appear as a descendant of {1}',
							t('the "{0*}" {1}', el.localName, 'element'),
							t('the "{0*}" {1}', ancestor.localName, 'element'),
						),
					});
					break;
				}
				ancestor = ancestor.parentElement;
			}
		});
	},
});

/**
 * What `ancestor` is for the walk up the tree.
 *
 * - `template-content`: an HTML `template` element (`isHTMLTemplateElement`). The elements in its
 *   content belong to a separate `DocumentFragment`, so they have no ancestors in the document:
 *   `<section><template><main></main></template></section>` has a `main` element with none.
 *   markuplint holds the content as children of the `template` element, so the walk stops here.
 *   A `template` of a framework that puts the children in the element itself (React, Vue: the
 *   `templateContent` of its spec or of its parser) is an `element` below: the children are in the document.
 * - `transparent`: a node that is not an element of the document (`MLElement#isRenderedAway`), which
 *   the walk skips as if it were not there and does not judge.
 * - `element`: any other element.
 *
 * The content of a declarative shadow root (`<template shadowrootmode>`) is `template-content` too,
 * as the element is an HTML `template` element (`isHTMLTemplateElement` does not read `shadowrootmode`):
 * the walk does not go on to the host or to the ancestors of the host. The content models that
 * this rule reads limit the ancestor elements (the `main` element's, for one), and the DOM's
 * ancestor does not include the host of a shadow tree: it is the shadow-including ancestor
 * that does. So `<article><div><template shadowrootmode="open"><main></main></template></div></article>`
 * has a `main` element with no `article` above it, which is a decision and not an accident. The rules
 * about the accessibility tree (`require-parent-role`, `require-accessible-name`, ...) go on to the
 * host, as the accessibility tree is built from the flat tree; this rule is not about it.
 *
 * > An object A is a shadow-including ancestor of an object B, if and only if B is a shadow-including descendant of A.
 *
 * @see https://dom.spec.whatwg.org/#concept-shadow-including-ancestor
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
 */
function getAncestorKind<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element<T, O>,
): 'template-content' | 'transparent' | 'element' {
	if (ancestor.isRenderedAway) {
		return 'transparent';
	}
	return ancestor.isHTMLTemplateElement ? 'template-content' : 'element';
}

/**
 * Whether `ancestor` matches an entry of `permittedAncestors`.
 *
 * `#custom` is not a selector: the element decides it, as the `:model()` pseudo-class does
 * for the `#custom` of a content model category (`isCustomElement` follows the pretender).
 * It is read only here: in `forbiddenAncestors` every entry is a selector, so `#custom` there
 * is an id selector.
 */
function matchesPermitted<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element<T, O>,
	selector: string,
): boolean {
	return selector === '#custom' ? ancestor.isCustomElement : ancestor.renderedMatchState(selector) !== 'unmatched';
}

const asIs = (selector: string) => selector;

/**
 * The ways to read an entry for the name of `ancestor`: as it is, and, when the name is not known until
 * it is rendered, with `:aria(has name)` and `:aria(has no name)` swapped, which is the other way the
 * name may turn out. An entry that does not ask for the name reads the same in both.
 *
 * @param ancestor - The element whose name an entry may ask for
 * @returns The functions that turn an entry into the entry as read
 */
function readingsOfName<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element<T, O>,
): readonly ((selector: string) => string)[] {
	return isNameUnknown(ancestor) ? [asIs, swapNameQuery] : [asIs];
}

/**
 * Whether the name of `ancestor` is not known until it is rendered. It is when
 *
 * - the name is empty as written and may be in a branch of a conditional block or in an element that
 *   `aria-labelledby` refers to (`MLElement#mayHaveAccessibleName`, which a change to the sources of an
 *   unknown name goes to first), or
 * - `aria-labelledby` is not known (`isAttrUnknown`: a value known only when it is rendered, a prop that a
 *   component may take for itself, a value that a spread may override), or it is not written but code may set it
 *   (`MLElement#attributeMayBeSetByCode`) and name the element first, or
 * - `aria-label` is not known and `aria-labelledby` is not there to name the element first, or `title` is
 *   not known and neither of them is: the computation reads the value that is there as a name, and it may
 *   be empty at runtime or not be there.
 *
 * @param ancestor - The element whose name an entry may ask for
 * @returns `true` if the element may have a name or not
 */
function isNameUnknown<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ancestor: Element<T, O>,
): boolean {
	const labelledby = ancestor.getAttributeNode('aria-labelledby');
	const label = ancestor.getAttributeNode('aria-label');
	if (labelledby ? isAttrUnknown(labelledby) : ancestor.attributeMayBeSetByCode('aria-labelledby')) {
		return true;
	}
	if (!labelledby && label && isAttrUnknown(label)) {
		return true;
	}
	const title = ancestor.getAttributeNode('title');
	if (!labelledby && !label && title && isAttrUnknown(title)) {
		return true;
	}
	return (
		!hasText(ancestor.getAccessibleName(ARIA_RECOMMENDED_VERSION)) &&
		ancestor.mayHaveAccessibleName(ARIA_RECOMMENDED_VERSION)
	);
}

/**
 * Swaps `:aria(has name)` and `:aria(has no name)` of a selector, with or without a version
 * (`:aria(has name|1.2)`). It swaps every such query of the selector at once, so it reads an entry that
 * asks for the name once: that is what the entries of the content models are (`form:aria(has no name)`),
 * and an entry that combines two queries (`:not(:aria(has name))` with another) is read as its opposite,
 * not as each of the outcomes.
 */
function swapNameQuery(selector: string): string {
	return selector.replaceAll(/:aria\(\s*has\s+(no\s+)?name/gi, (_, no: string | undefined) =>
		no ? ':aria(has name' : ':aria(has no name',
	);
}
