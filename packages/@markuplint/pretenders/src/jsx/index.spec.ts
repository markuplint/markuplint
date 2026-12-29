import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { jsxScanner } from './index.js';

// Scanners always emit `/`-delimited filePath now (for stable, cross-platform
// JSON output), so this is a no-op — kept so call sites don't need touching.
const _ = (filePath: string) => filePath;
const testDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures');

describe('jsxScanner', () => {
	test('001.tsx', async () => {
		expect(await jsxScanner([path.resolve(testDir, '001.tsx')])).toStrictEqual([
			{
				selector: 'NodeA',
				as: {
					element: 'div',
					attrs: [
						{
							name: 'class',
							value: 'AReturned',
						},
						{
							name: 'aria-xxx',
							value: { expression: 'xxx' },
						},
						{
							name: 'aria-yyy',
						},
					],
					slots: null,
					contents: [{ text: 'foo' }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:1:6'),
				localName: 'NodeA',
			},
			{
				selector: 'NodeB',
				as: {
					element: 'BReturns',
					dynamicAttrs: true,
					slots: null,
					contents: [{ dynamic: true }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:11:6'),
				localName: 'NodeB',
			},
			{
				selector: 'NodeC',
				as: {
					element: 'CReturns',
					slots: null,
					contents: [{ element: 'span', contents: [{ text: 'text' }] }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:15:6'),
				localName: 'NodeC',
			},
			{
				selector: 'NodeD',
				as: { element: 'DReturns', slots: null },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:25:6'),
				localName: 'NodeD',
			},
			{
				selector: 'NodeE',
				as: { element: 'EReturns', slots: null },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:27:6'),
				localName: 'NodeE',
			},
			{
				selector: 'NodeF',
				as: { element: 'FReturns', slots: null },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:33:9'),
				localName: 'NodeF',
			},
			{
				selector: 'NodeG',
				as: { element: 'GReturns', slots: null },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:38:16'),
				localName: 'NodeG',
			},
			{
				selector: 'NodeH',
				as: { element: 'HReturns', slots: null },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:42:24'),
				localName: 'NodeH',
			},
			{
				selector: 'NodeI',
				as: {
					element: '#fragment',
					slots: null,
					contents: [{ dynamic: true }, { text: ';' }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/001.tsx:46:9'),
				localName: 'NodeI',
			},
		]);
	});

	test('002', async () => {
		expect(
			await jsxScanner([path.resolve(testDir, '002.tsx')], {
				ignoreComponentNames: ['FooBar'],
			}),
		).toStrictEqual([]);
	});

	test('003', async () => {
		expect(await jsxScanner([path.resolve(testDir, '003.tsx')])).toStrictEqual([
			{
				selector: 'Button',
				as: {
					element: 'button',
					slots: true,
					inheritAttrs: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/003.tsx:2:6'),
				localName: 'Button',
			},
			{
				selector: 'MyComponent2',
				_via: ['Button'],
				as: {
					element: 'button',
					slots: true,
					inheritAttrs: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/003.tsx:12:6'),
				localName: 'MyComponent2',
			},
		]);

		expect(
			await jsxScanner([path.resolve(testDir, '003.tsx')], {
				taggedStylingComponent: [/^ORIGINAL_IDENTIFIER\.(?<tagName>[a-z][\da-z]*)$/],
			}),
		).toStrictEqual([
			{
				selector: 'MyComponent',
				as: {
					element: 'div',
					slots: true,
					inheritAttrs: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/003.tsx:7:6'),
				localName: 'MyComponent',
			},
		]);
	});

	test('004', async () => {
		expect(
			await jsxScanner([path.resolve(testDir, '004.tsx')], {
				extendingWrapper: [
					'secondary',
					{
						identifier: '/namespace\\.[a-z]+/i',
						numberOfArgument: 2,
					},
				],
			}),
		).toStrictEqual([
			{
				selector: 'AnyPrimaryButton',
				as: {
					element: 'Button',
					slots: true,
					inheritAttrs: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/004.tsx:2:6'),
				localName: 'AnyPrimaryButton',
			},
			{
				selector: 'SecondaryButton',
				as: {
					element: 'Button',
					slots: true,
					inheritAttrs: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/004.tsx:1:6'),
				localName: 'SecondaryButton',
			},
		]);
	});

	test('a RegExp with the g flag in extendingWrapper reads every caller from its start', async () => {
		const pretenders = await jsxScanner([path.resolve(testDir, 'regexp-with-g-flag.tsx')], {
			extendingWrapper: [/^secondary$/g],
		});
		expect(pretenders.map(pretender => pretender.selector)).toStrictEqual(['FirstButton', 'SecondButton']);
	});

	test('a RegExp with the g flag in taggedStylingComponent reads every tag from its start', async () => {
		const pretenders = await jsxScanner([path.resolve(testDir, 'regexp-with-g-flag-tagged.tsx')], {
			taggedStylingComponent: [/^ORIGINAL_IDENTIFIER\.(?<tagName>[a-z][\da-z]*)$/g],
		});
		expect(pretenders.map(pretender => pretender.selector)).toStrictEqual(['FirstBox', 'SecondBox']);
	});

	test('a RegExp that the caller gave keeps its lastIndex', async () => {
		const pattern = /^secondary$/g;
		await jsxScanner([path.resolve(testDir, 'regexp-with-g-flag.tsx')], { extendingWrapper: [pattern] });
		expect(pattern.lastIndex).toBe(0);
	});

	test('005 — children slot detection', async () => {
		expect(await jsxScanner([path.resolve(testDir, '005.tsx')])).toStrictEqual([
			{
				selector: 'AttrOnlyChildren',
				as: {
					element: 'div',
					attrs: [{ name: 'data-ref', value: { expression: 'children' } }],
					slots: null,
					contents: [{ text: 'static text' }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:32:6'),
				localName: 'AttrOnlyChildren',
			},
			{
				selector: 'NestedChildren',
				as: {
					element: 'div',
					slots: [{ element: 'main' }],
					contents: [
						{ element: 'header', contents: [{ text: 'Title' }] },
						{ element: 'main', contents: [{ slot: true }] },
					],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:22:6'),
				localName: 'NestedChildren',
			},
			{
				selector: 'StaticContent',
				as: { element: 'p', slots: null, contents: [{ text: 'Hello World' }] },
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:17:6'),
				localName: 'StaticContent',
			},
			{
				selector: 'TernaryChildren',
				as: {
					element: 'div',
					slots: true,
					contents: [{ dynamic: true }, { slot: true }],
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:37:6'),
				localName: 'TernaryChildren',
			},
			{
				selector: 'VoidComponent',
				as: {
					element: 'img',
					// `props.src` is a prop of the component passed as it is.
					// attrs: [{ name: 'src', value: { dynamic: true } }], // without the prop resolved
					attrs: [{ name: 'src', value: { fromAttr: 'src', omitIfMissing: true } }],
					slots: null,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:12:6'),
				localName: 'VoidComponent',
			},
			{
				selector: 'WithChildren',
				as: {
					element: 'div',
					attrs: [{ name: 'className', value: 'wrapper' }],
					slots: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:2:6'),
				localName: 'WithChildren',
			},
			{
				selector: 'WithPropsChildren',
				as: {
					element: 'section',
					slots: true,
				},
				filePath: _('packages/@markuplint/pretenders/test/fixtures/005.tsx:7:6'),
				localName: 'WithPropsChildren',
			},
		]);
	});

	describe('name collision across files (issue #3951)', () => {
		const collisionDir = path.resolve(testDir, 'collision');

		test('components with the same name in different files resolve independently', async () => {
			const result = await jsxScanner(
				[path.resolve(collisionDir, 'a.tsx'), path.resolve(collisionDir, 'b.tsx')],
				{ cwd: collisionDir },
			);

			const a = result.find(p => p.selector === 'A');
			// B's own render root is <ul>, not <Item> (Item is nested inside it) — B itself
			// doesn't chain to Item. What matters here is that the two `Item` pretenders
			// below stay independent instead of one silently overwriting the other.
			const b = result.find(p => p.selector === 'B');
			const items = result.filter(p => p.selector === 'Item');
			const itemFromA = items.find(p => p.filePath?.startsWith('a.tsx:'));
			const itemFromB = items.find(p => p.filePath?.startsWith('b.tsx:'));

			expect(items).toHaveLength(2);
			expect(itemFromA).toMatchObject({
				selector: 'Item',
				as: { element: 'button', slots: true, inheritAttrs: true },
			});
			expect(itemFromB).toMatchObject({
				selector: 'Item',
				as: { element: 'li', slots: true, inheritAttrs: true },
			});
			// `A` renders `<Item>` without spreading its own props, so the
			// attributes written at the usage site of `A` do not reach the `button`. `inheritAttrs` of
			// `Item` is not carried over to `A`.
			expect(a).toMatchObject({
				selector: 'A',
				as: { element: 'button', slots: null },
				_via: ['Item'],
			});
			expect(a?.as).not.toHaveProperty('inheritAttrs');
			expect(a?.filePath).toMatch(/^a\.tsx:/);
			expect(b).toMatchObject({
				selector: 'B',
				as: { element: 'ul', slots: null, contents: [{ dynamic: true }] },
			});
		});

		test('a named import resolves to the actual declaration file, not the first-registered same-named one', async () => {
			// b.tsx is listed first (and a.tsx is only pulled in transitively via c.tsx's
			// import) so that, absent import-based resolution, the plain name index would
			// register b.tsx's `Item` (li) first and resolve c.tsx's reference to it.
			const result = await jsxScanner(
				[path.resolve(collisionDir, 'b.tsx'), path.resolve(collisionDir, 'c.tsx')],
				{
					cwd: collisionDir,
				},
			);
			const c = result.find(p => p.selector === 'C');
			// See the `A` case above.
			expect(c).toMatchObject({
				selector: 'C',
				as: { element: 'button', slots: null },
				_via: ['Item'],
			});
			expect(c?.as).not.toHaveProperty('inheritAttrs');
			expect(c?.filePath).toMatch(/^c\.tsx:/);
		});

		test('a default import resolves via the target file export table, not the first-registered same-named one', async () => {
			// f.tsx is listed first (and d.tsx is only pulled in transitively via e.tsx's
			// import) so that, absent import-based resolution, the plain name index would
			// register f.tsx's `Item` (div) first and resolve e.tsx's reference to it.
			const result = await jsxScanner(
				[path.resolve(collisionDir, 'f.tsx'), path.resolve(collisionDir, 'e.tsx')],
				{
					cwd: collisionDir,
				},
			);
			const e = result.find(p => p.selector === 'E');
			// See the `A` case above.
			expect(e).toMatchObject({
				selector: 'E',
				as: { element: 'span', slots: null },
				_via: ['Item'],
			});
			expect(e?.as).not.toHaveProperty('inheritAttrs');
		});
	});

	describe('sources (in-memory content override)', () => {
		test('an in-memory override is scanned instead of the file on disk', async () => {
			const filePath = path.resolve(testDir, '001.tsx');
			const sources = new Map([[normalizePath(filePath), 'export const InMemoryOnly = () => <span />;']]);

			const result = await jsxScanner([filePath], { sources });

			expect(result).toStrictEqual([
				expect.objectContaining({ selector: 'InMemoryOnly', as: { element: 'span', slots: null } }),
			]);
		});

		test('files without an override fall back to reading from disk', async () => {
			const overriddenPath = path.resolve(testDir, '002.tsx');
			const diskPath = path.resolve(testDir, '001.tsx');
			const sources = new Map([[normalizePath(overriddenPath), 'export const Overridden = () => <span />;']]);

			const result = await jsxScanner([overriddenPath, diskPath], { sources });

			expect(result.find(p => p.selector === 'Overridden')).toMatchObject({
				as: { element: 'span', slots: null },
			});
			expect(result.find(p => p.selector === 'NodeA')).toBeDefined();
		});
	});

	describe('a component whose name the file declares', () => {
		const elementOf = async (source: string) => {
			const files = Object.entries({
				'a.tsx': source,
				'b.tsx': 'export const Item = () => <button />;',
			}).map(([name, code]) => [normalizePath(path.resolve(testDir, name)), code] as const);
			const pretenders = await jsxScanner(
				files.map(([file]) => file),
				{ sources: new Map(files) },
			);
			const as = pretenders.find(({ selector }) => selector === 'A')?.as;
			return typeof as === 'string' ? as : as?.element;
		};
		const a = 'export const A = () => <Item />;';

		test.each([
			['its branches differ', `const Item = ({ on }) => (on ? <p /> : <li />); ${a}`],
			['it opts out', `/** @pretends null */ const Item = () => <p />; ${a}`],
			['a function that is not known gives it', `const Item = make(); ${a}`],
			['it renders no element', `const Item = () => 'a'; ${a}`],
			[
				'a component of the file renders it',
				'const Item = make(); const B = () => <Item />; const A = () => <B />;',
			],
			['it is in the function', 'const A = ({ items, kind }) => { const Item = items[kind]; return <Item />; };'],
			[
				'it is in the function, and hides the one of the file',
				'const Item = () => <p />; const A = ({ items, kind }) => { const Item = items[kind]; return <Item />; };',
			],
			[
				'it is a function in the function, and hides the one of the file',
				'const Item = () => <p />; const A = () => { function Item() { return <li />; } return <Item />; };',
			],
			[
				'it is in the function, and hides the one that is imported',
				"import { Item } from './b'; const A = ({ items, kind }) => { const Item = items[kind]; return <Item />; };",
			],
		])('is not the one of another file when %s', async (_, source) => {
			expect(await elementOf(source)).toBe('Item');
		});

		test.each([
			['the one of the file', `const Item = () => <p />; ${a}`, 'p'],
			['the one that is imported', `import { Item } from './b'; ${a}`, 'button'],
			['the one that is required', `const { Item } = require('./b'); ${a}`, 'button'],
			['the one that is loaded', `const Item = lazy(() => import('./b').then(m => m.Item)); ${a}`, 'button'],
			['the one of another file when the file does not declare it', a, 'button'],
		])('is %s', async (_, source, element) => {
			expect(await elementOf(source)).toBe(element);
		});
	});

	test.each([
		['a call wraps it', "import { Item as Raw } from './b'; const Item = memo(Raw);"],
		['it is that of a module', "import * as UI from './b'; const Item = UI.Item;"],
		['it is taken out of a module', "import * as UI from './b'; const { Item } = UI;"],
		['it is required', "const { Item } = require('./b');"],
	])('a component that is imported is the one of its file when %s', async (_, code) => {
		const dir = await mkdtemp(path.join(tmpdir(), 'markuplint-jsx-'));
		try {
			const [a, b] = [path.join(dir, 'a.tsx'), path.join(dir, 'b.tsx')];
			await writeFile(a, `${code} export const A = () => <Item />;`);
			await writeFile(b, 'export const Item = () => <button />;');
			const pretenders = await jsxScanner([a, b]);
			expect(pretenders.find(({ selector }) => selector === 'A')?.as).toMatchObject({ element: 'button' });
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	test('a component in a function is not the one that another file imports by the name', async () => {
		const files = Object.entries({
			'a.tsx': "import { Item } from './b'; export const A = () => <Item />;",
			'b.tsx':
				'export function Page() { const Item = () => <img />; return <Item />; } export const Item = () => <button />;',
		}).map(([name, code]) => [normalizePath(path.resolve(testDir, name)), code] as const);
		const pretenders = await jsxScanner(
			files.map(([file]) => file),
			{ sources: new Map(files) },
		);
		const elements = pretenders.map(({ selector, as }) => [selector, typeof as === 'string' ? as : as?.element]);
		expect(Object.fromEntries(elements)).toStrictEqual({ A: 'button', Item: 'button', Page: 'Item' });
	});

	describe('what the branches of a component do not share', () => {
		const scanA = async (source: string, name = '001.tsx') => {
			const filePath = path.resolve(testDir, name);
			const pretenders = await jsxScanner([filePath], { sources: new Map([[normalizePath(filePath), source]]) });
			return pretenders.find(({ selector }) => selector === 'A')?.as;
		};

		test('components with the same name that are not the same one: there is no pretender', async () => {
			const source =
				'const A = ({ on }) => { if (on) { function T() { return <p />; } return <T />; } function T() { return <i />; } return <T />; };';
			expect(await scanA(source)).toBeUndefined();
		});

		test('a spread of the props: the attributes that it gives are not told', async () => {
			expect(await scanA('const A = ({ on, ...p }) => (on ? <button {...p} /> : <button />);')).toStrictEqual({
				element: 'button',
				slots: true,
				dynamicAttrs: true,
			});
		});

		test('a component that is repeated and renders nothing has no contents', async () => {
			const source = 'const A = ({ items }) => <div>{items.map(i => <X.Provider value={i} />)}</div>;';
			expect(await scanA(source)).not.toHaveProperty('contents');
		});

		test('a type assertion with `<` and `>` is read in a file of TypeScript without JSX', async () => {
			expect(await scanA('const a = <T>b; export const A = styled.button`x`;', '001.ts')).toMatchObject({
				element: 'button',
			});
		});
	});

	describe('a component that opts out', () => {
		test.each([
			['a constant', '/** @pretends null */\nconst A = () => <a />;'],
			['a constant that is exported', '/** @pretends null */\nexport const A = () => <a />;'],
			['the first of several constants', '/** @pretends null */\nconst A = () => <a />, B = () => <b />;', ['B']],
			['a constant beside another one', 'const B = () => <b />, /** @pretends null */ A = () => <a />;', ['B']],
			['a function', '/** @pretends null */\nexport function A() { return <a />; }'],
			['a default export', '/** @pretends null */\nexport default () => <a />;'],
			['an element instead of `null`', '/** @pretends {a} */\nconst A = () => <a />;', ['A']],
			['nothing, before another statement', '/** @pretends null */\nf();\nconst A = () => <a />;', ['A']],
		])('is none: %s', async (_, source, selectors: readonly string[] = []) => {
			const filePath = path.resolve(testDir, '001.tsx');
			const pretenders = await jsxScanner([filePath], { sources: new Map([[normalizePath(filePath), source]]) });
			expect(pretenders.map(({ selector }) => selector)).toStrictEqual(selectors);
		});
	});

	describe('a component that renders no children', () => {
		test('an element without attributes keeps `slots: null` instead of collapsing to its name', async () => {
			const filePath = path.resolve(testDir, '001.tsx');
			const sources = new Map([[normalizePath(filePath), 'export const Bare = () => <span></span>;']]);

			const result = await jsxScanner([filePath], { sources });

			expect(result).toStrictEqual([
				expect.objectContaining({ selector: 'Bare', as: { element: 'span', slots: null } }),
			]);
		});

		test('a component rendering another component without children does not take the children of that component', async () => {
			const filePath = path.resolve(testDir, '001.tsx');
			const sources = new Map([
				[
					normalizePath(filePath),
					[
						'export const Labelled = ({ children }) => <span>{children}</span>;',
						'export const Outer = () => <Labelled />;',
					].join('\n'),
				],
			]);

			const result = await jsxScanner([filePath], { sources });

			expect(result.find(p => p.selector === 'Outer')).toMatchObject({ as: { element: 'span', slots: null } });
		});
	});
});
