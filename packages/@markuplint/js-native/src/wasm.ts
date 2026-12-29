import type { Binding, ParseJsx, ScanComponents } from './types.js';

/** What the module has: `crates/markuplint-js-bindings/src/wasm.rs` says what each is. */
export interface WasmExports {
	readonly memory: WebAssembly.Memory;
	readonly allocate: (units: number) => number;
	readonly parse_jsx: (source: number, units: number) => number;
	readonly scan_components: (source: number, units: number, hasJsx: number, withCalls: number) => number;
}

/** What the module asks for: what an element is, by the place and the length of its name. */
export type ElementTypeAt = (name: number, units: number) => number;

/** An instance of the module, which reads one source at a time. */
interface Instance {
	readonly exports: WasmExports;
	elementTypeOf: Parameters<ParseJsx>[1];
}

/** How many code units `String.fromCharCode` is given at a time: each is an argument, and too many overflow the stack. */
const CHUNK = 8192;

/**
 * Makes the functions of the module of WebAssembly, which are those of the native code.
 *
 * @param bytes - The module
 * @returns The functions
 */
export function instantiateWasm(bytes: Uint8Array<ArrayBuffer>): Binding {
	const module = new WebAssembly.Module(bytes);
	return bindWasm(
		elementTypeAt =>
			new WebAssembly.Instance(module, { js: { element_type: elementTypeAt } }).exports as unknown as WasmExports,
	);
}

/**
 * Makes the functions of what the module exports.
 *
 * @param instantiate - Makes an instance of the module
 * @returns The functions
 */
export function bindWasm(instantiate: (elementTypeAt: ElementTypeAt) => WasmExports): Binding {
	/**
	 * An instance that no call is using. A call takes it and puts it back at its end, so that a call within a call (one that
	 * `elementTypeOf` makes) gets an instance of its own. A call that throws does not put it back: it leaves the memory and
	 * the stack of the instance in the middle of the work.
	 */
	let idle: Instance | undefined;

	const create = (elementTypeOf: Instance['elementTypeOf']) => {
		const instance: Instance = {
			elementTypeOf,
			exports: instantiate((name, units) => instance.elementTypeOf(readString(instance.exports, name, units))),
		};
		return instance;
	};

	/**
	 * Gives a source to an instance, and reads what it answers.
	 *
	 * @param source - The source
	 * @param elementTypeOf - Says what an element is, for what asks it
	 * @param call - Calls the module with the place and the length of the source, and gives the place of the answer
	 * @returns The numbers and the text, and the offset of the syntax error plus one, or 0
	 */
	const run = (
		source: string,
		elementTypeOf: Instance['elementTypeOf'],
		call: (exports: WasmExports, place: number, units: number) => number,
	) => {
		const instance = idle ?? create(elementTypeOf);
		idle = undefined;
		instance.elementTypeOf = elementTypeOf;
		const { memory, allocate } = instance.exports;

		const place = allocate(source.length);
		const units = new Uint16Array(memory.buffer, place, source.length);
		for (let index = 0; index < source.length; index++) {
			// eslint-disable-next-line unicorn/prefer-code-point -- a unit of UTF-16 is what the parser reads
			units[index] = source.charCodeAt(index);
		}
		const head = call(instance.exports, place, source.length);
		// Only now, as the buffer is another one after the memory has grown
		const { buffer } = memory;
		const [error, numbers, numbersLength, text, textLength] = new Uint32Array(buffer, head, 5) as unknown as [
			number,
			number,
			number,
			number,
			number,
		];
		const result = {
			error,
			// A copy, as the next call writes over it
			numbers: new Uint32Array(buffer, numbers, numbersLength).slice(),
			text: readString(instance.exports, text, textLength),
		};
		idle = instance;
		return result;
	};

	const parseJsx: ParseJsx = (source, elementTypeOf) => {
		const { error, numbers, text } = run(source, elementTypeOf, (exports, ...given) => exports.parse_jsx(...given));
		return error > 0 ? { message: text, offset: error - 1 } : { numbers, text };
	};

	const scanComponents: ScanComponents = (source, hasJsx, withCalls) => {
		const { numbers, text } = run(
			source,
			() => 0,
			(exports, ...given) => exports.scan_components(...given, Number(hasJsx), Number(withCalls)),
		);
		return { numbers, text };
	};
	return { parseJsx, scanComponents };
}

function readString({ memory }: WasmExports, place: number, length: number): string {
	let string = '';
	for (let start = 0; start < length; start += CHUNK) {
		// Not `TextDecoder`, which does not keep a surrogate without its pair
		// eslint-disable-next-line unicorn/prefer-code-point -- these are units of UTF-16
		string += String.fromCharCode(
			...new Uint16Array(memory.buffer, place + start * 2, Math.min(CHUNK, length - start)),
		);
	}
	return string;
}
