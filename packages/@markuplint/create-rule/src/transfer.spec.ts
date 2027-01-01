import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { test, expect, afterAll, beforeAll } from 'vitest';

import { glob } from './glob.js';
import { transfer } from './transfer.js';

const SCAFFOLD = path.resolve(import.meta.dirname, '..', 'scaffold');

let testSandbox: string;

beforeAll(async () => {
	// `realpath` so that `path.relative` against the glob results matches (macOS `/var` -> `/private/var`)
	testSandbox = await realpath(await mkdtemp(path.join(os.tmpdir(), 'transfer-')));
});

afterAll(async () => {
	await rm(testSandbox, { recursive: true, force: true, maxRetries: 3 });
});

test('transfer', async () => {
	await transfer('package', SCAFFOLD, testSandbox, {
		replacer: {
			pluginName: 'apple',
			ruleName: 'banana',
		},
	});
	const fileList = await glob(path.resolve(testSandbox, '**', '*'));
	expect(fileList.toSorted().map(file => path.relative(testSandbox, file).split(path.sep).join('/'))).toEqual([
		'core',
		'core/README.ja.md',
		'core/README.md',
		'core/index.ts',
		'core/meta.ts',
		'core/schema.json',
		'package',
		'package/README.md',
		'package/src',
		'package/src/index.ts',
		'package/src/rules',
		'package/src/rules/banana.ts',
		'package/tsconfig.json',
		'project',
		'project/index.ts',
		'project/rules',
		'project/rules/banana.ts',
	]);
});

test('transfer as JavaScript strips the type syntax of the TypeScript templates', async () => {
	const destDir = path.join(testSandbox, '..', `${path.basename(testSandbox)}-js`);
	try {
		await transfer('project', SCAFFOLD, destDir, {
			transpile: true,
			replacer: {
				pluginName: 'apple',
				ruleName: 'banana',
			},
		});
		await expect(readFile(path.join(destDir, 'project', 'index.js'), 'utf8')).resolves
			.toBe(`import { createPlugin } from "@markuplint/ml-core";
import { banana } from "./rules/banana.js";

export default createPlugin({
  name: "apple",
  create(setting) {
    return {
      rules: {
        banana: banana(setting),
      },
    };
  },
});
`);
		const rule = await readFile(path.join(destDir, 'project', 'rules', 'banana.js'), 'utf8');
		expect(rule).toContain('export const banana = (settings = {}) =>');
	} finally {
		await rm(destDir, { recursive: true, force: true, maxRetries: 3 });
	}
});
