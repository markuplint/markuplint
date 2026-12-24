import type { ASTNode } from './types.js';
import type { MLASTBlockBehavior } from '@markuplint/ml-ast';
import type { StatementEvent } from '@markuplint/parser-utils';

/**
 * Finds the statements in a list of nodes, each with the blocks of its branches: `if`, `else if` and `else`, the `when` of
 * a `case`, a loop and its `else`.
 *
 * @param nodes - The children of a node, or the nodes at the top of the document
 * @returns The blocks of each statement, in the order of the source
 */
export function findStatements(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ASTNode[],
): readonly (readonly ASTNode[])[] {
	const statements: ASTNode[][] = [];
	let last: ASTNode[] | null = null;
	for (const node of nodes) {
		const type = getBlockBehavior(node)?.type;
		if (!type) {
			last = null;
			continue;
		}
		const isNext =
			type === 'if:elseif' ||
			type === 'if:else' ||
			type === 'each:empty' ||
			(node.type === 'When' && last !== null);
		if (isNext && last) {
			last.push(node);
			continue;
		}
		last = [node];
		statements.push(last);
	}
	return statements;
}

/**
 * What the block of a branch does to the statement that it is one of, for the parser of the HTML that the branches are
 * written in.
 *
 * @param branches - The blocks of the statement
 * @param index - The index of the block in them
 * @returns The events at the start of the block, when it is the first one, and the ones that go to it from the block before
 *   it otherwise
 */
export function getEventsOfBranch(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	branches: readonly ASTNode[],
	index: number,
): readonly StatementEvent[] {
	const first = branches[0]!;
	const { type, expression } = getBlockBehavior(branches[index]!)!;
	const kind = first.type === 'When' ? 'switch' : first.type === 'Conditional' ? 'if' : 'each';
	const next: StatementEvent = {
		kind: 'next',
		type: type === 'if:elseif' || type === 'switch:case' ? type : 'else',
		expression,
	};
	if (index > 0) {
		return [next];
	}
	const open: StatementEvent = { kind: 'open', name: kind, type: kind, expression };
	return kind === 'switch' ? [open, next] : [open];
}

/**
 * @param branches - The blocks of the statement
 * @returns The event at the end of the last one
 */
export function getEndOfStatement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	branches: readonly ASTNode[],
): StatementEvent {
	const event = getEventsOfBranch(branches, 0)[0]!;
	return { kind: 'close', name: event.kind === 'open' ? event.name : '' };
}

/**
 * Whether the node is a block that is one of the ways that a condition goes. Its content is not always rendered, so it is
 * no fragment: the parent of the block does not have the content for its own.
 *
 * @param node - A node
 * @returns `true` for `if`, `else if`, `else`, `when`, `default` and the `else` of a loop
 */
export function isBranch(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): boolean {
	return node.type === 'Conditional' || node.type === 'When' || node.type === 'EachElse';
}

/**
 * What a block does with its content, which tells the rules which elements are rendered together.
 *
 * @param node - A node
 * @returns The behavior, or `null` for a node that is no branch and no loop
 */
export function getBlockBehavior(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ASTNode,
): MLASTBlockBehavior | null {
	switch (node.type) {
		case 'Conditional': {
			// The keyword is what tells them apart: `unless` starts a condition as `if` does
			const type = /^else\s+if\b/.test(node.raw) ? 'if:elseif' : node.raw.startsWith('else') ? 'if:else' : 'if';
			return { type, expression: node.raw };
		}
		case 'When': {
			return { type: node.expr === 'default' ? 'switch:default' : 'switch:case', expression: node.raw };
		}
		case 'Each':
		case 'EachOf': {
			return { type: 'each', expression: node.val };
		}
		case 'While': {
			return { type: 'each', expression: node.test };
		}
		case 'EachElse': {
			return { type: 'each:empty', expression: node.raw };
		}
		default: {
			return null;
		}
	}
}
