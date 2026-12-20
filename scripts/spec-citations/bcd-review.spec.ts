import type { BCDCandidate, BCDReview, BCDSignals } from '../../packages/@markuplint/html-spec/generator/bcd.ts';
import type { MDNListing } from './mdn-attributes.ts';
import type { PageResult } from './types.ts';

import { describe, expect, test } from 'vitest';

import { checkBCDReview, describeSignals, runBCDReview } from './bcd-review.ts';

const key = (name: string) => `html.elements.iframe.${name}`;
const candidate = (name: string): BCDCandidate => ({ key: key(name), name, element: 'iframe', namespace: 'html' });
const entry = (verdict: 'attribute' | 'not-attribute') => ({
	verdict,
	reason: 'because',
	sources: ['https://example.com/'],
});
const signalsOf = (overrides: Partial<BCDSignals> = {}): BCDSignals => ({
	specUrls: [],
	status: [],
	describesAnotherThing: false,
	...overrides,
});

function run(
	names: readonly string[],
	review: BCDReview,
	signals: Record<string, BCDSignals> = {},
	listings: Record<string, MDNListing> = {},
) {
	return checkBCDReview({
		candidates: names.map(candidate),
		review,
		signals: new Map(Object.entries(signals).map(([name, value]) => [key(name), value])),
		listings: new Map(names.map(name => [key(name), listings[name] ?? 'not-listed'])),
	});
}

describe('describeSignals', () => {
	test.each<[BCDSignals | undefined, MDNListing | undefined, string]>([
		[undefined, undefined, 'BCD has no feature at this path; MDN: unknown'],
		[signalsOf(), 'listed', 'no spec_url; no mdn_url; MDN Attributes section: listed'],
		[
			signalsOf({
				description: 'x y',
				describesAnotherThing: true,
				specUrls: ['https://a.example/', 'https://b.example/'],
				mdnUrl: 'https://m.example/',
				status: ['deprecated', 'experimental'],
			}),
			'not-listed',
			'description names another thing: "x y"; spec_url: https://a.example/ https://b.example/; mdn_url: https://m.example/; deprecated, experimental; MDN Attributes section: not-listed',
		],
	])('%j with MDN %s', (signals, listing, expected) => {
		expect(describeSignals(signals, listing)).toBe(expected);
	});
});

describe('checkBCDReview', () => {
	test('reports nothing when every key has a decision and every decision has a key', () => {
		expect(run(['a', 'b'], { [key('a')]: entry('attribute'), [key('b')]: entry('not-attribute') })).toStrictEqual(
			[],
		);
	});

	test('reports a key with no decision, with the signals', () => {
		const [problem, ...rest] = run(['a'], {}, { a: signalsOf({ mdnUrl: 'https://m.example/' }) }, { a: 'listed' });
		expect(rest).toStrictEqual([]);
		expect(problem?.kind).toBe('bcd-key-undecided');
		expect(problem?.subject).toBe(key('a'));
		expect(problem?.message).toContain(`\`${key('a')}\``);
		expect(problem?.message).toContain('mdn_url: https://m.example/; MDN Attributes section: listed');
		expect(problem?.message).toContain('generator/bcd-attribute-review.ts');
	});

	test('a key that is a property of Object.prototype has no decision unless it is its own', () => {
		const problems = checkBCDReview({
			candidates: [{ key: 'constructor', name: 'constructor', element: null, namespace: 'html' }],
			review: {},
			signals: new Map(),
			listings: new Map(),
		});
		expect(problems.map(problem => problem.kind)).toStrictEqual(['bcd-key-undecided']);
	});

	test('reports that the pages of MDN gave nothing when none of the three keys beneath an element has a listing', () => {
		const review = {
			[key('a')]: entry('attribute'),
			[key('b')]: entry('attribute'),
			[key('c')]: entry('attribute'),
		};
		const none = run(['a', 'b', 'c'], review, {}, { a: 'no-page', b: 'unknown', c: 'no-page' });
		expect(none.map(problem => problem.kind)).toStrictEqual(['fetch-failed']);
		expect(run(['a', 'b', 'c'], review, {}, { a: 'no-page', b: 'unknown', c: 'listed' })).toStrictEqual([]);
		expect(run(['a', 'b', 'c'], review, {}, { a: 'not-listed' })).toStrictEqual([]);
	});

	test('does not judge the layout from fewer than three pages', () => {
		const review = { [key('a')]: entry('attribute'), [key('b')]: entry('attribute') };
		expect(run(['a', 'b'], review, {}, { a: 'no-page', b: 'unknown' })).toStrictEqual([]);
	});

	test('reports the layout per namespace: a namespace whose pages gave nothing is reported though another one gave listings', () => {
		const svg = (name: string): BCDCandidate => ({
			key: `svg.elements.view.${name}`,
			name,
			element: 'svg:view',
			namespace: 'svg',
		});
		const names = ['x', 'y', 'z'];
		const problems = checkBCDReview({
			candidates: [candidate('a'), ...names.map(svg)],
			review: Object.fromEntries(
				[key('a'), ...names.map(name => `svg.elements.view.${name}`)].map(k => [k, entry('attribute')]),
			),
			signals: new Map(),
			listings: new Map<string, MDNListing>([
				[key('a'), 'listed'],
				...names.map((name): [string, MDNListing] => [`svg.elements.view.${name}`, 'no-page']),
			]),
		});
		expect(problems.map(problem => problem.subject)).toStrictEqual(['mdn-attributes-layout-svg']);
	});

	test('reports a decision that no key matches', () => {
		const problems = run(['a'], { [key('a')]: entry('attribute'), [key('gone')]: entry('attribute') });
		expect(problems.map(problem => [problem.kind, problem.subject])).toStrictEqual([
			['bcd-decision-stale', key('gone')],
		]);
	});

	test('reports a key decided not to be an attribute that MDN lists', () => {
		const problems = run(
			['a', 'b'],
			{ [key('a')]: entry('not-attribute'), [key('b')]: entry('not-attribute') },
			{},
			{
				a: 'listed',
				b: 'not-listed',
			},
		);
		expect(problems.map(problem => [problem.kind, problem.subject])).toStrictEqual([
			['bcd-decision-contradicted', key('a')],
		]);
	});

	test('reports a key decided to be an attribute that BCD describes as something else', () => {
		const problems = run(
			['a', 'b'],
			{ [key('a')]: entry('attribute'), [key('b')]: entry('attribute') },
			{ a: signalsOf({ describesAnotherThing: true, description: 'x' }), b: signalsOf() },
		);
		expect(problems.map(problem => [problem.kind, problem.subject])).toStrictEqual([
			['bcd-decision-contradicted', key('a')],
		]);
	});

	test('a key decided not to be an attribute that BCD describes as something else is not contradicted', () => {
		expect(
			run(['a'], { [key('a')]: entry('not-attribute') }, { a: signalsOf({ describesAnotherThing: true }) }),
		).toStrictEqual([]);
	});
});

describe('runBCDReview', () => {
	test('finds nothing to say about the decisions of the repository against the pinned BCD, and reads every page once', async () => {
		const asked: string[] = [];
		const problems = await runBCDReview(urls => {
			const list = [...urls];
			asked.push(...list);
			return Promise.resolve(
				new Map<string, PageResult>(
					list.map(url => [url, { status: 'ok', html: '## Attributes\n\n- `unrelated`\n' }]),
				),
			);
		});
		expect(problems).toStrictEqual([]);
		expect(asked.length).toBeGreaterThan(0);
		expect(new Set(asked).size).toBe(asked.length);
	});
});
