import type { StatementEvent } from './types.js';
import type { MLASTBlockBehaviorType, MLASTFlatBranch, MLASTFlatStatement } from '@markuplint/ml-ast';

/** A block of a template language, and what its code does to the statements */
export type StatementBlock = {
	readonly startOffset: number;
	readonly endOffset: number;
	readonly events: readonly StatementEvent[];
	/** Whether it renders nothing and has no part in what is around it */
	readonly isComment: boolean;
};

/** The tags that something is written between, by the offsets of their blocks */
export type RangeOfTags = {
	readonly startTagOffset: number;
	readonly endTagOffset: number;
};

type EventInBlock = {
	readonly event: StatementEvent;
	readonly blockIndex: number;
};

/** What {@link findFlatStatements} finds */
export type FlatStatements = {
	/** In the order in which they start */
	readonly statements: readonly MLASTFlatStatement[];
	/**
	 * The offsets of the blocks that have nothing but tags of the statements, so that they render nothing themselves
	 */
	readonly tagsOfStatements: ReadonlySet<number>;
	/**
	 * The offsets of the blocks that may be a tag of a statement which is not understood: what is beside them may be on a
	 * condition
	 */
	readonly undecidedBlocks: ReadonlySet<number>;
	/**
	 * The tags whose content is given to code that may render something around it (`givesContent` of
	 * {@link StatementEvent}). As with a statement, every block between them is understood.
	 */
	readonly given: readonly RangeOfTags[];
};

type OpenEvent = Extract<StatementEvent, { readonly kind: 'open' }>;
type NextEvent = Extract<StatementEvent, { readonly kind: 'next' }>;

type Branch = { -readonly [P in keyof MLASTFlatBranch]: MLASTFlatBranch[P] };

/** A statement whose end is not read yet */
type OpenStatement = {
	readonly event: OpenEvent;
	/** That of the event, or the one that the next branch tells of it */
	type: OpenEvent['type'];
	/** Where the content of the first branch starts */
	readonly contentOffset: number;
	/** The place of the statement in the result, which is in the order of the starts */
	readonly index: number;
	readonly startBlockIndex: number;
	readonly branches: Branch[];
	/** Whether the code left the branch (`break`), so that the next one is not gone into */
	hasLeft: boolean;
	/** Whether there is a part in it that the statement cannot have */
	isBroken: boolean;
	/** The statement before it that it is the other branch of */
	readonly pairedWith: ClosedStatement | null;
};

type ClosedStatement = {
	readonly event: OpenEvent;
	readonly blockIndex: number;
	readonly branches: Branch[];
};

/**
 * Finds the statements of a template language whose content is beside their tags, and the range of each branch.
 *
 * The code of a language is not known in all of its forms, and a statement that is read wrongly hides what is wrong in
 * the markup, or makes something wrong of what is right. So a statement is in the result only when every block from its
 * start to its end is understood, and they are in the order that the language allows. After a code that is not understood,
 * or an end that is not the one of the innermost statement, nothing is known of the statements that are open there.
 *
 * @param source - The source
 * @param blocks - The blocks, in the order of the source
 * @returns The statements that are understood, the blocks that are nothing but tags of them, those that may be tags of
 *   other ones, and the tags whose content is given to code
 */
export function findFlatStatements(source: string, blocks: readonly StatementBlock[]): FlatStatements {
	const statements: (MLASTFlatStatement | null)[] = [];
	/** The branches of the statement that each event of a block is a part of, or `null` for a mark of the code */
	const branchesOf = new Map<number, (readonly MLASTFlatBranch[] | null)[]>();
	/** The branches of the statements that are in the result as a part of the one before them */
	const joined: (readonly MLASTFlatBranch[])[] = [];
	const given: RangeOfTags[] = [];
	let open: OpenStatement[] = [];
	let lastClosed: ClosedStatement | null = null;

	const endBranch = (statement: OpenStatement, block: StatementBlock) => {
		const branch = statement.branches.at(-1);
		if (branch) {
			// It is before the start when the branch is in the code of the block
			branch.endOffset = Math.max(block.startOffset, branch.startOffset);
		}
	};

	const { events: eventsOfStatements, rawBlocks } = dropWhatIsNoStatement(blocks);
	for (const { event, blockIndex } of eventsOfStatements) {
		const block = blocks[blockIndex]!;
		const statement = open.at(-1);
		if (statement && event.kind !== 'open' && event.kind !== 'output') {
			append(branchesOf, blockIndex, statement.event.isInCode ? null : statement.branches);
		}
		switch (event.kind) {
			case 'open': {
				const pairedWith: ClosedStatement | null =
					lastClosed?.branches.length === 1 &&
					arePaired(lastClosed.event, event) &&
					isBlankBetween(source, blocks, lastClosed, blockIndex)
						? lastClosed
						: null;
				open.push({
					event,
					type: event.type,
					contentOffset: block.endOffset,
					index: statements.push(null) - 1,
					startBlockIndex: blockIndex,
					branches:
						event.type && event.type !== 'switch'
							? [createBranch(event.type, event.expression, block.endOffset)]
							: [],
					hasLeft: false,
					isBroken: false,
					pairedWith,
				});
				append(branchesOf, blockIndex, event.isInCode ? null : open.at(-1)!.branches);
				lastClosed = null;
				break;
			}
			case 'next': {
				if (!statement) {
					break;
				}
				if (event.name && event.name !== statement.event.name) {
					open = [];
					break;
				}
				if (!statement.type && statement.event.mayBranch) {
					statement.type = event.type === 'else' ? 'each' : 'if';
					statement.branches.push(
						createBranch(statement.type, statement.event.expression, statement.contentOffset),
					);
				}
				if (!statement.type) {
					break;
				}
				endBranch(statement, block);
				const type = getTypeOfNext(event.type, statement);
				if (!type || (event.mayFallInto && goesOn(source, statement))) {
					statement.isBroken = true;
					break;
				}
				statement.branches.push(createBranch(type, event.expression, block.endOffset));
				statement.hasLeft = false;
				break;
			}
			case 'leave': {
				if (statement) {
					statement.hasLeft = true;
				}
				break;
			}
			case 'close': {
				if (!statement) {
					break;
				}
				if (event.name !== statement.event.name) {
					open = [];
					break;
				}
				endBranch(statement, block);
				open.pop();
				// A tag that has an `else` as it may have one is a condition, and renders its content in its place
				const isCondition = statement.event.mayBranch && statement.branches.length > 0;
				if (statement.event.givesContent && !isCondition && statement.startBlockIndex !== blockIndex) {
					given.push({
						startTagOffset: blocks[statement.startBlockIndex]!.startOffset,
						endTagOffset: block.startOffset,
					});
				}
				if (statement.isBroken || statement.branches.length === 0 || statement.startBlockIndex === blockIndex) {
					break;
				}
				if (statement.pairedWith && statement.branches.length === 1) {
					const { branches } = statement.pairedWith;
					// One of the two is the section that is rendered for nothing
					const inverted = [branches[0]!, statement.branches[0]!].find(({ type }) => type === 'if');
					if (inverted) {
						inverted.type = 'each:empty';
					}
					branches.push(...statement.branches);
					joined.push(statement.branches);
					break;
				}
				statements[statement.index] = { branches: statement.branches };
				lastClosed = { event: statement.event, blockIndex, branches: statement.branches };
				break;
			}
			case 'output': {
				break;
			}
			case 'unknown': {
				open = [];
				break;
			}
		}
	}

	const found = statements.filter(statement => statement !== null);
	const branchesOfFound = new Set([...found.map(({ branches }) => branches), ...joined]);
	const tagsOfStatements = blocks.flatMap(({ startOffset, events }, blockIndex) => {
		const all = branchesOf.get(blockIndex) ?? [];
		const ofStatements = all.filter(branches => branches !== null);
		return all.length === events.length &&
			ofStatements.length > 0 &&
			ofStatements.every(branches => branchesOfFound.has(branches))
			? [startOffset]
			: [];
	});

	const statementEventCounts = new Map<number, number>();
	for (const { event, blockIndex } of eventsOfStatements) {
		if (event.kind !== 'output') {
			statementEventCounts.set(blockIndex, (statementEventCounts.get(blockIndex) ?? 0) + 1);
		}
	}
	const undecidedBlocks = blocks.flatMap(({ startOffset }, blockIndex) => {
		const count = statementEventCounts.get(blockIndex) ?? 0;
		const all = branchesOf.get(blockIndex) ?? [];
		const ofStatements = all.filter(branches => branches !== null);
		const isUnderstood =
			count === 0 ||
			(all.length === count &&
				ofStatements.length > 0 &&
				ofStatements.every(branches => branchesOfFound.has(branches)));
		return isUnderstood && !rawBlocks.has(blockIndex) ? [] : [startOffset];
	});
	return {
		statements: found,
		tagsOfStatements: new Set(tagsOfStatements),
		undecidedBlocks: new Set(undecidedBlocks),
		given,
	};
}

function append<K, V>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	map: Map<K, V[]>,
	key: K,
	value: V,
) {
	const values = map.get(key);
	if (values) {
		values.push(value);
	} else {
		map.set(key, [value]);
	}
}

function createBranch(type: MLASTBlockBehaviorType, expression: string | undefined, startOffset: number): Branch {
	return { type, expression: expression ?? '', startOffset, endOffset: startOffset };
}

/**
 * @returns The type of the branch, or `null` when the statement has none of the kind, or none after the last one
 */
function getTypeOfNext(
	type: NextEvent['type'],
	{ type: typeOfStatement, branches }: OpenStatement,
): MLASTBlockBehaviorType | null {
	const last = branches.at(-1)?.type;
	switch (typeOfStatement) {
		case 'if': {
			if (last === 'if:else') {
				return null;
			}
			return type === 'else' ? 'if:else' : type === 'if:elseif' ? type : null;
		}
		case 'each': {
			return type === 'else' && last === 'each' ? 'each:empty' : null;
		}
		case 'switch': {
			return type === 'else' ? 'switch:default' : type === 'switch:case' ? type : null;
		}
		default: {
			return null;
		}
	}
}

/** Whether the last branch goes on in the next one: it has content, and nothing that leaves it */
function goesOn(source: string, { branches, hasLeft }: OpenStatement) {
	const last = branches.at(-1);
	return !!last && !hasLeft && source.slice(last.startOffset, last.endOffset).trim() !== '';
}

/**
 * Whether they are the section for something and the one for nothing (`{{#a}}` and `{{^a}}`). They are one statement when
 * neither has an `else`, which would be rendered along with the other section.
 */
function arePaired(a: OpenEvent, b: OpenEvent) {
	return a.pair !== undefined && a.pair === b.pair && a.type !== b.type;
}

function isBlankBetween(
	source: string,
	blocks: readonly StatementBlock[],
	{ blockIndex: from }: ClosedStatement,
	to: number,
) {
	let offset = blocks[from]!.endOffset;
	for (const block of blocks.slice(from + 1, to + 1)) {
		if (source.slice(offset, block.startOffset).trim() !== '') {
			return false;
		}
		if (block !== blocks[to] && !block.isComment) {
			return false;
		}
		offset = block.endOffset;
	}
	return from < to;
}

/**
 * Takes away what is in a raw block, as it is text, and the start of a tag that has its content in itself here
 * (`{% set a = 1 %}`, as against `{% set a %}…{% endset %}`): only the end tells.
 *
 * @returns What is left, and the indexes of the blocks from the start of a raw block to its end
 */
function dropWhatIsNoStatement(blocks: readonly StatementBlock[]): {
	readonly events: readonly EventInBlock[];
	readonly rawBlocks: ReadonlySet<number>;
} {
	const rawBlocks = new Set<number>();
	const all = blocks.flatMap(({ events }, blockIndex) => events.map(event => ({ event, blockIndex })));
	const events: EventInBlock[] = [];
	const withoutEnd = new Set<string>();
	for (let index = 0; index < all.length; index++) {
		const { event } = all[index]!;
		if (event.kind === 'open' && event.isRaw) {
			const end = withoutEnd.has(event.name)
				? -1
				: all.findIndex(
						(next, i) => i > index && next.event.kind === 'close' && next.event.name === event.name,
					);
			if (end === -1) {
				withoutEnd.add(event.name);
			} else {
				for (const { blockIndex } of all.slice(index, end + 1)) {
					rawBlocks.add(blockIndex);
				}
				index = end;
			}
			continue;
		}
		events.push(all[index]!);
	}

	const starts = new Map<string, EventInBlock[]>();
	const noStarts = new Set<EventInBlock>();
	for (const item of events) {
		const { event } = item;
		if (event.kind === 'open' && event.mayHaveNoEnd) {
			starts.set(event.name, [...(starts.get(event.name) ?? []), item]);
			noStarts.add(item);
		} else if (event.kind === 'close') {
			const start = starts.get(event.name)?.pop();
			if (start) {
				noStarts.delete(start);
			}
		}
	}
	return { events: events.filter(item => !noStarts.has(item)), rawBlocks };
}
