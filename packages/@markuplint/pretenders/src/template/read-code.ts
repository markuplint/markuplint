import type { Framework } from './analyze-script.js';
import type { CodeNode, TemplateExpression } from '@markuplint/js-native';
import type { PretenderContent } from '@markuplint/ml-config';

import * as native from '@markuplint/js-native';

import { holdsSlot, isHolder, joinTexts, mergeBranches, toOptional } from '../contents.js';

/** By the code of a node of the template, of which several things are asked. */
const expressions = new WeakMap<readonly string[], TemplateExpression>();

function expressionOf(code: readonly string[]): TemplateExpression {
	let expression = expressions.get(code);
	if (!expression) {
		expression = native.readExpression(code);
		expressions.set(code, expression);
	}
	return expression;
}

/**
 * What an expression of a template renders.
 *
 * - What only some of the renders have is not known, but for an element that holds the given children
 *   (`mergeBranches`).
 * - Code that is not read is unknown content, with the elements in it that hold the given children.
 *
 * @param code - The code, without the markup in it
 * @param written - What the markup between each two pieces of the code renders
 * @returns The contents
 */
export function readExpression(
	code: readonly string[],
	written: readonly (readonly PretenderContent[])[],
): readonly PretenderContent[] {
	return describeCode(expressionOf(code).nodes, written);
}

/**
 * What an expression renders in a language that makes a string of its value, whatever it is (Vue, Svelte).
 *
 * @param code - The code between the delimiters
 * @param framework - The language
 * @returns The text, or an unknown content when the code does not tell it
 */
export function readInterpolation(code: string, framework: Framework): readonly PretenderContent[] {
	return describeCode(native.readInterpolation(code, framework), []);
}

/**
 * Which of the markup in an expression is what the expression renders itself: by its number, and whether it is rendered
 * any number of times, as what a function given to a call returns is.
 *
 * @param code - The code before, between and after the pieces of markup
 * @returns The pieces that are rendered, in the order of the code
 */
export function findRendered(code: readonly string[]): TemplateExpression['rendered'] {
	return expressionOf(code).rendered;
}

/**
 * The names that the functions around the markup in the code declare for it (`item` of `items.map(item => …)`).
 *
 * @param code - The code before, between and after the pieces of markup
 * @returns The names
 */
export function findDeclared(code: readonly string[]): readonly string[] {
	return expressionOf(code).declared;
}

/**
 * The names by which a tag that renders what is given to the component calls it, in each of the alternatives that the
 * code has: `['children']` for `children?.()`, `['props', 'header']` for `props.header()`.
 *
 * @param code - The code of the tag
 * @returns The names of each alternative, `null` for one that is not called by a name
 */
export const findCalled = native.readCalled;

const UNKNOWN: PretenderContent = { dynamic: true };

/**
 * Puts what the code of an expression says together with what the markup in it renders.
 *
 * The nodes are read one after the other, and not each from the one that has it, as code can be nested deeper than the
 * stack allows.
 *
 * @param nodes - What the code renders
 * @param written - What the markup between each two pieces of the code renders
 * @returns The contents, none for what is not rendered (`null`, `false`)
 */
function describeCode(
	nodes: readonly CodeNode[],
	written: readonly (readonly PretenderContent[])[],
): readonly PretenderContent[] {
	const read: (readonly PretenderContent[])[] = [];
	const contentsOf = (index: number) => read[index] ?? [];
	for (const node of nodes) {
		read.push(describeNode(node, contentsOf, written));
	}
	return read.at(-1) ?? [];
}

function describeNode(
	node: CodeNode,
	contentsOf: (index: number) => readonly PretenderContent[],
	written: readonly (readonly PretenderContent[])[],
): readonly PretenderContent[] {
	switch (node.type) {
		case 'nothing': {
			return [];
		}
		case 'text': {
			return [{ text: node.text }];
		}
		case 'markup': {
			return written[node.markup] ?? [UNKNOWN];
		}
		case 'unknown': {
			const holders = node.markups.flatMap(markup => (written[markup] ?? []).filter(entry => isHolder(entry)));
			return [UNKNOWN, ...holders.map(entry => toOptional(entry))];
		}
		case 'one-of': {
			return mergeBranches(node.nodes.map(contentsOf));
		}
		case 'list': {
			return joinTexts(node.nodes.flatMap(contentsOf));
		}
		case 'repeated': {
			const holder = node.nodes.map(contentsOf).find(contents => holdsSlot(contents));
			return holder?.map(entry => toOptional(entry)) ?? [UNKNOWN];
		}
	}
}
