import fs from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import module from 'node:module';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { createRecordedFileSystem } from './file-system.js';
import {
	normalizePath,
	resolveModuleFile,
	clearModuleResolutionCaches,
} from './import-resolver/resolve-module-file.js';

let directory = '';
const at = (name: string) => normalizePath(path.join(directory, name));

beforeEach(async () => {
	directory = await realpath(await mkdtemp(path.join(os.tmpdir(), 'file-system-')));
	clearModuleResolutionCaches();
});

afterEach(async () => {
	vi.restoreAllMocks();
	clearModuleResolutionCaches();
	await rm(directory, { recursive: true, force: true });
});

describe('createRecordedFileSystem', () => {
	test('tells a file from a directory, and from nothing', async () => {
		await writeFile(at('a'), '');
		const { isFile, isDirectory } = createRecordedFileSystem();
		expect(['a', '.', 'b'].map(name => isFile(at(name)))).toStrictEqual([true, false, false]);
		expect(['a', '.', 'b'].map(name => isDirectory(at(name)))).toStrictEqual([false, true, false]);
	});

	test('has neither the text nor the path of what is not there', () => {
		const { readFile, realPath } = createRecordedFileSystem();
		expect([readFile(at('a')), realPath(at('a'))]).toStrictEqual([null, null]);
	});

	test('tells whether the disk makes a difference of the case', async () => {
		await writeFile(at('a'), '');
		expect(createRecordedFileSystem().isCaseSensitive).toBe(!fs.existsSync(at('A')));
	});

	test.each([
		['UTF-8', Buffer.from('{ "é": 1 }')],
		['UTF-8 with a mark', Buffer.from('\uFEFF{ "é": 1 }')],
		['UTF-16 LE', Buffer.from('\uFEFF{ "é": 1 }', 'utf16le')],
		['UTF-16 BE', Buffer.from('\uFEFF{ "é": 1 }', 'utf16le').swap16()],
	])('reads a text of %s, without the byte order mark', async (_, bytes) => {
		await writeFile(at('a.json'), bytes);
		expect(createRecordedFileSystem().readFile(at('a.json'))).toBe('{ "é": 1 }');
	});

	test('throws what is fatal', () => {
		vi.spyOn(fs, 'readFileSync').mockImplementation(() => {
			throw new RangeError('Maximum call stack size exceeded');
		});
		expect(() => createRecordedFileSystem().readFile(at('a'))).toThrow(RangeError);
	});
});

describe("a package of Yarn Plug'n'Play", () => {
	const setPnpApi = (api: unknown) => {
		const target = module as { findPnpApi?: unknown };
		const before = Object.getOwnPropertyDescriptor(target, 'findPnpApi');
		target.findPnpApi = () => api;
		return () => {
			delete target.findPnpApi;
			if (before) {
				Object.defineProperty(target, 'findPnpApi', before);
			}
		};
	};

	test('is where the runtime says, and nowhere when it throws', async () => {
		await mkdir(at('store/q'), { recursive: true });
		await writeFile(at('store/q/index.tsx'), '');
		// It is there, but it is not for this file
		await mkdir(at('node_modules/r'), { recursive: true });
		await writeFile(at('node_modules/r/index.tsx'), '');
		const restore = setPnpApi({
			resolveToUnqualified: (name: string, issuer: string) => {
				if (name === 'q' && normalizePath(issuer) === at('./')) {
					return path.join(directory, 'store', 'q');
				}
				throw new Error(`${name} is not a dependency`);
			},
		});
		try {
			expect(resolveModuleFile(at('a.tsx'), 'q')).toBe(at('store/q/index.tsx'));
			expect(resolveModuleFile(at('a.tsx'), 'r')).toBeNull();
		} finally {
			restore();
		}
	});

	test('is looked for in `node_modules` where the runtime has no say', async () => {
		await mkdir(at('node_modules/q'), { recursive: true });
		await writeFile(at('node_modules/q/index.tsx'), '');
		const restore = setPnpApi(null);
		try {
			expect(resolveModuleFile(at('a.tsx'), 'q')).toBe(at('node_modules/q/index.tsx'));
		} finally {
			restore();
		}
	});
});
