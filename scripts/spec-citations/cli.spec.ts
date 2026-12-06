import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import type { CliDeps } from './cli.ts';
import type { CollectResult, Citation, PageResult } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { parseCliArgs, realDeps, run } from './cli.ts';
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
		collect: () => ({ citations: [], orphanQuotes: [], inlineQuotes: [], ...collected }),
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

	test('[cli-015] collects what the files cite and the sections of ARIA that the generated data defines', () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const { citations } = realDeps.collect(root);
		expect(citations.map(c => c.url)).toContain('https://w3c.github.io/aria/#button');
		expect(citations.some(c => c.file.startsWith('packages/@markuplint/rules/src/'))).toBe(true);
	});
});
