import type { PlainData } from '@markuplint/ml-config';
import type { Attr, ChildNode, Document, Element, RuleConfigValue } from '@markuplint/ml-core';

import {
	expandConditionalBlocks,
	getRenderedChildren,
	getRenderedChildrenOfEveryBranch,
	isPretenderDeclaredElement,
	rendersSomething,
	tellsChildren,
	withPretenderDeclaredElements,
} from '@markuplint/ml-core';

import { contentIsGivenByAttr, contentIsReplacedByAttr } from './helpers.js';

/**
 * The elements to judge by what they hold: those that match a selector in every tree of the document, and among the
 * elements that a component renders the children given to it in (the innermost, and those around it). Those that the
 * rule is off for are among them: what an element holds may have a setting of its own (`getReportScope` of the helpers).
 *
 * What an element of the second kind holds is written where the component is used, so it is judged there as the element
 * that the component stands for is; no walk of the document meets it, as it is in no `nodeList`. The other elements that
 * a component renders hold nothing that the usage site writes, so they are judged in the file of the component. One that
 * may not be rendered there is left out ({@link isKnownToBeRendered}).
 *
 * What is wrong with one is reported on the component, whose setting of the rule it has ({@link getReportedNode}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param document - The document
 * @param selector - A selector
 * @returns The elements, an element of a component after the component
 */
export function selectContentOwners<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
	selector: string,
): readonly Element<T, O>[] {
	return document.deepQuerySelectorAll('*').flatMap(el => {
		const owners = [el];
		const context = el.pretenderContext;
		if (context?.type === 'pretender') {
			let wrapper = context.slotContent?.wrapper;
			while (wrapper && isPretenderDeclaredElement(wrapper)) {
				owners.splice(1, 0, wrapper);
				wrapper = wrapper.parentElement;
			}
		}
		return owners.filter(owner => owner.matches(selector) && isKnownToBeRendered(owner));
	});
}

/**
 * The elements that match a selector in every tree of the document, in the order of the markup, with those that
 * components render by themselves in the place where they render them: what a rule reads that judges an element by the
 * others of its tree (the heading before a heading, a second `main`), as a page has them all. One of the second kind that
 * may not be rendered there is left out ({@link isKnownToBeRendered}).
 *
 * What is wrong with one of the second kind is reported on the component ({@link getReportedNode}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param document - The document
 * @param selector - A selector
 * @returns The elements
 */
export function selectRenderedElements<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<T, O>,
	selector: string,
): readonly Element<T, O>[] {
	return withPretenderDeclaredElements(document.deepQuerySelectorAll('*')).filter(
		el => el.matches(selector) && isKnownToBeRendered(el),
	);
}

/**
 * Whether an element is one that the page has as far as the markup tells. One that a component renders by itself on a
 * condition (`optional` of its pretender) may not be: what decides it is given where the component is used
 * (`<Page noMain>`), and the pretender does not tell how. It is one when what is given to the component is rendered in
 * it and nowhere else, as what is written in a condition is taken as rendered.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns `true` if a rule may judge or count it where the component is used
 */
export function isKnownToBeRendered<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	const component = getReportedNode(el);
	return (
		component === el ||
		el.isRenderedWith(component) === 'always' ||
		[...component.childNodes].some(given => rendersSomething(given) && el.isRenderedWith(given) === 'always')
	);
}

/**
 * The child nodes of the element that `el` stands for, as they are rendered (`getRenderedChildren` of
 * `@markuplint/ml-core`), without what the framework moves to the `<head>` ({@link withoutMovedToHead}).
 *
 * A rule that asks what an element holds reads them, as `childNodes` of a component has only what the usage site writes.
 * Whether they are all of its children is {@link tellsRenderedChildren}. There are none when an attribute gives others in
 * their place (`v-html`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns The child nodes
 */
export function getUnmovedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): readonly ChildNode<T, O>[] {
	return contentIsReplacedByAttr(el, 'element') ? [] : withoutMovedToHead(el, getRenderedChildren(el));
}

/**
 * The nodes of {@link getUnmovedChildren}, with those of every branch of a conditional block in the place of the
 * block, as if every branch were rendered at once (`getRenderedChildrenOfEveryBranch` of `@markuplint/ml-core`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns The nodes, none of which is a conditional block
 */
export function getUnmovedChildrenOfEveryBranch<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): readonly ChildNode<T, O>[] {
	return contentIsReplacedByAttr(el, 'element') ? [] : withoutMovedToHead(el, getRenderedChildrenOfEveryBranch(el));
}

/**
 * The nodes that have the parent of an element where it is rendered, itself included, in the order that they are
 * rendered in (`MLElement#treeSiblings`), without what the framework moves to the `<head>`
 * ({@link withoutMovedToHead}). Those of every branch of a conditional block are among them, so a rule asks which of
 * them are rendered with the element (`MLNode#isRenderedWith`).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element
 * @returns The nodes, or none when the element has no parent element
 */
export function getRenderedSiblings<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): readonly ChildNode<T, O>[] {
	const parent = el.treeParentElement;
	const siblings = parent ? withoutMovedToHead(parent, el.treeSiblings ?? []) : [];
	return siblings.includes(el) ? siblings : [];
}

/**
 * Whether the markup and the pretenders tell every child that {@link getUnmovedChildrenOfEveryBranch} gives, those of a
 * fragment pretender among them included. They do not when an attribute gives the content (`contentIsGivenByAttr` of the
 * helpers). A block of template syntax is a child itself, and is not asked for here.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param el - An element of the markup, or one that a pretender declares
 * @returns `true` if the lack of a child is one of the element
 */
export function tellsRenderedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<T, O>,
): boolean {
	return tellsChildren(el) && !contentIsGivenByAttr(el, 'element') && !hasUnknownFragment(el.childNodes);
}

/**
 * Whether a fragment pretender among the nodes, or in a branch of a conditional block among them, contributes something
 * that its pretender does not tell.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param nodes - Nodes of the markup
 * @returns `true` if one may render, in its place, a node that is not known
 */
export function hasUnknownFragment<T extends RuleConfigValue, O extends PlainData>(
	nodes: Iterable<ChildNode<T, O>>,
): boolean {
	return expandConditionalBlocks(nodes).some(node => isFragmentPretender(node) && !tellsRenderedChildren(node));
}

/**
 * Leaves out what the framework moves out of `parent`: the spec of the framework lists the elements
 * it places in the `<head>` wherever they are written (`movedToHead`), so what `parent` contains in
 * the DOM does not include them. The `<head>` itself keeps them: that is where they are placed.
 *
 * It is asked of the element that the children belong to, after the fragments among them are expanded: what a
 * fragment contributes belongs to its parent, so it is the parent that decides whether it is moved, not the fragment.
 *
 * @see MLMLSpec.movedToHead in `@markuplint/ml-spec`
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param parent - An element
 * @param children - Its children
 * @returns The children that stay in it
 */
export function withoutMovedToHead<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element<T, O>,
	children: readonly ChildNode<T, O>[],
): readonly ChildNode<T, O>[] {
	const selectors = parent.ownerMLDocument.specs.movedToHead;
	if (!selectors || parent.localName === 'head') {
		return children;
	}
	return children.filter(
		child => !child.is(child.ELEMENT_NODE) || !selectors.some(selector => child.mayMatch(selector)),
	);
}

/**
 * A violation on a node that only the pretender renders (`contents`) is reported
 * on the component that renders it: the node does not exist in the source.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param node - A node
 * @returns The node, or the component that renders it
 */
export function getReportedNode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<T, O>,
): Element<T, O>;
export function getReportedNode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): ChildNode<T, O>;
export function getReportedNode<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): ChildNode<T, O> {
	if ((node.is(node.ELEMENT_NODE) || node.is(node.TEXT_NODE)) && node.pretenderContext?.type === 'origin') {
		return node.pretenderContext.origin;
	}
	return node;
}

/**
 * What a violation of an attribute is reported on: the attribute, or the component that renders the element of the
 * attribute by itself ({@link getReportedNode}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param attr - An attribute
 * @returns The attribute, or the component
 */
export function getReportedAttr<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: Attr<T, O>,
): Attr<T, O> | Element<T, O> {
	const scope = getReportedNode(attr.ownerElement);
	return scope === attr.ownerElement ? attr : scope;
}

/**
 * Whether one component renders the two elements by itself: what is wrong between them is so in the file of the
 * component, whatever the usage site gives.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param one - An element
 * @param other - Another element
 * @returns `true` if a rule that judges them in the file of the component need not do so where it is used
 */
export function areRenderedByOneComponent<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	one: Element<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	other: Element<T, O>,
): boolean {
	const component = getReportedNode(one);
	return component !== one && component !== other && component === getReportedNode(other);
}

function isFragmentPretender<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<T, O>,
): node is Element<T, O> {
	return node.is(node.ELEMENT_NODE) && node.pretenderContext?.type === 'pretender' && node.localName === '#fragment';
}
