import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';

import {
	callTsApi,
	clearTsSourceFileCache,
	closeTsApi,
	hasSyntaxError,
	offTsApiClose,
	onTsApiClose,
	parseSource,
	peekTsApi,
	TsApiError,
	tsApi,
	withVirtualSources,
} from './ts-api.js';

afterAll(() => {
	closeTsApi();
});

describe('parseSource', () => {
	test('parses a source text into a source file whose nodes can be read', () => {
		const sourceFile = parseSource('a.ts', 'const a = 1;');
		expect(sourceFile.statements).toHaveLength(1);
		expect(sourceFile.statements[0]?.getText(sourceFile)).toBe('const a = 1;');
	});

	test('keeps the nodes of earlier sources readable after later ones are parsed', () => {
		const first = parseSource('first.ts', 'export const first = 1;');
		parseSource('second.ts', 'export const second = 2;');
		parseSource('third.ts', 'export const third = 3;');
		expect(first.statements[0]?.getText(first)).toBe('export const first = 1;');
	});

	test('keeps the parent, the start and the JSDoc of a node readable once the lease is released', () => {
		const sourceFile = parseSource('a.ts', '/** the doc */\nexport function f() {}');
		const [statement] = sourceFile.statements;
		expect(statement?.parent).toBe(sourceFile);
		expect(statement?.getStart(sourceFile)).toBe(sourceFile.text.indexOf('export'));
		expect(statement?.jsDoc).toHaveLength(1);
	});
});

describe('hasSyntaxError', () => {
	test('reports no syntax error for a valid source', () => {
		expect(hasSyntaxError('a.ts', 'export const a: number = 1;')).toBe(false);
	});

	test('reports a syntax error for a broken source', () => {
		expect(hasSyntaxError('a.ts', 'const = ;')).toBe(true);
	});

	test('reads JSX by the extension of the file name', () => {
		expect(hasSyntaxError('a.tsx', 'const a = <div />;')).toBe(false);
		expect(hasSyntaxError('a.ts', 'const a = <div />;')).toBe(true);
	});

	test('reads JavaScript of a .js file, where TypeScript syntax is an error', () => {
		expect(hasSyntaxError('a.js', 'const a = 1;')).toBe(false);
		expect(hasSyntaxError('a.js', 'const a: number = 1;')).toBe(true);
	});

	test('reports no syntax error for JSX of a .jsx file', () => {
		expect(hasSyntaxError('a.jsx', 'const a = <div />;')).toBe(false);
	});

	test('reports no syntax error for imports of every form', () => {
		expect(hasSyntaxError('script.ts', "import a, { b } from './x'; import * as c from './y';")).toBe(false);
	});
});

describe('withVirtualSources', () => {
	// The compiler reads a config file through the same callbacks as the sources of a program.
	const file = '/virtual/tsconfig.json';
	const read = () => tsApi().readConfigFile(file);

	test('has the compiler read the sources in place of the files, and restores the previous ones when the callback returns', () => {
		const outer = new Map([[file, '{ "outer": true }']]);
		const inner = new Map([[file, '{ "inner": true }']]);
		const seen = withVirtualSources(outer, () => {
			const innerRead = withVirtualSources(inner, read);
			return [innerRead.config, read().config];
		});
		expect(seen).toStrictEqual([{ inner: true }, { outer: true }]);
		expect(read().error).toBeDefined();
	});

	test('restores the previous sources when the callback throws', () => {
		expect(() =>
			withVirtualSources(new Map([[file, '{ "gone": true }']]), () => {
				throw new Error('boom');
			}),
		).toThrow('boom');
		expect(read().error).toBeDefined();
	});

	test('returns what the callback returns', () => {
		expect(withVirtualSources(undefined, () => 42)).toBe(42);
	});
});

describe('clearTsSourceFileCache', () => {
	test('does nothing without a running API, and keeps a running one usable', () => {
		closeTsApi();
		expect(() => {
			clearTsSourceFileCache();
		}).not.toThrow();
		expect(peekTsApi()).toBeNull();

		parseSource('a.ts', 'const a = 1;');
		clearTsSourceFileCache();
		expect(parseSource('b.ts', 'const b = 2;').statements).toHaveLength(1);
	});
});

describe('the lifecycle of the API', () => {
	afterEach(() => {
		closeTsApi();
	});

	test('reuses one API instance until it is closed', () => {
		const first = tsApi();
		expect(tsApi()).toBe(first);
		expect(peekTsApi()).toBe(first);
		closeTsApi();
		expect(peekTsApi()).toBeNull();
		expect(tsApi()).not.toBe(first);
	});

	test('parses again after it is closed', () => {
		parseSource('a.ts', 'const a = 1;');
		closeTsApi();
		const sourceFile = parseSource('b.ts', 'const b = 2;');
		expect(sourceFile.statements[0]?.getText(sourceFile)).toBe('const b = 2;');
	});

	test('closing without an instance does nothing', () => {
		expect(() => {
			closeTsApi();
			closeTsApi();
		}).not.toThrow();
	});

	test('stops the process even when a listener throws', () => {
		const listener = () => {
			throw new Error('a listener failed');
		};
		onTsApiClose(listener);
		const running = tsApi();
		try {
			expect(() => {
				closeTsApi();
			}).toThrow('a listener failed');
		} finally {
			offTsApiClose(listener);
		}
		expect(peekTsApi()).toBeNull();
		expect(() => running.parseConfigFileTextToJson('a.json', '{}')).toThrow();
	});

	test('tells the listeners when a running instance is closed, and not when there is none', () => {
		const listener = vi.fn();
		onTsApiClose(listener);
		closeTsApi();
		expect(listener).not.toHaveBeenCalled();

		tsApi();
		closeTsApi();
		expect(listener).toHaveBeenCalledTimes(1);
		offTsApiClose(listener);
	});
});

describe('a failure of the compiler process', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		closeTsApi();
	});

	/**
	 * Makes `createSourceFile` throw. With `dies`, the process stops first, as when it has gone under the
	 * call; without, the process still answers, as when it returns an error for the call.
	 */
	function breakApi({ dies = true } = {}) {
		const running = tsApi();
		const fail = () => {
			if (dies) {
				running.close();
			}
			throw new Error('spawn failed');
		};
		// `createSourceFile` is a getter that returns the function; typed as a plain property so that `spyOn` takes it.
		vi.spyOn(running as unknown as { createSourceFile: string }, 'createSourceFile', 'get').mockReturnValue(
			Object.assign(fail, { gen: fail }) as never,
		);
	}

	test('is not an error that the process returns for one call: that is raised as it is, and the process is kept', () => {
		breakApi({ dies: false });
		const running = peekTsApi();
		expect(() => parseSource('a.ts', 'const a = 1;')).toThrow(new Error('spawn failed'));
		expect(() => parseSource('a.ts', 'const a = 1;')).not.toThrow(TsApiError);
		expect(peekTsApi()).toBe(running);
	});

	test('is a TsApiError that names the cause, and that the next scan starts the process again', () => {
		breakApi();
		expect(() => parseSource('a.ts', 'const a = 1;')).toThrow(TsApiError);
		breakApi();
		expect(() => parseSource('a.ts', 'const a = 1;')).toThrow(/spawn failed.*next scan starts it again/s);
	});

	test('names the platform package only when the process could not be started', () => {
		expect(new TsApiError(new Error('ENOENT'), true).message).toMatch(
			/ENOENT.*@typescript\/typescript-<platform>/s,
		);
		expect(new TsApiError(new Error('closed')).message).not.toMatch('@typescript/typescript-<platform>');
	});

	test('is what a process that was closed under the API raises, and the next call starts a new one', () => {
		const closed = tsApi();
		closed.close();
		expect(() => parseSource('a.ts', 'const a = 1;')).toThrow(TsApiError);
		expect(peekTsApi()).toBeNull();
		expect(parseSource('b.ts', 'const b = 2;').statements).toHaveLength(1);
	});

	test('drops the instance, so that the next call starts a new process and works', () => {
		breakApi();
		const broken = peekTsApi();
		expect(() => parseSource('a.ts', 'const a = 1;')).toThrow(TsApiError);
		expect(peekTsApi()).toBeNull();

		vi.restoreAllMocks();
		expect(parseSource('b.ts', 'const b = 2;').statements).toHaveLength(1);
		expect(peekTsApi()).not.toBe(broken);
	});

	test('is not wrapped twice', () => {
		const error = new TsApiError(new Error('first'));
		expect(() =>
			callTsApi(() => {
				throw error;
			}),
		).toThrow(error);
	});

	test('does not take an error of markuplint itself for a failure of the process', () => {
		const bug = new TypeError('a bug of ours');
		expect(() =>
			callTsApi(() => {
				throw bug;
			}),
		).toThrow(bug);
		expect(peekTsApi()).not.toBeNull();
	});
});
