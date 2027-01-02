import type { PageResult, Problem } from './types.ts';

/**
 * What a tracking issue of markuplint waits for.
 *
 * - `proposal`: a pull request or an issue upstream (of a specification, of a parser) that the issue's change
 *   depends on, a report of a defect of a specification included. Once it is merged or closed, the issue can be
 *   settled, so the weekly report names it.
 * - `section`: a section that the lock holds, or will hold once the `spec-check` skill refreshes it. A change of
 *   it is reported as `section-changed` as for any citation; the entry only names
 *   the issue that tracks it in that report.
 */
export type UpstreamEntry =
	| { readonly kind: 'proposal'; readonly url: string; readonly issue: number }
	| { readonly kind: 'section'; readonly section: string; readonly issue: number };

/**
 * The upstream state that the open tracking issues of markuplint wait for.
 *
 * The citation watch reads a passage of a specification once it is published; it does not see a proposal that is
 * still a pull request or an issue of the specification's repository, so each of these issues would be settled only
 * when someone happened to look. `checkUpstream` reads the state of each URL through the API of GitHub every week
 * and reports a proposal that is no longer open, naming the issue that tracks it. The issue does not wait idle: it
 * owns the markup of the proposal from the start, in the data with `experimental` (`generator/bcd.ts` of
 * `@markuplint/html-spec`), and carries a checklist to its close (`spec-check` skill, step 2, "Tracked"). It stays
 * open until a maintainer settles it (its `How` is the change to make), and its entry is removed here then, or the
 * report says the entry is stale.
 *
 * A change to the list: add the entry with the issue that opens the tracking, and remove it when that issue closes.
 * Nothing else has to change with it: no spec pins the list, and an entry that has done its work is reported
 * (`upstream-entry-stale`: its issue is closed, or a `section` that nothing cites any more).
 *
 * The `#N` of the messages are left to link, on purpose: each report puts a reference on the tracking issue it names,
 * which is how a maintainer of that issue sees the proposal settle.
 *
 * - #5009 also depends on a change of parse5, which no entry follows (the parse5 pull request of #2069 is another
 *   change, to how `<select>` is read). When the HTML Standard's pull request is reported as merged, look for the
 *   parse5 side by hand.
 *
 * @see https://docs.github.com/en/rest/issues/issues#get-an-issue — `state`, `state_reason` and `pull_request.merged_at`
 */
export const UPSTREAM_TRACKING: readonly UpstreamEntry[] = [
	// `defaultindeterminate` of `<input type=checkbox>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/13224', issue: 5008 },
	// `<input>` allowed in `<select>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/13243', issue: 5009 },
	// Declarative fragment includes with `<template for src>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/13195', issue: 5010 },
	// Split view of `window.open()` and a `windowfeatures` attribute.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/13153', issue: 5011 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/13245', issue: 5011 },
	// parse5 reading `<select>` as the HTML Standard is going to.
	{ kind: 'proposal', url: 'https://github.com/inikulin/parse5/pull/1610', issue: 2069 },
	// An inline 3D model, the `<model>` element, which the data has from the Immersive Web CG report.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10901', issue: 5201 },
	// Priority and destructiveness of `<button>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12615', issue: 5158 },
	// An empty specifier in import maps.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12598', issue: 5159 },
	// Localized time formatting without JavaScript.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12591', issue: 5160 },
	// DOM Localization.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12584', issue: 5161 },
	// `command="toggle-overscroll"`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12273', issue: 5162 },
	// The `<toolbar>` element, which the data has from the explainer of Open UI (the sections it cites).
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12255', issue: 5163 },
	{ kind: 'section', section: 'https://open-ui.org/components/toolbar.explainer/#new-toolbar-element', issue: 5163 },
	{ kind: 'section', section: 'https://open-ui.org/components/toolbar.explainer/#naming', issue: 5163 },
	// Slotted `<option>` elements in `<select>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/11535', issue: 5164 },
	// Fragment references in `<link href>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/11019', issue: 5165 },
	// `interestfor` (Interest Invokers), which the data has from the explainer.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10309', issue: 5166 },
	// A custom dictionary of spellcheck.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/12590', issue: 5167 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/12388', issue: 5167 },
	// The `<poster>` element of `<video>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/12585', issue: 5168 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10378', issue: 5168 },
	// The sections of the preview of the pull request that the data cites for the element and for the content model of `video`.
	{ kind: 'section', section: 'https://whatpr.org/html/12585/media.html#the-poster-element', issue: 5168 },
	{ kind: 'section', section: 'https://whatpr.org/html/12585/media.html#the-video-element', issue: 5168 },
	// `focusgroup`, which the data has from the explainer.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/11641', issue: 5169 },
	// Style module imports with `<link>`.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10673', issue: 5170 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/12860', issue: 5170 },
	// The menu elements.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/11729', issue: 5171 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/12011', issue: 5171 },
	// The sections of the preview of the pull request that the data cites for the six elements, for the elements it changes and for
	// the attributes that `menuitem` shares with `button`.
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-menubar-element',
		issue: 5171,
	},
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-menulist-element',
		issue: 5171,
	},
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-submenu-element',
		issue: 5171,
	},
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-menuitem-element',
		issue: 5171,
	},
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-menuitemcheckbox-element',
		issue: 5171,
	},
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/interactive-elements.html#the-menuitemradio-element',
		issue: 5171,
	},
	{ kind: 'section', section: 'https://whatpr.org/html/12011/grouping-content.html#the-div-element', issue: 5171 },
	{ kind: 'section', section: 'https://whatpr.org/html/12011/form-elements.html#the-fieldset-element', issue: 5171 },
	{ kind: 'section', section: 'https://whatpr.org/html/12011/form-elements.html#the-legend-element', issue: 5171 },
	{
		kind: 'section',
		section: 'https://whatpr.org/html/12011/text-level-semantics.html#the-span-element',
		issue: 5171,
	},
	{ kind: 'section', section: 'https://whatpr.org/html/12011/popover.html#attr-command', issue: 5171 },
	{ kind: 'section', section: 'https://whatpr.org/html/12011/popover.html#attr-commandfor', issue: 5171 },
	// Reference Target: `shadowrootreferencetarget` of `template`, whose normative text is the pull request.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10707', issue: 5172 },
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/10995', issue: 5172 },
	// HTML-in-Canvas.
	{ kind: 'proposal', url: 'https://github.com/whatwg/html/issues/10650', issue: 5173 },
	// The `for` of the animation event attributes in SVG 2 naming `discard` (`CATALOG_EXCEPTIONS` of `catalogs.ts`).
	{ kind: 'proposal', url: 'https://github.com/w3c/svgwg/issues/1290', issue: 5216 },
	// The conditions of a valid `iframe[csp]` value accepting CR, LF and trailing white space (`checkRequiredCSP`).
	{ kind: 'proposal', url: 'https://github.com/w3c/webappsec-cspee/issues/45', issue: 5219 },
	// HTML-AAM's mapping of h1–h6.
	{ kind: 'section', section: 'https://w3c.github.io/html-aam/#el-h1-h6', issue: 5014 },
	// The Astro compiler dropping what follows an end tag that no element is open for, as the second `</div>` of
	// `<div is:raw><div>a</div></div>` is to it (`@markuplint/astro-parser`).
	{ kind: 'proposal', url: 'https://github.com/withastro/compiler-rs/issues/270', issue: 5673 },
];

const OWN_REPOSITORY = 'markuplint/markuplint';

const API = 'https://api.github.com/repos/';

/** The URL of the API for a pull request or an issue of GitHub, or `null` for any other URL. */
export function apiUrlOf(url: string): string | null {
	const match = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:pull|issues)\/(\d+)$/.exec(url);
	return match === null ? null : `${API}${match[1]}/issues/${match[2]}`;
}

/**
 * The URL of the API for an issue of markuplint.
 *
 * @param issue - The number of the issue
 * @returns The URL that `fetchUpstream` reads
 */
export function ownIssueUrl(issue: number): string {
	return `${API}${OWN_REPOSITORY}/issues/${issue}`;
}

/** The URLs of the API to read for the entries: each proposal, and each issue that tracks, once. */
export function upstreamUrls(entries: readonly UpstreamEntry[]): string[] {
	const urls = new Set<string>();
	for (const entry of entries) {
		if (entry.kind === 'proposal') {
			const api = apiUrlOf(entry.url);
			if (api !== null) {
				urls.add(api);
			}
		}
		urls.add(ownIssueUrl(entry.issue));
	}
	return [...urls];
}

/** The sections of the entries, with the issue that tracks each. */
export function trackedSections(entries: readonly UpstreamEntry[]): ReadonlyMap<string, number> {
	const sections = new Map<string, number>();
	for (const entry of entries) {
		if (entry.kind === 'section') {
			sections.set(entry.section, entry.issue);
		}
	}
	return sections;
}

type State = {
	readonly open: boolean;
	/** `null` when the resource is an issue, not a pull request. */
	readonly merged: boolean | null;
	readonly reason: string | null;
};

/**
 * Reads the body of the API for an issue or a pull request, or returns the reason it cannot be read.
 *
 * The `catch` below does not guard with `isFatalError()`, deliberately: the `try` holds `JSON.parse` of a body that
 * came over the network and nothing else, so the `SyntaxError` it catches is the body's (a proxy's or a rate
 * limit's HTML page), not an invariant of our own code being broken.
 */
function readState(
	result: PageResult | undefined,
): { readonly state: State } | { readonly reason: string } | { readonly gone: string } {
	if (result === undefined) {
		return { reason: 'not fetched' };
	}
	if (result.status === 'failed') {
		return result.permanent === true ? { gone: result.message } : { reason: result.message };
	}
	let data: unknown;
	try {
		data = JSON.parse(result.html);
	} catch {
		return { reason: 'the response is not the JSON of the API' };
	}
	const body = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
	const state = body?.['state'];
	if (body === null || (state !== 'open' && state !== 'closed')) {
		return { reason: 'the response is not the JSON of the API' };
	}
	const pull = body['pull_request'];
	const mergedAt =
		typeof pull === 'object' && pull !== null ? (pull as Record<string, unknown>)['merged_at'] : undefined;
	const reason = body['state_reason'];
	return {
		state: {
			open: state === 'open',
			merged: typeof pull === 'object' && pull !== null ? typeof mergedAt === 'string' : null,
			reason: typeof reason === 'string' ? reason : null,
		},
	};
}

/**
 * Whether an issue is open, by what the API gave for it.
 *
 * @param result - The response for the URL of the issue
 * @returns `true` or `false`, or `null` when the response could not be read (its failure is reported where the URL
 *   was asked for)
 */
export function isOpen(result: PageResult | undefined): boolean | null {
	const state = readState(result);
	return 'state' in state ? state.state.open : null;
}

/** How a proposal ended, as the sentence of the report says it. */
function endOf(state: State): string {
	if (state.merged === true) {
		return 'was merged';
	}
	if (state.merged === false) {
		return 'was closed without being merged';
	}
	if (state.reason === 'completed') {
		return 'was closed as completed';
	}
	return state.reason === 'not_planned' ? 'was closed as not planned' : 'was closed';
}

/**
 * Compares the entries with the state that the API gave for them.
 *
 * - A proposal that is no longer open is `upstream-settled`; that is the signal the tracking issue waits for. Merging
 *   and closing are told apart because a closed proposal is not an adopted one, so the report says only what
 *   happened and that the issue is to be reviewed.
 * - A tracking issue that is closed is `upstream-entry-stale`: the entry watches for nothing, and every proposal
 *   settled would be reported for good.
 * - A proposal or a tracking issue that the API says is gone (404, 410: deleted, or a repository that moved) is
 *   `upstream-entry-stale` too, not a failure to fetch: it would fail every run for good, and the run is retried.
 * - What else could not be read is `fetch-failed`, once per URL, and is never taken for an open proposal.
 *
 * These findings are not passages that changed, so they are reported on every run until the entry is removed, as
 * the index of the HTML Standard is: refreshing the lock does not silence them.
 */
export function checkUpstream(entries: readonly UpstreamEntry[], results: ReadonlyMap<string, PageResult>): Problem[] {
	const problems: Problem[] = [];
	const failed = new Set<string>();
	/** What the API said is gone, by URL, with the status. */
	const gone = new Map<string, string>();
	const read = (url: string) => {
		const state = readState(results.get(url));
		if ('reason' in state && !failed.has(url)) {
			failed.add(url);
			problems.push({ kind: 'fetch-failed', citation: null, message: `${url}: ${state.reason}` });
		}
		if ('gone' in state) {
			gone.set(url, state.gone);
		}
		return 'state' in state ? state.state : null;
	};

	const trackedBy = new Map<number, string[]>();
	for (const entry of entries) {
		const what = entry.kind === 'proposal' ? entry.url : entry.section;
		trackedBy.set(entry.issue, [...(trackedBy.get(entry.issue) ?? []), what]);
		if (entry.kind === 'proposal') {
			const api = apiUrlOf(entry.url);
			const state = api === null ? null : read(api);
			if (api !== null && gone.has(api)) {
				problems.push({
					kind: 'upstream-entry-stale',
					citation: null,
					message: `#${entry.issue} tracks ${entry.url}, which the API of GitHub no longer finds (${gone.get(api)}). Remove the entry from scripts/spec-citations/upstream.ts.`,
				});
			}
			if (state !== null && !state.open) {
				problems.push({
					kind: 'upstream-settled',
					citation: null,
					message: `#${entry.issue} tracks ${entry.url}, which ${endOf(state)}. Review #${entry.issue}${state.merged === true ? ' against what was merged' : ''}.`,
				});
			}
		}
	}

	// One finding per tracking issue, naming everything it still tracks: an issue with two entries is not two stale issues.
	for (const [issue, whats] of trackedBy) {
		const ownUrl = ownIssueUrl(issue);
		const own = read(ownUrl);
		if (gone.has(ownUrl)) {
			problems.push({
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#${issue} no longer exists (${gone.get(ownUrl)}), but UPSTREAM_TRACKING still tracks ${whats.join(', ')}. Remove ${whats.length === 1 ? 'the entry' : 'the entries'} from scripts/spec-citations/upstream.ts.`,
			});
		}
		if (own !== null && !own.open) {
			problems.push({
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#${issue} is closed, but UPSTREAM_TRACKING still tracks ${whats.join(', ')}. Remove ${whats.length === 1 ? 'the entry' : 'the entries'} from scripts/spec-citations/upstream.ts.`,
			});
		}
	}
	return problems;
}
