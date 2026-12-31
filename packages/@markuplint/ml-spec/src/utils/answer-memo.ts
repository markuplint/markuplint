/**
 * Memoization of the answers that depend on each other: the accessible name of an element, its role, and what the
 * markup does not tell of its role.
 *
 * A name reads roles (whether an element allows a name from its content), and a role reads names (a condition of the
 * ARIA spec such as `:aria(has name)` of a `section`), so the computation of an answer can ask for the same answer
 * again. Four things follow from it, which this module keeps in one place:
 *
 * 1. **It ends.** A question for an answer that is being computed gets a guess: first a provisional answer
 *    (`whenInProgress`), and later the answer that the computation came to the last time.
 * 2. **No answer rests on a wrong guess.** The outermost computation of a cycle is repeated until each guess in it is the
 *    answer that came out, so that all the answers of the cycle agree with each other, and then they are kept. For that the
 *    question has to say when two answers are the same (`isSame`). Several sets of answers may agree (each of two elements
 *    is named only if the other is not): the element that is asked first decides between them, and an answer that was the
 *    same for each name ({@link answerForAnyName}) may come from another set.
 *    Until then an answer that rests on a guess is kept only as long as the outermost computation that it depends on:
 *    dropped with an inner one, it would be computed once for each set of the elements that are in progress, which are 2^n.
 * 3. **A cycle that does not settle ends, too.** When a guess comes back to a wrong answer too many times
 *    ({@link MAX_RETURNS}), is corrected too many times ({@link MAX_CORRECTIONS}), or cannot be compared, the answer is the
 *    one of the first pass, and no other answer that rests on such a guess is kept. Such an answer may depend on which
 *    element is asked first.
 * 4. **A name is not read when it does not matter.** Most roles are the same with and without a name, and there is no
 *    cycle without the name. So a role is asked for through {@link answerForAnyName} by the computation of a name, and by the
 *    computation of a role for the parts of it that seldom depend on a name (the permitted roles, the conditions that the
 *    markup does not decide).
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

import { isFatalError } from '@markuplint/shared';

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
	 * It is a trial of {@link answerForAnyName}, so what depends on it does not hold for the next trial.
	 */
	readonly isTrial?: true;
	/**
	 * The answers that hold only until this computation ends.
	 */
	provisionals?: Map<object, Map<string, Provisional>>;
	/**
	 * What was given for its answer while it was in progress, when it was asked for.
	 */
	guess?: { readonly answer: unknown };
	/**
	 * What came out for the guess, once the computation has ended. Absent when it failed, so no other answer that rests on
	 * the guess is kept.
	 */
	outcome?: Doubt;
};

/**
 * What an answer rests on: nothing but the right guesses, a wrong one (another pass has a better one), or one of which that
 * is not known (another pass does not help).
 */
type Doubt = typeof NO_DOUBT | typeof WRONG_GUESS | typeof UNKNOWN_GUESS;
const NO_DOUBT = 0;
const WRONG_GUESS = 1;
const UNKNOWN_GUESS = 2;

/**
 * What a computation has read so far.
 */
type Reading = {
	/** The computations in progress whose guess it has used */
	readonly dependencies: Set<Computation>;
	/** What came out for the guesses of the computations that have ended */
	doubt: Doubt;
	/** The last computation in it that failed: whoever handled the error has read as much as that one */
	failed: Reading | null;
	/** The one that failed before this one, when it has failed itself */
	failedBefore: Reading | null;
};

type Provisional = {
	readonly answer: unknown;
	readonly dependencies: ReadonlySet<Computation>;
	readonly doubt: Doubt;
	/** Keeps it as a final answer */
	readonly settle: () => void;
};

/**
 * How many times a guess is corrected to an answer that it was before. A cycle that does not settle comes back to the same
 * answers again and again. The number of the corrections does not tell it: a name that is made of many elements may get
 * another part in each pass.
 */
const MAX_RETURNS = 8;

/**
 * How many times one guess is corrected at all, so that a cycle whose answers only grow ends, too.
 */
const MAX_CORRECTIONS = 1000;

type BetterGuess = {
	readonly answer: unknown;
	/** The wrong ones, from the provisional answer on */
	readonly earlier: readonly unknown[];
	readonly returns: number;
};

/**
 * The answers to guess with in the next pass, of the computations whose guess was wrong.
 */
type BetterGuesses = {
	readonly answers: Map<object, Map<string, BetterGuess>>;
	/** How many guesses were corrected */
	corrected: number;
};

let betterGuesses: BetterGuesses = { answers: new Map(), corrected: 0 };

/**
 * The computations in progress, from the outermost to the innermost.
 */
const inProgress: Computation[] = [];

/**
 * What the innermost computation (a memoized question, or a trial of {@link answerForAnyName}) has read so far, or `null`
 * when none runs.
 */
let current: Reading | null = null;

/**
 * The final answers that have no cache. They hold until the outermost question is answered.
 */
let passingAnswers: Map<object, Map<string, unknown>> | null = null;

/**
 * Returns the answer to a question about an element, from the cache or computed. It is for `@markuplint/ml-core`, which
 * shares what is in progress with the algorithms of this package, and is not meant for the author of a rule.
 *
 * An answer is stored in `cache` when it is final, that is, when it does not depend on a computation that is still in
 * progress. One that does is stored there when that computation has ended and every guess was right (see the module comment).
 *
 * @template T - The type of the answer
 * @param cache - Where the final answers about the element are kept, or `null` when it may change ({@link getAnswers}, an
 * element of a live DOM), so that they are kept only until the outermost question is answered
 * @param subject - The element
 * @param question - The question, unique among all the questions about elements (`role:1.2`)
 * @param compute - Computes the answer
 * @param whenInProgress - Gives the provisional answer to the same question asked while `compute` runs. A question
 * without it must not be asked again by its own computation, except through another question that has it.
 * @param isSame - Whether two answers are the same. Without it, a provisional answer that was given is never replaced by
 * the answer that came out, so `compute` may run on a wrong one.
 * @returns The answer
 */
export function memoizeAnswer<T>(
	cache: Pick<Map<string, T>, 'get' | 'has' | 'set'> | null,
	subject: object,
	question: string,
	compute: () => T,
	whenInProgress?: () => T,
	isSame?: (a: T, b: T) => boolean,
): T {
	if (!current) {
		// The outermost question: what is kept until it is answered is dropped by `run`, whether or not it fails
		return run(null, () => memoizeAnswer(cache, subject, question, compute, whenInProgress, isSame)).answer;
	}

	const kept = cache ?? passingAnswers?.get(subject);
	const cached = kept?.get(question);
	if (cached !== undefined || kept?.has(question)) {
		return cached as T;
	}

	const about = cache ?? subject;
	for (const computation of inProgress) {
		const provisional = computation.provisionals?.get(about)?.get(question);
		if (provisional) {
			readAsWell(current, provisional);
			return provisional.answer as T;
		}
	}

	if (whenInProgress) {
		const same = inProgress.find(computation => computation.about === about && computation.question === question);
		if (same) {
			current.dependencies.add(same);
			same.guess ??= betterGuesses.answers.get(about)?.get(question) ?? { answer: whenInProgress() };
			return same.guess.answer as T;
		}
	}

	let ofFirstPass: { readonly answer: T } | null = null;
	for (;;) {
		const corrected = betterGuesses.corrected;
		const own: Computation | null = whenInProgress ? { about, question } : null;
		const { answer, reading } = run(own, compute);
		// What it depends on, from the outermost to the innermost. A trial among them, or between two of them, is what it
		// holds for: a guess of a computation in the trial may be right on the assumption alone.
		const isUsed = (computation: Computation) => reading.dependencies.has(computation);
		const outermost = inProgress.findIndex(isUsed);
		const innermost = inProgress.findLastIndex(isUsed);
		const trial =
			outermost === -1
				? undefined
				: inProgress.slice(outermost, innermost + 1).findLast(computation => computation.isTrial);
		if (own) {
			own.outcome = own.guess ? checkGuess(own, own.guess.answer as T, answer, isSame, !!trial) : NO_DOUBT;
			reading.doubt = moreDoubtful(reading.doubt, own.outcome);
		}

		const settle = (final: T) => {
			if (cache) {
				cache.set(question, final);
			} else {
				passingAnswers ??= new Map();
				keep(passingAnswers, subject, question, final);
			}
		};

		// A wrong guess that a trial made is not corrected, so what rests on it is dropped with the trial, too
		const holder =
			outermost === -1
				? undefined
				: (trial ??
					(reading.doubt === WRONG_GUESS
						? inProgress.slice(outermost).findLast(computation => computation.isTrial)
						: undefined) ??
					inProgress[outermost]);
		if (holder) {
			// It is part of the cycle of a computation around it, which is the one to be repeated
			readAsWell(current, reading);
			holder.provisionals ??= new Map();
			for (const [subjectOfInner, answers] of own?.provisionals ?? []) {
				for (const [questionOfInner, inner] of answers) {
					// What was computed on the way agrees with this answer. Computed again after the cycle, it might not.
					keep(holder.provisionals, subjectOfInner, questionOfInner, {
						...inner,
						dependencies: new Set([...inner.dependencies, ...reading.dependencies]),
						doubt: moreDoubtful(inner.doubt, reading.doubt),
					});
				}
			}
			keep(holder.provisionals, about, question, {
				answer,
				dependencies: reading.dependencies,
				doubt: reading.doubt,
				settle: () => settle(answer),
			});
			return answer;
		}

		ofFirstPass ??= { answer };
		if (reading.doubt === WRONG_GUESS && betterGuesses.corrected > corrected) {
			continue;
		}
		for (const answers of own?.provisionals?.values() ?? []) {
			for (const provisional of answers.values()) {
				if (
					provisional.doubt === NO_DOUBT &&
					[...provisional.dependencies].every(({ outcome }) => outcome === NO_DOUBT)
				) {
					provisional.settle();
				}
			}
		}
		const final = reading.doubt === NO_DOUBT ? answer : ofFirstPass.answer;
		settle(final);
		return final;
	}
}

/**
 * Compares the answer that came out with what was given for it, and has the next pass begin with it when it is another one.
 */
function checkGuess<T>(
	{ about, question }: Computation,
	guess: T,
	answer: T,
	isSame: ((a: T, b: T) => boolean) | undefined,
	isOfTrial: boolean,
): Doubt {
	if (!isSame) {
		return UNKNOWN_GUESS;
	}
	if (isSame(guess, answer)) {
		return NO_DOUBT;
	}
	if (isOfTrial) {
		// It is not the answer for the names as they are
		return WRONG_GUESS;
	}
	const previous = betterGuesses.answers.get(about)?.get(question);
	const earlier = [...(previous?.earlier ?? []), guess];
	const returns = (previous?.returns ?? 0) + (earlier.some(wrong => isSame(wrong as T, answer)) ? 1 : 0);
	if (returns > MAX_RETURNS || earlier.length > MAX_CORRECTIONS) {
		return UNKNOWN_GUESS;
	}
	keep(betterGuesses.answers, about, question, { answer, earlier, returns });
	betterGuesses.corrected++;
	return WRONG_GUESS;
}

function moreDoubtful(a: Doubt, b: Doubt): Doubt {
	return a > b ? a : b;
}

/**
 * Adds what an answer rests on to what the computation that uses the answer has read.
 */
function readAsWell(reading: Reading, { dependencies, doubt }: Pick<Provisional, 'dependencies' | 'doubt'>) {
	reading.doubt = moreDoubtful(reading.doubt, doubt);
	for (const computation of dependencies) {
		if (computation.outcome === undefined) {
			reading.dependencies.add(computation);
		} else {
			reading.doubt = moreDoubtful(reading.doubt, computation.outcome);
		}
	}
}

/**
 * Runs a computation.
 *
 * @template T - The type of the answer
 * @param own - The computation, while which it is in progress, or `null` when nothing may depend on it
 * @param compute - Computes the answer
 * @returns The answer, with what it rests on apart from the guess of itself
 */
function run<T>(own: Computation | null, compute: () => T): { readonly answer: T; readonly reading: Reading } {
	const reading: Reading = { dependencies: new Set(), doubt: NO_DOUBT, failed: null, failedBefore: null };
	const depth = inProgress.length;
	const outer = current;
	let isDone = false;
	let answer: T;
	try {
		if (own) {
			inProgress.push(own);
		}
		current = reading;
		answer = compute();
		isDone = true;
	} finally {
		// Assignments first, and no call before them: when the stack overflows (elements nested by the thousands) a call may
		// fail here, too, and what is left would be taken for in progress ever after
		inProgress.length = depth;
		current = outer;
		if (!isDone && outer) {
			reading.failedBefore = outer.failed;
			outer.failed = reading;
		}
		if (!outer) {
			passingAnswers = null;
			betterGuesses = { answers: new Map(), corrected: 0 };
		}
	}
	const failures = [reading.failed];
	for (let failure = failures.pop(); failure !== undefined; failure = failures.pop()) {
		if (failure) {
			readAsWell(reading, failure);
			failures.push(failure.failed, failure.failedBefore);
		}
	}
	if (own) {
		reading.dependencies.delete(own);
	}
	return { answer, reading };
}

/**
 * What a question is tried with: whether each element that it asks for has a name.
 */
type Assumption = {
	/** What is computed on the assumption depends on it, so it is dropped with it */
	readonly computation: Computation;
	/** The names to assume, in the order in which they are asked for. One that is not among them is assumed to be there */
	readonly given: readonly boolean[];
	readonly asked: { readonly el: object; readonly version: string; readonly isNamed: boolean }[];
};

let assumption: Assumption | null = null;

/**
 * How many times a question is tried beyond the number of the names that it asks for. A question that walks up the
 * ancestors stops at the first one that is assumed to have a name, so n ancestors that are `generic` without one take
 * n + 1 trials. The combinations of n names that do not depend on each other are 2^n, which is not worth the time: the
 * names are read when the trials run out. A question about many elements is to be asked for each of them instead.
 */
const EXTRA_TRIALS = 8;

/**
 * Answers a question about roles without a name when the answer is the same whether or not the elements have one, and
 * with the names otherwise. It is for the questions about roles that the computation of a name asks, itself or through the
 * computation of a role: a role that reads a name again makes a cycle, which is computed more than once (see the module
 * comment). It is exported for `@markuplint/ml-core` and is not meant for the author of a rule.
 *
 * The question is tried with every name that it asks for ({@link hasNameOrAssumed}) assumed to be there and not to be there, in
 * each combination, until two answers differ, one rests on a guess of an answer that is being computed, or the trials run
 * out ({@link EXTRA_TRIALS}). Then it is asked with the names. A question that asks others through this function in turn is
 * tried once for each combination of them, so the answer of a question that many elements ask is to be kept
 * (`askOfRole`).
 *
 * @template T - The type of the answer, which is compared with `===`
 * @param ask - Asks the question, more than once
 * @returns What `ask` returns
 */
export function answerForAnyName<T extends boolean | number | string | null | undefined>(ask: () => T): T {
	const outer = assumption;
	const answers = new Set<T>();
	let given: boolean[] = [];
	let names = 0;
	for (let i = 0; i < names + EXTRA_TRIALS; i++) {
		// `about` is a new object, so no question is taken for this one: it is a computation only so that what is computed on
		// the assumption is dropped with it
		const trial: Assumption = {
			computation: { about: {}, question: 'assumption', isTrial: true },
			given,
			asked: [],
		};
		try {
			assumption = trial;
			const { answer, reading } = run(trial.computation, ask);
			if (reading.dependencies.size > 0 || reading.doubt !== NO_DOUBT) {
				// It rests on a guess, which is made for the names as they are
				break;
			}
			answers.add(answer);
		} catch (error: unknown) {
			if (isFatalError(error)) {
				throw error;
			}
			// It may fail on the assumption only
			break;
		} finally {
			assumption = outer;
		}
		if (answers.size > 1) {
			break;
		}
		names = Math.max(names, trial.asked.length);
		// The next combination: the last name that was assumed to be there is assumed not to be
		given = trial.asked.map(({ isNamed }) => isNamed);
		const last = given.lastIndexOf(true);
		if (last === -1) {
			return [...answers][0]!;
		}
		given = [...given.slice(0, last), false];
	}
	return ask();
}

/**
 * Whether an element has a name, for a condition that decides its role (`:aria(has name)`). Every such condition has to
 * ask it here, so that {@link answerForAnyName} can answer without the name. It is exported for `@markuplint/selector` and
 * is not meant for the author of a rule.
 *
 * @param el - The element, as it is rendered
 * @param version - The version of ARIA that the name is computed with
 * @param read - Computes whether it has one
 * @returns What `read` returns, or what is assumed while a question is tried
 */
export function hasNameOrAssumed(el: object, version: string, read: () => boolean): boolean {
	if (!assumption) {
		return read();
	}
	current?.dependencies.add(assumption.computation);
	const { asked, given } = assumption;
	const known = asked.find(name => name.el === el && name.version === version);
	if (known) {
		return known.isNamed;
	}
	const isNamed = given[asked.length] ?? true;
	asked.push({ el, version, isNamed });
	return isNamed;
}

function keep<T>(answers: Map<object, Map<string, T>>, about: object, question: string, answer: T) {
	const answersAbout = answers.get(about) ?? new Map<string, T>();
	answersAbout.set(question, answer);
	answers.set(about, answersAbout);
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
