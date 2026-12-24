import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

describe('No violations', () => {
	test('[no-mixed-srcset-descriptors-001] element without srcset is ignored', async () => {
		expect((await mlRuleTest(rule, '<img src="image.png" alt="photo">')).violations).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-002] source outside picture is ignored', async () => {
		expect(
			(await mlRuleTest(rule, '<video><source src="video.mp4" type="video/mp4"></video>')).violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-003] x descriptors only → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="image-1x.png 1x, image-2x.png 2x" src="image-1x.png" alt="photo">'))
				.violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-004] single URL srcset without descriptor → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="image.png" src="image.png" alt="photo">')).violations,
		).toStrictEqual([]);
	});
});

describe('No mixing width and density descriptors', () => {
	test('[no-mixed-srcset-descriptors-005] w + x mixing → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png 2x" src="small.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
		expect(violations[0]?.raw).toBe('small.png 480w, large.png 2x');
	});

	test('[no-mixed-srcset-descriptors-006] w + no-descriptor mixing → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png" src="small.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-mixed-srcset-descriptors-007] sizes + mixed w and no-descriptor → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="small.png 480w, large.png" sizes="100vw" src="large.png" alt="photo">',
		);
		expect(violations.length).toBe(1);
	});

	test('[no-mixed-srcset-descriptors-008] all w → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="s.png 480w, l.png 1024w" sizes="100vw" src="s.png" alt="p">'))
				.violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-009] all x → no violation', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="s.png 1x, l.png 2x" src="s.png" alt="p">')).violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-010] x + no-descriptor → no violation (both density)', async () => {
		expect(
			(await mlRuleTest(rule, '<img srcset="small.png, large.png 2x" src="small.png" alt="p">')).violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-011] all no-descriptor → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="image.png" src="image.png" alt="p">')).violations).toStrictEqual(
			[],
		);
	});

	test('[no-mixed-srcset-descriptors-012] w + x mixing with sizes=auto → violation', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<img srcset="s.png 480w, l.png 2x" sizes="auto" src="l.png" alt="p">',
		);
		expect(violations.length).toBe(1);
	});
});

describe('Edge cases', () => {
	test('[no-mixed-srcset-descriptors-013] empty srcset value → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="" src="image.png" alt="p">')).violations).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-014] whitespace-only srcset → no violation', async () => {
		expect((await mlRuleTest(rule, '<img srcset="   " src="image.png" alt="p">')).violations).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-015] rule disabled → no violations', async () => {
		expect(
			(
				await mlRuleTest(rule, '<img srcset="s.png 480w, l.png 2x" sizes="auto" src="l.png" alt="p">', {
					rule: false,
				})
			).violations,
		).toStrictEqual([]);
	});
});

describe('Dynamic values', () => {
	test('[no-mixed-srcset-descriptors-016] Vue dynamic srcset → no violation', async () => {
		expect(
			(
				await mlRuleTest(
					rule,
					'<template><img :srcset="computedSrcset" sizes="100vw" src="s.png" alt="p"></template>',
					{ parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
				)
			).violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-017] JSX expression srcset → no violation', async () => {
		expect(
			(
				await mlRuleTest(rule, '<img srcset={srcsetValue} sizes="100vw" src="s.png" alt="p" />', {
					parser: { '.*': '@markuplint/jsx-parser' },
				})
			).violations,
		).toStrictEqual([]);
	});

	test('[no-mixed-srcset-descriptors-018] JSX spread props → no violation', async () => {
		expect(
			(
				await mlRuleTest(rule, '<img {...props} srcset="s.png 480w" src="s.png" alt="p" />', {
					parser: { '.*': '@markuplint/jsx-parser' },
				})
			).violations,
		).toStrictEqual([]);
	});
});

describe('The candidates are split on ASCII white space only', () => {
	const nbsp = String.fromCodePoint(160);

	test('[no-mixed-srcset-descriptors-019] a URL that holds U+00A0 is one URL with its descriptor', async () => {
		expect((await mlRuleTest(rule, `<img srcset="a${nbsp}b 2x, c 1x" alt="photo">`)).violations).toStrictEqual([]);
	});
});

describe('A source in the picture that the output has around it', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Wrap', as: { element: 'div', slots: [{ element: 'picture' }] } },
			{ selector: 'Video', as: { element: 'picture', slots: [{ element: 'video' }] } },
		],
	};

	test.each([
		['<Wrap><source srcset="a.png 100w, b.png 2x" /></Wrap>', 23],
		['<picture><><source srcset="a.png 100w, b.png 2x" /></></picture>', 28],
	])('[no-mixed-srcset-descriptors-020] is judged: %s', async (source, col) => {
		const { violations } = await mlRuleTest(rule, source, options);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "srcset" attribute must not mix width and pixel density descriptors',
				raw: 'a.png 100w, b.png 2x',
			},
		]);
	});

	test('[no-mixed-srcset-descriptors-021] is not judged when that is another element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<Video><source srcset="a.png 100w, b.png 2x" /></Video>',
			options,
		);
		expect(violations).toStrictEqual([]);
	});
});
