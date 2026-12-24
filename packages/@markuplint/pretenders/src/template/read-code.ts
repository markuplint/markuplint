import type { Framework } from './analyze-script.js';
import type { ContentReader } from '../jsx/get-contents.js';
import type { PretenderContent } from '@markuplint/ml-config';
import type { Expression, Node } from 'typescript';

import ts from 'typescript';

import { collectReturnExpressions, skipWrappers } from '../jsx/collect-roots.js';
import { readNode } from '../jsx/get-contents.js';

const {
	createSourceFile,
	forEachChild,
	isArrayLiteralExpression,
	isArrowFunction,
	isBinaryExpression,
	isBindingElement,
	isCallExpression,
	isConditionalExpression,
	isExpressionStatement,
	isFunctionExpression,
	isIdentifier,
	isNoSubstitutionTemplateLiteral,
	isNumericLiteral,
	isParameter,
	isPropertyAccessExpression,
	isStringLiteral,
	isTemplateExpression,
	isVariableDeclaration,
	ScriptKind,
	ScriptTarget,
	SyntaxKind,
} = ts;

const UNKNOWN: readonly PretenderContent[] = [{ dynamic: true }];

/**
 * What an expression of a template renders.
 *
 * @param code - The code, without the markup in it
 * @param written - What the markup between each two pieces of the code renders
 * @returns The contents
 */
export function readExpression(
	code: readonly string[],
	written: readonly (readonly PretenderContent[])[],
): readonly PretenderContent[] {
	const { expression, sourceFile } = parseExpression(joinCode(code));
	if (!expression) {
		return [];
	}
	const reader: ContentReader = {
		sourceFile,
		isFragmentTag: () => false,
		resolveProp: () => {},
		// The code names nothing that is given to the component: what renders that has a syntax of its own
		bindings: { tags: new Map(), children: new Map(), getPassedProps: () => {} },
		placeholders: new Map(written.map((contents, i) => [nameOf(i), contents])),
	};
	return readNode(expression, reader);
}

/**
 * What an expression renders in a language that makes a string of its value, whatever it is (Vue, Svelte). Vue gives the
 * code to a function, for which several expressions with a comma between them are not one value: they are not read.
 *
 * @param code - The code between the delimiters
 * @param framework - The language
 * @returns The text, or an unknown content when the code does not tell it
 */
export function readInterpolation(code: string, framework: Framework): readonly PretenderContent[] {
	const { expression, isAlone } = parseExpression(code);
	const target = expression && skipWrappers(expression);
	const isRead =
		!target ||
		isStringLiteral(target) ||
		isNoSubstitutionTemplateLiteral(target) ||
		isTemplateExpression(target) ||
		isNumericLiteral(target) ||
		target.kind === SyntaxKind.NullKeyword;
	return isRead && (isAlone || framework !== 'vue') ? readExpression([code], []) : UNKNOWN;
}

/**
 * Which of the markup in an expression is what the expression renders itself: by its number, and whether it is rendered
 * any number of times, as what a function given to a call returns is.
 *
 * @param code - The code before, between and after the pieces of markup
 * @returns The pieces that are rendered, in the order of the code
 */
export function findRendered(code: readonly string[]): readonly (readonly [index: number, isRepeated: boolean])[] {
	const { expression } = parseExpression(joinCode(code));
	const indices = new Map(code.map((_, i) => [nameOf(i), i]));

	const find = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Expression,
		isRepeated: boolean,
	): [number, boolean][] => {
		const target = skipWrappers(node);
		if (isIdentifier(target)) {
			const index = indices.get(target.text);
			return index === undefined ? [] : [[index, isRepeated]];
		}
		if (isCallExpression(target)) {
			const callee = skipWrappers(target.expression);
			const isCalledHere = isArrowFunction(callee) || isFunctionExpression(callee);
			const functions = isCalledHere ? [callee] : target.arguments.map(argument => skipWrappers(argument));
			return functions
				.filter(fn => isArrowFunction(fn) || isFunctionExpression(fn))
				.flatMap(fn => collectReturnExpressions(fn))
				.flatMap(returned => find(returned, isRepeated || !isCalledHere));
		}
		return alternativesOf(target).flatMap(alternative => find(alternative, isRepeated));
	};
	return expression ? find(expression, false) : [];
}

/**
 * The names that the functions in the code declare for what is in them (`item` of `items.map(item => …)`).
 *
 * @param code - The code before, between and after the pieces of markup
 * @returns The names
 */
export function findDeclared(code: readonly string[]): readonly string[] {
	const { expression } = parseExpression(joinCode(code));
	const names: string[] = [];
	const collect = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		if ((isParameter(node) || isVariableDeclaration(node) || isBindingElement(node)) && isIdentifier(node.name)) {
			names.push(node.name.text);
		}
		forEachChild(node, collect);
	};
	if (expression) {
		collect(expression);
	}
	return names;
}

/**
 * The names by which a tag that renders what is given to the component calls it, in each of the alternatives that the
 * code has: `['children']` for `children?.()`, `['props', 'header']` for `props.header()`.
 *
 * @param code - The code of the tag
 * @returns The names of each alternative, `null` for one that is not called by a name
 */
export function findCalled(code: string): readonly (readonly string[] | null)[] {
	const { expression } = parseExpression(code);
	const call = expression && skipWrappers(expression);

	const find = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Expression,
	): (readonly string[] | null)[] => {
		const target = skipWrappers(node);
		if (isIdentifier(target)) {
			return [[target.text]];
		}
		if (isPropertyAccessExpression(target)) {
			return find(target.expression).map(names => names && [...names, target.name.text]);
		}
		const alternatives = alternativesOf(target);
		return alternatives.length > 0 ? alternatives.flatMap(alternative => find(alternative)) : [null];
	};
	return call && isCallExpression(call) ? find(call.expression) : [null];
}

/** The expressions of which one is the value of a condition */
function alternativesOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Expression,
): readonly Expression[] {
	if (isConditionalExpression(node)) {
		return [node.whenTrue, node.whenFalse];
	}
	if (isBinaryExpression(node)) {
		switch (node.operatorToken.kind) {
			case SyntaxKind.AmpersandAmpersandToken:
			case SyntaxKind.CommaToken: {
				return [node.right];
			}
			case SyntaxKind.BarBarToken:
			case SyntaxKind.QuestionQuestionToken: {
				return [node.left, node.right];
			}
		}
	}
	return [];
}

/** The code with a name in the place of each markup */
function joinCode(code: readonly string[]) {
	return code.reduce((all, piece, i) => all + nameOf(i - 1) + piece);
}

/** The name that stands for markup in the code */
function nameOf(index: number) {
	return `__markup${index}__`;
}

/**
 * The expression that the code is, or `undefined` when it has none (a comment). The code is read as what an array holds,
 * so that either is a valid script. Of several with a comma between them, the last one is the value of the code.
 */
function parseExpression(code: string) {
	const sourceFile = createSourceFile('template.ts', `[${code}\n]`, ScriptTarget.Latest, false, ScriptKind.TS);
	const [statement] = sourceFile.statements;
	const array = statement && isExpressionStatement(statement) ? statement.expression : undefined;
	const expressions = array && isArrayLiteralExpression(array) ? array.elements : [];
	return { expression: expressions.at(-1), isAlone: expressions.length < 2, sourceFile };
}
