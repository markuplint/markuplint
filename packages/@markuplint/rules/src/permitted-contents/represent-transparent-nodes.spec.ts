import specs from '@markuplint/html-spec';
import { createTestElement } from '@markuplint/ml-core';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { describe, test, expect } from 'vitest';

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

describe('withTransparentCache', () => {
	test('reuses parent errors for the same parent element and isolates runs', async () => {
		const el = createTestElement('<video><video><video>text</video></video></video>');
		const inner = el.children[0]!.children[0]!;
		const opts = { ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false };

		const first = await withTransparentCache(() => {
			clearTransparentMode();
			const a = representTransparentNodes([...inner.childNodes], [], specs, opts, 'pretended');
			clearTransparentMode();
			const b = representTransparentNodes([...inner.childNodes], [], specs, opts, 'pretended');
			clearTransparentMode();
			return { a, b };
		});

		expect(first.a).toStrictEqual(first.b);
		expect(first.a[0]!.errors.map(e => e.type)).toStrictEqual([
			'TRANSPARENT_MODEL_DISALLOWS',
			'TRANSPARENT_MODEL_DISALLOWS',
		]);

		const second = await withTransparentCache(() => {
			clearTransparentMode();
			return representTransparentNodes([...inner.childNodes], [], specs, opts, 'pretended');
		});
		clearTransparentMode();
		expect(second).toStrictEqual(first.a);
	});

	test('preserves transparent violations for nested sibling elements', async () => {
		const video = createTestElement('<video><video><span></span></video><audio><span></span></audio></video>');
		const opts = { ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false };

		const result = await withTransparentCache(() => {
			clearTransparentMode();
			const first = representTransparentNodes([...video.children[0]!.childNodes], [], specs, opts, 'pretended');
			clearTransparentMode();
			const second = representTransparentNodes([...video.children[1]!.childNodes], [], specs, opts, 'pretended');
			clearTransparentMode();
			return { first, second };
		});

		expect(result.first[0]!.errors.map(e => e.type)).toStrictEqual([
			'TRANSPARENT_MODEL_DISALLOWS',
			'TRANSPARENT_MODEL_DISALLOWS',
		]);
		expect(result.second[0]!.errors).toStrictEqual(result.first[0]!.errors);
	});

	test('does not share cached parent errors across different evaluateConditionalChildNodes options', async () => {
		const el = createTestElement('<div><a href>{#if x}<span></span>{/if}</a></div>', { parser: svelteParser });
		const anchor = el.children[0]!;

		await withTransparentCache(() => {
			clearTransparentMode();
			const withCond = representTransparentNodes(
				[...anchor.childNodes],
				[],
				specs,
				{ ignoreHasMutableChildren: true, evaluateConditionalChildNodes: true },
				'pretended',
			);
			clearTransparentMode();
			const withoutCond = representTransparentNodes(
				[...anchor.childNodes],
				[],
				specs,
				{ ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false },
				'pretended',
			);
			clearTransparentMode();
			expect(withCond).toHaveLength(1);
			expect(withoutCond).toHaveLength(1);
		});
	});
});
