import type { ChildNode, Document, Element, RuleConfigValue } from '@markuplint/ml-core';

import { createRule, mayBeRenderedTogether } from '@markuplint/ml-core';

import { isSlotTemplateOfOtherSlot, isTurnedOff, memoizeByObject } from '../helpers.js';

import meta from './meta.js';

type Container = Element<RuleConfigValue> | Document<RuleConfigValue>;

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		// The siblings in the rendered document, those of every branch of a conditional block
		const siblingsOf = memoizeByObject((container: Container) =>
			getRenderedNodes(container.getPureChildNodes()).filter(node => !isBlank(node)),
		);
		// The one after a conditional block comes next to the last one of each branch
		const targets = new Set<Element<RuleConfigValue>>();

		for (const br of document.deepQuerySelectorAll('br')) {
			if (isTurnedOff(br)) {
				continue;
			}
			const container = getContainer(br) ?? document;
			const siblings = siblingsOf(container);
			for (const target of getNextNodes(br, siblings.slice(siblings.indexOf(br) + 1), container)) {
				if (target.is(target.ELEMENT_NODE) && target.nodeName === 'BR' && !target.rule.disabled) {
					targets.add(target);
				}
			}
		}

		for (const target of targets) {
			report({
				scope: target,
				message: t('{0} detected', t('Consecutive {0}', t('"{0*}" {1}', 'br', 'elements'))),
				fix: fixer => fixer.remove({ startOffset: target.startOffset, raw: target.raw }),
			});
		}
	},
});

/**
 * The element whose rendered content has the element. What is rendered away (a fragment, a `template` with `v-if`) is
 * passed through, except what the component or the page renders in a place that the markup does not tell: a `slot`, and a
 * `<template v-slot>` for another slot than the default one. What is in one of them is next only to what is in it too.
 */
function getContainer(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<RuleConfigValue>,
): Element<RuleConfigValue> | null {
	let container = el.parentElement;
	while (container && isReplacedByChildren(container)) {
		container = container.parentElement;
	}
	return container;
}

function isReplacedByChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<RuleConfigValue>,
): boolean {
	return el.isRenderedAway && el.localName !== 'slot' && !isSlotTemplateOfOtherSlot(el);
}

/**
 * The nodes that some render has right after the `br`. There may be more than one: the first ones of the branches of a
 * conditional. One that may be rendered after another node is left out, as the two may be in one render.
 *
 * @param br - The `br`
 * @param followings - The nodes after it, in the order of the source
 * @param container - What has them
 * @returns The nodes
 */
function getNextNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	br: Element<RuleConfigValue>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	followings: readonly ChildNode<RuleConfigValue>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Container,
): ChildNode<RuleConfigValue>[] {
	const passed: ChildNode<RuleConfigValue>[] = [];
	const next: ChildNode<RuleConfigValue>[] = [];
	for (const node of followings) {
		if (!mayBeRenderedTogether(br, node)) {
			continue;
		}
		if (!areInUnknownBlocks(br, node) && passed.every(previous => !mayBeRenderedTogether(previous, node))) {
			next.push(node);
		}
		if (isAlwaysRendered(node, container)) {
			break;
		}
		passed.push(node);
	}
	return next;
}

/**
 * Whether the two are in different blocks whose code is not read (the `if` and the `else` of Pug, `{a && <br />}` and
 * `{!a && <br />}` of JSX). Whether one is rendered with the other is not known.
 */
function areInUnknownBlocks(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: ChildNode<RuleConfigValue>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: ChildNode<RuleConfigValue>,
): boolean {
	const blocksOfA = getUnknownBlocks(a);
	const blocksOfB = getUnknownBlocks(b);
	return blocksOfA.some(block => !blocksOfB.includes(block)) && blocksOfB.some(block => !blocksOfA.includes(block));
}

function getUnknownBlocks(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<RuleConfigValue>,
) {
	const blocks: object[] = [];
	let current = node.syntacticalParentNode;
	while (current && !current.is(current.DOCUMENT_NODE)) {
		if (current.is(current.MARKUPLINT_PREPROCESSOR_BLOCK) && !current.blockBehavior) {
			blocks.push(current);
		}
		current = current.syntacticalParentNode;
	}
	return blocks;
}

/**
 * Whether the node is rendered whenever its container is: neither the node nor what is between the two is a block, or an
 * element with a condition (`v-if`).
 */
function isAlwaysRendered(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<RuleConfigValue>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	container: Container,
): boolean {
	let current: ChildNode<RuleConfigValue> | ChildNode<RuleConfigValue>['syntacticalParentNode'] = node;
	while (current && current !== container) {
		if (
			current.is(current.MARKUPLINT_PREPROCESSOR_BLOCK) ||
			(current.is(current.ELEMENT_NODE) && current.blockBehavior)
		) {
			return false;
		}
		current = current.syntacticalParentNode;
	}
	return true;
}

/**
 * Whether the node is a comment, or a text of white space, a no-break space (`&nbsp;`) and an ideographic space included:
 * what the rule looks for is a blank line made of `br`, which neither of them fills.
 */
function isBlank(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<RuleConfigValue>,
): boolean {
	return node.is(node.COMMENT_NODE) || (node.is(node.TEXT_NODE) && !node.nodeValue?.trim());
}

/**
 * The nodes that are rendered in the place of the nodes: a block is replaced by what is written in it, those of every
 * branch, and a fragment by its children. A block that has no node in it stays when it gives a value (`{name}`), which is
 * rendered there. A `<template v-slot>` for another slot than the default one is rendered elsewhere, so it is left out.
 */
function getRenderedNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<ChildNode<RuleConfigValue>>,
): ChildNode<RuleConfigValue>[] {
	return [...nodes].flatMap(node => {
		if (node.is(node.ELEMENT_NODE)) {
			if (isSlotTemplateOfOtherSlot(node)) {
				return [];
			}
			// What a `slot` renders is not known, whatever its language makes of the element
			return isReplacedByChildren(node) ? getRenderedNodes(node.getPureChildNodes()) : [node];
		}
		if (!node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			return [node];
		}
		const children = getRenderedNodes(node.getPureChildNodes());
		return children.length > 0 || node.blockBehavior || isBlankCode(node.raw) ? children : [node];
	});
}

/**
 * Whether the code in braces gives nothing but white space: `{' '}`, which JSX needs at the end of a line, and a comment.
 */
function isBlankCode(raw: string): boolean {
	const code = raw.replace(/^\{/, '').replace(/\}$/, '').trim();
	return /^(["'`])\s*\1$/.test(code) || code.replaceAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim() === '';
}
