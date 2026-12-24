import path from 'node:path';

import { describe, expect, test, vi } from 'vitest';

import { templateScanner } from './index.js';

// A parser of a release that does not report `roots`
vi.mock(import('../scanner-loader.js'), async importOriginal => {
	const original = await importOriginal();
	return {
		...original,
		async getScanner(ext) {
			const scanner = await original.getScanner(ext);
			return (
				scanner && {
					...scanner,
					scanComponent(sourceCode) {
						const scan = scanner.scanComponent(sourceCode);
						return (
							scan &&
							(Object.fromEntries(Object.entries(scan).filter(([key]) => key !== 'roots')) as typeof scan)
						);
					},
				}
			);
		},
	};
});

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', 'template');

async function scan(name: string) {
	const [pretender] = await templateScanner([path.resolve(fixtureDir, name)]);
	return pretender?.as;
}

describe('a component is described by its first root and what is around its slots', () => {
	test.each([
		['NestedSlot.vue', { inheritAttrs: true }],
		['NestedSlot.svelte', {}],
		['NestedSlot.astro', {}],
	])('%s: the element that wraps the slot is told, but not where it is', async (name, inherited) => {
		expect(await scan(name)).toStrictEqual({
			element: 'div',
			attrs: [{ name: 'class', value: 'card' }],
			slots: [{ element: 'p' }],
			...inherited,
		});
	});

	test('the first of several roots, which inherits no attributes', async () => {
		expect(await scan('SiblingRoots.vue')).toStrictEqual({
			element: 'button',
			attrs: [{ name: 'type', value: 'button' }],
			slots: true,
		});
	});

	test('a component of Vue that declares props is not taken to inherit, as they would be validated as attributes', async () => {
		expect(await scan('PropsLabel.vue')).not.toHaveProperty('inheritAttrs');
	});

	test.each(['PropsRest.svelte', 'PropsRest.astro'])(
		'%s: the rest of the props is spread on the root',
		async name => {
			expect(await scan(name)).toMatchObject({ element: 'button', slots: true, inheritAttrs: true });
		},
	);

	test('the direct contents of the root are told, with what the scanner does not know as unknown', async () => {
		expect(await scan('ConditionalSummary.vue')).toMatchObject({
			element: 'details',
			slots: true,
			contents: [{ dynamic: true }, { dynamic: true }, { slot: true }],
		});
	});
});
