import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ScriptKind } from 'typescript/ast';
import { ModuleResolver } from 'typescript/sync';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { clearExportTableCache, resolveDeclarationFile } from './dependency-mapper.js';
import { parseImports } from './import-resolver/parse-imports.js';
import {
	clearModuleResolutionCaches,
	normalizePath,
	resolveModuleFile,
} from './import-resolver/resolve-module-file.js';
import { clearPretenderCaches } from './index.js';
import { closeTsApi, peekTsApi, TsApiError, tsApi } from './ts-api.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', 'test', 'fixtures', 'module-resolution');

/**
 * Makes the method of an API object throw. The methods are accessors that return the function, which
 * `spyOn` takes for a property of a plain object. With `dies`, the process stops before the method
 * throws, as when it has gone under the call; without, it still answers, as when it returns an error
 * for the call.
 */
function failWith(target: object, key: string, { dies = true } = {}) {
	const running = tsApi();
	const close = running.close.bind(running);
	const die = () => {
		if (dies) {
			close();
		}
		throw new Error('the process died');
	};
	vi.spyOn(target as Record<string, string>, key, 'get').mockReturnValue(Object.assign(die, { gen: die }) as never);
}

afterEach(() => {
	vi.restoreAllMocks();
	closeTsApi();
});

describe('clearPretenderCaches when the compiler process has died', () => {
	const importer = path.resolve(fixtureDir, 'relative', 'importer.tsx');
	const resolved = normalizePath(path.resolve(fixtureDir, 'relative', 'a.tsx'));

	test('stops the compiler without asking it anything, and then resolves again', () => {
		expect(resolveModuleFile(importer, './a')).toBe(resolved);
		failWith(ModuleResolver.prototype, 'dispose');
		failWith(tsApi(), 'close');

		expect(() => {
			clearPretenderCaches();
		}).not.toThrow();
		expect(peekTsApi()).toBeNull();

		vi.restoreAllMocks();
		expect(resolveModuleFile(importer, './a')).toBe(resolved);
	});
});

describe('parseImports when the compiler process has died', () => {
	// The lexer rejects the JSX, so the TypeScript parser reads the source.
	const source = "const r = () => <>{a.map(i => <b />)}</>\nimport Item from './Item.vue'";

	test('raises the failure of the compiler, not a source with no bindings', async () => {
		failWith(tsApi(), 'transpileModule');

		await expect(parseImports(source, ScriptKind.TSX)).rejects.toThrow(TsApiError);
	});
});

describe('resolving a declaration when the compiler process has died', () => {
	const barrel = path.resolve(fixtureDir, 'relative', 'a.tsx');

	test('raises the failure of the compiler, not a file with no export table', () => {
		clearExportTableCache();
		failWith(tsApi(), 'createSourceFile');

		expect(() => resolveDeclarationFile(barrel, 'A')).toThrow(TsApiError);
	});

	test('takes an error that the compiler returns for the file for a file with no export table', () => {
		clearExportTableCache();
		failWith(tsApi(), 'createSourceFile', { dies: false });

		expect(resolveDeclarationFile(barrel, 'A')).toBeNull();
	});
});

describe('reading the configs a tsconfig extends when the compiler process dies', () => {
	test('raises the failure, and starts no process to release what the dead one held', async () => {
		const dir = await mkdtemp(path.join(os.tmpdir(), 'ts-api-extends-'));
		try {
			await mkdir(path.join(dir, 'node_modules', 'base-config'), { recursive: true });
			await writeFile(path.join(dir, 'node_modules', 'base-config', 'tsconfig.json'), '{}');
			await writeFile(path.join(dir, 'local.json'), '{}');
			// The package makes a resolver; reading the local config after it is where the process dies.
			await writeFile(
				path.join(dir, 'tsconfig.json'),
				JSON.stringify({ extends: ['base-config/tsconfig.json', './local.json'] }),
			);
			clearModuleResolutionCaches();

			const api = tsApi();
			const readConfigFile = api.readConfigFile.bind(api);
			vi.spyOn(api as unknown as Record<string, string>, 'readConfigFile', 'get').mockReturnValue(((
				file: string,
			) => {
				if (file.endsWith('local.json')) {
					api.close();
					throw new Error('the process died');
				}
				return readConfigFile(file);
			}) as never);
			const dispose = vi.fn();
			const { get } = Object.getOwnPropertyDescriptor(ModuleResolver.prototype, 'dispose') ?? {};
			vi.spyOn(
				ModuleResolver.prototype as unknown as Record<string, string>,
				'dispose',
				'get',
			).mockImplementation(function (this: unknown) {
				const release = get?.call(this) as () => void;
				return (() => {
					dispose();
					release();
				}) as never;
			});

			expect(() => resolveModuleFile(path.join(dir, 'main.tsx'), './a')).toThrow(TsApiError);
			expect(dispose).not.toHaveBeenCalled();
			expect(peekTsApi()).toBeNull();
		} finally {
			clearModuleResolutionCaches();
			await rm(dir, { recursive: true, force: true });
		}
	});
});
