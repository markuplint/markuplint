/**
 * Memoization of the answers that depend on each other: the accessible name of an element, its role, and what the
 * markup does not tell of its role.
 *
 * A name reads roles (whether an element allows a name from its content), and a role reads names (a condition of the
 * ARIA spec such as `:aria(has name)` of a `section`), so the computation of an answer can ask for the same answer
 * again. Two things follow from it, which every memoized answer needs, and which this module keeps in one place:
 *
 * 1. **It ends.** A question for an answer that is being computed gets a provisional answer (`whenInProgress`).
 * 2. **A provisional answer is not kept.** What was computed from a provisional answer of another computation is
 *    itself provisional: kept after that computation, it would make an answer depend on the order in which the
 *    elements are asked. It is kept until that computation ends, as the same question comes many times within
 *    it: without that, the time would grow exponentially with the depth of the elements.
 *
 * The state is module-level on purpose: a computation is synchronous and runs on one thread, so what is in progress
 * is a property of the call stack, whichever document the elements belong to.
 *
 * @module
 */

/**
 * A computation in progress whose answer another one may depend on.
 */
type Computation = {
	readonly subject: object;
	readonly question: string;
	/**
	 * The answers that hold only until this computation ends.
	 */
	provisionals?: Map<object, Map<string, Provisional>>;
};

type Provisional = {
	readonly answer: unknown;
	readonly dependencies: ReadonlySet<Computation>;
};

/**
 * The computations in progress, from the outermost to the innermost.
 */
const inProgress: Computation[] = [];

/**
 * The computations whose provisional answer the innermost memoized question has used so far, or `null` when none runs.
 */
let currentDependencies: Set<Computation> | null = null;

/**
 * Returns the answer to a question about an element, from the cache or computed. It is for `@markuplint/ml-core`, which
 * shares what is in progress with the algorithms of this package, and is not meant for the author of a rule.
 *
 * An answer is stored in `cache` when it is final, that is, when it does not depend on the provisional answer of a
 * computation that is still in progress. The provisional answer that a computation gave to itself does not count: it
 * is part of how the answer is defined.
 *
 * @template T - The type of the answer
 * @param cache - Where the final answers about the element are kept, or `null` to keep none (an element of a live
 * DOM, which may change)
 * @param subject - The element
 * @param question - The question, unique among all the questions about elements (`role:1.2`)
 * @param compute - Computes the answer
 * @param whenInProgress - Gives the provisional answer to the same question asked while `compute` runs. A question
 * without it must not be asked again by its own computation, except through another question that has it.
 * @returns The answer
 */
export function memoizeAnswer<T>(
	cache: Pick<Map<string, T>, 'get' | 'has' | 'set'> | null,
	subject: object,
	question: string,
	compute: () => T,
	whenInProgress?: () => T,
): T {
	const cached = cache?.get(question);
	if (cached !== undefined || cache?.has(question)) {
		return cached as T;
	}

	for (const computation of inProgress) {
		const provisional = computation.provisionals?.get(subject)?.get(question);
		if (provisional) {
			dependOn(provisional.dependencies);
			return provisional.answer as T;
		}
	}

	if (whenInProgress) {
		const same = inProgress.find(
			computation => computation.subject === subject && computation.question === question,
		);
		if (same) {
			currentDependencies?.add(same);
			return whenInProgress();
		}
	}

	const own: Computation | null = whenInProgress ? { subject, question } : null;
	const dependencies = new Set<Computation>();
	const depth = inProgress.length;
	const outerDependencies = currentDependencies;
	let answer: T;
	try {
		if (own) {
			inProgress.push(own);
		}
		currentDependencies = dependencies;
		answer = compute();
	} finally {
		// Assignments, not calls: when the stack overflows (elements nested by the thousands) a call here may fail, too,
		// and what is left would be taken for in progress ever after
		inProgress.length = depth;
		currentDependencies = outerDependencies;
	}

	if (own) {
		dependencies.delete(own);
	}

	const innermost = inProgress.findLast(computation => dependencies.has(computation));
	if (!innermost) {
		cache?.set(question, answer);
		return answer;
	}

	dependOn(dependencies);
	innermost.provisionals ??= new Map();
	const answers = innermost.provisionals.get(subject) ?? new Map<string, Provisional>();
	answers.set(question, { answer, dependencies });
	innermost.provisionals.set(subject, answers);
	return answer;
}

function dependOn(dependencies: ReadonlySet<Computation>) {
	if (!currentDependencies) {
		return;
	}
	for (const computation of dependencies) {
		currentDependencies.add(computation);
	}
}
