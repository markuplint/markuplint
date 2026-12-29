import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeAll, afterAll } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

const config = {
	parser: {
		'\\.vue$': '@markuplint/vue-parser',
		'\\.svelte$': '@markuplint/svelte-parser',
		'\\.astro$': '@markuplint/astro-parser',
		'\\.[jt]sx$': '@markuplint/jsx-parser',
	},
	specs: {
		'\\.vue$': '@markuplint/vue-spec',
		'\\.svelte$': '@markuplint/svelte-spec',
		'\\.[jt]sx$': '@markuplint/react-spec',
	},
	pretenders: { auto: true },
	rules: {
		'no-invalid-aria-prop-value': true,
		'no-invalid-attr-value': true,
		'require-accessible-name': true,
	},
};

let tmpDir: string;

beforeAll(async () => {
	tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-attr-values-'));
});

afterAll(async () => {
	await rm(tmpDir, { recursive: true, force: true });
});

/** Which rules report the usage of a component, in a directory of its own */
async function lint(name: string, files: Readonly<Record<string, string>>) {
	const paths = await Promise.all(
		Object.entries(files).map(async ([file, code]) => {
			const filePath = path.join(tmpDir, `${name}-${file}`);
			await writeFile(filePath, code);
			return filePath;
		}),
	);
	const { violations } = await mlTestFile(paths.at(-1)!, config);
	return violations.map(({ ruleId, raw }) => `${ruleId}: ${raw}`);
}

/** The files of a language, in which a component is `markup`, and `<Item />` is a usage of it */
const languages: Readonly<Record<string, (name: string, markup: string) => Readonly<Record<string, string>>>> = {
	vue: (name, markup) => ({
		'item.vue': `<template>${markup}</template>`,
		'usage.vue': `<script setup>import Item from './${name}-item.vue';</script><template><Item /></template>`,
	}),
	svelte: (name, markup) => ({
		'item.svelte': markup,
		'usage.svelte': `<script>import Item from './${name}-item.svelte';</script><Item />`,
	}),
	astro: (name, markup) => ({
		'item.astro': markup,
		'usage.astro': `---\nimport Item from './${name}-item.astro';\n---\n<Item />`,
	}),
	tsx: (name, markup) => ({
		'item.tsx': `export const Item = () => ${markup};`,
		'usage.tsx': `import { Item } from './${name}-item';\nexport const a = <Item />;`,
	}),
};

describe.each(Object.entries(languages))('a value with character references: %s', (extension, toFiles) => {
	test.each([
		['aria', '<button type="button" aria-pressed="&#116;rue">a</button>', []],
		['type', '<input type="&#116;ext" aria-label="a" />', []],
		['name', '<button type="button" aria-label="&#32;"></button>', ['require-accessible-name']],
	])('is what the element has: %s', async (name, markup, rules) => {
		const id = `${extension}-${name}`;
		expect(await lint(id, toFiles(id, markup))).toStrictEqual(rules.map(rule => `${rule}: <Item />`));
	});
});

describe('what a component of JSX spreads on its element', () => {
	const usage = (name: string, code: string) => ({
		'item.tsx': code,
		'usage.tsx': `import { Item } from './${name}-item';\nexport const a = <Item aria-label="a" aria-pressed="b" />;`,
	});

	test.each([
		[
			'props',
			'export const Item = props => <button {...props} />;',
			['no-invalid-aria-prop-value: aria-pressed="b"'],
		],
		[
			'object',
			"const o = { type: 'button' };\nexport const Item = () => <button {...o} />;",
			['require-accessible-name: <Item aria-label="a" aria-pressed="b" />'],
		],
		['unknown', 'export const Item = () => <button {...useButton()} />;', []],
		['some', "export const Item = ({ on }) => (on ? <button aria-label='c' /> : <button />);", []],
	])('is what it has, and has the usage only when that is the props: %s', async (name, code, violations) => {
		expect(await lint(name, usage(name, code))).toStrictEqual(violations);
	});
});

describe('what a spread on a component of JSX may give', () => {
	const kids = 'export const Item = ({ children }) => <button>{children}</button>;';
	const label = 'export const Item = props => <button aria-label={props.label} />;';

	test.each([
		['kids', kids, '<Item />', ['require-accessible-name: <Item />']],
		['kids-spread', kids, '<Item {...p} />', []],
		['kids-attr', kids, '<Item children={p} />', []],
		['kids-empty', kids, '<Item {...p}><i /></Item>', ['require-accessible-name: <Item {...p}>']],
		['label', label, '<Item />', ['require-accessible-name: <Item />']],
		['label-spread', label, '<Item {...p} />', []],
	])('is not taken to be missing: %s', async (name, code, usage, violations) => {
		const files = {
			'item.tsx': code,
			'usage.tsx': `import { Item } from './${name}-item';\nexport const a = ${usage};`,
		};
		expect(await lint(name, files)).toStrictEqual(violations);
	});
});
