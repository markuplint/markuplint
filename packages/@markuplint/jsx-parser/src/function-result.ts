import type { TSESTree } from '@typescript-eslint/types';

type FunctionInPlace = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

/**
 * Whether a node is a function that is written in place, of which the code tells what it returns
 * ({@link getReturnStatements}).
 *
 * @param node - A node of the code
 * @returns `true` for a function expression
 */
function isFunction(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: TSESTree.Node,
): node is FunctionInPlace {
	return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
}

/**
 * The function that is written in place and whose result a call renders where the call is: the one that is called, or the
 * callback of `map` and `flatMap` (`React.Children.map` takes it after the children). Of any other one that a call is given
 * it is not told what becomes of the result.
 *
 * @param call - A call
 * @returns The function, or `null` when there is none, or when it gives an object that something else makes the nodes of
 *   (a promise, an iterator)
 */
export function getFunctionOfResult(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ callee, arguments: args }: TSESTree.CallExpression,
): FunctionInPlace | null {
	const isMap =
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		['map', 'flatMap'].includes(callee.property.name);
	const fn = isFunction(callee) ? callee : isMap ? args.slice(0, 2).find(arg => isFunction(arg)) : null;
	return fn && !fn.async && !fn.generator ? fn : null;
}

/**
 * The `return` statements of a function, not those of a function in it.
 *
 * @param fn - A function
 * @returns The statements, none for a function whose body is an expression
 */
export function getReturnStatements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	{ body }: FunctionInPlace,
): readonly TSESTree.ReturnStatement[] {
	return body.type === 'BlockStatement' ? findReturnStatements(body) : [];
}

function findReturnStatements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	statement: TSESTree.Statement,
): readonly TSESTree.ReturnStatement[] {
	switch (statement.type) {
		case 'ReturnStatement': {
			return [statement];
		}
		case 'BlockStatement': {
			return statement.body.flatMap(findReturnStatements);
		}
		case 'IfStatement': {
			return [statement.consequent, ...(statement.alternate ? [statement.alternate] : [])].flatMap(
				findReturnStatements,
			);
		}
		case 'SwitchStatement': {
			return statement.cases.flatMap(({ consequent }) => consequent.flatMap(findReturnStatements));
		}
		case 'TryStatement': {
			return [
				statement.block,
				...(statement.handler ? [statement.handler.body] : []),
				...(statement.finalizer ? [statement.finalizer] : []),
			].flatMap(findReturnStatements);
		}
		case 'DoWhileStatement':
		case 'ForInStatement':
		case 'ForOfStatement':
		case 'ForStatement':
		case 'LabeledStatement':
		case 'WhileStatement':
		case 'WithStatement': {
			return findReturnStatements(statement.body);
		}
		default: {
			return [];
		}
	}
}
