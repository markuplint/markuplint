import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

/**
 * A component that a `.then` callback assigns to a variable that holds nothing until then is the
 * component of the file the import loads, as a static import of it is. A variable that anything
 * else writes, or that the file exports, stands for more than one component and is not.
 */

const config = {
	parser: { '\\.svelte$': '@markuplint/svelte-parser' },
	pretenders: { auto: true },
	rules: { 'permitted-contents': true },
};

describe('pretenders.auto: a variable that a `.then` callback assigns the module to', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-4334-'));
		await writeFile(path.join(tmpDir, 'Item.svelte'), '<img src="x.png" />');
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	async function lint(script: string) {
		const file = path.join(tmpDir, 'App.svelte');
		await writeFile(file, `<script>\n${script}\n</script>\n<Widget><span>c</span></Widget>`);
		const { violations } = await mlTestFile(file, config);
		return violations.map(v => `${v.ruleId}: ${v.raw}`);
	}

	test.each([
		[
			'a variable without an initializer',
			"let Widget;\nimport('./Item.svelte').then(m => { Widget = m.default });",
		],
		['`$state(null)`', "let Widget = $state(null);\nimport('./Item.svelte').then(m => { Widget = m.default });"],
	])('is checked against its children, for %s', async (_, script) => {
		expect(await lint(script)).toStrictEqual(['permitted-contents: <Widget>']);
	});

	test.each([
		[
			'a second assignment',
			"let Widget;\nimport('./Item.svelte').then(m => { Widget = m.default });\nWidget = Other;",
		],
		['an exported variable', "export let Widget;\nimport('./Item.svelte').then(m => { Widget = m.default });"],
		[
			'an initializer that is a component',
			"let Widget = Fallback;\nimport('./Item.svelte').then(m => { Widget = m.default });",
		],
	])('is not checked for %s', async (_, script) => {
		expect(await lint(script)).toStrictEqual([]);
	});
});
