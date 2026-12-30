import type { GlobalComponents } from './types.js';

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { autoScan, clearAutoScanCache, scanGlobalComponents } from './auto-scan.js';

import { disambiguatePretenders } from './disambiguate.js';
import { normalizePath } from './import-resolver/resolve-module-file.js';
import { clearPretenderCaches } from './index.js';
import { readGlobalComponents } from './read-global-components.js';
import { scan } from './scan.js';

let dir: string;

beforeEach(async () => {
	dir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'global-components-')));
});

afterEach(async () => {
	clearAutoScanCache();
	await rm(dir, { recursive: true, force: true });
});

const at = (name: string) => path.join(dir, ...name.split('/'));

async function write(files: Readonly<Record<string, string>>): Promise<void> {
	for (const [name, content] of Object.entries(files)) {
		await mkdir(path.dirname(at(name)), { recursive: true });
		await writeFile(at(name), content);
	}
}

const vue = (root: string, script = '') =>
	`<template>${root}</template>${script && `<script setup>${script}</script>`}`;

/** Reads a file that registers components, and gives what each name is of, from the directory of the project. */
async function registered(source: string, name = 'main.ts'): Promise<Record<string, string>> {
	await write({ [name]: source });
	const { byName } = readGlobalComponents([at(name)], { cwd: dir });
	return Object.fromEntries(
		[...byName.values()].map(it => [it.localName, it.isAmbiguous ? '?' : `${it.source}#${it.importedName}`]),
	);
}

/** Gives the element that each name stands for in an entry, with nothing but the components of the app. */
async function elements(
	source: string,
	globals: GlobalComponents,
	name = 'Entry.vue',
): Promise<Record<string, unknown>> {
	const pretenders = await scanGlobalComponents(at(name), source, globals);
	return Object.fromEntries(
		pretenders.map(({ selector, as }) => [selector, typeof as === 'object' && 'element' in as ? as.element : as]),
	);
}

describe('readGlobalComponents', () => {
	beforeEach(async () => {
		await write({
			'Item.vue': vue('<li><slot /></li>'),
			'Other.vue': vue('<p><slot /></p>'),
			'parts.tsx': 'export const Part = () => <b/>; export default () => <i/>;',
			'index.ts': "export { default as Item } from './Item.vue'; export { Part } from './parts';",
		});
	});

	test('reads a component that is imported, and one that is loaded later', async () => {
		expect(
			await registered(`
				import { createApp, defineAsyncComponent } from 'vue';
				import Item from './Item.vue';
				import { Part } from './parts';
				createApp({}).component('Item', Item).component('later', defineAsyncComponent(() => import('./Other.vue')))
					.component('Part', Part);
			`),
		).toStrictEqual({ Item: './Item.vue#default', later: './Other.vue#default', Part: './parts#Part' });
	});

	test('reads what a tool declares', async () => {
		expect(
			await registered(
				`export {};
				declare module 'vue' {
					export interface GlobalComponents {
						Item: typeof import('./Item.vue')['default']
						'other-item': typeof import('./Other.vue').default
						Lazy: LazyComponent<typeof import('./Item.vue')['default']>
					}
				}`,
				'components.d.ts',
			),
		).toStrictEqual({
			Item: './Item.vue#default',
			'other-item': './Other.vue#default',
			Lazy: './Item.vue#default',
		});
	});

	test('reads the lazy component of Nuxt as the one that it loads', async () => {
		await write({ '.nuxt/components.d.ts': "export declare const LazyItem: ReturnType<typeof x<'Item'>>;" });
		expect(
			await registered(
				`interface _GlobalComponents {
					Item: typeof import('../Item.vue')['default']
					LazyItem: typeof import('../components').LazyItem
					LazyNone: typeof import('../components').LazyNone
				}
				declare module 'vue' { export interface GlobalComponents extends _GlobalComponents {} }`,
				'.nuxt/components.d.ts',
			),
		).toStrictEqual({ Item: '../Item.vue#default', LazyItem: '../Item.vue#default' });
	});

	test('leaves out what the source does not say', async () => {
		expect(
			await registered(`
				import Item from './Item.vue';
				for (const [name, it] of Object.entries(import.meta.glob('./*.vue'))) app.component(name, it);
				app.component('Written', { template: '<i/>' }).component('Missing', missing).component('Item');
				import Gone from './Gone.vue'; app.component('Gone', Gone);
				import None from './parts'; import { Nothing } from './parts'; app.component('Nothing', Nothing);
			`),
		).toStrictEqual({});
	});

	test('does not know which component a name of two is, however it is written, and keeps one of the same component', async () => {
		expect(
			await registered(`
				import Item from './Item.vue';
				import Other from './Other.vue';
				import { Item as Again } from './index';
				app.component('BaseItem', Item).component('base-item', Other).component('BaseItem', Item);
				app.component('same', Item).component('Same', Again);
				app.component('Part', Item).component('Part', { template: '<i/>' });
			`),
		).toStrictEqual({ BaseItem: '?', Part: '?', Same: './index#Item' });
	});

	test('takes the name in PascalCase of two for one component, as more tags are of it', async () => {
		const names = ["'base-item', Item", "'BaseItem', Item"];
		for (const [first, second] of [names, names.toReversed()]) {
			const source = `import Item from './Item.vue'; app.component(${first}).component(${second});`;
			expect(await registered(source), source).toStrictEqual({ BaseItem: './Item.vue#default' });
		}
	});

	test('reads the declarations of Nuxt and of unplugin-vue-components', async () => {
		const declared = `
			import type { DefineComponent } from 'vue'
			interface _GlobalComponents {
				Item: typeof import("./Item.vue")['default']
				LazyItem: LazyComponent<typeof import("./Item.vue")['default']>
			}
			declare module 'vue' { export interface GlobalComponents extends _GlobalComponents { Part: typeof import('./parts')['Part'] } }
			export const Constant: string
		`;
		expect(await registered(declared, 'components.d.ts')).toMatchObject({
			Item: './Item.vue#default',
			Part: './parts#Part',
		});
	});

	test('takes the lazy name for the component of the same list, and only where Nuxt writes it', async () => {
		await write({ 'components.d.ts': 'export const LazyItem: unknown;' });
		const lazy = (from: string) => `
			interface GlobalComponents {
				Item: typeof import('./Item.vue')['default']
				LazyItem: typeof import('${from}')['LazyItem']
			}
		`;
		expect(await registered(lazy('./components'), 'types.d.ts')).toStrictEqual({
			Item: './Item.vue#default',
			LazyItem: './Item.vue#default',
		});
		expect(await registered(lazy('./parts'), 'types.d.ts')).toStrictEqual({ Item: './Item.vue#default' });
	});

	test('reads a file whose extension is in capitals', async () => {
		await write({ 'Upper.VUE': vue('<li/>') });
		const app = "import Upper from './Upper.VUE'; app.component('Upper', Upper);";
		expect(await registered(app, 'MAIN.TS')).toStrictEqual({ Upper: './Upper.VUE#default' });
	});

	test('reads each file, and none that is no script', async () => {
		await write({
			'a.ts': "import Item from './Item.vue'; app.component('A', Item);",
			'b.js': "app.component('B', () => import('./Other.vue'));",
			'c.json': '{}',
		});
		const { byName } = readGlobalComponents([at('a.ts'), at('b.js'), at('c.json'), at('none.ts')], { cwd: dir });
		expect([...byName.values()].map(it => [it.localName, it.importer])).toStrictEqual([
			['A', at('a.ts')],
			['B', at('b.js')],
		]);
	});

	test('reports the files that the result depends on, one that is not there included', async () => {
		await write({ 'main.ts': "import { Item } from './index'; app.component('Item', Item);" });
		const dependencies = new Set<string>();
		readGlobalComponents([at('main.ts'), at('none.ts')], { cwd: dir, dependencies });
		expect(dependencies).toContain(normalizePath(at('main.ts')));
		expect(dependencies).toContain(normalizePath(at('none.ts')));
		expect(dependencies).toContain(normalizePath(at('index.ts')));
	});
});

describe('scanGlobalComponents', () => {
	async function globals(source: string): Promise<GlobalComponents> {
		await write({ 'main.ts': source });
		return readGlobalComponents([at('main.ts')], { cwd: dir });
	}

	beforeEach(async () => {
		await write({ 'Item.vue': vue('<li><slot /></li>'), 'Other.vue': vue('<p><slot /></p>') });
	});

	test('gives those that the file names, however it writes them', async () => {
		const app = await globals(`
			import Item from './Item.vue'; import Other from './Other.vue';
			app.component('BaseItem', Item).component('other-item', Other).component('Unused', Other);
		`);
		expect(await elements(vue('<base-item/><other-item/>'), app)).toStrictEqual({
			BaseItem: 'li',
			'other-item': 'p',
		});
	});

	test('gives one by the name it is registered under, which its file does not have', async () => {
		const app = await globals("import X from './Item.vue'; app.component('Entry', X).component('Row', X);");
		expect(await elements(vue('<Row/>'), app)).toStrictEqual({ Row: 'li' });
	});

	test('gives one of a name that is no identifier', async () => {
		const app = await globals(
			"import Item from './Item.vue'; app.component('ui.Item', Item).component('ui.Row', Item);",
		);
		expect(await elements(vue('<ui.Item/>'), app)).toStrictEqual({ [String.raw`ui\.Item`]: 'li' });
	});

	test('gives nothing for a file that is not of Vue', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('Item', Item);");
		expect(await elements('export const A = () => <Item/>;', app, 'entry.tsx')).toStrictEqual({});
		expect(await elements('<Item/>', app, 'Entry.svelte')).toStrictEqual({});
	});

	test('does not give a name that the file has a component of', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
		expect(await elements(vue('<BaseItem/>', "import BaseItem from './Other.vue'"), app)).toStrictEqual({});
		expect(await elements(vue('<base-item/>', "import BaseItem from './Gone.vue'"), app)).toStrictEqual({});
		expect(
			await elements(
				`${vue('<BaseItem/>')}<script>import O from './Other.vue'; export default { components: { BaseItem: O } }</script>`,
				app,
			),
		).toStrictEqual({});
	});

	test('gives nothing for what the file imports, also when a component of the app is of the same file', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
		const source = vue('<BaseItem/><Mine/>', "import Mine from './Item.vue'");
		expect(await elements(source, app)).toStrictEqual({ BaseItem: 'li' });
	});

	test('does not give a component its own name, and gives the name of another object', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
		const template = vue('<BaseItem/>');
		const kebab = "export default { name: 'base-item' }";
		expect(await elements(`${vue('<base-item/>')}<script>${kebab}</script>`, app)).toStrictEqual({});
		// `resolveComponentType` of Vue compares the name with that of the tag, and does not make it another one
		expect(await elements(`${template}<script>${kebab}</script>`, app)).toStrictEqual({ BaseItem: 'li' });
		for (const script of [
			"export default { name: 'BaseItem' }",
			"export default defineComponent({ inheritAttrs: false, name: 'BaseItem' })",
		]) {
			expect(await elements(`${template}<script>${script}</script>`, app), script).toStrictEqual({});
		}
		expect(await elements(vue('<BaseItem/>', "defineOptions({ name: 'BaseItem' })"), app)).toStrictEqual({});
		expect(await elements(vue('<BaseItem/>', "go({ name: 'BaseItem' })"), app)).toStrictEqual({ BaseItem: 'li' });
	});

	describe('a component that the file has itself comes first', () => {
		const setup = (script: string, tag = 'BaseItem') => vue(`<${tag}/>`, script);
		const options = (script: string, tag = 'BaseItem') => `${vue(`<${tag}/>`)}<script>${script}</script>`;

		test.each([
			['a constant', setup("const BaseItem = { template: '<p/>' }")],
			['one that is destructured', setup('const { x: BaseItem } = ui')],
			['a function', setup("function BaseItem() { return h('p') }")],
			['a class', setup('class BaseItem {}')],
			['a constant that another case of the tag names', setup('const baseItem = {}', 'base-item')],
			['a prop', setup('defineProps({ BaseItem: Object })')],
			['a constant of the script beside', `${setup('go()')}<script>const BaseItem = {}</script>`],
			['a registered object', options("export default { components: { BaseItem: { template: '<p/>' } } }")],
			['a registered call', options('export default { components: { BaseItem: wrap(X) } }')],
			['a registered variable', options('const BaseItem = {}; export default { components: { BaseItem } }')],
			[
				'a registered name in kebab-case',
				options("export default { components: { 'base-item': {} } }", 'base-item'),
			],
			['components in a variable', options('const components = { BaseItem: {} }; export default { components }')],
			['components that are not in the file', options('export default { components: { ...all } }')],
			['options that are not in the file', options('export default { ...base, components: {} }')],
			['options of another file', options("import page from './page'; export default page")],
			[
				'a component of the options that are included',
				options('const base = { components: { BaseItem: {} } }; export default { ...base }'),
			],
			[
				'a component of a mixin',
				options('const form = { components: { BaseItem: {} } }; export default { mixins: [form] }'),
			],
			['the name after the props', options("export default { props: { a: String }, name: 'BaseItem' }")],
			['the name of Vue 2', options("export default Vue.extend({ data() { return {} }, name: 'BaseItem' })")],
			['the name of a class', options('@Component({}) export default class BaseItem extends Vue {}')],
		])('%s', async (_, source) => {
			const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
			expect(await elements(source, app)).toStrictEqual({});
		});

		test.each([
			['a type', `${vue('<BaseItem/>')}<script setup lang="ts">type BaseItem = string</script>`],
			[
				'an imported type',
				`${vue('<BaseItem/>')}<script setup lang="ts">import type { BaseItem } from './t'</script>`,
			],
			['a constant of a block', setup('if (a) { const BaseItem = {} }')],
			['a constant that is written otherwise than the tag', setup('const baseItem = ref()')],
			['a constant that nothing registers', options('const BaseItem = {}; export default {}')],
			['a component under another name', options("export default { components: { 'base-item': {} } }")],
			['a comment', options("// name: 'BaseItem'\nexport default {}")],
			['a mixin of another file', options("import form from './form'; export default { mixins: [form] }")],
			['the name of a route', setup("go({ name: 'BaseItem' })")],
			['the name in the data', options("export default { data: () => ({ name: 'BaseItem' }) }")],
			['a text of the template', vue("<BaseItem/>{{ { name: 'BaseItem' } }}")],
		])('and %s is none', async (_, source) => {
			const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
			expect(await elements(source, app)).toStrictEqual({ BaseItem: 'li' });
		});

		test('one that is imported in the script beside', async () => {
			const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
			const script = "<script>import BaseItem from './Other.vue'</script>";
			expect(await elements(`${script}${vue('<BaseItem/>', 'const a = 1')}`, app)).toStrictEqual({});
		});

		test('one that the file of the script has', async () => {
			const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
			await write({
				'own.js': 'export default { components: { BaseItem: wrap(X) } }',
				'none.js': 'export default { data: () => ({}) }',
			});
			const template = vue('<BaseItem/>');
			const dependencies = new Set<string>();
			const source = `${template}<script src="./own.js"></script>`;
			expect(await scanGlobalComponents(at('Entry.vue'), source, app, { dependencies })).toStrictEqual([]);
			expect([...dependencies].map(file => normalizePath(file))).toContain(normalizePath(at('own.js')));

			expect(await elements(`<script src="./none.js" />${template}`, app)).toStrictEqual({ BaseItem: 'li' });
			expect(await elements(`${template}<script src="./gone.js"></script>`, app)).toStrictEqual({});
		});

		test('in a component of the app too', async () => {
			await write({
				'Constant.vue': setup("const BaseItem = { template: '<p/>' }"),
				'Import.vue': setup("import BaseItem from './Other.vue'"),
				'Gone.vue': setup("import BaseItem from './none.vue'"),
				'Registered.vue': options('export default { components: { BaseItem: wrap(X) } }'),
				'Self.vue': options("export default { props: {}, name: 'BaseItem' }"),
				'App.vue': vue('<BaseItem/>'),
			});
			const app = await globals(`
				import Item from './Item.vue'; app.component('BaseItem', Item);
				${['Constant', 'Import', 'Gone', 'Registered', 'Self', 'App'].map(it => `app.component('X${it}', () => import('./${it}.vue'));`).join('\n')}
			`);
			const source = vue('<XConstant/><XImport/><XGone/><XRegistered/><XSelf/><XApp/>');
			expect(await elements(source, app)).toStrictEqual({
				XApp: 'li',
				XConstant: 'BaseItem',
				XGone: 'BaseItem',
				XImport: 'p',
				XRegistered: 'BaseItem',
				XSelf: 'BaseItem',
			});
		});
	});

	test('gives one whose name the file imports in another case', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('Item', Item);");
		expect(await elements(vue('<Item :src="item"/>', "import item from './item.svg'"), app)).toStrictEqual({
			Item: 'li',
		});
		expect(await elements(vue('<item/>', "import item from './item.svg'"), app)).toStrictEqual({});
	});

	test('gives those of the tags, and none that only a script, a style or a comment names', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('BaseItem', Item);");
		const own = "<script>export default { components: { 'base-item': wrap(BaseItem) } } // <BaseItem></script>";
		expect(await elements(`${vue('<base-item/>')}${own}`, app)).toStrictEqual({});
		// The selector is for each of them
		expect(await elements(`${vue('<base-item/><BaseItem/>')}${own}`, app)).toStrictEqual({});
		expect(await elements(`${vue('<BaseItem/>')}${own}`, app)).toStrictEqual({ BaseItem: 'li' });

		for (const text of [
			vue('<p/>', 'const a = b<BaseItem>()'),
			'<script lang="ts" generic="T extends \'>\'">const a = b<BaseItem>()</script>',
			'<style>/* <BaseItem> */</style>',
			'<!-- <BaseItem> -->',
			'<script src="./a.js" /><!-- <BaseItem>',
			'<template><p>BaseItem</p></template>',
		]) {
			expect(await elements(text, app), text).toStrictEqual({});
		}
	});

	test('gives nothing for a tag in PascalCase of a component that is registered in kebab-case', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('base-item', Item);");
		expect(await elements(vue('<BaseItem/>'), app)).toStrictEqual({});
		expect(await elements(vue('<baseItem/>'), app)).toStrictEqual({});
		expect(await elements(vue('<base-item/>'), app)).toStrictEqual({ 'base-item': 'li' });
	});

	test('gives nothing for a name of two components', async () => {
		const app = await globals(
			"import A from './Item.vue'; import B from './Other.vue'; app.component('BaseItem', A).component('BaseItem', B);",
		);
		expect(await elements(vue('<BaseItem/>'), app)).toStrictEqual({});
	});

	test('gives a component whose file name makes no name', async () => {
		await write({
			'Item.global.vue': vue('<dd/>'),
			'[part].tsx': 'export default () => <dt/>;',
			'Card.vue': vue('<Row/>'),
		});
		const app = await globals(
			"import Item from './Item.global.vue'; import Part from './[part]'; import Card from './Card.vue'; app.component('Row', Item).component('Part', Part).component('Card', Card);",
		);
		expect(await elements(vue('<Row/><Part/><Card/>'), app)).toStrictEqual({ Card: 'dd', Part: 'dt', Row: 'dd' });
	});

	test('reads a component from where it is registered, not from the entry', async () => {
		await write({
			'app/main.ts': "import Item from './Item.vue'; app.component('BaseItem', Item);",
			'app/Item.vue': vue('<dd/>'),
			'pages/Item.vue': vue('<dt/>'),
		});
		const app = readGlobalComponents([at('app/main.ts')], { cwd: dir });
		expect(await elements(vue('<BaseItem/>'), app, 'pages/Entry.vue')).toStrictEqual({ BaseItem: 'dd' });
	});

	test('follows the imports of a module, eight in a row and no more', async () => {
		const chain = (name: string, length: number) =>
			Object.fromEntries(
				Array.from({ length }, (_, i) => [
					`${name}${i}.tsx`,
					i === length - 1
						? 'export default () => <dd/>;'
						: `import Next from './${name}${i + 1}'; export default () => <Next/>;`,
				]),
			);
		await write({ ...chain('near', 9), ...chain('far', 10) });
		const app = await globals(
			"import Near from './near0'; import Far from './far0'; app.component('AppNear', Near).component('AppFar', Far);",
		);
		expect(await elements(vue('<AppNear/><AppFar/>'), app)).toStrictEqual({ AppFar: 'Next', AppNear: 'dd' });
	});

	test('follows a module again that a shorter way leads to', async () => {
		const chain = Object.fromEntries(
			Array.from({ length: 6 }, (_, i) => [
				`far${i}.tsx`,
				`import Next from './${i === 5 ? 'mid0' : `far${i + 1}`}'; export default () => <Next/>;`,
			]),
		);
		await write({
			...chain,
			'near.tsx': "import Mid from './mid0'; export default () => <Mid/>;",
			'mid0.tsx': "import Mid from './mid1'; export default () => <Mid/>;",
			'mid1.tsx': "import Mid from './mid2'; export default () => <Mid/>;",
			'mid2.tsx': 'export default () => <dd/>;',
		});
		const imports = ["import Near from './near';", "import Far from './far0';"];
		for (const order of [imports, imports.toReversed()]) {
			await write({ 'root.tsx': `${order.join(' ')} export default () => <Near a={Far}/>;` });
			const app = await globals("import Root from './root'; app.component('Root', Root);");
			expect(await elements(vue('<Root/>'), app), order.join(' ')).toStrictEqual({ Root: 'dd' });
			clearPretenderCaches();
		}
	});

	test('does not follow what a package has', async () => {
		await write({
			'node_modules/ui/package.json': '{"name":"ui"}',
			'node_modules/ui/Ui.vue': vue('<dd/>'),
			'Card.vue': vue('<Ui/>', "import Ui from 'ui/Ui.vue'"),
		});
		const app = await globals("import Card from './Card.vue'; app.component('Card', Card);");
		expect(await elements(vue('<Card/>'), app)).toStrictEqual({ Card: 'Ui' });
	});

	test('takes the text of the entry that is not saved yet, where a component of the app has the entry', async () => {
		await write({
			'Entry.vue': vue('<p/>'),
			'Frame.vue': vue('<dd/>'),
			'List.vue': vue('<Entry/>'),
		});
		const app = await globals(
			"import Entry from './Entry.vue'; import List from './List.vue'; app.component('Entry', Entry).component('List', List);",
		);
		const unsaved = vue('<Frame><List/></Frame>', "import Frame from './Frame.vue'");
		expect(await elements(unsaved, app)).toMatchObject({ List: 'dd' });
	});

	test('takes no component of a file that is read for the app alone by the name of its file', async () => {
		await write({ 'Card.vue': vue('<Item/>') });
		const app = await globals(
			"import Item from './Item.vue'; import Card from './Card.vue'; app.component('Row', Item).component('Card', Card);",
		);
		// `<Item>` is registered nowhere: only a file of the scan is one by its name
		expect(await elements(vue('<Card/><Row/>'), app)).toStrictEqual({ Card: 'Item', Row: 'li' });
	});

	test('follows a component of the app that has others of it, and what these import', async () => {
		await write({
			'ui/Card.vue': vue('<BaseCard><slot /></BaseCard>'),
			'ui/BaseCard.vue': vue('<Frame><slot /></Frame>', "import Frame from './Frame.vue'"),
			'ui/Frame.vue': vue('<section><slot /></section>'),
		});
		const app = await globals(
			"import Card from './ui/Card.vue'; import Base from './ui/BaseCard.vue'; app.component('Card', Card).component('BaseCard', Base);",
		);
		expect(await elements(vue('<Card/>'), app)).toStrictEqual({ Card: 'section' });
	});

	test('follows components that have each other', async () => {
		await write({ 'A.vue': vue('<BaseB/>'), 'B.vue': vue('<BaseA/>') });
		const app = await globals(
			"import A from './A.vue'; import B from './B.vue'; app.component('BaseA', A).component('BaseB', B);",
		);
		const found = await scanGlobalComponents(at('Entry.vue'), vue('<BaseA/><BaseB/>'), app);
		const ends = found.map(({ selector, as }) => [selector, typeof as === 'string' ? as : as?.element]);
		expect(Object.fromEntries(ends)).toStrictEqual({ BaseA: 'BaseB', BaseB: 'BaseA' });
	});

	test('reads a component of JSX, and one behind a barrel', async () => {
		await write({
			'parts.tsx': 'export const Part = () => <b/>; export default () => <i/>;',
			'index.ts': "export { default as Item } from './Item.vue'; export { Part } from './parts';",
		});
		const app = await globals(
			"import * as UI from './index'; import P from './parts'; app.component('AppItem', UI.Item).component('AppPart', UI.Part).component('AppDefault', P);",
		);
		expect(await elements(vue('<AppItem/><AppPart/><AppDefault/>'), app)).toStrictEqual({
			AppDefault: 'i',
			AppItem: 'li',
			AppPart: 'b',
		});
	});

	test('finds a component by an alias of Vite where it is registered', async () => {
		await write({
			'vite.config.ts': "export default { resolve: { alias: { '@': '/ui' } } };",
			'ui/Row.vue': vue('<tr />'),
		});
		const app = await globals("import Row from '@/Row.vue'; app.component('Row', Row);");
		expect(await elements(vue('<Row/>'), app)).toStrictEqual({ Row: 'tr' });
	});

	test('reports the files of the components', async () => {
		const app = await globals("import Item from './Item.vue'; app.component('Item', Item);");
		const dependencies = new Set<string>();
		await scanGlobalComponents(at('Entry.vue'), vue('<Item/>'), app, { dependencies });
		expect([...dependencies]).toContain(normalizePath(at('Item.vue')));
	});
});

describe('the other functions with the components of the app', () => {
	beforeEach(async () => {
		await write({
			'Item.vue': vue('<li><slot /></li>'),
			'pages/Item.vue': vue('<p><slot /></p>'),
			'Card.vue': vue('<BaseItem/>'),
			'main.ts': "import Item from './Item.vue'; app.component('BaseItem', Item);",
		});
	});

	const app = () => readGlobalComponents([at('main.ts')], { cwd: dir });

	/** All but that of the entry itself. */
	async function auto(source: string, options: Parameters<typeof autoScan>[2]) {
		const pretenders = await autoScan(at('Entry.vue'), source, options);
		return pretenders.filter(({ selector }) => selector !== 'Entry');
	}

	test('autoScan gives them with what the file imports, whatever the depth is', async () => {
		const source = vue('<Card/><BaseItem/>', "import Card from './Card.vue'");
		const deep = await auto(source, { globalComponents: app() });
		expect(deep.map(({ selector, as }) => [selector, as])).toMatchObject([
			['BaseItem', { element: 'li' }],
			['Card', { element: 'li' }],
		]);
		const shallow = await auto(source, { globalComponents: app(), depth: 0 });
		expect(shallow.map(({ selector }) => selector)).toStrictEqual(['BaseItem']);
	});

	test('autoScan does not take the result of other registrations', async () => {
		const source = vue('<BaseItem/>');
		expect(await auto(source, {})).toStrictEqual([]);
		expect(await auto(source, { globalComponents: app() })).toHaveLength(1);
		expect(await auto(source, {})).toStrictEqual([]);
	});

	test('scan resolves them in the templates, and gives no pretender for a file that it was not given', async () => {
		const found = await scan([at('Card.vue')], { globalComponents: app() });
		expect(found.map(({ selector, as }) => [selector, as])).toMatchObject([['Card', { element: 'li' }]]);
	});

	/** What each component is, whatever else is scanned. */
	const ofFrame = async () => {
		await write({
			'ui/Frame.vue': vue('<li/>'),
			'Box.vue': vue('<Frame/>', "import Frame from './ui/Frame.vue'"),
			'main.ts': "import Box from './Box.vue'; app.component('Box', Box);",
			'Uses.vue': vue('<Box/>'),
		});
		return app();
	};

	test('scan follows the imports of a component of the app that it was given', async () => {
		const globalComponents = await ofFrame();
		const one = await scan([at('Box.vue')], { globalComponents });
		expect(one.map(({ selector, as }) => [selector, as])).toMatchObject([['Box', { element: 'li' }]]);
		const both = await scan([at('Box.vue'), at('Uses.vue')], { globalComponents });
		expect(both.map(({ selector, as }) => [selector, as])).toMatchObject([
			['Box', { element: 'li' }],
			['Uses', { element: 'li' }],
		]);
	});

	test('scan resolves one whose name is not to be in the result', async () => {
		const globalComponents = await ofFrame();
		const found = await scan([at('Uses.vue')], { globalComponents, ignoreComponentNames: ['Box'] });
		expect(found.map(({ selector, as }) => [selector, as])).toMatchObject([['Uses', { element: 'li' }]]);
	});

	test('autoScan gives nothing for a name of two components, also when the file imports one of them', async () => {
		await write({
			'main.ts':
				"import A from './Item.vue'; import B from './pages/Item.vue'; app.component('Row', A).component('Row', B);",
		});
		const found = await auto(vue('<Row/><X/>', "import X from './Item.vue'"), { globalComponents: app() });
		expect(found.map(({ selector }) => selector)).toStrictEqual(['Item', 'X']);
	});

	test('autoScan follows those of one that the file imports as well', async () => {
		const source = vue('<Box/><X/>', "import X from './Box.vue'");
		const found = await auto(source, { globalComponents: await ofFrame(), depth: 1 });
		expect(found.map(({ selector, as }) => [selector, as])).toMatchObject([
			['Box', { element: 'li' }],
			['X', { element: 'li' }],
		]);
	});

	test('scan takes no component of the project for a name of two components', async () => {
		await write({
			'main.ts':
				"import A from './Item.vue'; import B from './pages/Item.vue'; app.component('Item', A).component('Item', B);",
			'Uses.vue': vue('<Item/>'),
		});
		const found = await scan([at('Item.vue'), at('Uses.vue')], { globalComponents: app() });
		expect(found.map(({ selector, as }) => [selector, as])).toMatchObject([
			['Item', { element: 'li' }],
			['Uses', { element: 'Item' }],
		]);
	});

	test('autoScan gives a component whose file name makes no name by that of the import', async () => {
		await write({ 'Row.client.vue': vue('<tr/>'), '[id].tsx': 'export default () => <td/>;' });
		const source = vue('<Row/><Cell/>', "import Row from './Row.client.vue'; import Cell from './[id]'");
		const found = await auto(source, {});
		expect(found.map(({ selector, as }) => [selector, as])).toMatchObject([
			['Cell', { element: 'td' }],
			['Row', { element: 'tr' }],
		]);
	});

	test('disambiguatePretenders takes none of the project for a name of two components', async () => {
		await write({
			'main.ts':
				"import A from './Item.vue'; import B from './pages/Item.vue'; app.component('Item', A).component('Item', B);",
		});
		const found = await disambiguatePretenders([{ selector: 'Item', as: 'li', filePath: at('Item.vue') }], {
			filePath: at('Entry.vue'),
			sourceCode: vue('<Item/>'),
			cwd: dir,
			globalComponents: app(),
		});
		expect(found).toStrictEqual([]);
	});

	test('disambiguatePretenders takes the component that the file imports before that of the app', async () => {
		const pretenders = [
			{ selector: 'BaseItem', as: 'li', filePath: at('Item.vue') },
			{ selector: 'BaseItem', as: 'p', filePath: at('pages/Item.vue') },
		];
		const found = await disambiguatePretenders(pretenders, {
			filePath: at('Entry.vue'),
			sourceCode: vue('<BaseItem/>', "import BaseItem from './pages/Item.vue'"),
			cwd: dir,
			globalComponents: app(),
		});
		expect(found).toStrictEqual([pretenders[1]]);
	});

	test('disambiguatePretenders takes that of the app for a name that the file imports in another case', async () => {
		await write({
			'main.ts': "import Item from './Item.vue'; app.component('Item', Item);",
			'utils.ts': 'export const item = 1;',
		});
		const pretenders = [{ selector: 'Item', as: 'li', filePath: at('Item.vue') }];
		const options = { filePath: at('Entry.vue'), cwd: dir, globalComponents: app() };
		const script = "import { item } from './utils'";
		expect(
			await disambiguatePretenders(pretenders, { ...options, sourceCode: vue('<Item :a="item"/>', script) }),
		).toStrictEqual(pretenders);
	});

	test('disambiguatePretenders finds the component from where it is registered', async () => {
		const pretenders = [
			{ selector: 'BaseItem', as: 'li', filePath: at('Item.vue') },
			{ selector: 'BaseItem', as: 'p', filePath: at('pages/Item.vue') },
		];
		const found = await disambiguatePretenders(pretenders, {
			filePath: at('pages/Entry.vue'),
			sourceCode: vue('<BaseItem/>'),
			cwd: dir,
			globalComponents: app(),
		});
		expect(found).toStrictEqual([pretenders[0]]);
	});

	test('disambiguatePretenders takes the component that is registered', async () => {
		const pretenders = [
			{ selector: 'BaseItem', as: 'p', filePath: at('pages/BaseItem.vue') },
			{ selector: 'BaseItem', as: 'li', filePath: at('Item.vue') },
		];
		const source = vue('<BaseItem/>');
		const found = await disambiguatePretenders(pretenders, {
			filePath: at('Entry.vue'),
			sourceCode: source,
			cwd: dir,
			globalComponents: app(),
		});
		expect(found).toStrictEqual([pretenders[1]]);
	});

	test('disambiguatePretenders takes none of the project for a name of a package', async () => {
		await write({
			'node_modules/ui/package.json': '{"name":"ui","main":"index.js"}',
			'node_modules/ui/index.js': 'export const Button = {};',
			'main.ts': "import { Button } from 'ui'; app.component('BaseItem', Button);",
		});
		const found = await disambiguatePretenders(
			[{ selector: 'BaseItem', as: 'p', filePath: at('pages/BaseItem.vue') }],
			{ filePath: at('Entry.vue'), sourceCode: vue('<BaseItem/>'), cwd: dir, globalComponents: app() },
		);
		expect(found).toStrictEqual([]);
	});
});
