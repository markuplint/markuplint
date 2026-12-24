import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { templateScanner } from './index.js';

const fixtureDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', 'template');

async function scan(name: string) {
	const [pretender] = await templateScanner([path.resolve(fixtureDir, name)]);
	return pretender?.as;
}

const img = {
	element: 'img',
	attrs: [
		{ name: 'src', value: 'a.gif' },
		{ name: 'alt', value: 'x' },
	],
};

// Vue falls the attributes through to the root of a template that has one root, and removes a line break between two tags
const frameworks = [
	['vue', { inheritAttrs: true }, []],
	['svelte', {}, [{ text: ' ' }]],
	['astro', {}, [{ text: ' ' }]],
] as const;

describe.each(frameworks)('templateScanner slot content: %s', (ext, fallthrough, lineBreak) => {
	test(`[${ext}] an inner element that directly wraps the slot is the slot wrapper`, async () => {
		expect(await scan(`NestedSlot.${ext}`)).toStrictEqual({
			element: 'div',
			attrs: [{ name: 'class', value: 'card' }],
			slots: [{ element: 'p' }],
			contents: [
				{ element: 'h2', contents: [{ text: 'Title' }] },
				...lineBreak,
				{ element: 'p', contents: [{ slot: true }] },
			],
			...fallthrough,
		});
	});

	test(`[${ext}] a component with static children only keeps them in contents`, async () => {
		expect(await scan(`StaticPicture.${ext}`)).toStrictEqual({
			element: 'picture',
			slots: null,
			contents: [img],
			...fallthrough,
		});
	});

	test(`[${ext}] a slot wrapper inside foreignObject states the HTML namespace`, async () => {
		expect(await scan(`ForeignObjectSlot.${ext}`)).toStrictEqual({
			element: 'svg',
			slots: [{ element: 'div', namespace: 'html' }],
			contents: [{ element: 'foreignObject', contents: [{ element: 'div', contents: [{ slot: true }] }] }],
			...fallthrough,
		});
	});

	test(`[${ext}] a slot wrapper inside foreignObject below a g root states the HTML namespace`, async () => {
		expect(await scan(`GroupForeignObjectSlot.${ext}`)).toStrictEqual({
			element: 'g',
			slots: [{ element: 'div', namespace: 'html' }],
			contents: [{ element: 'foreignObject', contents: [{ element: 'div', contents: [{ slot: true }] }] }],
			...fallthrough,
		});
	});

	test(`[${ext}] a slot wrapper in an svg root states the SVG namespace`, async () => {
		expect(await scan(`GroupSlot.${ext}`)).toStrictEqual({
			element: 'svg',
			slots: [{ element: 'g', namespace: 'svg' }],
			contents: [{ element: 'g', contents: [{ slot: true }] }],
			...fallthrough,
		});
	});

	test(`[${ext}] a slot wrapper that enters SVG states the SVG namespace`, async () => {
		expect(await scan(`InnerSvgSlot.${ext}`)).toStrictEqual({
			element: 'div',
			slots: [{ element: 'svg', namespace: 'svg' }],
			contents: [{ element: 'svg', contents: [{ slot: true }] }],
			...fallthrough,
		});
	});

	test(`[${ext}] the slot position among the static children is kept`, async () => {
		expect(await scan(`PictureSlot.${ext}`)).toStrictEqual({
			element: 'picture',
			slots: true,
			contents: [{ slot: true }, ...lineBreak, img],
			...fallthrough,
		});
	});
});

describe('templateScanner slot content: unknown content', () => {
	test('[vue] an expression next to the slot is an unknown content', async () => {
		expect(await scan('DetailsDynamic.vue')).toStrictEqual({
			element: 'details',
			slots: true,
			contents: [{ dynamic: true }, { text: ' ' }, { slot: true }],
			inheritAttrs: true,
		});
	});

	test('[svelte] a block next to the slot is an unknown content', async () => {
		expect(await scan('DetailsDynamic.svelte')).toStrictEqual({
			element: 'details',
			slots: true,
			contents: [{ dynamic: true }, { text: ' ' }, { slot: true }],
		});
	});

	test('[vue] a named slot is an unknown content of its wrapper', async () => {
		expect(await scan('TwoSlotWrappers.vue')).toStrictEqual({
			element: 'div',
			slots: null,
			contents: [
				{ element: 'p', contents: [{ dynamic: true }] },
				{ element: 'ul', contents: [{ dynamic: true }] },
			],
			inheritAttrs: true,
		});
	});
});

describe.each(frameworks)('templateScanner text content: %s', (ext, fallthrough) => {
	test(`[${ext}] text beside an element is a content`, async () => {
		expect(await scan(`RubyText.${ext}`)).toStrictEqual({
			element: 'ruby',
			slots: null,
			contents: [{ text: '漢' }, { element: 'rt', contents: [{ text: 'kan' }] }],
			...fallthrough,
		});
	});
});

describe('templateScanner structural directives', () => {
	test('[vue] an element that v-if and v-else both have is a content, with what they have in common', async () => {
		expect(await scan('ConditionalSummary.vue')).toStrictEqual({
			element: 'details',
			slots: true,
			contents: [{ element: 'summary', contents: [{ dynamic: true }] }, { slot: true }],
			inheritAttrs: true,
		});
	});

	test('[vue] an element with v-for is an unknown content', async () => {
		expect(await scan('RepeatedItem.vue')).toStrictEqual({
			element: 'ul',
			slots: true,
			contents: [{ dynamic: true }, { slot: true }],
			inheritAttrs: true,
		});
	});
});
