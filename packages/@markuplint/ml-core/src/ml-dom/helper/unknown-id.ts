import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { keepAsRead } from './as-written.js';
import { mayBeAbsentWith } from './conditional-block.js';
import { getPretenderDeclaredElements } from './declared-elements.js';
import { getReferencedElement } from './id-reference.js';
import { getMarkupPiece } from './markup-piece.js';
import { getDOMValue } from './tree-scope.js';
import { rendersUnknownNode } from './unknown-content.js';

/**
 * @module
 *
 * Which trees may hold an element whose `id` the markup does not tell, and which may hold a `label` that refers to one
 * ({@link treeMayHoldLabelOfUnknownId}).
 *
 * An id is resolved in the tree of the reference (`getRootNode()`), and the tree is known only to the
 * extent that the markup shows it. A tree has such an element when it has one of:
 *
 * - an element whose `id` is a value that code gives (`<h2 id={x}>`);
 * - an element that has a spread attribute that may carry or override the `id`: one after the `id`
 *   attribute, or one without an `id` attribute (`<h2 {...props}>`; a block of a template language in the
 *   place of an attribute, `<h2 <?= $attrs ?>>`, is one too). One before it is overridden by it
 *   (`<h2 {...props} id="a">` has the id `a`), as the later attribute wins for every language that has a
 *   spread attribute (`MLAttr#isSpread`). A spread of a language where the object overrides the
 *   attributes wherever they are written (`MLAttr#spreadOverridesWritten`, Alpine.js) is counted wherever it is;
 * - an element whose attribute replaces its children with markup that the template does not show
 *   (`MLAttr#isInnerHTML`: `v-html`, `x-html`, `dangerouslySetInnerHTML`);
 * - a component that no pretender resolved (`MLElement#isUnresolvedComponent`), which renders what is not
 *   known. A component that the language says renders what it is given (`MLParser#isPassThroughComponent`,
 *   Vue's built-in components) holds the elements that the markup shows, so it is not counted;
 * - a custom element name (`<my-comp>`) in a language that resolves it to a component unless the project says
 *   it is a custom element (`MLElement#tagNameKind` is `component`: Vue, whose `compilerOptions.isCustomElement`
 *   markuplint does not know). A component or a custom element, what it renders is not known from the markup;
 * - a pretender that renders something that is not known (`rendersUnknownNode`), the children that a spread or an
 *   attribute may give the component included (`MLParser#hasChildrenProp`): the entries of `contents` that are
 *   elements are known, so what they declare stays decidable (see the next item for an entry that is not);
 * - an element that a pretender declares (`getPretenderDeclaredElements`: a slot wrapper, an entry of
 *   `contents` at any depth) that is one of the above: an `id` that is `{ dynamic: true }`, a spread attribute that
 *   the component writes on it (`dynamicAttrs`) or that is taken over from the usage site (`inheritAttrs`), a
 *   component name, something among its children that is not known;
 * - a block of a template language or an expression (`{children}`, `{cond && <i />}`) that is not read
 *   (`MLBlock#isUnread`), which can output any element. What any other block holds is a node of the tree
 *   itself, so it is read as any other;
 * - the `slot` of a framework (`MLParser#slotElement` is `'framework'`: Vue, Svelte, Astro), which renders
 *   what the component is given. The HTML `slot` places the nodes of the tree of its shadow host, so it
 *   brings none into its own.
 *
 * Not another attribute whose value is code: `class={x}` cannot give an id.
 *
 * That is a decision of markuplint, as it does not decide what it cannot know, and not text of a
 * specification. The items about a spread attribute, a component that no pretender resolved and a custom element
 * name that a language resolves to a component are `MLElement#mayHaveUnknownAttribute('id')`, which the heading
 * rules ask of `headingoffset` and `headingreset`: a change to them belongs to both. The criterion is read through
 * `hasElementOfUnknownId` of `@markuplint/ml-spec`, which lists the code that follows it: a change to it belongs to
 * all of them.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute
 */

/**
 * The trees of each document that may hold such an element. The nodes of a document do not change after it
 * is parsed, so the answer is kept.
 */
const cache = new WeakMap<object, ReadonlySet<object>>();
const cacheOfLabels = new WeakMap<object, ReadonlySet<object>>();

/**
 * Whether the tree of the node may hold an element whose `id` the markup does not tell.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node of the document
 * @returns `true` if the tree that the node is in may hold such an element
 */
export function treeMayHoldUnknownId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	const document = node.ownerMLDocument;
	return keepAsRead(cache, document, document, () => collectTrees(document, mayBringUnknownId)).has(
		node.getRootNode(),
	);
}

/**
 * Whether the tree of the node may hold a `label` that refers to an element whose `id` the markup does not tell. It is
 * true when the tree has one of:
 *
 * - a `label` whose `for` is not known, or that refers to an element that is not always there with it: none has the id, or
 *   the one that has it is in a branch or in another component of the file
 * - what may render a `label`, given the same id by code (`<Label htmlFor={id}>`, `<Field label="a">`, `{label}`): the
 *   items above that say nothing of an `id`
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node of the document
 * @returns `true` if the tree that the node is in may hold such a `label`
 */
export function treeMayHoldLabelOfUnknownId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	const document = node.ownerMLDocument;
	return keepAsRead(cacheOfLabels, document, document, () => collectTrees(document, mayBringLabelOfUnknownId)).has(
		node.getRootNode(),
	);
}

function collectTrees<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: MLDocument<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	mayBring: (node: MLNode<T, O>) => boolean,
): ReadonlySet<object> {
	const trees = new Set<object>();
	for (const node of document.nodeList) {
		if (mayBring(node)) {
			trees.add(node.getRootNode());
		}
	}
	return trees;
}

function mayBringUnknownId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return node.isUnread;
	}
	if (!node.is(node.ELEMENT_NODE)) {
		return false;
	}

	const idAttr = node.getAttributeNode('id');
	if (idAttr?.isDynamicValue) {
		return true;
	}

	// An element can write `id` twice (`id="a" :id="x"`): the later one wins in the languages that have
	// a spread attribute, so a dynamic one among them is not known.
	// `attributes` follows a pretender, so it is the element that the id would be on
	const attrs = node.attributes;
	if (attrs.some(attr => attr.nameKey === 'id' && !attr.isAbsent && attr.isDynamicValue)) {
		return true;
	}

	// A spread after the `id` (or with none), a component whose output is not known, and a custom element name that
	// a language resolves to a component: what the markup tells of the `id` is not what the element has
	if (node.mayHaveUnknownAttribute('id')) {
		return true;
	}

	return mayBringUnknownElement(node, mayBringUnknownId);
}

function mayBringLabelOfUnknownId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
): boolean {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return node.isUnread && node.rendersUnknownElement !== false;
	}
	if (!node.is(node.ELEMENT_NODE)) {
		return false;
	}
	return (
		node.rendersUnknownElement ||
		(node.matches('label') && mayLabelUnknownId(node)) ||
		mayBringUnknownElement(node, mayBringLabelOfUnknownId)
	);
}

function mayLabelUnknownId<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	label: MLElement<T, O>,
): boolean {
	const attr = label.getAttributeNode('for');
	if (attr?.isDynamicValue || label.mayHaveUnknownAttribute('for')) {
		return true;
	}
	const id = getDOMValue(attr);
	if (!id) {
		// A pretender does not say that the component it is for takes a `for`
		return !attr && label.pretenderContext?.type === 'pretender';
	}
	const labeled = getReferencedElement(label, id);
	return !labeled || getMarkupPiece(labeled) !== getMarkupPiece(label) || mayBeAbsentWith(labeled, label);
}

/** Whether an element brings one to the tree that the markup does not show */
function mayBringUnknownElement<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	mayBring: (node: MLNode<T, O>) => boolean,
): boolean {
	if (el.attributes.some(attr => attr.isInnerHTML === true && !attr.isAbsent)) {
		return true;
	}

	if (rendersUnknownNode(el)) {
		return true;
	}

	// What a pretender declares is in the tree as well, and what it brings is read as any other element
	const declared = getPretenderDeclaredElements(el);
	if (declared && [...declared.before, ...declared.after].some(child => mayBring(child))) {
		return true;
	}

	return el.localName === 'slot' && el.ownerMLDocument.slotElement === 'framework';
}
