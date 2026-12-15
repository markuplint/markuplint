/**
 * The characters of a string that a tokenizer reads one by one and puts back.
 *
 * A tokenizer that copied the string it reads into an array (`[...raw]`) for every tag or attribute would copy the
 * whole of the rest of the text each time, which makes the reading of a text of many tags quadratic. This reads the
 * string by an index instead, so that the rest of the text is a slice (`rest`) and is never copied.
 *
 * A character is a code point, as `[...raw]` splits it. What is put back (`unshift`) is, in the cases that a tokenizer
 * has, the characters it has just read, so the index goes back; anything else is held in front of the rest.
 */
export class CharQueue {
	readonly #source: string;
	#index = 0;
	/** What is read before the rest of the source: the last element is read first. */
	#front: string[] = [];

	constructor(source: string) {
		this.#source = source;
	}

	/**
	 * Whether there is a character to read.
	 */
	get hasNext(): boolean {
		return this.#front.length > 0 || this.#index < this.#source.length;
	}

	/**
	 * Reads a character.
	 *
	 * @returns The character, or `undefined` when there is none
	 */
	shift(): string | undefined {
		const top = this.#front.at(-1);
		if (top !== undefined) {
			const char = String.fromCodePoint(top.codePointAt(0)!);
			if (char.length === top.length) {
				this.#front.pop();
			} else {
				this.#front[this.#front.length - 1] = top.slice(char.length);
			}
			return char;
		}
		if (this.#index >= this.#source.length) {
			return undefined;
		}
		const char = String.fromCodePoint(this.#source.codePointAt(this.#index)!);
		this.#index += char.length;
		return char;
	}

	/**
	 * Reads characters and drops them.
	 *
	 * @param count - The number of characters (code points)
	 */
	skip(count: number): void {
		for (let i = 0; i < count && this.hasNext; i++) {
			this.shift();
		}
	}

	/**
	 * Puts characters back so that they are read next, in the order that they are given.
	 *
	 * @param chars - The characters that come back
	 */
	unshift(...chars: readonly string[]): void {
		const text = chars.join('');
		if (text === '') {
			return;
		}
		if (this.#front.length === 0 && this.#source.startsWith(text, this.#index - text.length)) {
			this.#index -= text.length;
			return;
		}
		this.#front.push(text);
	}

	/**
	 * What is left to read, without reading it.
	 *
	 * @returns The rest; a slice of the source when nothing that was not read from it is put back
	 */
	rest(): string {
		const source = this.#index === 0 ? this.#source : this.#source.slice(this.#index);
		return this.#front.length === 0 ? source : this.#front.toReversed().join('') + source;
	}

	/**
	 * Drops what is left to read.
	 */
	clear(): void {
		this.#front = [];
		this.#index = this.#source.length;
	}

	/**
	 * Takes what is given as what is left to read.
	 *
	 * @param rest - The rest, which is the end of the source (it is not checked)
	 */
	replaceRest(rest: string): void {
		this.#front = [];
		this.#index = this.#source.length - rest.length;
	}
}
