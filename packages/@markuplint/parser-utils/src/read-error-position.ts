/**
 * A JavaScript engine: the program that runs JavaScript in a browser, or in a runtime such as Node.js. Some engines write on
 * every error where in the JavaScript code it was made, each under names of its own:
 *
 * - JavaScriptCore (Bun, Safari): `line` and `column`
 * - SpiderMonkey (Firefox): `lineNumber` and `columnNumber`
 * - V8 (Node.js, Deno): none
 *
 * No standard defines these properties, nor what `stack` looks like. The tests imitate the engines that they do not run on. To
 * check a browser again, compare the properties of `new Error('a')` with its `stack` in the console.
 *
 * @see https://github.com/WebKit/WebKit/blob/main/Source/JavaScriptCore/runtime/ErrorInstance.cpp
 * @see https://github.com/oven-sh/bun/blob/main/src/jsc/bindings/FormatStackTraceForJS.cpp
 * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/lineNumber
 */
export type Engine = 'JavaScriptCore' | 'SpiderMonkey' | 'V8';

/** A position in the JavaScript code. In WebAssembly, the line is the offset in the module. */
type Place = { readonly line: number; readonly column: number };

/**
 * @param error - An error as the engine has made it. No library has written on it.
 * @returns The engine that made it
 */
export function detectEngine(error: Error): Engine {
	if ('line' in error) {
		return 'JavaScriptCore';
	}
	return 'lineNumber' in error ? 'SpiderMonkey' : 'V8';
}

/**
 * Reads the position in the document that a library, or a parser of markuplint, has written on an error: the line as `line` or
 * `lineNumber`, and the column as `col` or `column`. No library that the parsers use writes `columnNumber`, so it is not read.
 *
 * An engine may use the same names for a position in the JavaScript code ({@link Engine}). Nothing on the error says who wrote
 * a property. But an engine writes the same numbers in `stack` too, and that tells the two apart.
 *
 * Some errors look the same, whoever has written the numbers. A number of the engine is still returned in these cases:
 *
 * - A library has written the column alone, or, in Bun and Safari, the line alone as `line`. The other number is the engine's.
 *   If each number were compared by itself, a number of a library that is the same by chance would be lost.
 * - No library has written a position, and `stack` does not have the numbers. In Bun and Safari, that is so when `stack` was
 *   replaced, as `Error.captureStackTrace` may do, and in Firefox when it is empty, as with an `Error.stackTraceLimit` of 0. In
 *   all of them, it can be so for code that has no file, such as code that was made from a string (`eval`, `Function`).
 *
 * The position of a library is lost when it is the same as the engine's by chance, under the same names. In Safari, that of a
 * caller in the same file counts too. In Firefox, the same line is enough when a library writes `lineNumber` alone: minified
 * code is on line 1, as the error in the document may be. In Bun and Safari, it is lost, too, when a library has written both
 * a `sourceURL` and a `stack` that has the position. No library that the parsers use writes `sourceURL`.
 *
 * @param error - What was thrown. It may be something other than an error.
 * @param engine - The engine that made the error. The tests imitate the engines that they do not run on.
 * @returns The position. A number that is not known is `0`.
 */
export function readErrorPosition(
	error: any,
	engine: Engine = detectEngine(new Error('a')),
): { readonly line: number; readonly col: number } {
	const { col, columnNumber } = error ?? {};
	let { line, lineNumber, column } = error ?? {};

	// What an engine writes on an error hides a getter of its class. The `TSError` of typescript-estree has such getters.
	// When nothing hides a getter of such a name, the getter is of the engine too: `DOMException` has some in Firefox.
	// @see https://github.com/mozilla-firefox/firefox/blob/main/dom/webidl/DOMException.webidl
	const readHidden = (name: string) => (Object.hasOwn(error, name) ? readGetter(error, name) : undefined);

	if (engine === 'JavaScriptCore') {
		const places = findPlacesInJavaScriptCore(error);
		const isOfEngine =
			// Bun writes these when `Error.prepareStackTrace` is set.
			(line === 0 && column === 0) || places.some(place => place.line === line && place.column === column);
		if (isOfEngine) {
			// No engine writes `col`. When it is there, the library is taken to have written `line` too, with the same number by
			// chance.
			line = readHidden('line') ?? (col == null ? undefined : line);
			column = readHidden('column');
		}
		// A library that writes `lineNumber`, as espree does, leaves the `line` of the engine as it was.
		const isLineOfLibrary = line && places.length > 0 && places.every(place => place.line !== line);
		line = isLineOfLibrary ? line : (lineNumber ?? line);
	}

	if (engine === 'SpiderMonkey') {
		// `stack` is a getter of `Error.prototype`. It gives that of the engine even when a library has replaced `stack`.
		const [place] = findPlaces(readGetter(error, 'stack'));
		if (place && place.line === lineNumber && place.column === columnNumber) {
			// This engine writes neither `col` nor `column`. When one is there, the library is taken to have written the line too,
			// with the same number by chance. In minified code that is often so: the code is on line 1, as the error in the
			// document may be.
			lineNumber = readHidden('lineNumber') ?? ((col ?? column) == null ? undefined : lineNumber);
		}
	}

	return { line: line ?? lineNumber ?? 0, col: col ?? column ?? 0 };
}

/**
 * Finds where JavaScriptCore may have made an error.
 *
 * In Bun, `stack` starts with the name and the message of the error, and the first frame after them is the place. They are
 * skipped, as either may have the `stack` of another error in it.
 *
 * When `stack` does not start with them, any frame may be the place. Safari writes the frames alone, and
 * `Error.captureStackTrace(this)` in the constructor of an error puts the constructor first. In Bun, the name or the message
 * may have changed since `stack` was first read.
 */
function findPlacesInJavaScriptCore(error: any): readonly Place[] {
	const { sourceURL, stack } = error ?? {};
	if (typeof stack !== 'string') {
		return [];
	}
	const header = `${Reflect.apply(Error.prototype.toString, error, [])}\n`;
	return stack.startsWith(header)
		? findPlaces(stack.slice(header.length), sourceURL).slice(0, 1)
		: findPlaces(stack, sourceURL);
}

/**
 * Finds the positions that the frames of a `stack` have, in their order: where the error was made, then the callers.
 *
 * @param stack - The `stack` of an error, or a part of it
 * @param file - The file whose frames are read. When it is left out, the frames of all files are.
 */
function findPlaces(stack: unknown, file = ''): readonly Place[] {
	if (typeof stack !== 'string') {
		return [];
	}
	return stack.split('\n').flatMap(frame => {
		// Firefox writes the offset in hexadecimal here, but in `lineNumber` as a number, with 1 as `columnNumber`.
		const [, offset] = /:wasm-function\[\d+\]:0x([\da-f]+)$/.exec(frame) ?? [];
		if (offset) {
			return { line: Number.parseInt(offset, 16), column: 1 };
		}
		const [, source, line, column] = /^(.*):(\d+):(\d+)\)?$/.exec(frame) ?? [];
		return source?.endsWith(file) ? { line: Number(line), column: Number(column) } : [];
	});
}

/**
 * Reads a property through the getter that a class of an error has for it, even when something hides that getter: a property
 * of the error itself, or one that a class puts on its prototype, as the `VFileMessage` of vfile-message does with `stack`.
 */
function readGetter(error: unknown, name: string): any {
	let prototype = Object.getPrototypeOf(error ?? {});
	while (prototype) {
		const getter = Object.getOwnPropertyDescriptor(prototype, name)?.get;
		if (getter) {
			return Reflect.apply(getter, error, []);
		}
		prototype = Object.getPrototypeOf(prototype);
	}
}
