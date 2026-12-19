import { describe, expect, test } from 'vitest';

import type { PageResult } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { apiUrlOf, checkUpstream, isOpen, trackedSections, UPSTREAM_TRACKING, upstreamUrls } from './upstream.ts';

const PR = 'https://github.com/whatwg/html/pull/13245';
const PR_API = 'https://api.github.com/repos/whatwg/html/issues/13245';
const ISSUE = 'https://github.com/whatwg/html/issues/13195';
const ISSUE_API = 'https://api.github.com/repos/whatwg/html/issues/13195';
const OWN_API = 'https://api.github.com/repos/markuplint/markuplint/issues/5011';

const proposal: UpstreamEntry = { kind: 'proposal', url: PR, issue: 5011 };
const section: UpstreamEntry = { kind: 'section', section: 'https://w3c.github.io/html-aam/#el-h1-h6', issue: 5014 };

const json = (body: Record<string, unknown>): PageResult => ({ status: 'ok', html: JSON.stringify(body) });
const open = json({ state: 'open', state_reason: null });
const results = (entries: Record<string, PageResult>) => new Map(Object.entries(entries));

describe('apiUrlOf', () => {
	test('[upstream-001] turns a pull request and an issue of GitHub into the URL of the API', () => {
		expect(apiUrlOf(PR)).toBe(PR_API);
		expect(apiUrlOf(ISSUE)).toBe(ISSUE_API);
	});

	test('[upstream-002] reads nothing else as a GitHub resource', () => {
		expect(apiUrlOf('https://example.com/whatwg/html/pull/1')).toBeNull();
		expect(apiUrlOf('https://github.com/whatwg/html/pull/1/files')).toBeNull();
		expect(apiUrlOf('https://github.com/whatwg/html/discussions/1')).toBeNull();
	});
});

describe('upstreamUrls', () => {
	test('[upstream-003] lists the proposal and the tracking issue of each entry once', () => {
		const second: UpstreamEntry = { kind: 'proposal', url: ISSUE, issue: 5011 };
		expect(upstreamUrls([proposal, second, section])).toStrictEqual([
			PR_API,
			OWN_API,
			ISSUE_API,
			'https://api.github.com/repos/markuplint/markuplint/issues/5014',
		]);
	});
});

describe('checkUpstream', () => {
	test('[upstream-004] reports nothing while the proposal and the tracking issue are open', () => {
		expect(checkUpstream([proposal], results({ [PR_API]: open, [OWN_API]: open }))).toStrictEqual([]);
	});

	test('[upstream-005] reports a pull request that was merged, naming the issue that tracks it', () => {
		const merged = json({
			state: 'closed',
			state_reason: null,
			pull_request: { merged_at: '2026-12-10T00:00:00Z' },
		});
		const problems = checkUpstream([proposal], results({ [PR_API]: merged, [OWN_API]: open }));
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-settled',
				citation: null,
				message: `#5011 tracks ${PR}, which was merged. Review #5011 against what was merged.`,
			},
		]);
	});

	test('[upstream-006] tells a pull request closed without merging from a merged one', () => {
		const closed = json({ state: 'closed', state_reason: null, pull_request: { merged_at: null } });
		const [problem] = checkUpstream([proposal], results({ [PR_API]: closed, [OWN_API]: open }));
		expect(problem?.message).toBe(`#5011 tracks ${PR}, which was closed without being merged. Review #5011.`);
	});

	test('[upstream-007] tells an issue closed as completed from one closed as not planned', () => {
		const entry: UpstreamEntry = { kind: 'proposal', url: ISSUE, issue: 5010 };
		const own = 'https://api.github.com/repos/markuplint/markuplint/issues/5010';
		const completed = json({ state: 'closed', state_reason: 'completed' });
		const notPlanned = json({ state: 'closed', state_reason: 'not_planned' });
		const [a] = checkUpstream([entry], results({ [ISSUE_API]: completed, [own]: open }));
		const [b] = checkUpstream([entry], results({ [ISSUE_API]: notPlanned, [own]: open }));
		expect(a?.message).toBe(`#5010 tracks ${ISSUE}, which was closed as completed. Review #5010.`);
		expect(b?.message).toBe(`#5010 tracks ${ISSUE}, which was closed as not planned. Review #5010.`);
	});

	test('[upstream-008] reports an entry whose tracking issue is closed, so that the list is cleaned', () => {
		const closed = json({ state: 'closed', state_reason: 'completed' });
		const problems = checkUpstream([proposal], results({ [PR_API]: open, [OWN_API]: closed }));
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#5011 is closed, but UPSTREAM_TRACKING still tracks ${PR}. Remove the entry from scripts/spec-citations/upstream.ts.`,
			},
		]);
	});

	test('[upstream-009] reports a section entry whose tracking issue is closed', () => {
		const own = 'https://api.github.com/repos/markuplint/markuplint/issues/5014';
		const problems = checkUpstream(
			[section],
			results({ [own]: json({ state: 'closed', state_reason: 'completed' }) }),
		);
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message:
					'#5014 is closed, but UPSTREAM_TRACKING still tracks https://w3c.github.io/html-aam/#el-h1-h6. Remove the entry from scripts/spec-citations/upstream.ts.',
			},
		]);
	});

	test('[upstream-010] reports a resource that could not be read as a failure to fetch, not as a state', () => {
		const problems = checkUpstream(
			[proposal],
			results({ [PR_API]: { status: 'failed', message: 'HTTP 403' }, [OWN_API]: open }),
		);
		expect(problems).toStrictEqual([{ kind: 'fetch-failed', citation: null, message: `${PR_API}: HTTP 403` }]);
	});

	test('[upstream-011] reports a response that is not the JSON of the API as a failure to fetch', () => {
		const problems = checkUpstream(
			[proposal],
			results({ [PR_API]: { status: 'ok', html: '<html>rate limited</html>' }, [OWN_API]: open }),
		);
		expect(problems).toStrictEqual([
			{ kind: 'fetch-failed', citation: null, message: `${PR_API}: the response is not the JSON of the API` },
		]);
	});

	test('[upstream-012] reports a resource that was not fetched at all as a failure to fetch', () => {
		const problems = checkUpstream([proposal], results({ [OWN_API]: open }));
		expect(problems).toStrictEqual([{ kind: 'fetch-failed', citation: null, message: `${PR_API}: not fetched` }]);
	});

	test('[upstream-017] reports a proposal that the API no longer finds as an entry to remove, not as a failure to fetch', () => {
		const problems = checkUpstream(
			[proposal],
			results({ [PR_API]: { status: 'failed', message: 'HTTP 404', permanent: true }, [OWN_API]: open }),
		);
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#5011 tracks ${PR}, which the API of GitHub no longer finds (HTTP 404). Remove the entry from scripts/spec-citations/upstream.ts.`,
			},
		]);
	});

	test('[upstream-018] reports a tracking issue that the API no longer finds as an entry to remove', () => {
		const problems = checkUpstream(
			[proposal],
			results({ [PR_API]: open, [OWN_API]: { status: 'failed', message: 'HTTP 410', permanent: true } }),
		);
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#5011 no longer exists (HTTP 410), but UPSTREAM_TRACKING still tracks ${PR}. Remove the entry from scripts/spec-citations/upstream.ts.`,
			},
		]);
	});

	test('[upstream-013] reports a closed tracking issue once, naming every entry it still tracks', () => {
		const second: UpstreamEntry = {
			kind: 'proposal',
			url: 'https://github.com/whatwg/html/pull/13153',
			issue: 5011,
		};
		const closed = json({ state: 'closed', state_reason: 'completed' });
		const problems = checkUpstream(
			[proposal, second],
			results({
				[PR_API]: open,
				'https://api.github.com/repos/whatwg/html/issues/13153': open,
				[OWN_API]: closed,
			}),
		);
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#5011 is closed, but UPSTREAM_TRACKING still tracks ${PR}, https://github.com/whatwg/html/pull/13153. Remove the entries from scripts/spec-citations/upstream.ts.`,
			},
		]);
	});
});

describe('trackedSections', () => {
	test('[upstream-014] maps the section of an entry to the issue that tracks it', () => {
		expect(trackedSections([proposal, section])).toStrictEqual(
			new Map([['https://w3c.github.io/html-aam/#el-h1-h6', 5014]]),
		);
	});
});

describe('UPSTREAM_TRACKING', () => {
	const whatOf = (entry: UpstreamEntry) => (entry.kind === 'proposal' ? entry.url : entry.section);

	test('[upstream-015] has no entry twice, and a positive issue number in each', () => {
		const keys = UPSTREAM_TRACKING.map(entry => `${whatOf(entry)} ${entry.issue}`);
		expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toStrictEqual([]);
		expect(UPSTREAM_TRACKING.filter(entry => !Number.isInteger(entry.issue) || entry.issue <= 0)).toStrictEqual([]);
	});

	test('[upstream-016] reads every proposal through the API, and gives every section a fragment', () => {
		const proposals = UPSTREAM_TRACKING.filter(entry => entry.kind === 'proposal');
		const sections = UPSTREAM_TRACKING.filter(entry => entry.kind === 'section');
		expect(proposals.filter(entry => apiUrlOf(whatOf(entry)) === null)).toStrictEqual([]);
		expect(sections.filter(entry => !/^https:\/\/[^#]+#[^#]+$/.test(whatOf(entry)))).toStrictEqual([]);
	});

	test('[upstream-019] reads whether an issue is open, and says nothing of a response it cannot read', () => {
		expect(isOpen(open)).toBe(true);
		expect(isOpen(json({ state: 'closed', state_reason: 'completed' }))).toBe(false);
		expect(isOpen({ status: 'failed', message: 'HTTP 403' })).toBe(null);
		expect(isOpen({ status: 'ok', html: 'not json' })).toBe(null);
		expect(isOpen(results({}).get(OWN_API))).toBe(null);
	});
});
