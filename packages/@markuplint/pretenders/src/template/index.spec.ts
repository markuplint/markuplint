import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { templateScanner } from './index.js';

// Scanners always emit `/`-delimited filePath now (for stable, cross-platform
// JSON output), so this is a no-op — kept so call sites don't need touching.
const _ = (filePath: string) => filePath;
const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', 'template');
const resolve = (name: string) => path.resolve(fixtureDir, name);

describe('templateScanner', () => {
	describe('Vue', () => {
		test('scans SimpleButton.vue — root <button> with static attrs', async () => {
			const result = await templateScanner([resolve('SimpleButton.vue')]);
			expect(result).toStrictEqual([
				{
					selector: 'SimpleButton',
					as: {
						element: 'button',
						attrs: [
							{ name: 'type', value: 'button' },
							{ name: 'class', value: 'btn' },
						],
						slots: null,
						contents: [{ text: 'Click me' }],
						inheritAttrs: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/SimpleButton.vue:2:2'),
				},
			]);
		});

		test('scans WrappedComponent.vue — root is authored <BaseButton>', async () => {
			const result = await templateScanner([resolve('WrappedComponent.vue')]);
			expect(result).toStrictEqual([
				{
					selector: 'WrappedComponent',
					as: {
						element: 'BaseButton',
						attrs: [{ name: 'variant', value: 'primary' }],
						slots: null,
						contents: [{ text: 'Submit' }],
						inheritAttrs: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/WrappedComponent.vue:2:2'),
				},
			]);
		});

		test('scans FragmentOnly.vue — returns empty (no root element)', async () => {
			const result = await templateScanner([resolve('FragmentOnly.vue')]);
			expect(result).toStrictEqual([]);
		});

		test('scans WithSlot.vue — root <div> with slots detected', async () => {
			const result = await templateScanner([resolve('WithSlot.vue')]);
			expect(result).toStrictEqual([
				{
					selector: 'WithSlot',
					as: {
						element: 'div',
						attrs: [{ name: 'class', value: 'wrapper' }],
						slots: true,
						inheritAttrs: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/WithSlot.vue:2:2'),
				},
			]);
		});

		test('scans Bare.vue — no attributes and no slot keep `slots: null`', async () => {
			const result = await templateScanner([resolve('Bare.vue')]);
			expect(result).toStrictEqual([
				{
					selector: 'Bare',
					as: { element: 'span', slots: null, inheritAttrs: true },
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/Bare.vue:2:2'),
				},
			]);
		});
	});

	describe('Svelte', () => {
		test('scans SimpleButton.svelte — root <button> with static attrs', async () => {
			const result = await templateScanner([resolve('SimpleButton.svelte')]);
			expect(result).toStrictEqual([
				{
					selector: 'SimpleButton',
					as: {
						element: 'button',
						attrs: [
							{ name: 'type', value: 'button' },
							{ name: 'class', value: 'btn' },
						],
						slots: null,
						contents: [{ text: 'Click me' }],
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/SimpleButton.svelte:1:1'),
				},
			]);
		});

		test('scans WithSlot.svelte — Svelte 4 <slot> detected', async () => {
			const result = await templateScanner([resolve('WithSlot.svelte')]);
			expect(result).toStrictEqual([
				{
					selector: 'WithSlot',
					as: {
						element: 'div',
						attrs: [{ name: 'class', value: 'wrapper' }],
						slots: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/WithSlot.svelte:1:1'),
				},
			]);
		});

		test('scans WithSnippet.svelte — Svelte 5 {@render children()} detected', async () => {
			const result = await templateScanner([resolve('WithSnippet.svelte')]);
			expect(result).toStrictEqual([
				{
					selector: 'WithSnippet',
					as: {
						element: 'div',
						attrs: [{ name: 'class', value: 'wrapper' }],
						slots: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/WithSnippet.svelte:1:1'),
				},
			]);
		});

		test('scans Bare.svelte — no attributes and no slot keep `slots: null`', async () => {
			const result = await templateScanner([resolve('Bare.svelte')]);
			expect(result).toStrictEqual([
				{
					selector: 'Bare',
					as: { element: 'span', slots: null },
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/Bare.svelte:1:1'),
				},
			]);
		});
	});

	describe('Astro', () => {
		test('scans SimpleButton.astro — root <button> skipping frontmatter', async () => {
			const result = await templateScanner([resolve('SimpleButton.astro')]);
			expect(result).toStrictEqual([
				{
					selector: 'SimpleButton',
					as: {
						element: 'button',
						attrs: [
							{ name: 'type', value: 'button' },
							{ name: 'class', value: 'btn' },
						],
						slots: null,
						contents: [{ text: 'Click me' }],
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/SimpleButton.astro:3:1'),
				},
			]);
		});

		test('scans WithSlot.astro — <slot /> detected', async () => {
			const result = await templateScanner([resolve('WithSlot.astro')]);
			expect(result).toStrictEqual([
				{
					selector: 'WithSlot',
					as: {
						element: 'div',
						attrs: [{ name: 'class', value: 'wrapper' }],
						slots: true,
					},
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/WithSlot.astro:3:1'),
				},
			]);
		});

		test('scans Bare.astro — no attributes and no slot keep `slots: null`', async () => {
			const result = await templateScanner([resolve('Bare.astro')]);
			expect(result).toStrictEqual([
				{
					selector: 'Bare',
					as: { element: 'span', slots: null },
					filePath: _('packages/@markuplint/pretenders/test/fixtures/template/Bare.astro:3:1'),
				},
			]);
		});
	});

	describe('Options', () => {
		test('ignoreComponentNames filters out specified components', async () => {
			const result = await templateScanner([resolve('SimpleButton.vue')], {
				ignoreComponentNames: ['SimpleButton'],
			});
			expect(result).toStrictEqual([]);
		});

		test('multiple files scanned together and sorted by selector', async () => {
			const result = await templateScanner([resolve('SimpleButton.vue'), resolve('WithSlot.vue')]);
			expect(result).toHaveLength(2);
			expect(result[0]!.selector).toBe('SimpleButton');
			expect(result[1]!.selector).toBe('WithSlot');
		});
	});

	describe('Name collision', () => {
		test('same-name components from different directories are both registered', async () => {
			const result = await templateScanner([resolve('subA/Button.vue'), resolve('subB/Button.vue')]);
			expect(result).toHaveLength(2);
			expect(result).toStrictEqual([
				expect.objectContaining({
					selector: 'Button',
					as: expect.objectContaining({ element: 'button' }),
				}),
				expect.objectContaining({
					selector: 'Button',
					as: expect.objectContaining({ element: 'div' }),
				}),
			]);
		});
	});

	describe('Name collision resolved via import (issue #3951)', () => {
		test('a wrapper component resolves its imported child to the file it actually imports, not a same-named sibling', async () => {
			// subB/Button.vue is scanned first (and subA/Button.vue only appears after
			// the wrapper) so that, absent import-based resolution, the plain name index
			// would register subB's `Button` (div) first and resolve the wrapper's
			// reference to it instead of the file it actually imports.
			const result = await templateScanner([
				resolve('subB/Button.vue'),
				resolve('collision/wrapper-uses-a.vue'),
				resolve('subA/Button.vue'),
			]);

			const wrapper = result.find(p => p.selector === 'WrapperUsesA');
			expect(wrapper).toMatchObject({
				as: expect.objectContaining({ element: 'button' }),
			});
		});

		test('a wrapper importing through a barrel resolves to the re-exported SFC, not a same-named sibling', async () => {
			// Same decoy ordering as above, but the wrapper reaches subA/Button.vue
			// indirectly: `barrel/index.ts` re-exports it. Re-export chains have to
			// recognize a template-component target the same way a direct import
			// does — otherwise the SFC gets parsed as TypeScript in search of an
			// export table it can never have, and resolution falls back to the flat
			// name index, picking subB's `Button` (div).
			const result = await templateScanner([
				resolve('subB/Button.vue'),
				resolve('barrel/wrapper-uses-barrel.vue'),
				resolve('subA/Button.vue'),
			]);

			const wrapper = result.find(p => p.selector === 'WrapperUsesBarrel');
			expect(wrapper).toMatchObject({
				as: expect.objectContaining({ element: 'button' }),
			});
		});
	});

	describe('Edge cases', () => {
		test('rejects relative file paths', () => {
			expect(() => templateScanner(['relative/path.vue'])).toThrow(ReferenceError);
		});

		test('unsupported file extension returns empty result', async () => {
			const result = await templateScanner([resolve('SimpleButton.vue').replace('.vue', '.html')]);
			expect(result).toStrictEqual([]);
		});
	});

	describe('sources (in-memory content override)', () => {
		test('an in-memory override is scanned instead of the file on disk', async () => {
			const filePath = resolve('SimpleButton.vue');
			const sources = new Map([[normalizePath(filePath), '<template><span class="override" /></template>']]);

			const result = await templateScanner([filePath], { sources });

			expect(result).toStrictEqual([
				expect.objectContaining({
					selector: 'SimpleButton',
					as: expect.objectContaining({ element: 'span' }),
				}),
			]);
		});

		test('files without an override fall back to reading from disk', async () => {
			const overriddenPath = resolve('WithSlot.vue');
			const diskPath = resolve('SimpleButton.vue');
			const sources = new Map([
				[normalizePath(overriddenPath), '<template><span class="override" /></template>'],
			]);

			const result = await templateScanner([overriddenPath, diskPath], { sources });

			expect(result.find(p => p.selector === 'WithSlot')).toMatchObject({
				as: expect.objectContaining({ element: 'span' }),
			});
			expect(result.find(p => p.selector === 'SimpleButton')).toMatchObject({
				as: expect.objectContaining({ element: 'button' }),
			});
		});
	});

	test('a file whose name makes no component name (a route file) gives no pretender', async () => {
		const files = [resolve('[id].vue'), resolve('+page.svelte'), resolve('[...slug].astro')];
		const sources = new Map(files.map(file => [normalizePath(file), '<template><article /></template>']));

		expect(await templateScanner(files, { sources })).toStrictEqual([]);
	});
});
