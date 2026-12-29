import { withoutMarks } from './marks.ts';

/** What the runs of a program have in common. */
interface Input {
	readonly random: () => number;
	/** What an object is in the result. What has none is `other` there. */
	readonly labels: WeakMap<WeakKey, string>;
}

/** An object of its own for an element, which JSX has none of here. */
function labelled({ labels }: Input, label: string): object {
	const object = {};
	labels.set(object, label);
	return object;
}

/** Marks an element as one that may be unknown. What the input has can stay as it is. */
function through(input: Input, value: unknown): unknown {
	const label = input.labels.get(value as WeakKey);
	return label?.includes('<') ? labelled(input, `~${label.replace('~', '')}`) : value;
}

/** An object whose properties `a` and `b` are again such objects. */
function tree(input: Input, label: string): object {
	const object = labelled(input, label);
	for (const name of ['a', 'b']) {
		const set = (value: unknown) => {
			Object.defineProperty(object, name, { value, configurable: true, enumerable: true, writable: true });
			return value;
		};
		Object.defineProperty(object, name, {
			configurable: true,
			enumerable: true,
			get: () => set(tree(input, `${label}.${name}`)),
			set,
		});
	}
	return object;
}

class Thrown extends Error {
	constructor() {
		super('Thrown on purpose');
	}
}

/** The parameter of a program. What its methods return is unknown to the analysis. */
function parameterOf(input: Input): object {
	const { random } = input;
	let rounds = 12;
	let calls = 0;
	/** What code from elsewhere has, with the element that it writes to it: see `keep` */
	const kept: (readonly [value: unknown, element: unknown])[] = [];
	let isChanging = false;
	// Loops in loops can go on for long, although each of them ends
	const count = () => {
		if (++calls > 3000) {
			throw new Error('Too many calls');
		}
		// A getter that this reads can come here again, as often as the stack allows, which each runtime has another one of
		if (isChanging) {
			return;
		}
		isChanging = true;
		try {
			for (const [value, element] of kept) {
				change(value, element, 0);
			}
		} finally {
			isChanging = false;
		}
	};
	/** Does what code that has a value can do to it, and to what is in it. */
	const change = (value: unknown, element: unknown, nesting: number, owner: object = {}) => {
		const isObject = (typeof value === 'object' && value !== null) || typeof value === 'function';
		if (!isObject || input.labels.has(value) || nesting > 3 || random() < 0.3) {
			return;
		}
		if (typeof value === 'function') {
			change(Reflect.apply(value, owner, []), element, nesting + 1);
			return;
		}
		for (const part of Object.values(value)) {
			change(part, element, nesting + 1, value);
		}
		if (Object.isFrozen(value)) {
			return;
		}
		if (Array.isArray(value)) {
			// Some lists have objects in them, whose properties the program reads
			if (!value.some(part => typeof part === 'object' && part !== null && !input.labels.has(part))) {
				value.unshift(through(input, element));
			}
		} else if (!('o' in value)) {
			Reflect.set(value, random() < 0.5 ? 'a' : 'b', through(input, element));
		}
	};
	const canThrow = (probability: number) => {
		count();
		if (random() < probability) {
			throw new Thrown();
		}
	};
	const any = (value: unknown, nesting: number): object => {
		const items = Array.from({ length: 4 }, () => {
			if (nesting < 3 && random() < 0.5) {
				return any(value, nesting + 1);
			}
			return random() < 0.6 ? value : undefined;
		});
		return Object.assign(nesting < 3 ? items : [], { a: items[0], b: items[1], c: items[2] });
	};
	const list = (...values: readonly unknown[]): Iterable<unknown> => ({
		[Symbol.iterator]() {
			const left = values.length > 0 ? [...values] : Array.from({ length: Math.floor(random() * 3) });
			return {
				next() {
					canThrow(0.1);
					return left.length > 0 ? { value: left.shift(), done: false } : { value: undefined, done: true };
				},
				// A loop calls it that ends before the list does, and a pattern that does not read all of it
				return() {
					canThrow(0.4);
					return { value: undefined, done: true };
				},
			};
		},
	});
	const later = () => new Promise<void>((resolve, reject) => (random() < 0.4 ? reject(new Thrown()) : resolve()));
	const resource = () => ({
		[Symbol.dispose]: () => canThrow(0.4),
		[Symbol.asyncDispose]: later,
	});
	return {
		is: () => (count(), random() < 0.5),
		goesOn: () => (count(), rounds-- > 0 && random() < 0.6),
		index: () => (count(), Math.floor(random() * 4)),
		maybe: () => (count(), random() < 0.5 ? { x: 1, y: 2, f: () => 1 } : undefined),
		run: () => canThrow(0.4),
		/** Has a value from then on, and writes an element to it whenever it runs */
		keep(value: unknown, element: unknown) {
			kept.push([value, element]);
			count();
		},
		later,
		throws(value: unknown) {
			canThrow(0.5);
			return through(input, value);
		},
		o: tree(input, 'param0.o'),
		list,
		resource,
		resources: () => list(...Array.from({ length: Math.floor(random() * 3) }, resource)),
		/** The caller of a generator can end it wherever it is */
		drive(iterator: Generator) {
			for (let isDone: boolean | undefined = false; !isDone;) {
				count();
				const chance = random();
				({ done: isDone } =
					chance < 0.6
						? iterator.next()
						: chance < 0.8
							? iterator.return(null)
							: iterator.throw(new Thrown()));
			}
		},
		box: (value: unknown) => ({ v: through(input, value) }),
		Box: class {
			v: unknown;
			constructor(value: unknown) {
				this.v = through(input, value);
			}
		},
		last: (...values: readonly unknown[]) => through(input, values.at(-1)),
		tag: () => 1,
		/** Something whose parts, and theirs, are the value, `undefined` or more of the same */
		any: (value: unknown) => any(through(input, value), 0),
		/** Something that can throw, or have nothing, wherever a pattern reads it */
		failing(value: unknown) {
			const part = () => {
				const chance = random();
				if (chance < 0.3) {
					throw new Thrown();
				}
				return chance < 0.5 ? undefined : through(input, value);
			};
			const chance = random();
			if (chance < 0.15) {
				return;
			}
			const parts = {
				get a() {
					return part();
				},
				get b() {
					return part();
				},
			};
			if (chance < 0.25) {
				return parts;
			}
			return Object.defineProperty(parts, Symbol.iterator, {
				*value() {
					yield part();
					yield part();
					yield part();
				},
			});
		},
	};
}

function nameOf(value: unknown, { labels }: Input): string {
	if (typeof value === 'string') {
		return /\s/.test(value) ? 'other' : `'${value}'`;
	}
	return value === null || value === undefined || typeof value === 'boolean'
		? String(value)
		: (labels.get(value as WeakKey) ?? 'other');
}

/**
 * Runs a program many times.
 *
 * @param program - What a writer wrote, with the marks in it
 * @param random - Decides which branches it takes, and what throws
 * @returns What it returned, each once and sorted, as `Program` of `programs.ts` has it
 * @throws When it is not JavaScript, or uses something that the input does not have. A `catch` in the program does not hide
 *   that
 */
export async function run(program: string, random: () => number): Promise<string[]> {
	const input: Input = { random, labels: new WeakMap() };
	const code = withoutMarks(program, 'run')
		.replace(/^export /, "'use strict'; ")
		.replaceAll(/<(e\d+)\/>/g, "element('<$1>')");
	const result = code.includes('class A ') ? 'p => new A(p)' : 'A';
	// The functions after `A` have no way to its parameter, so they have it as `q`: that of the current call
	let current: object = {};
	const main = new Function('element', 'through', 'use', 'q', `${code} return ${result};`)(
		(label: string) => labelled(input, label),
		(value: unknown) => through(input, value),
		() => 1,
		new Proxy({}, { get: (_, name) => Reflect.get(current, name) }),
	) as (parameter: object) => unknown;
	const missing = new Set<string>();
	const returned = new Set<string>();
	for (let i = 0; i < 80; i++) {
		const parameter = new Proxy(parameterOf(input), {
			get(target, name) {
				if (!(name in target)) {
					missing.add(String(name));
				}
				return Reflect.get(target, name);
			},
		});
		current = parameter;
		try {
			returned.add(nameOf(await main(parameter), input));
		} catch {
			// Many a program throws, on purpose or not
		}
	}
	if (missing.size > 0) {
		throw new Error(`The input does not have ${[...missing].join(', ')}: ${withoutMarks(program, 'source')}`);
	}
	return [...returned].toSorted();
}
