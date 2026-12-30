import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

/**
 * A component of the project was taken for one that the linted file has itself under the same name: `<a><Item /></a>` was
 * rejected for the `<button>` that `Item` of the project renders.
 */
describe('pretenders.scan: a name that the linted file declares itself', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-own-components-'));
		await writeFile(path.join(tmpDir, 'Item.vue'), '<template><button type="button" /></template>');
		await writeFile(path.join(tmpDir, 'Item.svelte'), '<button type="button" />');
		await writeFile(path.join(tmpDir, 'Item.astro'), '<button type="button" />');
		await writeFile(path.join(tmpDir, 'Item.tsx'), 'export const Item = () => <button type="button" />;');
		await writeFile(path.join(tmpDir, 'ui.js'), "export { Item } from './Item.tsx';");
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	async function lint(ext: string, source: string) {
		const file = path.join(tmpDir, `App.${ext}`);
		await writeFile(file, source);
		const language = ext === 'tsx' ? 'jsx' : ext;
		const { violations } = await mlTestFile(file, {
			parser: { [`\\.${ext}$`]: `@markuplint/${language}-parser` },
			pretenders: { scan: [{ files: path.join(tmpDir, `Item.${ext === 'mdx' ? 'tsx' : ext}`) }] },
			rules: { 'permitted-contents': true },
		});
		return violations.map(v => v.ruleId);
	}

	test.each([
		['vue', '<template><a href="/"><Item /></a></template>'],
		[
			'vue',
			`<template><a href="/"><Item /></a></template><script setup>const Item = require('./Item.vue')</script>`,
		],
		['svelte', '<a href="/"><Item /></a>'],
		['astro', '<a href="/"><Item /></a>'],
		['tsx', 'export const App = () => <a href="/"><Item /></a>;'],
		['mdx', '<a href="/"><Item /></a>\n'],
		[
			'vue',
			`<template><a href="/"><Item /></a></template><script>export default { components: { Item: () => import('./Item.vue') } }</script>`,
		],
		['svelte', `<script module>import Item from './Item.svelte'</script><a href="/"><Item /></a>`],
		[
			'tsx',
			`import * as ui from './ui.js'; const Item = ui.Item; export const App = () => <a href="/"><Item /></a>;`,
		],
	])('the component of the project is checked as what it renders (%s): %s', async (ext, source) => {
		expect(await lint(ext, source)).toStrictEqual(['permitted-contents']);
	});

	test.each([
		['vue', '<template><a href="/"><Item /></a></template><script setup>const Item = icons.star</script>'],
		[
			'vue',
			`<template><a href="/"><Item /></a></template><script>export default { components: { Item: {} } }</script>`,
		],
		['svelte', '<a href="/">{#each icons as Item}<Item />{/each}</a>'],
		['astro', '<a href="/">{icons.map(Item => <Item />)}</a>'],
		['tsx', 'export const App = ({ Item }) => <a href="/"><Item /></a>;'],
		['tsx', `import { Item } from './Item.tsx'; export const App = ({ Item }) => <a href="/"><Item /></a>;`],
		['mdx', 'export const Item = icons.star;\n\n<a href="/"><Item /></a>\n'],
		['svelte', '<script module>const Item = icons.star</script><a href="/"><Item /></a>'],
	])('one that the file has itself is not (%s): %s', async (ext, source) => {
		expect(await lint(ext, source)).toStrictEqual([]);
	});
});
