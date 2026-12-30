import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

/**
 * A component that is registered for the whole app is "available in the template of any component within this application"
 * (https://vuejs.org/guide/components/registration.html#global-registration). `Item` renders an `li`, which a `div` does not
 * permit, so a `<ul>` with it is valid and a `<div>` is not.
 */
describe('pretenders.globalComponents', () => {
	let tmpDir: string;

	async function write(files: Readonly<Record<string, string>>) {
		for (const [name, content] of Object.entries(files)) {
			const filePath = path.join(tmpDir, name);
			await mkdir(path.dirname(filePath), { recursive: true });
			await writeFile(filePath, content);
		}
	}

	async function lint(template: string, pretenders: Readonly<Record<string, unknown>>) {
		await write({ 'src/pages/Page.vue': `<template>${template}</template>\n` });
		const { violations } = await mlTestFile(path.join(tmpDir, 'src/pages/Page.vue'), {
			parser: { '.*': '@markuplint/vue-parser' },
			pretenders,
			rules: { 'permitted-contents': true },
		});
		return violations.map(v => `${v.raw}: ${v.message}`);
	}

	const NOT_IN_DIV = ['<Item>: The "li" element is not allowed in the "div" element in this context'];

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-global-components-'));
		await write({ 'src/ui/Item.vue': '<template><li><slot /></li></template>\n' });
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	describe.each([
		[
			'a component that is imported',
			'src/main.ts',
			"import Item from './ui/Item.vue'; app.component('Item', Item);",
		],
		[
			'a component that is loaded later',
			'src/main.ts',
			"app.component('Item', defineAsyncComponent(() => import('./ui/Item.vue')));",
		],
		[
			'the declaration of unplugin-vue-components',
			'components.d.ts',
			"export {}\ndeclare module 'vue' { export interface GlobalComponents { Item: typeof import('./src/ui/Item.vue')['default'] } }",
		],
		[
			'the declaration of Nuxt',
			'.nuxt/types/components.d.ts',
			"interface _GlobalComponents { Item: typeof import('../../src/ui/Item.vue').default }\ndeclare module 'vue' { export interface GlobalComponents extends _GlobalComponents {} }",
		],
	])('%s', (_, file, source) => {
		test.each([
			['with auto', () => ({ auto: true })],
			['with scan', () => ({ scan: [{ files: path.join(tmpDir, 'src/ui/*.vue') }] })],
			['alone', () => ({})],
		])('%s', async (_, more) => {
			await write({ [file]: source });
			const pretenders = { ...more(), globalComponents: path.join(tmpDir, file) };
			expect(await lint('<div><Item>a</Item></div>', pretenders)).toStrictEqual(NOT_IN_DIV);
			expect(await lint('<ul><Item>a</Item></ul>', pretenders)).toStrictEqual([]);
		});
	});

	describe.each(['plain', '[site]', '{b,c}', '(a) !(b)'])('the configuration file is in the directory %s', dir => {
		test.each([
			['globalComponents', { globalComponents: './src/main.ts' }],
			['scan', { scan: [{ files: './src/ui/*.vue' }] }],
		])('%s', async (_, pretenders) => {
			await write({
				[`${dir}/.markuplintrc.json`]: JSON.stringify({
					parser: { [String.raw`\.vue$`]: '@markuplint/vue-parser' },
					pretenders,
					rules: { 'permitted-contents': true },
				}),
				[`${dir}/src/main.ts`]: "import Item from './ui/Item.vue'; app.component('Item', Item);",
				[`${dir}/src/ui/Item.vue`]: '<template><li><slot /></li></template>\n',
			});
			// Not by its path, which is a glob pattern too
			const { violations } = await mlTestFile({
				sourceCode: '<template><div><Item>a</Item></div></template>\n',
				name: 'Page.vue',
				workspace: path.join(tmpDir, dir),
			});
			expect(violations.map(v => `${v.raw}: ${v.message}`)).toStrictEqual(NOT_IN_DIV);
		});
	});

	test('without it, auto does not know the component', async () => {
		await write({ 'src/main.ts': "import Item from './ui/Item.vue'; app.component('Item', Item);" });
		expect(await lint('<div><Item>a</Item></div>', { auto: true })).toStrictEqual([]);
	});
});
