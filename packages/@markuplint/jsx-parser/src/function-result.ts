import type { TSESTree } from '@typescript-eslint/types';

type FunctionInPlace = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

export function isFunction(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: TSESTree.Node,
): node is FunctionInPlace {
	return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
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
