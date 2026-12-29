import type { WasmExports, WasmImports } from './wasm.js';

import { describe, expect, test, vi } from 'vitest';

import { bindWasm } from './wasm.js';

const PAGE = 65_536;

/** Where the module of these tests has what it is given, and what it gives. */
const SOURCE = 1024;
const NAME = 512;

/**
 * A module in JavaScript with the layout of the one in Rust (`crates/markuplint-js-bindings/src/wasm.rs`). It gives the
 * source back as the text, and as the numbers its length and what the element of that name is. A source that starts with
 * `!` is a syntax error at 7, whose message is the source. For the components, the numbers are its length and the flags. The
 * answer about an import is what the file system says of it. Its memory grows at each call, as that of a module can.
 */
function fakeModule() {
	const instances: WasmExports[] = [];
	const instantiate = (imports: WasmImports) => {
		const memory = new WebAssembly.Memory({ initial: 1 });
		const textOf = (place: number, units: number) => {
			new Uint32Array(memory.buffer, 0, 5).set([0, 0, 0, place, units]);
			return 0;
		};
		const exports: WasmExports = {
			memory,
			allocate: units => {
				memory.grow(Math.ceil((units * 2) / PAGE));
				return SOURCE;
			},
			parse_jsx: (source, units) => {
				const copyOf = (place: number, length: number) => new Uint16Array(memory.buffer, place, length).slice();
				const text = copyOf(source, units);
				if (text[0] === 0x21) {
					new Uint32Array(memory.buffer, 0, 5).set([8, 0, 0, source, units]);
					return 0;
				}
				new Uint16Array(memory.buffer, NAME, 2).set(text.subarray(0, 2));
				const type = imports.element_type(NAME, Math.min(units, 2));
				const place = memory.buffer.byteLength;
				memory.grow(1);
				new Uint32Array(memory.buffer, place, 2).set([units, type]);
				new Uint32Array(memory.buffer, 0, 5).set([0, place, 2, source, units]);
				return 0;
			},
			scan_components: (source, units, ...flags) => {
				const place = memory.buffer.byteLength;
				memory.grow(1);
				new Uint32Array(memory.buffer, place, 3).set([units, ...flags]);
				new Uint32Array(memory.buffer, 0, 5).set([0, place, 3, source, units]);
				return 0;
			},
			read_code: (code, units, question, option) => {
				memory.grow(1);
				return textOf(code, units - question - option);
			},
			resolve: (imported, units, question, isCaseSensitive) => {
				const answer = imports.ask(question + isCaseSensitive, imported, units);
				if (answer === 0) {
					return textOf(0, 0);
				}
				const [low = 0, high = 0] = new Uint16Array(memory.buffer, answer, 2);
				return textOf(answer + 4, low + high * 0x1_00_00);
			},
			clear_resolver: vi.fn<() => void>(),
		};
		instances.push(exports);
		return exports;
	};
	return { instances, instantiate };
}

const setUp = () => {
	const { instances, instantiate } = fakeModule();
	return { instances, ...bindWasm(instantiate) };
};

describe('a source', () => {
	test('is given in code units, and what is given back is read after the memory has grown', () => {
		const { parseJsx } = setUp();
		const asked: string[] = [];
		const result = parseJsx('ab\u{1F600}', name => {
			asked.push(name);
			return 2;
		});
		expect(result).toStrictEqual({ numbers: new Uint32Array([4, 2]), text: 'ab\u{1F600}' });
		expect(asked).toStrictEqual(['ab']);
	});

	test('that is empty is one too', () => {
		expect(setUp().parseJsx('', () => 1)).toStrictEqual({ numbers: new Uint32Array([0, 1]), text: '' });
	});

	test.each([
		['half of a surrogate pair', '\uD83D'],
		// Its length is more than a function can have arguments, and a piece of an even length ends in the middle of a pair
		['very many pairs', `a${'\u{1F600}'.repeat(100_000)}`],
		['a byte order mark', '\uFEFFa'],
	])('with %s is what it was', (_, source) => {
		expect(setUp().parseJsx(source, () => 0)).toHaveProperty('text', source);
	});

	test('with a syntax error gives the message, and the offset, which the module has plus one', () => {
		expect(setUp().parseJsx('!a', () => 0)).toStrictEqual({ message: '!a', offset: 7 });
	});
});

describe('the components of a source', () => {
	test.each([
		[true, false, [3, 1, 0]],
		[false, true, [3, 0, 1]],
	])('are asked for with the flags as numbers: %s, %s', (hasJsx, withCalls, numbers) => {
		expect(setUp().scanComponents('a\uD83Db', hasJsx, withCalls)).toStrictEqual({
			numbers: new Uint32Array(numbers),
			text: 'a\uD83Db',
		});
	});

	test('are read by the instance that parses, and stay as they were', () => {
		const { instances, parseJsx, scanComponents } = setUp();
		parseJsx('a', () => 0);
		const first = scanComponents('bc', true, true);
		scanComponents('d', false, false);
		parseJsx('e', () => 0);
		expect(first).toStrictEqual({ numbers: new Uint32Array([2, 1, 1]), text: 'bc' });
		expect(instances).toHaveLength(1);
	});
});

describe('a question about code', () => {
	test('is given with its option, and the answer is a text', () => {
		const { readCode } = setUp();
		expect(readCode(0, 'abc\uD83D', 0)).toBe('abc\uD83D');
		expect(readCode(1, 'abcdef', 2)).toBe('abc');
	});
});

describe('a question about an import', () => {
	test('is answered from the file system', () => {
		const { resolve } = setUp();
		const ask = vi.fn(() => `a\uD83D${'b'.repeat(0x1_00_00)}`);
		expect(resolve(3, '/a/b', true, ask)).toBe(ask());
		expect(ask.mock.calls[0]).toStrictEqual([4, '/a/b']);
	});

	test('tells an empty answer from none', () => {
		const { resolve } = setUp();
		const answers = [null, '', 'a'];
		expect(answers.map(answer => resolve(0, 'b', false, () => answer))).toStrictEqual(['', '', 'a']);
	});

	test('is a call that throws what the file system throws', () => {
		const { instances, resolve } = setUp();
		const thrown = new RangeError('a');
		expect(() =>
			resolve(0, 'b', false, () => {
				throw thrown;
			}),
		).toThrow(thrown);
		expect(resolve(0, 'b', false, () => 'c')).toBe('c');
		expect(instances).toHaveLength(2);
	});

	test('can be asked again after what was found is forgotten', () => {
		const { instances, resolve, clearResolver } = setUp();
		clearResolver();
		expect(instances).toHaveLength(0);
		resolve(0, 'a', false, () => null);
		clearResolver();
		expect(instances[0]!.clear_resolver).toHaveBeenCalledTimes(1);
	});
});

describe('the instance', () => {
	test('is used again, and what it gave before stays as it was', () => {
		const { instances, parseJsx } = setUp();
		const first = parseJsx('abc', () => 1);
		parseJsx('d', () => 2);
		parseJsx('!e', () => 0);
		expect(first).toStrictEqual({ numbers: new Uint32Array([3, 1]), text: 'abc' });
		expect(instances).toHaveLength(1);
	});

	test('is not used again after it has thrown', () => {
		const { instances, parseJsx } = setUp();
		const thrown = new RangeError('a');
		const elementTypeOf = vi.fn(() => {
			throw thrown;
		});
		expect(() => parseJsx('a', elementTypeOf)).toThrow(thrown);
		expect(parseJsx('b', () => 1)).toStrictEqual({ numbers: new Uint32Array([1, 1]), text: 'b' });
		expect(instances).toHaveLength(2);
	});

	test('is not used again after it has thrown, even if it was used before', () => {
		const { instances, parseJsx } = setUp();
		parseJsx('before', () => 0);
		expect(() =>
			parseJsx('a', () => {
				throw new Error('b');
			}),
		).toThrow('b');
		parseJsx('after', () => 0);
		expect(instances).toHaveLength(2);
	});

	test('of a call is not that of another call within it, whether that throws or not', () => {
		const { parseJsx } = setUp();
		// There is one to be used again
		parseJsx('before', () => 0);
		const inner: unknown[] = [];
		const outer = parseJsx('outer', () => {
			inner.push(parseJsx('inner', name => name.length));
			expect(() =>
				parseJsx('x', () => {
					throw new Error('y');
				}),
			).toThrow('y');
			return 7;
		});
		expect(inner).toStrictEqual([{ numbers: new Uint32Array([5, 2]), text: 'inner' }]);
		expect(outer).toStrictEqual({ numbers: new Uint32Array([5, 7]), text: 'outer' });
		expect(parseJsx('ab', () => 3)).toStrictEqual({ numbers: new Uint32Array([2, 3]), text: 'ab' });
	});
});
