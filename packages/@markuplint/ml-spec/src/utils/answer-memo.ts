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
 * An answer is not kept either when what it is about may change: an element of a live DOM, and one of
 * `@markuplint/ml-core` while a component is read as it is written (`MLElement#readAsWritten`) and not as the element that
 * it stands for, or while the pretenders are applied to one element after another. Such an element says so
 * (`MLNode#isSettled`), and {@link getAnswers} and {@link keepIfSettled} neither keep what is read of it nor give what was
 * kept. Nothing changes while a question is answered, so what was computed for it is kept until then: the time would grow
 * exponentially otherwise, as above.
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
	/**
	 * The cache of the answers about the element, or the element when there is none: an element that is asked about as it
	 * is written, and as it is rendered in the course of it, is not asked the same question.
	 */
	readonly about: object;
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
 * The final answers that have no cache. They hold until the outermost question is answered.
 */
let passingAnswers: Map<object, Map<string, unknown>> | null = null;

/**
 * Returns the answer to a question about an element, from the cache or computed. It is for `@markuplint/ml-core`, which
 * shares what is in progress with the algorithms of this package, and is not meant for the author of a rule.
 *
 * An answer is stored in `cache` when it is final, that is, when it does not depend on the provisional answer of a
 * computation that is still in progress. The provisional answer that a computation gave to itself does not count: it
 * is part of how the answer is defined.
 *
 * @template T - The type of the answer
 * @param cache - Where the final answers about the element are kept, or `null` when it may change ({@link getAnswers}, an
 * element of a live DOM), so that they are kept only until the outermost question is answered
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
	const kept = cache ?? passingAnswers?.get(subject);
	const cached = kept?.get(question);
	if (cached !== undefined || kept?.has(question)) {
		return cached as T;
	}

	const about = cache ?? subject;
	for (const computation of inProgress) {
		const provisional = computation.provisionals?.get(about)?.get(question);
		if (provisional) {
			dependOn(provisional.dependencies);
			return provisional.answer as T;
		}
	}

	if (whenInProgress) {
		const same = inProgress.find(computation => computation.about === about && computation.question === question);
		if (same) {
			currentDependencies?.add(same);
			return whenInProgress();
		}
	}

	const own: Computation | null = whenInProgress ? { about, question } : null;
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
		if (!outerDependencies) {
			passingAnswers = null;
		}
	}

	if (own) {
		dependencies.delete(own);
	}

	const innermost = inProgress.findLast(computation => dependencies.has(computation));
	if (!innermost) {
		if (cache) {
			cache.set(question, answer);
		} else if (outerDependencies) {
			passingAnswers ??= new Map();
			keep(passingAnswers, subject, question, answer);
		}
		return answer;
	}

	dependOn(dependencies);
	innermost.provisionals ??= new Map();
	keep(innermost.provisionals, about, question, { answer, dependencies });
	return answer;
}

function keep<T>(answers: Map<object, Map<string, T>>, about: object, question: string, answer: T) {
	const answersAbout = answers.get(about) ?? new Map<string, T>();
	answersAbout.set(question, answer);
	answers.set(about, answersAbout);
}

function dependOn(dependencies: ReadonlySet<Computation>) {
	if (!currentDependencies) {
		return;
	}
	for (const computation of dependencies) {
		currentDependencies.add(computation);
	}
}

/**
 * Finds the cache for {@link memoizeAnswer}.
 *
 * @template K - What the answers are kept by
 * @template T - The type of the answers
 * @param kept - The caches
 * @param key - What the answers are kept by: the element, or the root of its tree
 * @param el - The element
 * @returns The cache, or `null` while the element is not settled (see the module comment)
 */
export function getAnswers<K extends object, T>(
	kept: Pick<WeakMap<K, Map<string, T>>, 'get' | 'set'>,
	key: K,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: ElementOfMLCore,
): Map<string, T> | null {
	return el.isSettled === false ? null : keepIfSettled(kept, key, el, () => new Map());
}

/**
 * Reads something of an element that no other answer depends on in turn, and keeps it.
 *
 * @template K - What it is kept by
 * @template V - What is read
 * @param kept - Where it is kept
 * @param key - What it is kept by: the element, or the root of its tree
 * @param el - The element
 * @param read - Reads it
 * @returns What `read` returns: at this moment while the element is not settled (see the module comment)
 */
export function keepIfSettled<K extends object, V extends {}>(
	kept: Pick<WeakMap<K, V>, 'get' | 'set'>,
	key: K,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: ElementOfMLCore,
	read: () => V,
): V {
	if (el.isSettled === false) {
		return read();
	}
	let value = kept.get(key);
	if (value === undefined) {
		value = read();
		kept.set(key, value);
	}
	return value;
}

/** An element, which has the member when it is one of `@markuplint/ml-core` */
type ElementOfMLCore = Element & { readonly isSettled?: boolean };
