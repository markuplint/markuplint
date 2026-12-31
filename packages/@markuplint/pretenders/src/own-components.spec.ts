import type { Pretender } from '@markuplint/ml-config';

import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { autoScan } from './auto-scan.js';
import { disambiguatePretenders } from './disambiguate.js';
import { ownershipIn, vueTagsOf } from './own-components.js';
import { scan } from './scan.js';

let dir: string;
let pages = 0;

/** `Own` of the project renders a `b`, and `Other` a `p`. */
beforeAll(async () => {
	dir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'own-components-')));
	const files = {
		'Own.vue': '<template><b /></template>',
		'Other.vue': '<template><p /></template>',
		'Own.svelte': '<b />',
		'Other.svelte': '<p />',
		'Own.astro': '<b />',
		'Other.astro': '<p />',
		'Own.tsx': 'export const Own = () => <b />;',
		'Other.tsx': 'export const Other = () => <p />; export default Other;',
		'ui.js': "export { default as VueOther } from './Other.vue'; export { Other } from './Other.tsx';",
	};
	for (const [name, text] of Object.entries(files)) {
		await writeFile(path.join(dir, name), text);
	}
});

afterAll(async () => {
	await rm(dir, { recursive: true, force: true });
});

async function scanned(...names: string[]): Promise<Pretender[]> {
	return withAbsolutePaths(await scan(names.map(name => path.join(dir, name))));
}

/** The paths that are given are relative to the working directory. */
const withAbsolutePaths = (pretenders: readonly Pretender[]): Pretender[] =>
	pretenders.map(it => ({ ...it, filePath: path.resolve(it.filePath!) }));

const elementOf = (pretender: Pretender | undefined) =>
	pretender && (typeof pretender.as === 'string' ? pretender.as : pretender.as.element);

/** What `<Own>` in a page is: by the components of the project, by the imports, and as the root of the page. */
async function resolve(ext: string, sourceCode: string) {
	const name = `Page${pages++}`;
	const filePath = path.join(dir, `${name}.${ext}`);
	await writeFile(filePath, sourceCode);
	const ofProject = ext === 'mdx' ? 'tsx' : ext;
	const files = [`Own.${ofProject}`, `Other.${ofProject}`];
	const find = (pretenders: readonly Pretender[], selector: string) =>
		elementOf(pretenders.find(it => it.selector === selector));
	const options = { filePath, sourceCode, cwd: dir };
	const byImports = withAbsolutePaths(await autoScan(filePath, sourceCode));
	return {
		scan: find(await disambiguatePretenders(await scanned(...files), options), 'Own'),
		auto: find(await disambiguatePretenders(byImports, options), 'Own'),
		root: ext === 'mdx' ? undefined : find(await scanned(`${name}.${ext}`, ...files), name),
	};
}

const setup = (script: string) => `<template><Own /></template><script setup>${script}</script>`;
const options = (components: string, before = '') =>
	`<template><Own /></template><script>${before}\nexport default { components: { ${components} } }</script>`;

describe('a component that a Vue file has itself', () => {
	test.each([
		['an object', setup("const Own = { template: '<i/>' }")],
		['a function in a variable', setup("const Own = () => h('i')")],
		['a function', setup("function Own() { return h('i') }")],
		['what a function returns', setup("import Other from './Other.vue'; const Own = withInstall(Other)")],
		['one that is chosen', setup("import Other from './Other.vue'; const Own = isOn ? Other : 'li'")],
		['a prop', setup("defineProps(['Own'])")],
		[
			'a prop by its type',
			'<template><Own /></template><script setup lang="ts">defineProps<{ Own: object }>()</script>',
		],
		['a property of a prop', setup('const { Own } = defineProps()')],
		['a variable that the template can set', setup("import Other from './Other.vue'; let Own = Other")],
		[
			'a variable of the script beside `<script setup>`',
			`${setup('let a')}<script>const Own = { template: '<i/>' }</script>`,
		],
		['one that is registered', options("Own: { template: '<i/>' }")],
		['one that is registered by a variable', options('Own', "const Own = { template: '<i/>' };")],
		['one that is registered with what a function returns', options("'Own': withInstall({})")],
		['one that is registered beside others whose names are not known', options('...all, Own: {}')],
		['one that a function loads in a way that is not read', options("Own: done => require(['./Other.vue'], done)")],
	])('is no component of another file: %s', async (_, source) => {
		expect(await resolve('vue', source)).toStrictEqual({ scan: undefined, auto: undefined, root: 'Own' });
	});

	test.each([
		['`require` of the default export', setup("const Own = require('./Other.vue').default")],
		['`require` of the component', setup("const Own = require('./Other.vue')")],
		['`require` in a pattern', setup("const { default: Own } = require('./Other.vue')")],
		['another name for an import', setup("import Other from './Other.vue'; const Own = Other")],
		['a member of a namespace', setup("import * as ui from './ui.js'; const Own = ui.VueOther")],
		['registered: a function that loads it', options("Own: () => import('./Other.vue')")],
		['registered: `require`', options("Own: require('./Other.vue').default")],
		['registered: `require` in a variable', options('Own', "const Own = require('./Other.vue').default;")],
		['registered: a function in a variable', options('Own', "const Own = () => import('./Other.vue');")],
		['registered: a member of a namespace', options('Own: ui.VueOther', "import * as ui from './ui.js';")],
		[
			'registered: by a class',
			`<template><Own /></template><script>
import Other from './Other.vue';
@Component({ components: { Own: Other } })
export default class extends Vue {}</script>`,
		],
		[
			'an import that is registered, with another variable',
			options('Own: Other', "import Other from './Other.vue'; const own = 1;"),
		],
		[
			'registered: by another component whose options are in the file',
			`<template><Own /></template><script>
import Other from './Other.vue';
const base = { components: { Own: Other } };
export default { extends: base }</script>`,
		],
	])('is what its value leads to: %s', async (_, source) => {
		const { scan: ofProject, ...others } = await resolve('vue', source);
		expect(others).toStrictEqual({ auto: 'p', root: 'p' });
		// `Own.vue` is not it
		expect(ofProject).toBeUndefined();
	});

	test.each([
		['`require`', setup("const Own = require('./Own.vue').default")],
		['a function that loads it', options("Own: () => import('./Own.vue')")],
		['`require` in the option', options("Own: require('./Own.vue').default")],
	])('is the component of the project when its value leads there: %s', async (_, source) => {
		expect(await resolve('vue', source)).toStrictEqual({ scan: 'b', auto: 'b', root: 'b' });
	});

	test.each([
		['a name that the file does not have', '<template><Own /></template>'],
		['a type', '<template><Own /></template><script setup lang="ts">type Own = string</script>'],
		['a variable of a script whose names a template does not see', options('', 'const Own = {};')],
		['a name in a function', setup('function f() { const Own = 1 }')],
		['names that are not known', options('...all', "import all from './all';")],
	])('is not %s, for which the name is all there is', async (_, source) => {
		expect(await resolve('vue', source)).toStrictEqual({ scan: 'b', auto: undefined, root: 'b' });
	});

	test('is not a variable whose name is spelled in a way that the tag is not looked up by', async () => {
		const source = setup("import Own from './Own.vue'; const own = api.own");
		expect(await resolve('vue', source)).toStrictEqual({ scan: 'b', auto: 'b', root: 'b' });
	});

	test('is, for a tag, the variable or the import of the spelling that comes first', async () => {
		const source = (tag: string) =>
			`<template><i><${tag} /></i></template><script setup>import OwnItem from './Own.vue'; const ownItem = a</script>`;
		const ownItem = { selector: 'OwnItem', as: 'b', filePath: `${path.join(dir, 'Own.vue')}:1:1` };
		const find = (tag: string) =>
			disambiguatePretenders([ownItem], { filePath: path.join(dir, 'P.vue'), sourceCode: source(tag), cwd: dir });
		expect(await find('OwnItem')).toStrictEqual([ownItem]);
		expect(await find('own-item')).toStrictEqual([]);
	});

	test('is told by the name alone when the file of `<script src>` registers it', async () => {
		await writeFile(
			path.join(dir, 'options.js'),
			"import Own from './Own.vue'; export default { components: { Own } }",
		);
		const source = '<template><Own /></template><script src="./options.js"></script>';
		expect((await resolve('vue', source)).scan).toBe('b');
	});

	test('is not what a function of the script has under the name', async () => {
		const source = (inner: string) =>
			`<template><Own /></template><script setup lang="tsx">import * as ui from './ui.js'; import Own from './Own.vue'; ${inner}</script>`;
		const expected = { scan: 'b', auto: 'b', root: 'b' };
		expect(await resolve('vue', source('const r = ({ Own }) => <Own />'))).toStrictEqual(expected);
		expect(
			await resolve('vue', source('const r = () => { const Own = ui.VueOther; return <Own />; }')),
		).toStrictEqual(expected);
	});

	const mixin = (components: string, own: string) =>
		`<template><Own /></template><script>import Own from './Own.vue';
const m = { components: { ${components} } }; export default { mixins: [m], components: { ${own} } }</script>`;
	test.each([
		['another one', mixin('Own', 'Own: {}'), undefined],
		['the import', mixin('Own: {}', 'Own'), 'b'],
		[
			'another one than is spread',
			options('...base, Own: {}', "import Own from './Own.vue'; const base = { Own };"),
			undefined,
		],
	])('is what the component registers, and not a mixin, when it is %s', async (_, source, expected) => {
		expect(await resolve('vue', source)).toStrictEqual({ scan: expected, auto: expected, root: expected ?? 'Own' });
	});

	test('is for the selector when one of the tags that it matches is it', async () => {
		const source = `<template><own /><Own /></template><script>export default { components: { own: {} } }</script>`;
		expect((await resolve('vue', source)).scan).toBeUndefined();
	});

	test('is not a variable that has the name of an element, for the component whose name differs in case only', async () => {
		const source = '<template><b><b /><B /></b></template><script setup>const b = 1</script>';
		const pretenders: Pretender[] = [{ selector: 'B', as: 'p', filePath: `${path.join(dir, 'B.vue')}:1:1` }];
		const found = await disambiguatePretenders(pretenders, {
			filePath: path.join(dir, 'P.vue'),
			sourceCode: source,
		});
		expect(found).toStrictEqual(pretenders);
	});

	test('is not looked for in a comment, a script or a style', () => {
		const source =
			'<!-- <A> --><template><Own><b-c/></Own><Own/></template><script>a <B> c</script><style>/* <C> */</style>';
		expect(vueTagsOf(source)).toStrictEqual(['template', 'Own', 'b-c']);
	});

	describe('in the file of a component with that name', () => {
		const own = '<template><b /></template>';
		const ofFile = async (sourceCode: string) => {
			const filePath = path.join(dir, 'Own.vue');
			const pretenders = await scanned('Own.vue');
			const elsewhere = { selector: 'Own', as: 'q', filePath: path.join(dir, 'sub', 'Own.vue') };
			const found = await disambiguatePretenders([...pretenders, elsewhere], { filePath, sourceCode, cwd: dir });
			return found.map(it => elementOf(it));
		};

		test.each([
			['the file itself, without another one', '<template><b><Own /></b></template>', ['b']],
			[
				'the file itself, by its `name` too',
				`<script>export default { name: 'Own' }</script>${own}<!--Own-->`,
				['b'],
			],
			['a variable', `<template><b><Own /></b></template><script setup>const Own = 'i'</script>`, []],
		])('the tag is %s', async (_, source, expected) => {
			expect(await ofFile(source)).toStrictEqual(expected);
		});
	});

	test('is the page itself by its `name`, and none of the project', async () => {
		const source = `<template><i><Own /></i></template><script>export default { name: 'Own' }</script>`;
		expect((await resolve('vue', source)).scan).toBeUndefined();
	});
});

describe('a name that a file of another language declares', () => {
	test.each([
		['svelte', 'a variable', '<script>const Own = isOn ? A : B</script><Own />'],
		['svelte', 'a prop', '<script>let { as: Own } = $props()</script><Own />'],
		['svelte', 'a prop of Svelte 4', '<script>export let Own</script><Own />'],
		['svelte', 'a reactive statement of Svelte 4', '<script>$: Own = icons[name]</script><Own />'],
		[
			'svelte',
			'a prop with a default value',
			"<script>import Other from './Other.svelte'; export let Own = Other</script><Own />",
		],
		[
			'svelte',
			'a variable that the template sets',
			"<script>import A from './Other.svelte'; let Own = A</script><Own /><button on:click={() => (Own = b)} />",
		],
		['svelte', 'a pattern of a reactive statement of Svelte 4', '<script>$: ({ Own } = item)</script><Own />'],
		['svelte', 'a constant after a default value', '{#if a}{@const { x = 1, Own } = b}<Own />{/if}'],
		['svelte', 'a variable of the module', '<script module>const Own = a</script><script>let b</script><Own />'],
		['svelte', 'an item', '{#each list as { Own }, i}<Own />{/each}'],
		['svelte', 'a constant', '{#if a}{@const Own = b}<Own />{/if}'],
		[
			'svelte',
			'a parameter of a snippet that is given to a component',
			'<i>{#snippet row({ Own })}<Own />{/snippet}</i>',
		],
		['svelte', 'what a promise gives', '{#await load() then Own}<Own />{/await}'],
		['svelte', 'what a slot gives', '<i><List let:item={Own}><Own /></List></i>'],
		['astro', 'the name of an element', '---\nconst Own = "li";\n---\n<Own />'],
		['astro', 'a prop', '---\nconst { as: Own = "p" } = Astro.props;\n---\n<Own />'],
		['astro', 'a parameter of a function in the template', '<ul>{list.map(({ Own }) => <li><Own /></li>)}</ul>'],
		['astro', 'a parameter around another expression', '<ul>{list.map(Own => <li>{a && <Own />}</li>)}</ul>'],
		['astro', 'one beside a default', '<ul>{list.map(({ Own, a = <b>c</b> }) => <li><Own />{a}</li>)}</ul>'],
		['astro', 'one in a call', '<ul>{wrap(<b>c</b>, Own => <li><Own /></li>)}</ul>'],
		['tsx', 'the name of an element', 'const Own = "li"; export const A = () => <Own />;'],
		['tsx', 'what a function returns', 'const Own = withTheme(Base); export const A = () => <Own />;'],
		['tsx', 'a parameter', 'export const A = ({ Own }) => <Own />;'],
		[
			'tsx',
			'a variable in a function',
			'export const A = ({ name }) => { const Own = icons[name]; return <Own />; };',
		],
		['tsx', 'a variable of a loop', 'export function* A() { for (const Own of list) yield <Own />; }'],
		['astro', 'a parameter of a function with a body', '<ul>{list.map(Own => { return <li><Own /></li> })}</ul>'],
		['astro', 'a parameter of a `function`', '<ul>{list.map(function (Own) { return <li><Own /></li> })}</ul>'],
		['mdx', 'an export', 'export const Own = isOn ? A : B;\n\n<Own />\n'],
	])('is no component of another file (%s): %s', async (ext, _, source) => {
		const found = await resolve(ext, source);
		expect(found).toMatchObject({ scan: undefined, auto: undefined });
		expect(['b', 'p']).not.toContain(found.root);
	});

	test.each([
		['tsx', 'a parameter', "import { Own } from './Own.tsx'; export const A = ({ Own }) => <Own />;"],
		[
			'tsx',
			'a parameter, for a value',
			"import { Own as B } from './Own.tsx'; const Own = B; export const A = ({ Own }) => <Own />;",
		],
		['svelte', 'an item', "<script>import Own from './Own.svelte'</script>{#each list as Own}<Own />{/each}"],
		[
			'svelte',
			'an item, for a value',
			"<script>import B from './Own.svelte'; const Own = B</script>{#each list as Own}<Own />{/each}",
		],
		[
			'svelte',
			'what a promise gives, for a value',
			"<script>import B from './Own.svelte'; const Own = B</script>{#await load() then Own}<Own />{/await}",
		],
		['astro', 'a parameter', "---\nimport Own from './Own.astro';\n---\n<ul>{list.map(Own => <Own />)}</ul>"],
		[
			'svelte',
			'a variable, for an import of the module',
			"<script module>import Own from './Own.svelte'</script><script>let Own = icons.a</script><Own />",
		],
		[
			'svelte',
			'a variable, for a value of the module',
			"<script module>import B from './Own.svelte'; const Own = B</script><script>let Own = icons.a</script><Own />",
		],
	])('hides an import (%s): %s', async (ext, _, source) => {
		const found = await resolve(ext, source);
		expect(found).toMatchObject({ scan: undefined, auto: undefined });
		expect(['b', 'p']).not.toContain(found.root);
	});

	test.each([
		['is not one that is described', 'const Own = () => <i />; export const A = ({ Own }) => <Own />;', []],
		['is one of a function', 'export function A() { const Own = () => <i />; return <Own />; }', ['i']],
		[
			'is one of a function, whose name another one has as a parameter',
			'export function A() { const Own = () => <i />; return <Own />; } const B = Own => <b>{Own}</b>;',
			['i'],
		],
		[
			'is one of two functions',
			`export function A() { const Own = () => <i />; return <Own />; }
export function B() { const Own = () => <p />; return <Own />; }`,
			[],
		],
		[
			'is one of a function, or a parameter',
			'export function A() { const Own = () => <i />; return <Own />; } export const B = ({ Own }) => <Own />;',
			[],
		],
		[
			'is not one of another function',
			'function A() { const Own = () => <i />; } export function B() { const Own = icons.b; return <Own />; }',
			[],
		],
	])(
		'is the component of a part of a file only when that is the one described: %s',
		async (_, sourceCode, expected) => {
			const filePath = path.join(dir, `Hidden${pages++}.tsx`);
			await writeFile(filePath, sourceCode);
			const pretenders = await scanned('Own.tsx', path.basename(filePath));
			const found = await disambiguatePretenders(pretenders, { filePath, sourceCode, cwd: dir });
			expect(found.filter(it => it.selector === 'Own').map(it => elementOf(it))).toStrictEqual(expected);
		},
	);

	test('is not, in Astro, a parameter of a function that has no markup', async () => {
		const source = `---
import Own from './Own.astro';
---
<ul>{list.filter(Own => Own.ok).map(it => <li><Own /></li>)}</ul>`;
		expect(await resolve('astro', source)).toMatchObject({ scan: 'b', auto: 'b' });
	});

	const loading = (file: string) => `{#await import('./${file}.svelte') then { default: Own }}<Own />{/await}`;
	test.each([
		['one block loads', loading('Other'), 'p'],
		['two blocks load', loading('Other') + loading('Other'), 'p'],
		['two blocks load from two files', loading('Other') + loading('Own'), undefined],
		['another block gives to something else', `${loading('Other')}{#each list as Own}<Own />{/each}`, undefined],
		['a script gives to something else', `<script>let Own = a</script>${loading('Other')}`, undefined],
	])('is, in Svelte, the component that %s under the name', async (_, source, expected) => {
		expect(await resolve('svelte', source)).toMatchObject({ scan: undefined, auto: expected });
	});

	test('counts for the whole file when only a part of it declares the name', async () => {
		const source = "<script>import Own from './Own.svelte'</script><Own />{#each list as Own}<Own />{/each}";
		expect(await resolve('svelte', source)).toMatchObject({ scan: undefined, auto: undefined });
	});

	test.each([
		['the key of a pattern', '{#each list as { Own: item }}{item}{/each}'],
		['a default value', '{#each list as { item = Own }}{item}{/each}'],
		['the key of a block', '{#each list as item (Own.id)}{item}{/each}'],
		['a function of a constant', '{#if a}{@const f = Own => Own.id}{f(a)}{/if}'],
	])('is not a name that a pattern only reads: %s', async (_, block) => {
		const source = `<script>import Own from './Own.svelte'</script><Own />${block}`;
		expect(await resolve('svelte', source)).toMatchObject({ scan: 'b', auto: 'b' });
	});

	test.each([
		['svelte', "<script>import Other from './Other.svelte'; const Own = Other</script><Own />"],
		['svelte', "<script>import Other from './Other.svelte'; export const Own = Other</script><Own />"],
		['astro', "---\nimport Other from './Other.astro';\nconst Own = Other;\n---\n<Own />"],
		['tsx', "import * as ui from './ui.js'; export const A = () => { const Own = ui.Other; return <Own />; };"],
		['tsx', "const { Other: Own } = require('./Other.tsx'); export const A = () => <Own />;"],
		['mdx', "import { Other } from './Other.tsx';\nexport const Own = Other;\n\n<Own />\n"],
	])('is what its value leads to (%s): %s', async (ext, source) => {
		const { scan: ofProject, auto } = await resolve(ext, source);
		expect({ ofProject, auto }).toStrictEqual({ ofProject: undefined, auto: 'p' });
	});

	test.each([
		['svelte', '<script>type Own = string</script><Own />'],
		['svelte', '<Own />'],
		['astro', '<Own />'],
		['tsx', 'export const A = () => <Own />; function f(Own) {}'],
		['mdx', '<Own />\n'],
	])('is not one that the tag does not see (%s): %s', async (ext, source) => {
		expect((await resolve(ext, source)).scan).toBe('b');
	});

	test('is the component of the file when that is described', async () => {
		const sourceCode = 'const Own = () => <i />; export const A = () => <Own />;';
		const filePath = path.join(dir, 'Described.tsx');
		await writeFile(filePath, sourceCode);
		const pretenders = await scanned('Own.tsx', 'Described.tsx');
		const found = await disambiguatePretenders(pretenders, { filePath, sourceCode, cwd: dir });
		expect(found.filter(it => it.selector === 'Own').map(it => elementOf(it))).toStrictEqual(['i']);
	});

	test('is not looked for in a file that is no script, whatever its text looks like', async () => {
		const file = { filePath: path.join(dir, 'page.html'), source: 'const Own = 1', dependencies: undefined };
		expect((await ownershipIn(file)).ofTag('Own')).toBeUndefined();
	});

	test.each([
		['an import of the instance', 'module', 'let a', "import Own from './Other.svelte'", 'p'],
		['an import of the module', 'context="module"', "import Own from './Other.svelte'", 'let b', 'p'],
		[
			'a name of the instance, for an import of the module',
			'module',
			"import Other from './Other.svelte'",
			'let Own = Other2',
			undefined,
		],
	])('is read in both scripts of a Svelte file: %s', async (_, attribute, ofModule, ofInstance, auto) => {
		const source = `<script ${attribute}>\r\n${ofModule}\r\n</script>\r\n<script>${ofInstance}</script>\r\n<Own />`;
		expect(await resolve('svelte', source)).toStrictEqual({ scan: undefined, auto, root: auto ?? 'Own' });
	});

	test('is no prop when the script of the module exports it', async () => {
		const filePath = path.join(dir, 'Module.svelte');
		await writeFile(
			filePath,
			'<script module>export let id</script><script>export let title</script><i {id} {title} />',
		);
		const [found] = await scanned('Module.svelte');
		expect(found?.as).toMatchObject({
			attrs: [
				{ name: 'id', value: { expression: 'id' } },
				{ name: 'title', value: { fromAttr: 'title' } },
			],
		});
	});

	test('leaves a component whose path is relative, which can be the one of the file', async () => {
		const sourceCode = 'const Own = withTheme(Base); export const A = () => <Own />;';
		const relative: Pretender = { selector: 'Own', as: 'i', filePath: 'Page.tsx:1:1' };
		const absolute: Pretender = { selector: 'Own', as: 'b', filePath: `${path.join(dir, 'Own.tsx')}:1:1` };
		const found = await disambiguatePretenders([relative, absolute], {
			filePath: path.join(dir, 'Page.tsx'),
			sourceCode,
		});
		expect(found).toStrictEqual([relative]);
	});

	test('is not told of a source that is not valid', async () => {
		const file = {
			filePath: path.join(dir, 'Broken.svelte'),
			source: '{#each list as Own}<Own />',
			dependencies: undefined,
		};
		expect((await ownershipIn(file)).ofTag('Own')).toBeUndefined();
	});
});
