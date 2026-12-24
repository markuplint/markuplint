import type { MLASTFlatBranch, MLASTFlatStatement } from '@markuplint/ml-ast';

/** What is known of the conditions of the source: whether each is true, and the branch that a `switch` takes */
export type Facts = ReadonlyMap<string, boolean | number>;

type Condition = {
	readonly expression: string;
	readonly isNegated: boolean;
};

const OPEN_BRACKETS = '([{';
const CLOSE_BRACKETS = ')]}';

/**
 * Tells which branches of two statements are rendered together, as they are on the same condition:
 *
 * ```erb
 * <% if a %><ul><% else %><ol><% end %>…<% if a %></ul><% end %><% unless a %></ol><% end %>
 * ```
 *
 * Two conditions are the same when they are written the same, but for negations. That the value of one changes between
 * the two is not taken into account.
 */
export class BranchConditions {
	readonly #facts = new Map<readonly MLASTFlatBranch[], readonly Facts[]>();

	/** What holds in each branch of the source, by each of the conditions */
	#pages: ReadonlyMap<string, readonly Facts[]> | null = null;

	/** The number of the values that each condition can have */
	readonly #valueCounts = new Map<string, number>();

	/** The conditions that more than one statement has */
	readonly #repeated: ReadonlySet<string>;

	/**
	 * @param statements - The statements of the source
	 */
	constructor(statements: readonly MLASTFlatStatement[]) {
		const seen = new Set<string>();
		const repeated = new Set<string>();
		for (const { branches } of statements) {
			const facts = branches.map((_, index) => readFacts(branches, index));
			if (!this.hasElse(branches)) {
				facts.push(readFacts(branches, branches.length));
			}
			this.#facts.set(branches, facts);
			for (const condition of new Set(facts.flatMap(fact => [...fact.keys()]))) {
				(seen.has(condition) ? repeated : seen).add(condition);
				this.#valueCounts.set(condition, branches[0]!.type.startsWith('switch:') ? facts.length : 2);
			}
		}
		this.#repeated = repeated;
	}

	/**
	 * @param branches - The branches of a statement
	 * @returns Whether one of them is always rendered. The index after the last one is that of the `else` that a statement without
	 *   one does not have.
	 */
	hasElse(branches: readonly MLASTFlatBranch[]): boolean {
		return (
			['if:else', 'switch:default', 'each:empty'].includes(branches.at(-1)!.type) ||
			// Mustache can have the section for nothing first: `{{^a}}…{{/a}}{{#a}}…{{/a}}`
			(branches.length > 1 && branches[0]!.type === 'each:empty')
		);
	}

	/**
	 * @param branches - The branches of a statement
	 * @param index - The index of a branch
	 * @returns Whether another statement has a condition that the branch depends on
	 */
	isRepeated(branches: readonly MLASTFlatBranch[], index: number): boolean {
		return (
			this.#facts
				.get(branches)
				?.[index]?.keys()
				.some(condition => this.#repeated.has(condition)) ?? false
		);
	}

	/**
	 * @param branches - The branches of a statement
	 * @param index - The index of a branch
	 * @param known - What is known
	 * @returns Whether nothing that is known tells that the branch is not rendered
	 */
	mayBeRendered(branches: readonly MLASTFlatBranch[], index: number, known: Facts): boolean {
		const facts = this.#facts.get(branches)?.[index] ?? [];
		return ![...facts].some(([condition, value]) => known.has(condition) && known.get(condition) !== value);
	}

	/**
	 * Joins what is known of pages that need not be told apart: a condition that is true in one and false in another, which
	 * have the rest in common, tells nothing of them together.
	 *
	 * @param pages - What is known of each page
	 * @returns What is known of each that is left, and the indexes of the pages that it is of
	 */
	merge(pages: readonly Facts[]): readonly { readonly known: Facts; readonly indexes: readonly number[] }[] {
		let merged = pages.map((known, index) => ({ known, indexes: [index] }));
		for (let isDone = false; !isDone;) {
			isDone = true;
			for (const condition of new Set(merged.flatMap(({ known }) => [...known.keys()]))) {
				const groups = Map.groupBy(merged, ({ known }) =>
					JSON.stringify([...known].filter(([key]) => key !== condition).toSorted(compareKeys)),
				);
				merged = [...groups.values()].flatMap(group => {
					const values = new Set(group.map(({ known }) => known.get(condition)));
					if (
						group.length === 1 ||
						(!values.has(undefined) && values.size < this.#valueCounts.get(condition)!)
					) {
						return group;
					}
					isDone = false;
					return [
						{
							known: new Map([...group[0]!.known].filter(([key]) => key !== condition)),
							indexes: group.flatMap(({ indexes }) => indexes),
						},
					];
				});
			}
		}
		// Those that say the same
		return [...Map.groupBy(merged, ({ known }) => JSON.stringify([...known].toSorted(compareKeys))).values()].map(
			group => ({ known: group[0]!.known, indexes: group.flatMap(({ indexes }) => indexes) }),
		);
	}

	/**
	 * @param known - What is known
	 * @param branches - The branches of a statement
	 * @param index - The index of a branch
	 * @returns What is known where the branch is rendered
	 */
	add(known: Facts, branches: readonly MLASTFlatBranch[], index: number): Facts {
		return new Map([...known, ...(this.#facts.get(branches)?.[index] ?? [])]);
	}

	/**
	 * @param known - What is known
	 * @param branches - The branches of a statement
	 * @returns What is known without the conditions of the statement
	 */
	remove(known: Facts, branches: readonly MLASTFlatBranch[]): Facts {
		const conditions = new Set(this.#facts.get(branches)?.flatMap(facts => [...facts.keys()]));
		return new Map([...known].filter(([condition]) => !conditions.has(condition)));
	}

	/**
	 * @param known - What holds for a page
	 * @returns Whether the source tells that a page can be so: one condition can be true and false, and what is in a branch can
	 *   be on another condition. That two statements beside each other can have any two of their branches together is not told:
	 *   their conditions may depend on each other in a way that is not written.
	 */
	canHold(known: Facts): boolean {
		if (known.size <= 1) {
			return true;
		}
		this.#pages ??= readPages(this.#facts);
		const [[condition] = ['']] = known;
		return (this.#pages.get(condition) ?? []).some(page =>
			[...known].every(([key, value]) => page.get(key) === value),
		);
	}
}

/**
 * @param statements - What holds in the branches of each statement for the statement itself
 * @returns What holds there with the branches that the statement is in, by each of the conditions
 */
function readPages(
	statements: ReadonlyMap<readonly MLASTFlatBranch[], readonly Facts[]>,
): ReadonlyMap<string, readonly Facts[]> {
	const pages = new Map<string, Facts[]>();
	const around: { readonly branches: readonly MLASTFlatBranch[]; readonly pages: readonly Facts[] }[] = [];
	const sorted = [...statements].toSorted(([[a]], [[b]]) => a!.startOffset - b!.startOffset);
	for (const [branches, facts] of sorted) {
		const { startOffset } = branches[0]!;
		while (around.length > 0 && around.at(-1)!.branches.at(-1)!.endOffset < startOffset) {
			around.pop();
		}
		const parent = around.at(-1);
		const index = parent?.branches.findIndex(branch => startOffset <= branch.endOffset) ?? -1;
		const pagesOfStatement = facts.map(fact => new Map([...(parent?.pages[index] ?? []), ...fact]));
		around.push({ branches, pages: pagesOfStatement });
		for (const page of pagesOfStatement) {
			for (const condition of page.keys()) {
				pages.set(condition, [...(pages.get(condition) ?? []), page]);
			}
		}
	}
	return pages;
}

function compareKeys([a]: readonly [string, unknown], [b]: readonly [string, unknown]) {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * @param branches - The branches of a statement
 * @param index - The index of a branch, or that of the `else` which the statement does not have
 * @returns What holds where the branch is rendered: its condition does, and those of the branches before it do not
 */
function readFacts(branches: readonly MLASTFlatBranch[], index: number): Facts {
	if (branches[0]!.type.startsWith('switch:')) {
		return new Map([[JSON.stringify(branches.map(branch => [branch.type, branch.expression])), index]]);
	}
	const { type = 'if:else', expression = '' } = branches[index] ?? {};
	const facts = new Map<string, boolean>();
	const add = (source: string, value: boolean) => {
		const condition = readCondition(source);
		facts.set(condition.expression, condition.isNegated ? !value : value);
	};
	if (type === 'each:empty' && index === 0 && branches[1]) {
		add(branches[1].expression, false);
		return facts;
	}
	if (type !== 'each') {
		for (const before of branches.slice(0, index)) {
			add(before.expression, false);
		}
	}
	if (type === 'if' || type === 'if:elseif' || type === 'each') {
		add(expression, true);
	}
	return facts;
}

/**
 * Takes the negations off an expression: `!a`, `!!a`, `!(a && b)`, `not a`, and `^a` of Mustache. `!a && b` is not one.
 *
 * @param source - The expression
 * @returns The rest of it, and whether it is negated
 */
function readCondition(source: string): Condition {
	const expression = source.trim();
	if (expression.startsWith('(') && findEndOfBrackets(expression) === expression.length) {
		return readCondition(expression.slice(1, -1));
	}
	const [negation] = /^(?:!|not(?=[\s(])|\^)/.exec(expression) ?? [];
	if (negation) {
		const rest = expression.slice(negation.length).trim();
		const inner = readCondition(rest);
		if (inner.expression !== rest || findEndOfOperand(rest) === rest.length) {
			return { expression: inner.expression, isNegated: !inner.isNegated };
		}
	}
	return { expression, isNegated: false };
}

/**
 * @param code - A code
 * @returns The index after the operand that it starts with: names, and what is in brackets (`a.b(c)[d]`, `$a->b`). The name of a
 *   method of Ruby may end with a `?` or a `!` (`a.empty?`)
 */
function findEndOfOperand(code: string): number {
	let index = 0;
	while (index < code.length) {
		const rest = code.slice(index, index + 2);
		if (OPEN_BRACKETS.includes(rest[0]!)) {
			index += findEndOfBrackets(code.slice(index));
		} else if (/^(?:\?\.|->|::)/.test(rest)) {
			index += 2;
		} else if (/^[\w$@.]/.test(rest)) {
			index++;
		} else if (/^[?!]\(?$/.test(rest)) {
			index++;
		} else {
			break;
		}
	}
	return index;
}

/**
 * @param code - A code that starts with a bracket
 * @returns The index after the bracket that closes it, or the length of the code. A bracket in a string counts as well: the
 *   condition is then read as another one, and not as the same.
 */
function findEndOfBrackets(code: string): number {
	let depth = 0;
	for (let index = 0; index < code.length; index++) {
		if (OPEN_BRACKETS.includes(code[index]!)) {
			depth++;
		} else if (CLOSE_BRACKETS.includes(code[index]!)) {
			depth--;
			if (depth === 0) {
				return index + 1;
			}
		}
	}
	return code.length + 1;
}
