import { maybeUnknown } from './marks.ts';
import { Writer } from './writer.ts';

/** What there is at a place of a program. */
interface Place {
	/** The function that it is in */
	readonly kind: 'async' | 'constructor' | 'function' | 'generator';
	/** Whether that is one inside of `A`. What it writes to the variable may be unknown. */
	readonly isInside: boolean;
	/** `break;` and the like, for what is around it */
	readonly jumps: readonly string[];
}

/**
 * Writes a program with a few kinds of statements, which are about one variable and a number.
 *
 * What the analysis can lack is an edge of the graph: from where something is left or throws, to what runs then. In a
 * larger program that hardly shows, as nearly every call can throw, and then one of them has the same value of the variable
 * for the same `catch`.
 */
export class SmallWriter extends Writer {
	readonly #hasFunctions: boolean;
	readonly #hasNumber: boolean;
	/** How many statements can follow, so that blocks in blocks come to an end */
	#left: number;

	constructor(random: () => number) {
		super(random);
		this.#hasFunctions = this.chance(0.3);
		this.#hasNumber = this.chance(0.4);
		this.#left = 3 + this.below(10);
	}

	program(): string {
		const start = this.chance(0.5) ? 'export ' : '';
		const number = this.#hasNumber ? ' let i = 0;' : '';
		const body = (kind: Place['kind']) =>
			`{ let x = ${this.element()};${number} ${this.#statements({ kind, isInside: false, jumps: [] }, 0)} ${this.#return()} }`;
		return this.choose([
			[3, () => `${start}function A(p) ${body('function')}`],
			[1, () => `${start}async function A(p) ${body('async')}`],
			[1, () => `${start}class A extends Object { constructor(p) ${body('constructor')} }`],
		]);
	}

	#statements(place: Place, nesting: number, least = 1): string {
		const statements: string[] = [];
		for (let count = least + this.below(3); count > 0 && this.#left > 0; count--) {
			statements.push(this.#statement(place, nesting));
		}
		if (statements.length < least) {
			statements.push(this.#assignment(place));
		}
		return statements.join(' ');
	}

	#block(place: Place, nesting: number, least = 1): string {
		return `{ ${this.#statements(place, nesting, least)} }`;
	}

	#statement(place: Place, nesting: number): string {
		this.#left--;
		const { kind, jumps } = place;
		const nested = nesting < 5 ? 1 : 0;
		const block = (least?: number) => this.#block(place, nesting + 1, least);
		return this.choose([
			[4, () => this.#assignment(place)],
			[this.#hasNumber ? 2 : 0, () => `i = ${this.below(3)};`],
			[nested * 5, () => this.#try(place, block)],
			[nested * 2.5, () => this.#loop(place, nesting)],
			[nested * 0.5, () => `if (p.is()) ${block()}${this.chance(0.4) ? ` else ${block()}` : ''}`],
			[this.#hasNumber ? nested * 1.5 : 0, () => `if (i === ${this.below(3)}) ${block()}`],
			[nested * 0.5, () => this.#labelled(place, nesting)],
			[nested * 0.5, () => `{ ${this.#using(place)} ${this.#statements(place, nesting + 1)} }`],
			[this.#hasFunctions ? nested : 0, () => this.#function(nesting)],
			[jumps.length > 0 ? 3 : 0, () => this.pick(jumps)],
			// What comes after it at the top is never reached
			[nesting === 0 ? 0.05 : 1, () => this.#end(place)],
			[0.2, () => 'p.run();'],
			[kind === 'async' ? 1 : 0, () => 'await p.later();'],
			[kind === 'generator' ? 2 : 0, () => 'yield;'],
			[kind === 'constructor' ? 1 : 0, () => 'this;'],
			[kind === 'constructor' ? 0.5 : 0, () => 'super();'],
		]);
	}

	#assignment({ isInside }: Place): string {
		return `x = ${isInside ? maybeUnknown(this.element()) : this.element()};`;
	}

	/** Of the variable, or of something else: a value that the variable has only on some ways shows only then. */
	#return(): string {
		return `return ${this.chance(0.5) ? 'x' : this.element()};`;
	}

	#end({ isInside }: Place): string {
		return this.chance(0.7) ? (isInside ? 'return;' : this.#return()) : 'throw 0;';
	}

	#try({ isInside }: Place, block: (least?: number) => string): string {
		const body = `try ${block()}`;
		const handler = () => ` catch ${!isInside && this.chance(0.3) ? '{ return x; }' : block(0)}`;
		const finalizer = () => ` finally ${block()}`;
		return this.choose([
			[3, () => body + handler()],
			[1.5, () => body + finalizer()],
			[1, () => body + handler() + finalizer()],
		]);
	}

	#loop(place: Place, nesting: number, label = ''): string {
		const ofLabel = label ? [`break ${label};`, `continue ${label};`] : [];
		const outer = place.jumps.filter(jump => jump !== 'break;' && jump !== 'continue;');
		const inner = { ...place, jumps: [...outer, 'break;', 'continue;', ...ofLabel] };
		const block = () => this.#block(inner, nesting + 1);
		const isAsync = place.kind === 'async' && this.chance(0.5);
		const each = (head: string) => `for ${isAsync ? 'await ' : ''}(${head}) ${block()}`;
		return this.choose([
			[4, () => each(`const ${this.name('v')} of p.list()`)],
			[0.7, () => each(`x of p.list(${maybeUnknown(this.element())})`)],
			[1, () => each(`${isAsync && this.chance(0.5) ? 'await ' : ''}using ${this.name('u')} of p.resources()`)],
			[0.5, () => `while (p.goesOn()) ${block()}`],
			[0.3, () => `do ${block()} while (p.goesOn());`],
			[
				1,
				() => {
					const name = this.name('n');
					return `for (let ${name} = 0; ${name} < 2; ${name}++) ${block()}`;
				},
			],
		]);
	}

	#labelled(place: Place, nesting: number): string {
		const label = this.name('l');
		return this.chance(0.5)
			? `${label}: ${this.#loop(place, nesting, label)}`
			: `${label}: ${this.#block({ ...place, jumps: [...place.jumps, `break ${label};`] }, nesting + 1)}`;
	}

	#using({ kind }: Place): string {
		return `${kind === 'async' && this.chance(0.5) ? 'await ' : ''}using ${this.name('u')} = p.resource();`;
	}

	#function(nesting: number): string {
		const body = (kind: Place['kind']) => this.#statements({ kind, isInside: true, jumps: [] }, nesting + 1);
		return this.choose([
			[2, () => `(() => { ${body('function')} })();`],
			[1, () => `p.drive((function* () { ${body('generator')} })());`],
			[1, () => `new (class extends Object { constructor() { ${body('constructor')} super(); } })();`],
		]);
	}
}
