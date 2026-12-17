import type { PageResult, Problem } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

/**
 * The proposals of the HTML Standard that nothing of markuplint follows.
 *
 * `UPSTREAM_TRACKING` (`upstream.ts`) follows the proposals that a tracking issue waits for, but a proposal enters
 * that list only when someone happened to read it. The WHATWG gives every proposal on its way into the HTML Standard
 * a label of its stage (`stage: 0` to `stage: 4`, the Staging process of the WHATWG), so the open issues with one of
 * them are the proposals there are. One that `UPSTREAM_TRACKING` does not name and `PROPOSALS_REVIEWED` does not
 * either is reported, every run, until one of the two lists names it.
 *
 * Only the HTML Standard is read: the other specifications that the data follows (SVG, MathML, WAI-ARIA, the drafts of
 * the CSSWG) give their proposals no such label. What they add is noticed once it is published: an element or an
 * attribute by the comparison with the catalogs (`catalogs.ts`), a reworded passage by the lock.
 *
 * @see https://whatwg.org/stages
 */

/** A proposal that was read and needs no tracking issue, with the reason. */
export type ReviewedProposal = { readonly url: string; readonly reason: string };

/** The proposals that were read and need no tracking issue. */
export const PROPOSALS_REVIEWED: readonly ReviewedProposal[] = [
	{
		url: 'https://github.com/whatwg/html/issues/10432',
		reason: 'AsyncContext in the event loop and the APIs: a script behavior, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/11040',
		reason: 'An accessor of the ElementInternals of a custom element: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/11478',
		reason: 'The OpaqueRange interface: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/11523',
		reason: 'Removing XSLT processing: no element, attribute or content model of HTML changes',
	},
	{
		url: 'https://github.com/whatwg/html/issues/11819',
		reason: 'Deferring the commit of a navigation: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/11914',
		reason: 'A form of `customElements.define`: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/12150',
		reason: 'Behaviors that a custom element takes through `attachInternals`: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/12475',
		reason: 'Offsets of AbstractRange: a script API, no markup',
	},
	{
		url: 'https://github.com/whatwg/html/issues/13198',
		reason: 'A mutation observer aligned with the parser: a script API, no markup',
	},
];

/** The labels of the stages of the Staging process of the WHATWG, as the repository of the HTML Standard names them. */
const STAGE_LABELS = ['stage: 0', 'stage: 1', 'stage: 2', 'stage: 3', 'stage: 4'] as const;

/** The size of one page of the API of GitHub, which is also its largest. */
const PAGE_SIZE = 100;

/** The most pages of one stage that are read; a stage past it is reported as not read whole. */
const MAX_PAGES = 10;

/** The URL of one page of the list of a stage; the first page has no number, as `proposalListUrls` gives it. */
function pageUrl(label: string, page: number): string {
	return `https://api.github.com/repos/whatwg/html/issues?state=open&per_page=${PAGE_SIZE}&labels=${encodeURIComponent(label)}${page === 1 ? '' : `&page=${page}`}`;
}

/**
 * The URLs of the API of GitHub that list the open issues of each stage: the first page of each. A full page asks
 * for the next (`nextProposalPages`).
 *
 * @returns One URL for each stage
 */
export function proposalListUrls(): string[] {
	return STAGE_LABELS.map(label => pageUrl(label, 1));
}

type Listed = { readonly url: string; readonly title: string; readonly stage: string };
type Page = { readonly items: readonly Listed[]; readonly full: boolean };

/**
 * Reads one page of a list, or returns why it cannot be read.
 *
 * The `catch` does not guard with `isFatalError()`, deliberately: the `try` holds `JSON.parse` of a body that came over
 * the network and nothing else.
 */
function readPage(result: PageResult | undefined, stage: string): Page | string {
	if (result === undefined) {
		return 'not fetched';
	}
	if (result.status === 'failed') {
		return result.message;
	}
	let data: unknown;
	try {
		data = JSON.parse(result.html);
	} catch {
		return 'the response is not the JSON of the API';
	}
	if (!Array.isArray(data)) {
		return 'the response is not a list of issues';
	}
	const items = data.flatMap(item => {
		const record = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
		const url = record['html_url'];
		const title = record['title'];
		return typeof url === 'string' ? [{ url, title: typeof title === 'string' ? title : '', stage }] : [];
	});
	return { items, full: data.length >= PAGE_SIZE };
}

/**
 * Walks the pages of one stage that `results` holds.
 *
 * @returns The proposals, the URL of the page that is to be fetched next (`null` when the list was read to its end),
 *   or why it cannot be read
 */
function walkStage(
	results: ReadonlyMap<string, PageResult>,
	label: string,
): { readonly items: readonly Listed[]; readonly next: string | null } | { readonly failed: string } {
	const items: Listed[] = [];
	for (let page = 1; page <= MAX_PAGES; page++) {
		const url = pageUrl(label, page);
		if (page > 1 && !results.has(url)) {
			return { items, next: url };
		}
		const read = readPage(results.get(url), label);
		if (typeof read === 'string') {
			return { failed: `${url}: ${read}` };
		}
		items.push(...read.items);
		if (!read.full) {
			return { items, next: null };
		}
	}
	return { failed: `${pageUrl(label, 1)}: the list runs past ${MAX_PAGES} pages, which are all that is read` };
}

/**
 * The pages to fetch after the ones that `results` holds: the next page of each stage whose last page was full.
 *
 * @param results - What the API gave so far
 * @returns The URLs, none when every list was read to its end or could not be read
 */
export function nextProposalPages(results: ReadonlyMap<string, PageResult>): string[] {
	return STAGE_LABELS.flatMap(label => {
		const walked = walkStage(results, label);
		return 'next' in walked && walked.next !== null ? [walked.next] : [];
	});
}

/**
 * Compares the open proposals with the lists that name them.
 *
 * @param results - What the API gave for the URLs of `proposalListUrls` and `nextProposalPages`
 * @param tracked - The upstream entries: a proposal that one names is followed
 * @param reviewed - The proposals that need no tracking issue
 * @returns `upstream-untracked` for each proposal that no list names, `upstream-entry-stale` for a reviewed proposal
 *   that no stage lists any more, and `fetch-failed` for a list that could not be read whole (no entry is judged
 *   stale then)
 */
export function checkProposals(
	results: ReadonlyMap<string, PageResult>,
	tracked: readonly UpstreamEntry[],
	reviewed: readonly ReviewedProposal[],
): Problem[] {
	const problems: Problem[] = [];
	const listed = new Map<string, Listed>();
	let complete = true;
	for (const label of STAGE_LABELS) {
		const walked = walkStage(results, label);
		if ('failed' in walked || walked.next !== null) {
			complete = false;
			problems.push({
				kind: 'fetch-failed',
				citation: null,
				message: 'failed' in walked ? walked.failed : `${walked.next}: not fetched`,
			});
			continue;
		}
		for (const item of walked.items) {
			listed.set(item.url, item);
		}
	}

	const named = new Set([
		...tracked.flatMap(entry => (entry.kind === 'proposal' ? [entry.url] : [])),
		...reviewed.map(entry => entry.url),
	]);
	// The stage is a label of the issue of a proposal, and UPSTREAM_TRACKING follows the pull request that settles it
	// when there is one: the two are not linked in what the API gives, so the issue is listed beside the pull request
	// (as `whatwg/html#13153` is). A pull request that carries a label itself is a proposal like an issue.
	// The title is put in a code span: it may hold `#123` or `@name`, which GitHub would link or mention.
	for (const item of listed.values()) {
		if (!named.has(item.url)) {
			problems.push({
				kind: 'upstream-untracked',
				citation: null,
				message: `${item.url} (\`${item.stage}\`, \`${item.title.replaceAll('`', "'")}\`) is a proposal that neither UPSTREAM_TRACKING (scripts/spec-citations/upstream.ts, with a tracking issue) nor PROPOSALS_REVIEWED (scripts/spec-citations/proposals.ts, with the reason it needs none) names. When an entry follows the pull request of this proposal, add this URL with the same issue beside it.`,
				// The title may be reworded while the proposal is the same.
				subject: item.url,
			});
		}
	}
	if (complete) {
		for (const entry of reviewed) {
			if (!listed.has(entry.url)) {
				problems.push({
					kind: 'upstream-entry-stale',
					citation: null,
					message: `PROPOSALS_REVIEWED names ${entry.url}, which no open stage of the HTML Standard lists any more. Remove the entry from scripts/spec-citations/proposals.ts.`,
				});
			}
		}
	}
	return problems;
}
