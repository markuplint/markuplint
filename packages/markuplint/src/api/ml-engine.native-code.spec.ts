import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MLEngine } from './ml-engine.js';

const notFound = () => {
	throw Object.assign(new Error('markuplint cannot load its native code'), { name: 'NativeCodeError' });
};

/** The native code is made to be missing, as on a platform that has none. */
vi.mock('@markuplint/js-native', async importOriginal => ({
	...(await importOriginal<Record<string, unknown>>()),
	scanComponents: notFound,
}));

describe('a scan of components without the native code', () => {
	let directory: string;

	beforeEach(async () => {
		directory = await mkdtemp(path.join(os.tmpdir(), 'markuplint-native-code-'));
		await writeFile(path.join(directory, 'Item.tsx'), 'export const Item = () => <li />;');
	});

	afterEach(async () => {
		await rm(directory, { recursive: true, force: true });
	});

	const lint = async (config: Readonly<Record<string, unknown>>) => {
		const file = await MLEngine.toMLFile({ sourceCode: '<p>a</p>', name: 'a.html', workspace: directory });
		const engine = new MLEngine(file!, { noSearchConfig: true, config });
		return (await engine.exec())?.violations;
	};

	it('is a config-error of the file, and does not end the run', async () => {
		// A glob is written with `/` on Windows too
		const files = `${directory.replaceAll(path.sep, '/')}/*.tsx`;
		expect(await lint({ pretenders: { scan: [{ files }] } })).toStrictEqual([
			{
				ruleId: 'config-error',
				severity: 'error',
				message: 'markuplint cannot load its native code',
				line: 1,
				col: 1,
				raw: '',
			},
		]);
	});

	it('is nothing for a configuration without a scan', async () => {
		expect(await lint({})).toStrictEqual([]);
	});
});
