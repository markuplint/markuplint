import type { TSESTree } from '@typescript-eslint/types';

import { getReturnStatements, isFunction } from './function-result.js';

type Expression = TSESTree.Expression | TSESTree.JSXEmptyExpression | TSESTree.PrivateIdentifier;

/**
 * Whether code in braces may render an element that is not written in it
 * (`MLASTPreprocessorSpecificBlock#rendersUnknownElement`). What a variable holds, and what a function that is not written
 * in place returns, are not told. The elements that are written in the code are its child nodes, whichever of them it
 * renders.
 *
 * @see https://react.dev/learn/conditional-rendering
 * @param code - The code in braces
 * @returns `false` if every element that it renders is one of those that are written in it
 */
export function rendersUnknownElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	code: TSESTree.JSXExpressionContainer | TSESTree.JSXSpreadChild,
): boolean {
	return code.type === 'JSXSpreadChild' || mayGiveUnknownElement(code.expression);
}

function mayGiveUnknownElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
): boolean {
	switch (expression.type) {
		case 'BinaryExpression':
		case 'JSXElement':
		case 'JSXEmptyExpression':
		case 'JSXFragment':
		case 'Literal':
		case 'TemplateLiteral':
		case 'UnaryExpression': {
			return false;
		}
		case 'Identifier': {
			return expression.name !== 'undefined';
		}
		case 'ArrayExpression': {
			return expression.elements.some(
				item => item && (item.type === 'SpreadElement' || mayGiveUnknownElement(item)),
			);
		}
		case 'ConditionalExpression': {
			return mayGiveUnknownElement(expression.consequent) || mayGiveUnknownElement(expression.alternate);
		}
		case 'LogicalExpression': {
			// What is before `&&` is rendered only when it is falsy, which no element is
			return (
				(expression.operator !== '&&' && mayGiveUnknownElement(expression.left)) ||
				mayGiveUnknownElement(expression.right)
			);
		}
		case 'SequenceExpression': {
			return mayGiveUnknownElement(expression.expressions.at(-1)!);
		}
		case 'ChainExpression':
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression': {
			return mayGiveUnknownElement(expression.expression);
		}
		case 'CallExpression': {
			return mayCallGiveUnknownElement(expression);
		}
		default: {
			return true;
		}
	}
}

/**
 * What a call gives is told by a function that is written in place: the one that is called, and the callback of `map` and
 * `flatMap` (`React.Children.map` takes it after the children). The elements that a callback with a block returns are
 * not children of the code (`jsx.ts`).
 */
function mayCallGiveUnknownElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ callee, arguments: args }: TSESTree.CallExpression,
): boolean {
	const isMap =
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		['map', 'flatMap'].includes(callee.property.name);
	const called = isFunction(callee) ? callee : isMap ? args.slice(0, 2).find(arg => isFunction(arg)) : undefined;
	// A promise and an iterator are objects that something else makes the nodes of
	if (!called || called.async || called.generator) {
		return true;
	}
	if (called.body.type !== 'BlockStatement') {
		return mayGiveUnknownElement(called.body);
	}
	return (
		called !== callee ||
		getReturnStatements(called).some(({ argument }) => argument && mayGiveUnknownElement(argument))
	);
}
