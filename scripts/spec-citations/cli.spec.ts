import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import type { CliDeps } from './cli.ts';
import type { CollectResult, Citation, PageResult } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { findingKeys, parseCliArgs, realDeps, run } from './cli.ts';
import { serializeLock } from './lockfile.ts';
import { hashText, normalizeSpecText } from './normalize.ts';
import { splitSentences } from './diff.ts';

const PAGE = 'https://html.spec.whatwg.org/multipage/input.html';
const HTML =
	'<body><h4 id="sec"><span class="secno">4.10.5.1.17</span> File Upload state</h4><p>The value attribute must be omitted.</p></body>';
const UNIT = normalizeSpecText('File Upload state The value attribute must be omitted.');

const cite = (overrides: Partial<Citation> = {}): Citation => ({
	file: 'packages/@markuplint/rules/src/r/README.md',
	line: 8,
	url: `${PAGE}#sec`,
	page: PAGE,
	fragment: 'sec',
	textDirective: null,
	secno: null,
	quotes: [],
	...overrides,
});

type Harness = {
	deps: CliDeps;
	written: Map<string, string>;
	out: string[];
	fetched: string[][];
	fetchedUpstream: string[][];
};

const NO_UPSTREAM = { entries: [], results: {} };

const harness = (
	collected: Partial<CollectResult>,
	pages: Record<string, PageResult>,
	files: Record<string, string> = {},
	upstream: { entries: readonly UpstreamEntry[]; results: Record<string, PageResult> } = NO_UPSTREAM,
): Harness => {
	const written = new Map<string, string>();
	const out: string[] = [];
	const fetched: string[][] = [];
	const fetchedUpstream: string[][] = [];
	const deps: CliDeps = {
		collect: () => Promise.resolve({ citations: [], orphanQuotes: [], inlineQuotes: [], ...collected }),
		fetchPages: urls => {
			const list = [...urls];
			fetched.push(list);
			return Promise.resolve(
				new Map(list.map(url => [url, pages[url] ?? { status: 'failed', message: 'unexpected' }])),
			);
		},
		upstream: upstream.entries,
		fetchUpstream: urls => {
			const list = [...urls];
			fetchedUpstream.push(list);
			return Promise.resolve(
				new Map(list.map(url => [url, upstream.results[url] ?? { status: 'failed', message: 'unexpected' }])),
			);
		},
		readText: path => files[path] ?? null,
		writeText: (path, text) => void written.set(path, text),
		write: line => void out.push(line),
		now: () => '2026-10-18T00:00:00.000Z',
	};
	return { deps, written, out, fetched, fetchedUpstream };
};

const options = (overrides: Partial<ReturnType<typeof parseCliArgs>> = {}) => ({
	...parseCliArgs([], '/repo'),
	...overrides,
});

describe('parseCliArgs', () => {
	test('[cli-001] defaults the lock next to the script and reads no flag', () => {
		expect(parseCliArgs([], '/repo')).toStrictEqual({
			update: false,
			help: false,
			root: '/repo',
			lock: '/repo/scripts/spec-citations/spec-citations.lock.json',
		});
	});

	test('[cli-002] reads each flag', () => {
		expect(
			parseCliArgs(['--update', '--report', 'r.md', '--report-full', 'f.md', '--lock', 'l.json'], '/repo'),
		).toMatchObject({
			update: true,
			report: 'r.md',
			reportFull: 'f.md',
			lock: 'l.json',
		});
	});

	test('[cli-003] rejects a flag it does not know', () => {
		expect(() => parseCliArgs(['--nope'], '/repo')).toThrow();
	});
});

describe('run', () => {
	test('[cli-004] exits 0 and writes nothing when every citation holds', async () => {
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } });
		await expect(run(options(), h.deps)).resolves.toBe(0);
		expect(h.written.size).toBe(0);
	});

	test('[cli-005] exits 1 on a finding, prints it, and writes both reports', async () => {
		const h = harness(
			{ citations: [cite({ fragment: 'gone', url: `${PAGE}#gone` })] },
			{ [PAGE]: { status: 'ok', html: HTML } },
		);
		await expect(run(options({ report: 'r.md', reportFull: 'f.md' }), h.deps)).resolves.toBe(1);
		expect(h.out.join('\n')).toContain('anchor-missing');
		expect(h.written.get('r.md')).toContain('<!-- spec-citation-watch -->');
		expect(h.written.get('f.md')).toContain('Anchor not found');
	});

	test('[cli-006] exits 2 when the only trouble is a page that could not be fetched', async () => {
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'failed', message: 'HTTP 503' } });
		await expect(run(options({ report: 'r.md' }), h.deps)).resolves.toBe(2);
		expect(h.written.get('r.md')).toContain('could not be fetched');
	});

	test('[cli-007] writes the lock only with --update, and only when it changed', async () => {
		const files = {};
		const first = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } }, files);
		await run(options(), first.deps);
		expect(first.written.size).toBe(0);

		const updating = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } }, files);
		await run(options({ update: true }), updating.deps);
		const lockPath = options().lock;
		expect(JSON.parse(updating.written.get(lockPath) ?? '{}').sections[`${PAGE}#sec`].hash).toBe(hashText(UNIT));

		const settled = harness(
			{ citations: [cite()] },
			{ [PAGE]: { status: 'ok', html: HTML } },
			{ [lockPath]: updating.written.get(lockPath) ?? '' },
		);
		await run(options({ update: true }), settled.deps);
		expect(settled.written.size).toBe(0);
	});

	test('[cli-008] reports a change since the lock and, with --update, adopts it', async () => {
		const lockPath = options().lock;
		const stale = serializeLock({
			sections: {
				[`${PAGE}#sec`]: {
					hash: 'old',
					text: splitSentences('Something else.'),
					updatedAt: '2026-09-01T00:00:00.000Z',
				},
			},
		});
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } }, { [lockPath]: stale });
		await expect(run(options({ update: true, report: 'r.md' }), h.deps)).resolves.toBe(1);
		expect(h.written.get('r.md')).toContain('Cited section changed');
		expect(JSON.parse(h.written.get(lockPath) ?? '{}').sections[`${PAGE}#sec`].hash).toBe(hashText(UNIT));
	});

	test('[cli-012] writes the report before it rewrites the lock', async () => {
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } });
		await run(options({ update: true, report: 'r.md', reportFull: 'f.md' }), h.deps);
		expect([...h.written.keys()]).toStrictEqual(['r.md', 'f.md', options().lock]);
	});

	test('[cli-009] fetches only the pages whose citations need a section', async () => {
		const whole = cite({ fragment: null, url: PAGE });
		const other = 'https://html.spec.whatwg.org/multipage/other.html';
		const wholeOnly = cite({ fragment: null, url: other, page: other });
		const h = harness({ citations: [cite(), whole, wholeOnly] }, { [PAGE]: { status: 'ok', html: HTML } });
		await run(options(), h.deps);
		expect(h.fetched).toStrictEqual([[PAGE]]);
	});

	test('[cli-010] refuses to continue past a lock file that is not a lock', async () => {
		const lockPath = options().lock;
		const h = harness(
			{ citations: [cite()] },
			{ [PAGE]: { status: 'ok', html: HTML } },
			{ [lockPath]: '{"nope":1}' },
		);
		await expect(run(options(), h.deps)).rejects.toThrow(/not a lock file/);
	});

	test('[cli-020] reports no entry of the move map while the map is empty, whatever the lock holds', async () => {
		const lockPath = options().lock;
		const refreshed = serializeLock({
			sections: {
				'https://w3c.github.io/svgwg/svg2-draft/shapes.html#CircleElement': {
					hash: 'h',
					text: splitSentences('A circle.'),
					updatedAt: '2026-09-01T00:00:00.000Z',
				},
			},
		});
		const h = harness({}, {}, { [lockPath]: refreshed });
		await expect(run(options({ report: 'r.md' }), h.deps)).resolves.toBe(0);
		expect(h.out.join('\n')).not.toContain('moved-entry-stale');
	});

	test('[cli-021] reports an entry of the move map that the deps give once the lock holds no section under its old URL', async () => {
		const lockPath = options().lock;
		const moved = [{ from: 'https://old.example/', to: 'https://new.example/' }];
		const refreshed = serializeLock({
			sections: {
				'https://new.example/doc.html#a': {
					hash: 'h',
					text: splitSentences('A section.'),
					updatedAt: '2026-09-01T00:00:00.000Z',
				},
			},
		});
		const h = harness({}, {}, { [lockPath]: refreshed });
		await expect(run(options({ report: 'r.md' }), { ...h.deps, moved })).resolves.toBe(1);
		expect(h.out.join('\n')).toContain(
			'[moved-entry-stale] MOVED_PREFIXES maps https://old.example/ to https://new.example/, but the lock holds no section under https://old.example/.',
		);
	});

	test('[cli-022] compares a section with the one that the lock holds under the old URL of an entry that the deps give', async () => {
		const lockPath = options().lock;
		const moved = [{ from: 'https://old.example/multipage/', to: 'https://html.spec.whatwg.org/multipage/' }];
		const OLD_KEY = 'https://old.example/multipage/input.html#sec';
		const accepted = serializeLock({
			sections: {
				[OLD_KEY]: { hash: 'h', text: splitSentences('Old text.'), updatedAt: '2026-09-01T00:00:00.000Z' },
			},
		});
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } }, { [lockPath]: accepted });
		await expect(run(options({ report: 'r.md' }), { ...h.deps, moved })).resolves.toBe(1);
		expect(h.out.join('\n')).toContain(`(moved from ${OLD_KEY})`);
	});
});

describe('upstream', () => {
	const PR = 'https://github.com/whatwg/html/pull/13245';
	const PR_API = 'https://api.github.com/repos/whatwg/html/issues/13245';
	const OWN_API = 'https://api.github.com/repos/markuplint/markuplint/issues/5011';
	const entries: UpstreamEntry[] = [{ kind: 'proposal', url: PR, issue: 5011 }];
	const state = (body: Record<string, unknown>): PageResult => ({ status: 'ok', html: JSON.stringify(body) });
	const open = state({ state: 'open', state_reason: null });
	const merged = state({ state: 'closed', pull_request: { merged_at: '2026-12-10T00:00:00Z' } });
	const page = { [PAGE]: { status: 'ok', html: HTML } satisfies PageResult };

	test('[cli-016] reads the state of the upstream entries apart from the pages, and exits 0 while they are open', async () => {
		const h = harness({ citations: [cite()] }, page, {}, { entries, results: { [PR_API]: open, [OWN_API]: open } });
		await expect(run(options(), h.deps)).resolves.toBe(0);
		expect(h.fetched).toStrictEqual([[PAGE]]);
		expect(h.fetchedUpstream).toStrictEqual([[PR_API, OWN_API]]);
	});

	test('[cli-017] exits 1 and names the issue when a proposal was merged', async () => {
		const h = harness(
			{ citations: [cite()] },
			page,
			{},
			{ entries, results: { [PR_API]: merged, [OWN_API]: open } },
		);
		await expect(run(options({ report: 'r.md' }), h.deps)).resolves.toBe(1);
		expect(h.out.join('\n')).toContain(`[upstream-settled] #5011 tracks ${PR}, which was merged.`);
		expect(h.written.get('r.md')).toContain('Upstream proposal that a tracking issue waits for is no longer open');
	});

	test('[cli-018] exits 2 when the only trouble is an upstream resource that could not be read', async () => {
		const h = harness(
			{ citations: [cite()] },
			page,
			{},
			{ entries, results: { [PR_API]: { status: 'failed', message: 'HTTP 403' }, [OWN_API]: open } },
		);
		await expect(run(options(), h.deps)).resolves.toBe(2);
	});

	test('[cli-019] keeps the upstream state out of the lock', async () => {
		const h = harness(
			{ citations: [cite()] },
			page,
			{},
			{ entries, results: { [PR_API]: merged, [OWN_API]: open } },
		);
		await run(options({ update: true }), h.deps);
		expect(Object.keys(JSON.parse(h.written.get(options().lock) ?? '{}').sections)).toStrictEqual([`${PAGE}#sec`]);
	});
});

describe('which pages are fetched', () => {
	test('[cli-013] fetches the page of a link that points at a text fragment alone', async () => {
		const other = 'https://html.spec.whatwg.org/multipage/other.html';
		const withDirective = cite({ fragment: null, url: other, page: other, textDirective: { start: 'a passage' } });
		const h = harness({ citations: [withDirective] }, { [other]: { status: 'ok', html: HTML } });
		await run(options(), h.deps);
		expect(h.fetched).toStrictEqual([[other]]);
	});

	test('[cli-014] fetches a source file only for a link that names a declaration, and a docs page only for one that points at a section', async () => {
		const RAW = 'https://raw.githubusercontent.com/withastro/astro/main/packages/astro/src/util.ts';
		const DOCS = 'https://docs.astro.build/en/reference/astro-syntax/';
		const named = cite({ url: 'x', page: RAW, fragment: 'addAttribute' });
		const lineRange = cite({
			url: 'y',
			page: 'https://raw.githubusercontent.com/withastro/astro/main/packages/astro/src/other.ts',
			fragment: null,
		});
		const section = cite({ url: 'z', page: DOCS, fragment: 'dynamic-attributes' });
		const whole = cite({ url: 'w', page: 'https://docs.astro.build/en/guides/other/', fragment: null });
		const h = harness(
			{ citations: [lineRange, named, section, whole] },
			{ [RAW]: { status: 'ok', html: 'function addAttribute() {}' }, [DOCS]: { status: 'ok', html: HTML } },
		);
		await run(options(), h.deps);
		expect(h.fetched).toStrictEqual([[RAW, DOCS]]);
	});
});

describe('command line', () => {
	test('[cli-011] starts under Node type stripping and prints its usage', () => {
		const cli = fileURLToPath(new URL('cli.ts', import.meta.url));
		const out = execFileSync(process.execPath, ['--experimental-strip-types', cli, '--help'], { encoding: 'utf8' });
		expect(out).toContain('Usage');
	});

	test('[cli-015] collects what the files cite and the sections of ARIA that the generated data defines', async () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const { citations } = await realDeps.collect(root);
		expect(citations.map(c => c.url)).toContain('https://w3c.github.io/aria/#button');
		expect(citations.some(c => c.file.startsWith('packages/@markuplint/rules/src/'))).toBe(true);
	});
});

describe('what the run compares besides the citations', () => {
	const INDEX = JSON.stringify({ specs: [{ name: 'a' }] });
	const indexPath = '/repo/packages/@markuplint/html-spec/index.json';
	const OWN_7 = 'https://api.github.com/repos/markuplint/markuplint/issues/7';

	test('[cli-023] parses the flags of the lock check and of the keys', () => {
		expect(parseCliArgs(['--check-lock', '--keys', 'k.json'], '/repo')).toMatchObject({
			checkLock: true,
			keys: 'k.json',
		});
	});

	test('[cli-024] reports an element that a catalog lists and the data lacks, and lists a tracked one apart', async () => {
		const h = harness({}, {}, { [indexPath]: INDEX }, { entries: [], results: {} });
		const catalogs = () =>
			Promise.resolve({
				items: [
					{ key: 'geolocation', kind: 'element' as const, source: 'bcd' as const, note: 'experimental' },
					{ key: 'model', kind: 'element' as const, source: 'bcd' as const, note: 'experimental' },
				],
				failures: [],
			});
		const deps = {
			...h.deps,
			fetchUpstream: (urls: Iterable<string>) =>
				Promise.resolve(
					new Map(
						[...urls].map(url => [
							url,
							{ status: 'ok', html: JSON.stringify({ state: 'open' }) } as PageResult,
						]),
					),
				),
			catalogs,
			catalogExceptions: [],
			catalogTracked: [{ key: 'model', issue: 7 }],
		};
		await expect(run(options({ report: 'r.md' }), deps)).resolves.toBe(1);
		const report = h.written.get('r.md') ?? '';
		expect(report).toContain('1 finding, 1 known gap tracked by issues.');
		expect(report.indexOf('`geolocation`')).toBeLessThan(report.indexOf('`model`'));
	});

	test('[cli-025] exits 0 when every gap that a catalog lists is tracked', async () => {
		const h = harness({}, {}, { [indexPath]: INDEX });
		const deps = {
			...h.deps,
			fetchUpstream: (urls: Iterable<string>) =>
				Promise.resolve(
					new Map(
						[...urls].map(url => [
							url,
							{ status: 'ok', html: JSON.stringify({ state: 'open' }) } as PageResult,
						]),
					),
				),
			catalogs: () =>
				Promise.resolve({
					items: [{ key: 'model', kind: 'element' as const, source: 'bcd' as const, note: 'x' }],
					failures: [],
				}),
			catalogExceptions: [],
			catalogTracked: [{ key: 'model', issue: 7 }],
		};
		await expect(run(options(), deps)).resolves.toBe(0);
	});

	test('[cli-026] reads the issues that track a gap together with the upstream state, and fails to fetch one it cannot read', async () => {
		const h = harness({}, {}, { [indexPath]: INDEX });
		const deps = {
			...h.deps,
			catalogs: () => Promise.resolve({ items: [], failures: [] }),
			catalogExceptions: [],
			catalogTracked: [{ key: 'model', issue: 7 }],
		};
		await expect(run(options(), deps)).resolves.toBe(1);
		expect(h.fetchedUpstream).toStrictEqual([[OWN_7]]);
		expect(h.out.join('\n')).toContain(`[fetch-failed] ${OWN_7}: unexpected`);
		expect(h.out.join('\n')).toContain('[catalog-entry-stale]');
	});

	test('[cli-027] reads the open proposals when the reviewed list is given', async () => {
		const h = harness({}, {});
		const list = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%20';
		const empty: PageResult = { status: 'ok', html: '[]' };
		const lists: Record<string, PageResult> = {
			[`${list}0`]: empty,
			[`${list}1`]: empty,
			[`${list}2`]: {
				status: 'ok',
				html: JSON.stringify([{ html_url: 'https://github.com/whatwg/html/issues/1', title: 'T' }]),
			},
			[`${list}3`]: empty,
			[`${list}4`]: empty,
		};
		const deps = {
			...h.deps,
			fetchUpstream: (urls: Iterable<string>) =>
				Promise.resolve(
					new Map<string, PageResult>(
						[...urls].map(url => [url, lists[url] ?? { status: 'failed', message: 'x' }]),
					),
				),
			proposals: [],
		};
		await expect(run(options(), deps)).resolves.toBe(1);
		expect(h.out.join('\n')).toContain('[upstream-untracked] https://github.com/whatwg/html/issues/1');
	});

	test('[cli-028] with --check-lock, reports a cited section that the lock lacks and one it holds for nothing', async () => {
		const lockPath = options().lock;
		const lock = serializeLock({
			sections: {
				'https://example.com/old#gone': { hash: 'h', text: 'Old.', updatedAt: '2026-09-01T00:00:00.000Z' },
			},
		});
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'ok', html: HTML } }, { [lockPath]: lock });
		const deps = {
			...h.deps,
			findCitations: () => Promise.resolve(new Map([['https://example.com/old#gone', ['docs/x.md:3']]])),
		};
		await expect(run(options({ checkLock: true }), deps)).resolves.toBe(1);
		const out = h.out.join('\n');
		expect(out).toContain(`[lock-section-missing] ${PAGE}#sec is cited`);
		expect(out).toContain('[lock-section-unused] https://example.com/old#gone is in the lock');
		expect(out).toContain('`docs/x.md:3`');
	});

	test('[cli-029] writes the keys of the findings, which do not depend on the line of the citation', async () => {
		const at = (line: number) => {
			const h = harness(
				{ citations: [cite({ fragment: 'gone', url: `${PAGE}#gone`, line })] },
				{ [PAGE]: { status: 'ok', html: HTML } },
			);
			return run(options({ keys: 'k.json' }), h.deps).then(() => JSON.parse(h.written.get('k.json') ?? '{}'));
		};
		const [first, moved] = await Promise.all([at(8), at(30)]);
		expect(first.findings).toHaveLength(1);
		expect(first.findings[0].kind).toBe('anchor-missing');
		expect(first.fetchFailed).toBe(false);
		expect(moved).toStrictEqual(first);
	});

	test('[cli-030] says in the keys that something could not be fetched', async () => {
		const h = harness(
			{ citations: [cite({ fragment: 'sec', url: `${PAGE}#sec` })] },
			{ [PAGE]: { status: 'failed', message: 'HTTP 503' } },
		);
		await run(options({ keys: 'k.json' }), h.deps);
		expect(JSON.parse(h.written.get('k.json') ?? '{}')).toStrictEqual({ findings: [], fetchFailed: true });
	});

	test('[cli-031] keys a finding by its subject, not by what its message says of it', () => {
		const [a, b, c] = findingKeys([
			{ kind: 'upstream-untracked', citation: null, message: 'URL (`Old title`)', subject: 'URL' },
			{ kind: 'upstream-untracked', citation: null, message: 'URL (`New title`)', subject: 'URL' },
			{ kind: 'upstream-untracked', citation: null, message: 'URL (`New title`)', subject: 'another URL' },
		]);
		expect(a?.key).toBe(b?.key);
		expect(c?.key).not.toBe(b?.key);
		expect(b?.message).toBe('URL (`New title`)');
	});

	test('[cli-032] with --check-lock, does not take a section whose page could not be fetched for one the lock lacks', async () => {
		const h = harness({ citations: [cite()] }, { [PAGE]: { status: 'failed', message: 'HTTP 503' } });
		await expect(run(options({ checkLock: true }), h.deps)).resolves.toBe(2);
		expect(h.out.join('\n')).not.toContain('[lock-section-missing]');
	});

	test('[cli-033] does not compare the catalogs when there is no data to compare them with', async () => {
		const h = harness({}, {});
		let asked = false;
		const catalogs = () => {
			asked = true;
			return Promise.resolve({ items: [], failures: [] });
		};
		await expect(run(options(), { ...h.deps, catalogs, catalogExceptions: [], catalogTracked: [] })).resolves.toBe(
			0,
		);
		expect(asked).toBe(false);
	});

	test('[cli-034] tells apart findings of one message at one URL by their file and their quote', () => {
		const at = (file: string, text: string) => ({
			kind: 'quote-mismatch' as const,
			citation: cite({ file }),
			message: 'The quoted text is not in the cited section',
			quote: { text, file, line: 3, group: 'g' },
		});
		const [a, b, c] = findingKeys([at('a.md', 'One.'), at('b.md', 'One.'), at('a.md', 'Two.')]);
		expect(new Set([a?.key, b?.key, c?.key]).size).toBe(3);
	});

	test('[cli-036] reports what the review of the keys of BCD finds, and nothing when it is not given', async () => {
		const h = harness({}, {});
		const finding = {
			kind: 'bcd-key-undecided' as const,
			citation: null,
			subject: 'html.elements.a.x',
			message: 'No decision covers it',
		};
		await expect(
			run(options({ report: 'r.md' }), { ...h.deps, bcdReview: () => Promise.resolve([finding]) }),
		).resolves.toBe(1);
		expect(h.written.get('r.md') ?? '').toContain('No decision covers it');
		const quiet = harness({}, {});
		await expect(run(options({ report: 'r.md' }), quiet.deps)).resolves.toBe(0);
		expect(quiet.written.get('r.md') ?? '').not.toContain('No decision covers it');
	});

	test('[cli-035] asks for the next page of a stage whose page is full, a round at a time', async () => {
		const h = harness({}, {});
		const list = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%20';
		const full = JSON.stringify(
			Array.from({ length: 100 }, (_, i) => ({
				html_url: `https://github.com/whatwg/html/issues/${i}`,
				title: 'T',
			})),
		);
		const pages: Record<string, PageResult> = {
			[`${list}0`]: { status: 'ok', html: full },
			[`${list}0&page=2`]: { status: 'ok', html: '[]' },
			[`${list}1`]: { status: 'ok', html: '[]' },
			[`${list}2`]: { status: 'ok', html: '[]' },
			[`${list}3`]: { status: 'ok', html: '[]' },
			[`${list}4`]: { status: 'ok', html: '[]' },
		};
		const asked: string[][] = [];
		const deps = {
			...h.deps,
			fetchUpstream: (urls: Iterable<string>) => {
				asked.push([...urls]);
				return Promise.resolve(
					new Map<string, PageResult>(
						[...urls].map(url => [url, pages[url] ?? { status: 'failed', message: 'x' }]),
					),
				);
			},
			proposals: Array.from({ length: 100 }, (_, i) => ({
				url: `https://github.com/whatwg/html/issues/${i}`,
				reason: 'r',
			})),
		};
		await expect(run(options(), deps)).resolves.toBe(0);
		expect(asked.at(-1)).toStrictEqual([`${list}0&page=2`]);
	});
});
