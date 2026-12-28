import type { MLChildNode } from '../node/child-node.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { isFlattened, rendersSomething } from './child-nodes.js';
import { getDOMValue, keepsLightChildren } from './tree-scope.js';

/**
 * @module
 *
 * Which slot the nodes written in a component are passed to. The parser of a language tells it for a component
 * (`MLASTElement#slotTarget`, `MLASTElement#childrenSlotTarget`, `MLASTPreprocessorSpecificBlock#slotTarget`), and a
 * child of a custom element has the `slot` attribute of HTML. Neither depends on what a pretender says of the child.
 *
 * A pretender tells the place of the default slot alone (`{ slot: true }`), so what is passed to another one is kept
 * apart from it.
 */

/**
 * The nodes written in a component, by the slot that they are passed to.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
type GivenNodes<T extends RuleConfigValue, O extends PlainData> = {
	/** What the default slot renders */
	readonly toDefaultSlot: readonly MLChildNode<T, O>[];
	/** What each other slot renders. Two names that are written as code are taken for two slots, as they may be. */
	readonly toOtherSlots: readonly (readonly MLChildNode<T, O>[])[];
	/** What is rendered by the slot that each child node of the component is passed to */
	readonly bySlot: ReadonlyMap<MLNode<T, O>, readonly MLChildNode<T, O>[]>;
};

/**
 * What tells a slot from the others of a component: its name, or a symbol of its own for the default one and for one
 * whose name is written as code.
 */
type SlotKey = string | symbol;

const DEFAULT_SLOT = Symbol('default');

/**
 * It is what is written, so it is the same however the elements are read at the moment (`as-written.ts`). Each list has to be
 * the same object every time: `PretenderSlotContent#unknownWrappers` finds the element of a slot by it.
 */
const givenNodesOf = new WeakMap<MLElement<any, any>, GivenNodes<any, any>>();

/**
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param host - A component, or a custom element
 * @returns The nodes that are written in it, by slot
 */
export function getGivenNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): GivenNodes<T, O> {
	const kept = givenNodesOf.get(host);
	if (kept) {
		return kept;
	}
	const slots = new Map<SlotKey, MLChildNode<T, O>[]>([[DEFAULT_SLOT, []]]);
	const bySlot = new Map<MLNode<T, O>, readonly MLChildNode<T, O>[]>();
	const isCustomElement = keepsLightChildren(host);
	const slotOfHost = toKeyOfTarget(host.childrenSlotTarget);
	for (const child of host.getPureChildNodes()) {
		const target =
			child.is(child.ELEMENT_NODE) || child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK)
				? child.slotTarget
				: undefined;
		const key = isCustomElement
			? toKeyOfAttribute(getSlotAttributeOf(child))
			: target === undefined
				? slotOfHost
				: toKeyOfTarget(target);
		const nodes = slots.get(key) ?? [];
		slots.set(key, nodes);
		nodes.push(...getPassedNodes(child));
		bySlot.set(child, nodes);
	}
	const toDefaultSlot = slots.get(DEFAULT_SLOT) ?? [];
	slots.delete(DEFAULT_SLOT);
	const given = { toDefaultSlot, toOtherSlots: [...slots.values()], bySlot };
	givenNodesOf.set(host, given);
	return given;
}

/**
 * What is rendered by the slot that a node is passed to, the node included.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node that is written in the component, at any depth
 * @param host - The component
 * @returns The nodes: the same array for each node that is passed to one slot
 */
export function getNodesOfSameSlot<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: MLElement<T, O>,
): readonly MLChildNode<T, O>[] {
	let child = node;
	for (
		let parent = child.syntacticalParentNode;
		parent && parent !== host && !parent.is(parent.DOCUMENT_NODE);
		parent = child.syntacticalParentNode
	) {
		child = parent;
	}
	return getGivenNodes(host).bySlot.get(child) ?? [];
}

/**
 * The string that the DOM has for an attribute that names a slot.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - The element
 * @param name - The attribute name (`name` of a `slot`, `slot` of a slottable)
 * @returns The name, `''` when it is missing, or `null` when it is written as code
 */
export function getSlotName<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
	name: 'name' | 'slot',
): string | null {
	// An attribute that has no name node is a spread (`{...props}`), which may set it
	if (el.attributes.some(attr => !attr.nameNode)) {
		return null;
	}
	const attr = el.getAttributeNode(name);
	if (!attr || attr.isAbsent) {
		return '';
	}
	return getDOMValue(attr);
}

/**
 * The nodes that a slot renders for a child node of the component. A `{#snippet}` of Svelte, which renders nothing where
 * it is written, passes what is in it.
 */
function getPassedNodes<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: MLChildNode<T, O>,
): Iterable<MLChildNode<T, O>> {
	return passesItsContent(child) ? child.getPureChildNodes() : [child];
}

/**
 * Whether a node is a block that passes what is in it to a slot, and renders nothing where it is written: no fragment, but
 * one that is rendered where other code asks for it (`MLBlock#rendersChildNodes`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A child node of a component
 * @returns `true` for a `{#snippet}` of Svelte, and for the tag that ends it
 */
export function passesItsContent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): boolean {
	return (
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) &&
		node.slotTarget !== undefined &&
		node.rendersChildNodes === 'together' &&
		!isFlattened(node)
	);
}

/**
 * The name of the slot that the nodes of a custom element are assigned to by the `slot` attribute: that of an element, and
 * that of all the elements in what the language renders away.
 *
 * An element is read as it is written. One that a pretender is for is a custom element, which the browser has with its
 * attributes, or a component, of which it is not told what it does with a `slot`.
 *
 * @returns `''` for the default slot, and `null` when it is written as code, or the elements do not have the same one
 */
function getSlotAttributeOf<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): string | null {
	if (node.is(node.ELEMENT_NODE)) {
		return node.readAsWritten(() =>
			node.isRenderedAway ? getSlotAttributeOfChildren(node) : getSlotName(node, 'slot'),
		);
	}
	return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) ? getSlotAttributeOfChildren(node) : '';
}

function getSlotAttributeOfChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLChildNode<T, O>,
): string | null {
	const names = new Set(
		[...node.getPureChildNodes()].filter(child => rendersSomething(child)).map(child => getSlotAttributeOf(child)),
	);
	const [name = ''] = names;
	return names.size > 1 ? null : name;
}

function toKeyOfAttribute(name: string | null): SlotKey {
	return name === '' ? DEFAULT_SLOT : (name ?? Symbol('code'));
}

function toKeyOfTarget(target: string | null | undefined): SlotKey {
	return target === undefined || target === 'default' ? DEFAULT_SLOT : (target ?? Symbol('code'));
}
