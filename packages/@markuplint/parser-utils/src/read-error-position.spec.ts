import type { Engine } from './read-error-position.js';

import { describe, expect, test } from 'vitest';

import { detectEngine, readErrorPosition } from './read-error-position.js';

type Position = { readonly line: number; readonly col: number };

/** What a library writes on an error */
type Written = Readonly<Record<string, number | string | undefined>>;

/**
 * Makes an error and reads its position. Meanwhile, `Error.prepareStackTrace` is not set: Vitest sets it, and Bun then writes
 * `0` for most positions in the code, which these tests are about.
 */
function positionOf(makeError: () => unknown, engine?: Engine): Position {
	const { prepareStackTrace } = Error;
	Object.assign(Error, { prepareStackTrace: undefined });
	try {
		return readErrorPosition(makeError(), engine);
	} finally {
		Object.assign(Error, { prepareStackTrace });
	}
}

/**
 * Makes a function that adds to an error what an engine writes on it when code at line 38 and column 112 has made it.
 *
 * @param written - What the engine writes besides `stack`
 * @param stack - What it writes as `stack`
 */
function imitate(written: Written, stack: (error: Error) => string) {
	return (error: Error) => {
		const properties = { ...written, stack: stack(error) };
		// What the engine that this runs on has written
		for (const name of ['line', 'column', 'sourceURL', 'stack']) {
			Reflect.deleteProperty(error, name);
		}
		for (const [name, value] of Object.entries(properties)) {
			Object.defineProperty(error, name, { value, writable: true, configurable: true, enumerable: false });
		}
		return error;
	};
}

/**
 * The same as {@link imitate} for Firefox, where `stack` is a getter of `Error.prototype`: an error has one of its own only
 * when it was replaced.
 */
function imitateFirefox(written: Written, stack: string) {
	const errorPrototype: object = Object.create(Error.prototype, {
		stack: {
			get: () => stack,
			set(value: unknown) {
				Object.defineProperty(this, 'stack', { value, writable: true, configurable: true, enumerable: true });
			},
		},
	});
	// The prototypes of the classes that extend `Error` come before that one.
	const copy = (prototype: object): object =>
		prototype === Error.prototype
			? errorPrototype
			: Object.create(copy(Object.getPrototypeOf(prototype)), Object.getOwnPropertyDescriptors(prototype));
	return (error: Error) => {
		imitate(written, () => stack)(error);
		Reflect.deleteProperty(error, 'stack');
		return Object.setPrototypeOf(error, copy(Object.getPrototypeOf(error))) as Error;
	};
}

const bun = imitate(
	{ line: 38, column: 112, sourceURL: '/a/b.js' },
	error => `${error}\n    at c (/a/b.js:38:112)\n    at /a/b.js:5:7`,
);

const safari = imitate({ line: 38, column: 112, sourceURL: '/a/b.js' }, () => 'c@/a/b.js:38:112\n@/a/b.js:5:7');

const firefox = imitateFirefox({ lineNumber: 38, columnNumber: 112 }, 'c@/a/b.js:38:112\n@/a/b.js:5:7\n');

const engines: readonly (readonly [string, Engine | undefined, (error: Error) => Error])[] = [
	['the engine that this runs on', undefined, error => error],
	['Bun', 'JavaScriptCore', bun],
	[
		'Bun, at the top level of a file',
		'JavaScriptCore',
		imitate({ line: 38, column: 112, sourceURL: '/a/b.js' }, error => `${error}\n    at /a/b.js:38:112`),
	],
	[
		'Bun, in a built-in function that is written in JavaScript',
		'JavaScriptCore',
		imitate({ line: 38, column: 112 }, error => `${error}\n    at reduce (native:38:112)\n    at c (/a/b.js:5:7)`),
	],
	[
		'Bun, in a class that declares no constructor',
		'JavaScriptCore',
		imitate({ line: 38, column: 112 }, error => `${error}\n    at A (unknown:38:112)\n    at c (/a/b.js:5:7)`),
	],
	[
		'Bun, with `Error.prepareStackTrace` set',
		'JavaScriptCore',
		imitate({ line: 0, column: 0 }, error => `${error}\n    at c (/a/b.ts:38:112)\n    at /a/b.ts:5:7`),
	],
	['Safari', 'JavaScriptCore', safari],
	[
		'Safari, in a built-in function',
		'JavaScriptCore',
		imitate(
			{ line: 38, column: 112, sourceURL: '/a/b.js' },
			() => 'reduce@[native code]\nc@/a/b.js:38:112\n@/a/b.js:5:7',
		),
	],
	[
		'Safari, in a class that calls `Error.captureStackTrace(this)`',
		'JavaScriptCore',
		imitate(
			{ line: 38, column: 112, sourceURL: '/a/b.js' },
			() => 'A@/a/b.js:21:9\nc@/a/b.js:38:112\n@/a/b.js:5:7',
		),
	],
	['Firefox', 'SpiderMonkey', firefox],
	[
		'Firefox, in WebAssembly',
		'SpiderMonkey',
		imitateFirefox(
			{ lineNumber: 30, columnNumber: 1 },
			'@/a/b.js line 9 > WebAssembly.Module:wasm-function[2]:0x1e\nc@/a/b.js:5:7\n',
		),
	],
];

/** The base of the errors whose class gives the position through getters */
class ErrorWithLocation extends Error {
	readonly location = { line: 3, column: 7 };
}

/** Has the same getters as the `TSError` of typescript-estree. */
class ErrorWithLineNumberAndColumn extends ErrorWithLocation {
	get column() {
		return this.location.column;
	}

	get lineNumber() {
		return this.location.line;
	}
}

class ErrorWithLineAndCol extends ErrorWithLocation {
	get col() {
		return this.location.column;
	}

	get line() {
		return this.location.line;
	}
}

test.each<[Engine, (error: Error) => Error]>([
	['JavaScriptCore', bun],
	['SpiderMonkey', firefox],
	['V8', imitate({}, error => `${error}\n    at c (/a/b.js:38:112)`)],
])('detectEngine: %s', (engine, write) => {
	expect(detectEngine(write(new Error('a')))).toBe(engine);
});

describe('readErrorPosition', () => {
	describe.each(engines)('an error of %s', (_, engine, write) => {
		test.each<[string, Written, Position]>([
			['`line` and `column`', { line: 3, column: 7 }, { line: 3, col: 7 }],
			['`line` and a `column` of 0', { line: 3, column: 0 }, { line: 3, col: 0 }],
			['`line` and `column`, with an empty `stack`', { line: 3, column: 7, stack: '' }, { line: 3, col: 7 }],
			['`line` and `col`', { line: 3, col: 7 }, { line: 3, col: 7 }],
			[
				'`line` and `col`, with the `stack` of another error, as a `ParserError` has',
				{ line: 3, col: 7, stack: 'Error: b\n    at d (/a/d.js:21:9)' },
				{ line: 3, col: 7 },
			],
			['`lineNumber` and `column`', { lineNumber: 3, column: 7 }, { line: 3, col: 7 }],
			['`lineNumber` and `col`', { lineNumber: 3, col: 7 }, { line: 3, col: 7 }],
			[
				'`lineNumber`, and `columnNumber`, which is not read',
				{ lineNumber: 3, columnNumber: 7 },
				{ line: 3, col: 0 },
			],
			['`lineNumber`', { lineNumber: 3 }, { line: 3, col: 0 }],
		])('has the position that a library has written: %s', (_, written, position) => {
			expect(positionOf(() => Object.assign(write(new Error('a')), written), engine)).toStrictEqual(position);
		});

		test.each([
			['`lineNumber` and `column`', ErrorWithLineNumberAndColumn],
			['`line` and `col`', ErrorWithLineAndCol],
		])('has the position that the getters of its class give: %s', (_, ErrorWithGetters) => {
			expect(positionOf(() => write(new ErrorWithGetters('a')), engine)).toStrictEqual({ line: 3, col: 7 });
		});

		test.each<[string, string, Written]>([
			['when no library has written one', 'a', {}],
			['when no library has written one, and the message has several lines', 'a\nb\nc', {}],
			[
				'when no library has written one, and the message has the `stack` of another error',
				'a: Error: b\n    at d (/a/b.js:21:9)',
				{},
			],
			['when a library has written that there is none', 'a', { line: undefined, column: undefined, stack: '' }],
			[
				'when no library has written one, and a message with the `stack` of another error was replaced',
				'a: Error: b\n    at d (/a/b.js:21:9)',
				{ message: 'a' },
			],
		])('has no known position %s', (_, message, written) => {
			const position = positionOf(() => Object.assign(write(new Error(message)), written), engine);
			expect(position).toStrictEqual({ line: 0, col: 0 });
		});

		test('has no known position when no library has written one, and its name has the `stack` of another error', () => {
			const name = 'Error: b\n    at d (/a/b.js:21:9)';
			const position = positionOf(() => write(Object.assign(new Error('a'), { name })), engine);
			expect(position).toStrictEqual({ line: 0, col: 0 });
		});

		test.each(['a at /e.html:3:7', 'a (/e.html:3:7)', 'a at /@e/f.html:3:7'])(
			'has the position of a library when its message ends with the same numbers: %s',
			message => {
				const withColumn = positionOf(
					() => Object.assign(write(new Error(message)), { line: 3, column: 7 }),
					engine,
				);
				expect(withColumn).toStrictEqual({ line: 3, col: 7 });
				const withColumnNumber = positionOf(
					() => Object.assign(write(new Error(message)), { lineNumber: 3, columnNumber: 7 }),
					engine,
				);
				expect(withColumnNumber).toStrictEqual({ line: 3, col: 0 });
			},
		);
	});

	test.each<[string, Engine, (error: Error) => Error]>([
		['Bun', 'JavaScriptCore', bun],
		['Safari', 'JavaScriptCore', safari],
		['Firefox', 'SpiderMonkey', firefox],
		['Node.js', 'V8', error => error],
	])('reads `line` rather than `lineNumber` when a library has written both: %s', (_, engine, write) => {
		const makeError = () => Object.assign(write(new Error('a')), { line: 3, lineNumber: 4, column: 7 });
		expect(positionOf(makeError, engine)).toStrictEqual({ line: 3, col: 7 });
	});

	test('reads the `lineNumber` of a library on Bun when `stack` was replaced', () => {
		const makeError = () => Object.assign(bun(new Error('a')), { lineNumber: 3, column: 7, stack: '' });
		expect(positionOf(makeError, 'JavaScriptCore')).toStrictEqual({ line: 3, col: 7 });
	});

	test.each<[string, Engine, (error: Error) => Error, string, Written, Position]>([
		['a caller', 'JavaScriptCore', bun, 'a', { line: 5, column: 7 }, { line: 5, col: 7 }],
		[
			'a caller, on an error without a message',
			'JavaScriptCore',
			bun,
			'',
			{ line: 5, column: 7 },
			{ line: 5, col: 7 },
		],
		[
			'a caller in another file',
			'JavaScriptCore',
			imitate({ line: 38, column: 112, sourceURL: '/a/b.js' }, () => 'c@/a/b.js:38:112\n@/a/b.jsx:5:7'),
			'a',
			{ line: 5, column: 7 },
			{ line: 5, col: 7 },
		],
		[
			'another error, whose `stack` is in the message',
			'JavaScriptCore',
			bun,
			'a: Error: b\n    at d (/a/b.js:21:9)',
			{ line: 21, column: 9 },
			{ line: 21, col: 9 },
		],
		[
			'a frame in the `stack` that it has written',
			'JavaScriptCore',
			bun,
			'a',
			{ line: 3, column: 7, stack: 'Error: a\n    at /e.html:3:7' },
			{ line: 3, col: 7 },
		],
		['a caller', 'SpiderMonkey', firefox, 'a', { lineNumber: 5, columnNumber: 7 }, { line: 5, col: 0 }],
	])(
		'reads the position of a library that is the same as that of %s: %s',
		(_, engine, write, message, written, position) => {
			const makeError = () => Object.assign(write(new Error(message)), written);
			expect(positionOf(makeError, engine)).toStrictEqual(position);
		},
	);

	describe('the position of a library that is partly the same as the one in the code', () => {
		test.each<[string, Written, Position]>([
			['the line (the column is in `column`)', { line: 38, column: 7 }, { line: 38, col: 7 }],
			['the line (the column is in `col`)', { line: 38, col: 7 }, { line: 38, col: 7 }],
			['the column', { line: 3, column: 112 }, { line: 3, col: 112 }],
			['the first digits of the column', { line: 38, column: 11 }, { line: 38, col: 11 }],
			['the last digit of the line', { line: 8, column: 112 }, { line: 8, col: 112 }],
		])('is read on Bun: %s', (_, written, position) => {
			const makeError = () => Object.assign(bun(new Error('a')), written);
			expect(positionOf(makeError, 'JavaScriptCore')).toStrictEqual(position);
		});

		test.each<[string, Written, Position]>([
			['the line (the column is in `column`)', { lineNumber: 38, column: 7 }, { line: 38, col: 7 }],
			['the line (the column is in `col`)', { lineNumber: 38, col: 7 }, { line: 38, col: 7 }],
			['the line (the column is in `columnNumber`)', { lineNumber: 38, columnNumber: 7 }, { line: 38, col: 0 }],
			['the first digits of the column', { lineNumber: 38, columnNumber: 11 }, { line: 38, col: 0 }],
			['the last digit of the line', { lineNumber: 8, columnNumber: 112 }, { line: 8, col: 0 }],
		])('is read in Firefox: %s', (_, written, position) => {
			const makeError = () => Object.assign(firefox(new Error('a')), written);
			expect(positionOf(makeError, 'SpiderMonkey')).toStrictEqual(position);
		});
	});

	test.each<[string, Written, Position]>([
		['a library has written `line` alone', { line: 3 }, { line: 3, col: 112 }],
		[
			'a library has written `lineNumber` and the same `column`',
			{ lineNumber: 3, column: 112 },
			{ line: 3, col: 0 },
		],
	])('cannot tell whose `column` it is on Bun when %s', (_, written, position) => {
		const makeError = () => Object.assign(bun(new Error('a')), written);
		expect(positionOf(makeError, 'JavaScriptCore')).toStrictEqual(position);
	});

	test.each<[string, Engine, (error: Error) => Error, Written]>([
		['Bun', 'JavaScriptCore', bun, { line: 38, column: 112 }],
		[
			'Safari, also when they are those of a caller in the same file',
			'JavaScriptCore',
			safari,
			{ line: 5, column: 7 },
		],
		['Firefox, where the same line is enough when there is no column', 'SpiderMonkey', firefox, { lineNumber: 38 }],
	])(
		'gives `0:0` when a library has written the same numbers as the engine by chance: %s',
		(_, engine, write, written) => {
			const makeError = () => Object.assign(write(new Error('a')), written);
			expect(positionOf(makeError, engine)).toStrictEqual({ line: 0, col: 0 });
		},
	);

	test('gives `0:0` for an error of Firefox whose `stack` was replaced', () => {
		const makeError = () => Object.assign(firefox(new Error('a')), { stack: 'c@/a/b.js:21:9\n' });
		expect(positionOf(makeError, 'SpiderMonkey')).toStrictEqual({ line: 0, col: 0 });
	});

	test('gives `0:0` for an error of Firefox whose class has a `stack`, as the `VFileMessage` of vfile-message does', () => {
		class ErrorWithStack extends Error {}
		Object.defineProperty(ErrorWithStack.prototype, 'stack', { value: '', writable: true });
		expect(positionOf(() => firefox(new ErrorWithStack('a')), 'SpiderMonkey')).toStrictEqual({ line: 0, col: 0 });
	});

	test('gives `0:0` for an error of Firefox whose class has the numbers of the engine, as `DOMException` does', () => {
		class ErrorOfTheWeb extends Error {
			get columnNumber() {
				return 112;
			}

			get lineNumber() {
				return 38;
			}
		}
		const makeError = () => {
			const error = firefox(new ErrorOfTheWeb('a'));
			Reflect.deleteProperty(error, 'lineNumber');
			Reflect.deleteProperty(error, 'columnNumber');
			return error;
		};
		expect(positionOf(makeError, 'SpiderMonkey')).toStrictEqual({ line: 0, col: 0 });
	});

	test.each<[string, () => unknown]>([
		['an operator', () => (null as unknown as { a: unknown }).a],
		['a built-in function', () => JSON.parse('{')],
		['a built-in function that takes a callback', () => Reflect.apply(Array.prototype.reduce, [1], [null])],
		['a class that declares no constructor', () => Reflect.apply(class {} as unknown as () => void, null, [])],
		['a function of the Web', () => structuredClone(() => {})],
	])('gives `0:0` for an error that the engine throws: %s', (_, run) => {
		expect(catchError(run)).toBeInstanceOf(Error);
		expect(positionOf(() => catchError(run))).toStrictEqual({ line: 0, col: 0 });
	});

	test.each<Engine>(['JavaScriptCore', 'SpiderMonkey', 'V8'])(
		'gives `0:0` for a thrown value that is not an error: %s',
		engine => {
			const positions = [null, undefined, 'a', 1].map(thrown => readErrorPosition(thrown, engine));
			expect(positions).toStrictEqual(Array.from({ length: 4 }, () => ({ line: 0, col: 0 })));
		},
	);

	test('reads the position of a plain object', () => {
		expect(readErrorPosition({ message: 'a', line: 3, column: 7 })).toStrictEqual({ line: 3, col: 7 });
	});
});

function catchError(run: () => unknown) {
	try {
		run();
	} catch (error) {
		return error;
	}
}
