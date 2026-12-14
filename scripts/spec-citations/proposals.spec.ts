import { describe, expect, test } from 'vitest';

import type { ReviewedProposal } from './proposals.ts';
import type { PageResult } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { checkProposals, nextProposalPages, PROPOSALS_REVIEWED, proposalListUrls } from './proposals.ts';
import { UPSTREAM_TRACKING } from './upstream.ts';

const STAGE_0 = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%200';
const STAGE_1 = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%201';
const STAGE_2 = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%202';
const STAGE_3 = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%203';
const STAGE_4 = 'https://api.github.com/repos/whatwg/html/issues?state=open&per_page=100&labels=stage%3A%204';

const issue = (n: number) => ({ html_url: `https://github.com/whatwg/html/issues/${n}`, title: `Proposal ${n}` });
const ok = (body: unknown): PageResult => ({ status: 'ok', html: JSON.stringify(body) });

/** Every stage listed, empty but for the ones given. */
function results(lists: Readonly<Record<string, readonly unknown[]>>): Map<string, PageResult> {
	return new Map([
		[STAGE_0, ok(lists[STAGE_0] ?? [])],
		[STAGE_1, ok(lists[STAGE_1] ?? [])],
		[STAGE_2, ok(lists[STAGE_2] ?? [])],
		[STAGE_3, ok(lists[STAGE_3] ?? [])],
		[STAGE_4, ok(lists[STAGE_4] ?? [])],
	]);
}

describe('proposalListUrls', () => {
	test('[proposals-001] asks the API of GitHub for the open issues of each stage of the HTML Standard', () => {
		expect(proposalListUrls()).toStrictEqual([STAGE_0, STAGE_1, STAGE_2, STAGE_3, STAGE_4]);
	});
});

describe('checkProposals', () => {
	test('[proposals-002] reports a proposal that neither an upstream entry nor the reviewed list names', () => {
		const tracked: UpstreamEntry[] = [
			{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/1', issue: 9 },
		];
		const reviewed: ReviewedProposal[] = [{ url: 'https://github.com/whatwg/html/issues/2', reason: 'r' }];
		const problems = checkProposals(results({ [STAGE_2]: [issue(1), issue(2), issue(3)] }), tracked, reviewed);
		expect(problems.map(p => p.kind)).toStrictEqual(['upstream-untracked']);
		expect(problems[0]?.message).toContain('https://github.com/whatwg/html/issues/3');
		expect(problems[0]?.message).toContain('stage: 2');
		expect(problems[0]?.subject).toBe('https://github.com/whatwg/html/issues/3');
	});

	test('[proposals-003] reports a reviewed proposal that no stage lists any more', () => {
		const reviewed: ReviewedProposal[] = [{ url: 'https://github.com/whatwg/html/issues/2', reason: 'r' }];
		const problems = checkProposals(results({}), [], reviewed);
		expect(problems.map(p => p.kind)).toStrictEqual(['upstream-entry-stale']);
	});

	test('[proposals-004] turns a list that could not be read into a failure to fetch, and judges no entry stale then', () => {
		const reviewed: ReviewedProposal[] = [{ url: 'https://github.com/whatwg/html/issues/2', reason: 'r' }];
		const lists = results({});
		lists.set(STAGE_3, { status: 'failed', message: 'HTTP 403' });
		const problems = checkProposals(lists, [], reviewed);
		expect(problems.map(p => p.kind)).toStrictEqual(['fetch-failed']);
	});

	test('[proposals-005] reads a body that is not a list as a failure to fetch', () => {
		const lists = results({});
		lists.set(STAGE_1, ok({ message: 'rate limited' }));
		expect(checkProposals(lists, [], []).map(p => p.kind)).toStrictEqual(['fetch-failed']);
	});

	test('[proposals-006] reports the next page of a full page as not fetched, as it may hide a proposal', () => {
		const many = Array.from({ length: 100 }, (_, i) => issue(1000 + i));
		const reviewed = many.map(item => ({ url: item.html_url, reason: 'r' }));
		const problems = checkProposals(results({ [STAGE_4]: many }), [], reviewed);
		expect(problems.map(p => p.message)).toStrictEqual([`${STAGE_4}&page=2: not fetched`]);
		expect(nextProposalPages(results({ [STAGE_4]: many }))).toStrictEqual([`${STAGE_4}&page=2`]);
	});

	test('[proposals-007] reads the pages of a stage to the first one that is not full', () => {
		const many = Array.from({ length: 100 }, (_, i) => issue(1000 + i));
		const lists = results({ [STAGE_4]: many });
		lists.set(`${STAGE_4}&page=2`, ok([issue(2000)]));
		const reviewed = many.map(item => ({ url: item.html_url, reason: 'r' }));
		expect(nextProposalPages(lists)).toStrictEqual([]);
		const problems = checkProposals(lists, [], reviewed);
		expect(problems.map(p => p.subject)).toStrictEqual(['https://github.com/whatwg/html/issues/2000']);
	});

	test('[proposals-008] reads a body that is not JSON, and a list that was not fetched, as failures to fetch', () => {
		const lists = results({});
		lists.set(STAGE_0, { status: 'ok', html: '<html>proxy</html>' });
		lists.delete(STAGE_4);
		const problems = checkProposals(lists, [], []);
		expect(problems.map(p => p.message)).toStrictEqual([
			`${STAGE_0}: the response is not the JSON of the API`,
			`${STAGE_4}: not fetched`,
		]);
	});

	test('[proposals-009] skips an item without a URL, and puts a title with a backtick in a code span whole', () => {
		const problems = checkProposals(
			results({
				[STAGE_1]: [
					{ title: 'No URL' },
					{ html_url: 'https://github.com/whatwg/html/issues/5', title: 'The `x` attribute' },
				],
			}),
			[],
			[],
		);
		expect(problems.map(p => p.subject)).toStrictEqual(['https://github.com/whatwg/html/issues/5']);
		expect(problems[0]?.message).toContain("`The 'x' attribute`");
	});

	test('[proposals-010] counts only a proposal entry of the upstream list as tracking', () => {
		const tracked: UpstreamEntry[] = [
			{ kind: 'section', section: 'https://github.com/whatwg/html/issues/6', issue: 9 },
		];
		const problems = checkProposals(results({ [STAGE_2]: [issue(6)] }), tracked, []);
		expect(problems.map(p => p.kind)).toStrictEqual(['upstream-untracked']);
	});

	test('[proposals-011] reports a proposal that two stages list once', () => {
		const problems = checkProposals(results({ [STAGE_1]: [issue(7)], [STAGE_2]: [issue(7)] }), [], []);
		expect(problems.map(p => p.subject)).toStrictEqual(['https://github.com/whatwg/html/issues/7']);
	});
});

describe('PROPOSALS_REVIEWED', () => {
	test('[proposals-012] names each proposal once, and none that UPSTREAM_TRACKING follows', () => {
		const urls = PROPOSALS_REVIEWED.map(entry => entry.url);
		expect(new Set(urls).size).toBe(urls.length);
		const tracked = new Set(UPSTREAM_TRACKING.flatMap(entry => (entry.kind === 'proposal' ? [entry.url] : [])));
		expect(urls.filter(url => tracked.has(url))).toStrictEqual([]);
	});
});
