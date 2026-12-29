import type { MLBlock } from '../node/block.js';
import type { MLChildNode } from '../node/child-node.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getEndOffsetWithCloseTag } from './conditional-block.js';

/**
 * One of the values that an expression may give ({@link readValuesOfExpression}).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type ValueOfExpression<T extends RuleConfigValue, O extends PlainData = undefined> = {
	/** The nodes that are written as the value, none when it is a text or nothing */
	readonly nodes: readonly MLChildNode<T, O>[];
	/** The text that it is, which is empty for nodes and for what renders nothing */
	readonly text: string;
};

type Token = {
	/** `mark` is a character that is no part of a word */
	readonly kind: 'node' | 'string' | 'word' | 'mark';
	readonly text: string;
	/** For a node, its index among the nodes of the expression */
	readonly index: number;
};

const NOTHING = { nodes: [], text: '' };

const valuesOf = new WeakMap<MLBlock<any, any>, readonly ValueOfExpression<any, any>[] | null>();

/**
 * The values that an expression in braces chooses one of (`{a ? <b /> : <i />}`, `{a && (b ? <b /> : null)}` of JSX and
 * Astro), when the code tells all of them: each is what is written there, a string, or nothing (`null`, `undefined`). What is
 * left of an `&&` is taken for a condition, which renders nothing when it is not met.
 *
 * The code is read as a text, as the syntax tree of a parser does not have it. An expression with anything else in the
 * place of a value (a name, a call, a boolean, which some languages show as a word) is not read.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param block - The block of the expression
 * @returns The values, one of which a render has, or `null` when the code does not tell them or chooses none
 */
export function readValuesOfExpression<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<T, O>,
): readonly ValueOfExpression<T, O>[] | null {
	const kept = valuesOf.get(block);
	if (kept !== undefined) {
		return kept;
	}
	const values = read(block);
	valuesOf.set(block, values);
	return values;
}

function read<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<T, O>,
): readonly ValueOfExpression<T, O>[] | null {
	if (block.blockBehavior || block.rendersUnknownElement || !isInBraces(block)) {
		return null;
	}
	const nodes = [...block.getPureChildNodes()];
	const tokens = tokenize(block.ownerMLDocument.raw, block.startOffset + 1, nodes);
	// Most expressions choose nothing, or their condition has no `?`
	return tokens?.some(({ kind, text }) => kind === 'mark' && text === '?') ? readValues(tokens, nodes) : null;
}

/**
 * Whether the code of a block renders the nodes that are in it and nothing beside them, neither a text nor another element:
 * `{<b />}` of JSX and Astro, and the `a` in `{a}` after `const a = <b />`. An expression that chooses one of its nodes is read
 * by {@link readValuesOfExpression}.
 *
 * @param block - The block
 * @returns `true` if it renders its nodes alone
 */
export function rendersNodesAlone(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: MLBlock<any, any>,
): boolean {
	const nodes = [...block.getPureChildNodes()];
	if (nodes.length === 0 || block.rendersUnknownElement !== false || block.renderedText) {
		return false;
	}
	if (!isInBraces(block)) {
		// The parser has read the value that it stands for
		return !!block.rendersChildNodes;
	}
	const tokens = tokenize(block.ownerMLDocument.raw, block.startOffset + 1, nodes);
	return !!tokens && withoutParentheses(tokens).every(({ kind }) => kind === 'node');
}

// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
function isInBraces(block: MLBlock<any, any>): boolean {
	return /^\{(?![#:@/{%])/.test(block.raw);
}

/** @returns The tokens up to the brace that ends the expression, or `null` when the code is not read */
function tokenize(
	source: string,
	start: number,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<any, any>[],
): readonly Token[] | null {
	const tokens: Token[] = [];
	const pattern = /\s+|\/\*[\s\S]*?\*\/|\/\/[^\n]*|(["'])((?:\\[\s\S]|(?!\1)[^\\\n])*)\1|[\w$]+|[^\s\w$]/y;
	let offset = start;
	let level = 0;
	let index = 0;
	while (offset < source.length) {
		const node = nodes[index];
		if (node?.startOffset === offset) {
			tokens.push({ kind: 'node', text: '', index });
			offset = getEndOffsetWithCloseTag(node);
			index++;
			continue;
		}
		pattern.lastIndex = offset;
		const match = pattern.exec(source)!;
		const [raw, quote, content] = match;
		offset += raw.length;
		if (node && offset > node.startOffset) {
			// What was taken for a string or a comment has a node in it
			return null;
		}
		if (quote) {
			tokens.push({ kind: 'string', text: content!, index: -1 });
		} else if (/^[\w$]/.test(raw)) {
			tokens.push({ kind: 'word', text: raw, index: -1 });
		} else if (!/^(?:\s|\/[*/])/.test(raw)) {
			if (raw === '}' && level === 0) {
				return index === nodes.length ? tokens : null;
			}
			if ('([{'.includes(raw)) {
				level++;
			} else if (')]}'.includes(raw)) {
				level--;
			} else if (raw === '`') {
				return null;
			}
			tokens.push({ kind: 'mark', text: raw, index: -1 });
		}
	}
	return null;
}

function readValues<T extends RuleConfigValue, O extends PlainData>(
	given: readonly Token[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly MLChildNode<T, O>[],
): readonly ValueOfExpression<T, O>[] | null {
	const tokens = withoutParentheses(given);
	const choice = findChoice(tokens);
	if (choice) {
		const [question, colon] = choice;
		if (!isCondition(tokens.slice(0, question))) {
			return null;
		}
		const one = readValues(tokens.slice(question + 1, colon), nodes);
		const other = one && readValues(tokens.slice(colon + 1), nodes);
		return other && [...one, ...other];
	}
	const and = findLastAnd(tokens);
	if (and !== -1) {
		// `a || b && c` may give `a`
		const isOr = getMarksOutsideBrackets(tokens).some(([, mark]) => mark === '|');
		const values = !isOr && isCondition(tokens.slice(0, and)) ? readValues(tokens.slice(and + 2), nodes) : null;
		return values && [...values, NOTHING];
	}
	if (tokens.length > 0 && tokens.every(({ kind }) => kind === 'node')) {
		// Astro takes what is side by side for one value
		return [{ nodes: tokens.map(({ index }) => nodes[index]!), text: '' }];
	}
	const [only, ...rest] = tokens;
	if (!only || rest.length > 0) {
		return null;
	}
	if (only.kind === 'string') {
		return only.text.includes('\\') ? null : [{ nodes: [], text: only.text }];
	}
	return only.kind === 'word' && ['null', 'undefined'].includes(only.text) ? [NOTHING] : null;
}

/** Whether a code before a `?` or an `&&` is a condition alone: no node is in it, and it is no function or list */
function isCondition(tokens: readonly Token[]): boolean {
	return (
		tokens.length > 0 &&
		tokens.every(({ kind }) => kind !== 'node') &&
		!getMarksOutsideBrackets(tokens).some(
			([i, mark]) => mark === ',' || mark === ';' || (mark === '=' && tokens[i + 1]?.text === '>'),
		)
	);
}

function withoutParentheses(tokens: readonly Token[]): readonly Token[] {
	const isWrapped =
		tokens[0]?.kind === 'mark' &&
		tokens[0].text === '(' &&
		getMarksOutsideBrackets(tokens).length === 2 &&
		tokens.at(-1)?.text === ')' &&
		getMarksOutsideBrackets(tokens)[1]?.[0] === tokens.length - 1;
	return isWrapped ? withoutParentheses(tokens.slice(1, -1)) : tokens;
}

/** The marks that no brackets are around, with their indexes, the brackets themselves included */
function getMarksOutsideBrackets(tokens: readonly Token[]): readonly (readonly [number, string])[] {
	const marks: (readonly [number, string])[] = [];
	let level = 0;
	for (const [i, { kind, text }] of tokens.entries()) {
		if (kind !== 'mark') {
			continue;
		}
		if (')]}'.includes(text)) {
			level--;
		}
		if (level === 0) {
			marks.push([i, text]);
		}
		if ('([{'.includes(text)) {
			level++;
		}
	}
	return marks;
}

/** The indexes of the `?` and the `:` of the outermost conditional operator */
function findChoice(tokens: readonly Token[]): readonly [number, number] | null {
	let question = -1;
	let inner = 0;
	for (const [i, mark] of getMarksOutsideBrackets(tokens)) {
		const isOperator =
			mark === '?' &&
			// `a?.b`, `a ?? b`
			!['.', '?'].includes(tokens[i + 1]?.kind === 'mark' ? tokens[i + 1]!.text : '') &&
			!(tokens[i - 1]?.kind === 'mark' && tokens[i - 1]!.text === '?');
		if (isOperator && question === -1) {
			question = i;
		} else if (isOperator) {
			inner++;
		} else if (mark === ':' && question !== -1 && inner-- === 0) {
			return [question, i];
		}
	}
	return null;
}

function findLastAnd(tokens: readonly Token[]): number {
	return (
		getMarksOutsideBrackets(tokens).findLast(
			([i, mark]) => mark === '&' && tokens[i + 1]?.kind === 'mark' && tokens[i + 1]!.text === '&',
		)?.[0] ?? -1
	);
}
