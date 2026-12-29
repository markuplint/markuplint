import type { Ask, Binding, ParseJsx, ScanComponents } from './types.js';

/** What the module has: `crates/markuplint-js-bindings/src/wasm.rs` says what each is. */
export interface WasmExports {
	readonly memory: WebAssembly.Memory;
	readonly allocate: (units: number) => number;
	readonly parse_jsx: (source: number, units: number) => number;
	readonly scan_components: (source: number, units: number, hasJsx: number, withCalls: number) => number;
	readonly read_code: (code: number, units: number, question: number, option: number) => number;
	readonly resolve: (imported: number, units: number, question: number, isCaseSensitive: number) => number;
	readonly clear_resolver: () => void;
}

/** What the module asks for. */
export interface WasmImports extends WebAssembly.ModuleImports {
	/** What an element is, by the place and the length of its name */
	readonly element_type: (name: number, units: number) => number;
	/** What the file system says of a path: the place of the answer, or 0 for none */
	readonly ask: (question: number, path: number, units: number) => number;
}

/** An instance of the module, which reads one source at a time. */
interface Instance {
	readonly exports: WasmExports;
	elementTypeOf: Parameters<ParseJsx>[1];
	ask: Ask;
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
	return bindWasm(js => new WebAssembly.Instance(module, { js }).exports as unknown as WasmExports);
}

/**
 * Makes the functions of what the module exports.
 *
 * @param instantiate - Makes an instance of the module
 * @returns The functions
 */
export function bindWasm(instantiate: (imports: WasmImports) => WasmExports): Binding {
	/**
	 * An instance that no call is using. A call takes it and puts it back at its end, so that a call within a call (one that
	 * `elementTypeOf` or `ask` makes) gets an instance of its own. A call that throws does not put it back: it leaves the memory and
	 * the stack of the instance in the middle of the work.
	 */
	let idle: Instance | undefined;

	const create = () => {
		const instance: Instance = {
			elementTypeOf: () => 0,
			ask: () => null,
			exports: instantiate({
				element_type: (name, units) => instance.elementTypeOf(readString(instance.exports, name, units)),
				ask: (question, path, units) => {
					const answer = instance.ask(question, readString(instance.exports, path, units));
					return answer === null ? 0 : writeAnswer(instance.exports, answer);
				},
			}),
		};
		return instance;
	};

	/**
	 * Gives a source to an instance, and reads what it answers.
	 *
	 * @param source - The source
	 * @param functions - Those that the module calls for this source
	 * @param call - Calls the module with the place and the length of the source, and gives the place of the answer
	 * @returns The numbers and the text, and the offset of the syntax error plus one, or 0
	 */
	const run = (
		source: string,
		functions: Partial<Pick<Instance, 'elementTypeOf' | 'ask'>>,
		call: (exports: WasmExports, place: number, units: number) => number,
	) => {
		const instance = idle ?? create();
		idle = undefined;
		Object.assign(instance, functions);
		const { memory, allocate } = instance.exports;

		const place = allocate(source.length);
		writeString(new Uint16Array(memory.buffer, place, source.length), source);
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
		const { error, numbers, text } = run(source, { elementTypeOf }, (exports, ...given) =>
			exports.parse_jsx(...given),
		);
		return error > 0 ? { message: text, offset: error - 1 } : { numbers, text };
	};

	const scanComponents: ScanComponents = (source, hasJsx, withCalls) => {
		const { numbers, text } = run(source, {}, (exports, ...given) =>
			exports.scan_components(...given, Number(hasJsx), Number(withCalls)),
		);
		return { numbers, text };
	};

	return {
		parseJsx,
		scanComponents,
		readCode: (question, code, option) =>
			run(code, {}, (exports, ...given) => exports.read_code(...given, question, option)).text,
		resolve: (question, imported, isCaseSensitive, ask) =>
			run(imported, { ask }, (exports, ...given) => exports.resolve(...given, question, Number(isCaseSensitive)))
				.text,
		// What an instance in use learns goes with it, as a call within `ask` is in another one
		clearResolver: () => idle?.exports.clear_resolver(),
	};
}

/** Writes an answer of `ask`, after its length in two code units, and gives the place. */
function writeAnswer({ memory, allocate }: WasmExports, answer: string): number {
	const place = allocate(answer.length + 2);
	const units = new Uint16Array(memory.buffer, place, answer.length + 2);
	units[0] = answer.length % 65_536;
	units[1] = answer.length >>> 16;
	writeString(units.subarray(2), answer);
	return place;
}

function writeString(units: Uint16Array, text: string): void {
	for (let index = 0; index < text.length; index++) {
		// eslint-disable-next-line unicorn/prefer-code-point -- a unit of UTF-16 is what the native code reads
		units[index] = text.charCodeAt(index);
	}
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
