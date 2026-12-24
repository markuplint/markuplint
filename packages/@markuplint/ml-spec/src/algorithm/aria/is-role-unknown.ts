import type { MLMLSpec } from '../../types/index.js';

import { isWrittenAttrUnknown, mayAttrBeSetByCode } from '../dom/has-unknown-id.js';
import { getAccessibilityParentElement, rendersUnknownElement } from '../dom/tree-boundary.js';
import { XHTML_NAMESPACE } from '../../const/dom.js';
import { hasUnknownARIACondition } from './get-aria.js';

/**
 * Whether the role of the element is not known until it is rendered: its `role` attribute has a value
 * that code gives (`role={props.role}`), a spread attribute (`{...props}`) comes after its `role`
 * attribute, or it has no `role` attribute but a spread attribute: the spread may carry or override one. And whether it
 * is a component whose output is not known, for which a `role` is a prop as any other, or a cell whose table is not in
 * the markup ({@link isCellOfUnknownTable}).
 *
 * `getComputedRole` takes the code of such a value for a role that does not exist and falls back to
 * the implicit role, so a rule that judges what the role supports, deprecates or allows would judge
 * the element by a role that it may not have. That the role is not known is a decision of markuplint,
 * as it does not decide what it cannot know, and not text of a specification: the specification's
 * "Handling Author Errors" is about the tokens that the attribute has when it is rendered. The same
 * premise is at `hasElementOfUnknownId`, which lists the code that follows it:
 * a change to the criterion belongs to all of them.
 *
 * An element that has a `role` attribute written in the markup is judged by it when no spread attribute
 * comes after it: an attribute that a spread brings overrides the one written before it, as the later
 * one wins for every language that has a spread attribute (`MLAttr#isSpread`: the order is assumed, and is
 * not checked for each language), so `<div role="button" {...props}>` may have another role, while in
 * `<div {...props} role="button">` the written role is what the element has. The exception is a spread that
 * declares `MLAttr#spreadOverridesWritten` (`x-bind="obj"` of Alpine.js): it overrides the attributes
 * before it and after it, so it makes the role unknown wherever it is. A `role` that the framework
 * does not output (`role={undefined}`, `MLAttr#isAbsent`) is not returned by `getAttributeNode`, so the
 * element has no role attribute and is judged by its implicit role. Of two `role` attributes,
 * `getAttributeNode` returns the one that decides the role, the one that `getAttribute` (and so
 * `getComputedRole`) reads: the first in the HTML syntax and in Vue, the last in JSX and MDX
 * (`MLDocument#duplicateAttrPrecedence` of `@markuplint/ml-core`).
 *
 * The spread is read by `MLElement#attributeMayBeSetByCode`, which reads `el.attributes` as the role is read by
 * `getAttributeNode`, so that both follow a pretender: `MLElement#hasSpreadAttr` reads the attributes that are
 * written on the element itself and does not, which is why it is not used here. The same method says that the
 * element that a component's bare `as` attribute names may have a role that is not written, and a written role of
 * it is a prop that the component may take for itself (`MLAttr#mayBeConsumed`): neither is known.
 *
 * @param specs - The full markup language specification
 * @param el - The element
 * @returns `true` if the role of the element is not known
 */
export function isRoleUnknown(
	specs: MLMLSpec,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (rendersUnknownElement(el)) {
		return true;
	}
	return el.getAttributeNode('role')
		? isWrittenAttrUnknown(el, 'role')
		: // The implicit role of an element is decided by conditions on its attributes (`input[type=checkbox]`)
			mayAttrBeSetByCode(el, 'role') || hasUnknownARIACondition(specs, el) || isCellOfUnknownTable(el);
}

/**
 * Whether the element is a cell of which the markup does not have the table: a component that renders a row
 * (`<tr><td>`) is written without what it is placed in. The role of a cell is decided by that of its table, so it is not
 * known, unless the row is in an element that is no part of a table.
 *
 * @see https://w3c.github.io/html-aam/#el-td
 */
function isCellOfUnknownTable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	if (el.namespaceURI !== XHTML_NAMESPACE || !['td', 'th'].includes(el.localName)) {
		return false;
	}
	let parent = getAccessibilityParentElement<Element>(el);
	while (parent && ['tr', 'tbody', 'thead', 'tfoot'].includes(parent.localName)) {
		parent = getAccessibilityParentElement<Element>(parent);
	}
	return !parent || rendersUnknownElement(parent);
}
