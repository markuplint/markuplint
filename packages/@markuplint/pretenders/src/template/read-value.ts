import type { PretenderContent } from '@markuplint/ml-config';
import type {
	ArrowFunction,
	CallExpression,
	Expression,
	FunctionExpression,
	Node,
	TemplateExpression,
} from 'typescript';

import ts from 'typescript';

import { holdsSlot, isHolder, joinTexts, mergeBranches, toOptional } from '../contents.js';

const {
	forEachChild,
	isArrayLiteralExpression,
	isArrowFunction,
	isAsExpression,
	isBinaryExpression,
	isBlock,
	isCallExpression,
	isClassLike,
	isConditionalExpression,
	isFunctionExpression,
	isFunctionLike,
	isIdentifier,
	isNonNullExpression,
	isNoSubstitutionTemplateLiteral,
	isNumericLiteral,
	isOmittedExpression,
	isParenthesizedExpression,
	isReturnStatement,
	isSatisfiesExpression,
	isStringLiteral,
	isTemplateExpression,
	SyntaxKind,
} = ts;

/** The names that stand for markup in the code, with what that renders */
export type Markup = ReadonlyMap<string, readonly PretenderContent[]>;

const UNKNOWN: PretenderContent = { dynamic: true };

/**
 * What a value in the code of a template renders.
 *
 * - What only some of the renders have is not known, but for an element that holds the given children
 *   (`mergeBranches`).
 * - Any other code is unknown content, with the elements in it that hold the given children.
 *
 * What counts as rendered is that of JSX, which `crates/markuplint-jsx-parser/src/braces.rs` has: a change of one is a
 * change of the other.
 *
 * @param node - The code of the value
 * @param markup - What the names in it stand for
 * @returns The contents, none for what is not rendered (`null`, `false`)
 */
export function readValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Expression,
	markup: Markup,
): readonly PretenderContent[] {
	const target = skipWrappers(node);

	if (isStringLiteral(target) || isNoSubstitutionTemplateLiteral(target) || isNumericLiteral(target)) {
		return joinTexts([{ text: target.text }]);
	}
	if (isRenderedAsNothing(target)) {
		return [];
	}
	if (isTemplateExpression(target)) {
		return readTemplate(target, markup);
	}
	if (isArrayLiteralExpression(target)) {
		return joinTexts(target.elements.flatMap(element => readValue(element, markup)));
	}
	if (isConditionalExpression(target)) {
		return mergeBranches([readValue(target.whenTrue, markup), readValue(target.whenFalse, markup)]);
	}
	if (isBinaryExpression(target)) {
		switch (target.operatorToken.kind) {
			// What is before `&&` is rendered only when it is falsy
			case SyntaxKind.AmpersandAmpersandToken: {
				return mergeBranches([readValue(target.right, markup), []]);
			}
			case SyntaxKind.BarBarToken:
			case SyntaxKind.QuestionQuestionToken: {
				return mergeBranches([readValue(target.left, markup), readValue(target.right, markup)]);
			}
			case SyntaxKind.CommaToken: {
				return readValue(target.right, markup);
			}
			case SyntaxKind.PlusToken: {
				if (isString(target)) {
					return joinTexts([...readInString(target.left, markup), ...readInString(target.right, markup)]);
				}
				break;
			}
		}
	}
	if (isCallExpression(target)) {
		return readCall(target, markup);
	}
	return (isIdentifier(target) && markup.get(target.text)) || readCode(target, markup);
}

/**
 * The expression inside parentheses, `as`, `satisfies` and `!`.
 *
 * @param expression - The expression that the wrappers may surround
 * @returns The expression itself when it has none
 */
export function skipWrappers(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
): Expression {
	let current = expression;
	while (
		isParenthesizedExpression(current) ||
		isAsExpression(current) ||
		isSatisfiesExpression(current) ||
		isNonNullExpression(current)
	) {
		current = current.expression;
	}
	return current;
}

/**
 * The expressions that a function returns: the body of a concise arrow function, or every `return` of the function body.
 * That of a function or a class in it is not one of them.
 *
 * @param fn - The function
 * @returns The expressions, in the order of the code
 */
export function collectReturnExpressions(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: ArrowFunction | FunctionExpression,
): Expression[] {
	const { body } = fn;
	if (!isBlock(body)) {
		return [body];
	}

	const returns: Expression[] = [];
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		if (isFunctionLike(node) || isClassLike(node)) {
			return;
		}
		if (isReturnStatement(node)) {
			if (node.expression) {
				returns.push(node.expression);
			}
			return;
		}
		forEachChild(node, walk);
	};
	forEachChild(body, walk);
	return returns;
}

/** Whether nothing is rendered for a value: `null`, `undefined`, a boolean, or a hole of an array. */
function isRenderedAsNothing(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): boolean {
	return (
		node.kind === SyntaxKind.NullKeyword ||
		node.kind === SyntaxKind.TrueKeyword ||
		node.kind === SyntaxKind.FalseKeyword ||
		isOmittedExpression(node) ||
		(isIdentifier(node) && node.text === 'undefined')
	);
}

/** Whether an expression is known to give a string, so that `+` puts it together with the other side. */
function isString(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
): boolean {
	const target = skipWrappers(expression);
	return (
		isStringLiteral(target) ||
		isNoSubstitutionTemplateLiteral(target) ||
		isTemplateExpression(target) ||
		(isBinaryExpression(target) &&
			target.operatorToken.kind === SyntaxKind.PlusToken &&
			(isString(target.right) || isString(target.left)))
	);
}

function readTemplate(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: TemplateExpression,
	markup: Markup,
): readonly PretenderContent[] {
	return joinTexts([
		{ text: template.head.text },
		...template.templateSpans.flatMap(({ expression, literal }) => [
			...readInString(expression, markup),
			{ text: literal.text },
		]),
	]);
}

/** What a value is in a string that code makes of it, where `null` is the word `null`. */
function readInString(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
	markup: Markup,
): readonly PretenderContent[] {
	return isRenderedAsNothing(skipWrappers(expression)) ? [UNKNOWN] : readValue(expression, markup);
}

/**
 * What a call renders. A function that is called where it is written gives what it returns. What a function given to the
 * call returns is what is rendered of it, any number of times (`xs.map(x => <li><slot /></li>)`).
 */
function readCall(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	call: CallExpression,
	markup: Markup,
): readonly PretenderContent[] {
	const callee = skipWrappers(call.expression);
	if (isFunction(callee)) {
		return readResult(callee, markup);
	}
	const functions = call.arguments.map(argument => skipWrappers(argument)).filter(value => isFunction(value));
	if (functions.length === 0) {
		return readCode(call, markup);
	}
	const holder = functions.map(fn => readResult(fn, markup)).find(result => holdsSlot(result));
	return holder?.map(entry => toOptional(entry)) ?? [UNKNOWN];
}

function isFunction(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): node is ArrowFunction | FunctionExpression {
	return isArrowFunction(node) || isFunctionExpression(node);
}

function readResult(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: ArrowFunction | FunctionExpression,
	markup: Markup,
): readonly PretenderContent[] {
	const returned = collectReturnExpressions(fn).map(expression => readValue(expression, markup));
	const last = isBlock(fn.body) ? fn.body.statements.at(-1) : undefined;
	const mayReturnNothing = isBlock(fn.body) && !(last && isReturnStatement(last) && last.expression);
	return mergeBranches(mayReturnNothing ? [...returned, []] : returned);
}

/**
 * What code that is not read any further renders: something that is not known, with the elements in it that hold the
 * given children.
 */
function readCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	code: Node,
	markup: Markup,
): readonly PretenderContent[] {
	const holders: PretenderContent[] = [];
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		holders.push(...((isIdentifier(node) && markup.get(node.text)) || []).filter(entry => isHolder(entry)));
		forEachChild(node, walk);
	};
	walk(code);
	return [UNKNOWN, ...holders.map(entry => toOptional(entry))];
}
