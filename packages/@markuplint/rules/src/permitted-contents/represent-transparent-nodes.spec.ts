import type { TransparentCache } from './represent-transparent-nodes.js';
import type { Element, Mode, Options, TagRule } from './types.js';

import specs from '@markuplint/html-spec';
import { createTestElement } from '@markuplint/ml-core';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { describe, test, expect, vi } from 'vitest';

import { cachedSpecs } from './content-model.js';
import {
	clearTransparentMode,
	representTransparentNodes,
	transparentMode,
	withTransparentCache,
} from './represent-transparent-nodes.js';

function c(html: string, evaluateConditionalChildNodes = true) {
	const el = createTestElement(`<div>${html}</div>`);
	const patterns = representTransparentNodes(
		[...el.children],
		[],
		specs,
		{
			ignoreHasMutableChildren: true,
			evaluateConditionalChildNodes,
		},
		'pretended',
	);
	return patterns.map(({ nodes }) => nodes.map(n => n.nodeName.toLowerCase() + (transparentMode.has(n) ? '*' : '')));
}

function svelteC(html: string) {
	const el = createTestElement(`<div>${html}</div>`, { parser: svelteParser });
	const patterns = representTransparentNodes(
		[...el.children],
		[],
		specs,
		{
			ignoreHasMutableChildren: true,
			evaluateConditionalChildNodes: true,
		},
		'pretended',
	);
	return patterns.map(({ nodes }) => nodes.map(n => n.nodeName.toLowerCase() + (transparentMode.has(n) ? '*' : '')));
}

test('<div>', () => {
	expect(c('<div></div>')).toStrictEqual([['div']]);
});

test('<audio>', () => {
	// The transparent element itself is kept in the flattened list so
	// the parent's content model can still evaluate its own placement.
	expect(c('<audio></audio>')).toStrictEqual([['audio']]);
	expect(c('<audio><span></span></audio>')).toStrictEqual([['audio', 'span*']]);
	expect(c('<audio><source></source><span></span></audio>')).toStrictEqual([['audio', 'span*']]);
	expect(c('<audio><source></source><track></track><span></span></audio>')).toStrictEqual([['audio', 'span*']]);
});

describe('non-conditional mode', () => {
	test('<a> with multiple children produces single pattern', () => {
		const result = c('<a><span></span><em></em></a>', false);
		expect(result).toStrictEqual([['a', 'span*', 'em*']]);
	});

	test('multiple sibling <a> elements produce single pattern', () => {
		const result = c('<a><span></span></a><a><em></em></a>', false);
		expect(result).toStrictEqual([['a', 'span*', 'a', 'em*']]);
	});

	test('12 sibling <a> elements with 2 children each produce single pattern', () => {
		const tags = Array.from({ length: 12 }, (_, i) => '<a><span></span><em></em></a>').join('');
		const result = c(tags, false);
		expect(result).toHaveLength(1);
		// Each <a> contributes itself plus 2 children (a + span* + em*) = 36 total
		expect(result[0]).toHaveLength(36);
	});
});

describe('MAX_PATTERNS cap', () => {
	test('10 conditional siblings stay below the cap (exact cross-product)', () => {
		// Each <a> has 2 branches ({#if} taken / not taken) → 2^10 = 1024 patterns
		const tags = Array.from({ length: 10 }, () => '<a href>{#if x}<span>s</span>{/if}</a>').join('');
		const result = svelteC(tags);
		expect(result).toHaveLength(1024);
		// First pattern: every branch taken — each <a> keeps itself plus its span
		expect(result[0]).toStrictEqual(Array.from({ length: 10 }, () => ['a', 'span*']).flat());
		// Last pattern: no branch taken — branch distinction is preserved, but each <a> itself remains
		expect(result.at(-1)).toStrictEqual(Array.from({ length: 10 }, () => 'a'));
	});

	test('11th conditional sibling exceeds the cap and merges branches', () => {
		// 1024 patterns x 2 branches > MAX_PATTERNS (1024): the 11th sibling's
		// branches are merged into every existing pattern instead of doubling
		// them (documented over-approximation; false negatives are possible)
		const tags = Array.from({ length: 11 }, () => '<a href>{#if x}<span>s</span>{/if}</a>').join('');
		const result = svelteC(tags);
		expect(result).toHaveLength(1024);
		expect(result[0]).toStrictEqual(Array.from({ length: 11 }, () => ['a', 'span*']).flat());
		// Even the all-branches-empty pattern receives the merged children —
		// the cap loses the branch distinction for the 11th sibling, but every
		// <a> (including the first 10, resolved before the cap was hit) keeps itself
		expect(result.at(-1)).toStrictEqual([...Array.from({ length: 11 }, () => 'a'), 'span*']);
	});
});

const options = { ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false };

/** The element and its descendants, in the order in which the rule evaluates them */
function inOrder(el: Element): Element[] {
	return [el, ...[...el.children].flatMap(child => inOrder(child))];
}

/** What is found for the children of an element, with the nodes that are tracked then */
function evaluate(
	el: Element,
	cache: TransparentCache | null,
	{ rules = [], mode = 'pretended', ...overrides }: Partial<Options> & { rules?: TagRule[]; mode?: Mode } = {},
) {
	const find = () =>
		representTransparentNodes(
			[...el.childNodes],
			rules,
			cachedSpecs(specs, rules),
			{ ...options, ...overrides },
			mode,
		).flatMap(({ errors }) => errors);
	clearTransparentMode();
	const errors = cache ? withTransparentCache(cache, find) : find();
	const tracked = [...transparentMode.keys()];
	clearTransparentMode();
	return { errors, tracked };
}

describe('the errors of the ancestors', () => {
	const typesIn = (el: Element, selector: string, overrides?: Parameters<typeof evaluate>[2]) =>
		evaluate(el.querySelector(selector)!, new WeakMap(), overrides).errors.map(({ type }) => type);

	test('include those of the elements around a `template`, for what is in it', () => {
		const el = createTestElement('<video><video><template><b>a</b></template></video></video>');
		expect(typesIn(el, 'template')).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
	});

	test.each([
		['X', '<p><X><audio></audio></X></p>'],
		['ins', '<p><X><ins><audio></audio></ins></X></p>'],
	])(
		'include those of the element that a component renders its children in, unless the mode is `origin` (%s)',
		(selector, code) => {
			const el = createTestElement(code, {
				parser: svelteParser,
				pretenders: [
					{
						selector: 'X',
						as: { element: 'div', contents: [{ element: 'video', contents: [{ slot: true }] }] },
					},
				],
			});
			expect(typesIn(el, selector)).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
			expect(typesIn(el, selector, { mode: 'origin' })).toStrictEqual([]);
		},
	);

	test('include those of every branch', () => {
		const el = createTestElement('<video>{#if a}a{:else}<video></video>{/if}<b>c</b></video>', {
			parser: svelteParser,
		});
		expect(typesIn(el, 'b', { evaluateConditionalChildNodes: true })).toStrictEqual([
			'TRANSPARENT_MODEL_DISALLOWS',
		]);
	});

	test('are given once, however many branches are between', () => {
		// A `div` is not transparent, so each `ins` in one is looked through on its own, and gives a pattern for each branch
		const nest = (depth: number) =>
			`<video><video>${'<div><ins>{#if a}'.repeat(depth)}<b>c</b>${'{:else}d{/if}</ins></div>'.repeat(depth)}</video></video>`;
		const typesAt = (depth: number) =>
			typesIn(createTestElement(nest(depth), { parser: svelteParser }), 'b', {
				evaluateConditionalChildNodes: true,
			});
		expect(typesAt(1)).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
		expect(typesAt(6)).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
	});

	test.each<[string, () => TransparentCache | null]>([
		['with an empty cache', () => new WeakMap()],
		['without a cache', () => null],
	])('are found one after the other, not each in the call for its child, %s', (_, createCache) => {
		/** The most calls that are open at once while an element is looked through, for the children of the innermost one */
		const countCalls = (depth: number) => {
			// A `<video>` cannot be in another one, so that none is looked through from the one around it
			const elements = inOrder(createTestElement(`${'<video>'.repeat(depth)}a${'</video>'.repeat(depth)}`));
			const calls: number[] = [];
			for (const el of elements) {
				const patterns = el.alternativeChildNodes();
				vi.spyOn(el, 'alternativeChildNodes').mockImplementation(() => {
					calls.push(new Error('a').stack!.split('\n').length);
					return patterns;
				});
			}
			const { stackTraceLimit } = Error;
			Error.stackTraceLimit = 1000;
			try {
				evaluate(elements.at(-1)!, createCache());
			} finally {
				Error.stackTraceLimit = stackTraceLimit;
			}
			expect(calls).toHaveLength(depth);
			return Math.max(...calls);
		};
		expect(countCalls(40)).toBe(countCalls(20));
	});
});

describe('withTransparentCache', () => {
	const VIDEO_IN_EACH = '<ins><video><audio></audio></video>';

	test.each([
		['<video><video><video>a</video></video></video>'],
		['<ins><ins><video><audio></audio><audio></audio></video></ins></ins>'],
		[`${VIDEO_IN_EACH.repeat(3)}${'</ins>'.repeat(3)}`],
		['<ins><div><a href="/"><button>a</button></a></div><ins><span>b</span></ins></ins>'],
	])('gives what is found without it, and tracks the same nodes (%s)', html => {
		const elements = inOrder(createTestElement(html));
		const cache: TransparentCache = new WeakMap();
		for (const el of elements) {
			const expected = evaluate(el, null);
			// The second time, what is wrong in the element itself is in the cache too
			for (const found of [evaluate(el, cache), evaluate(el, cache)]) {
				expect(found.errors).toStrictEqual(expected.errors);
				expect(new Set(found.tracked)).toStrictEqual(new Set(expected.tracked));
			}
		}
	});

	test('finds what is wrong in a parent once for each cache', () => {
		const el = createTestElement('<video><video><ins>a</ins></video></video>').children[0]!;
		const cache: TransparentCache = new WeakMap();
		const [first] = evaluate(el, cache).errors;
		expect(first?.type).toBe('TRANSPARENT_MODEL_DISALLOWS');
		const looks = inOrder(el).map(node => vi.spyOn(node, 'alternativeChildNodes'));
		expect(evaluate(el, cache).errors[0]).toBe(first);
		expect(looks.map(look => look.mock.calls.length)).toStrictEqual([0, 0]);
		// Outside of `withTransparentCache`, none is used
		expect(evaluate(el, null).errors[0]).not.toBe(first);
		expect(evaluate(el, new WeakMap()).errors[0]).not.toBe(first);
	});

	test('keeps it for each value of `evaluateConditionalChildNodes`', () => {
		const el = createTestElement('<video>{#if a}<video></video>{/if}<b>c</b></video>', { parser: svelteParser });
		const cache: TransparentCache = new WeakMap();
		const types = (evaluateConditionalChildNodes: boolean) =>
			evaluate(el, cache, { evaluateConditionalChildNodes }).errors.map(({ type }) => type);
		expect(types(false)).toStrictEqual([]);
		expect(types(true)).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
		expect(types(false)).toStrictEqual([]);
	});

	test('keeps it for each content of the tag rules', () => {
		const el = createTestElement('<x-a><audio></audio></x-a>', { pretenders: [{ selector: 'x-a', as: 'div' }] });
		const cache: TransparentCache = new WeakMap();
		const types = (rules: TagRule[]) =>
			evaluate(el, cache, { rules, mode: 'origin' }).errors.map(({ type }) => type);
		expect(types([])).toStrictEqual([]);
		expect(types([{ tag: 'x-a', contents: [{ transparent: ':not(audio)' }] }])).toStrictEqual([
			'TRANSPARENT_MODEL_DISALLOWS',
		]);
		expect(types([])).toStrictEqual([]);
	});

	test('keeps it for each mode', () => {
		const el = createTestElement('<x-a><video></video></x-a>', {
			pretenders: [{ selector: 'x-a', as: 'video' }],
		});
		const cache: TransparentCache = new WeakMap();
		const types = (mode: Mode) => evaluate(el, cache, { mode }).errors.map(({ type }) => type);
		expect(types('pretended')).toStrictEqual(['TRANSPARENT_MODEL_DISALLOWS']);
		expect(types('origin')).toStrictEqual([]);
	});

	test('keeps it for each of the ancestors', () => {
		const [outermost, middle, innermost] = inOrder(
			createTestElement('<video><ins><ins>a</ins><b>b</b></ins></video>'),
		);
		const cache: TransparentCache = new WeakMap();
		evaluate(innermost!, cache);
		const looks = [outermost!, middle!].map(el => vi.spyOn(el, 'alternativeChildNodes'));
		evaluate(middle!, cache);
		expect(looks.map(look => look.mock.calls.length)).toStrictEqual([0, 0]);
	});

	test('keeps it for one mode when it is found for the other', () => {
		const [outer, inner] = inOrder(createTestElement('<video><ins>a</ins></video>'));
		const cache: TransparentCache = new WeakMap();
		evaluate(inner!, cache, { mode: 'pretended' });
		evaluate(inner!, cache, { mode: 'origin' });
		const looks = [outer!, inner!].map(el => vi.spyOn(el, 'alternativeChildNodes'));
		evaluate(inner!, cache, { mode: 'pretended' });
		expect(looks.map(look => look.mock.calls.length)).toStrictEqual([0, 0]);
	});

	test.each([
		['nothing is wrong', (depth: number) => `${'<canvas>'.repeat(depth)}a${'</canvas>'.repeat(depth)}`],
		['each is wrong', (depth: number) => `${'<video>'.repeat(depth)}a${'</video>'.repeat(depth)}`],
		['each holds one that is', (depth: number) => `${VIDEO_IN_EACH.repeat(depth)}${'</ins>'.repeat(depth)}`],
	])('the elements that are looked through grow with the depth, not with its square (%s)', (_, nest) => {
		const countLooks = (depth: number) => {
			const elements = inOrder(createTestElement(nest(depth)));
			const looks = elements.map(el => vi.spyOn(el, 'alternativeChildNodes'));
			const cache: TransparentCache = new WeakMap();
			for (const el of elements) {
				evaluate(el, cache);
			}
			return looks.reduce((sum, look) => sum + look.mock.calls.length, 0);
		};
		expect(countLooks(40) / countLooks(20)).toBeLessThan(2.5);
	});
});
