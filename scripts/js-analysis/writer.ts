/** One of the things to write next, with how often it is the one. */
export type Choice = readonly [weight: number, write: () => string];

/** Writes a program at random. */
export abstract class Writer {
	#elements = 0;
	#names = 0;
	readonly #random: () => number;

	constructor(random: () => number) {
		this.#random = random;
	}

	/** One program: a function `A` with a parameter `p`, which is the input of `run.ts`. The marks of `marks.ts` are in it. */
	abstract program(): string;

	/** One that is nowhere else in the program */
	protected element(): string {
		return `<e${this.#elements++}/>`;
	}

	protected name(prefix: string): string {
		return `${prefix}${this.#names++}`;
	}

	protected choose(choices: readonly Choice[]): string {
		let total = 0;
		for (const [weight] of choices) {
			total += weight;
		}
		let left = this.#random() * total;
		for (const [weight, write] of choices) {
			left -= weight;
			if (left < 0) {
				return write();
			}
		}
		throw new Error('There is nothing to choose from');
	}

	/** One of a list that is not empty. */
	protected pick<T>(list: readonly T[]): T {
		return list[this.below(list.length)] as T;
	}

	protected chance(probability: number): boolean {
		return this.#random() < probability;
	}

	protected below(limit: number): number {
		return Math.floor(this.#random() * limit);
	}
}
