/**
 * Spec citation monitor (`yarn spec-citations`).
 *
 * A rule's README, source comments and data files cite the specification
 * passage that justifies it. The HTML Living Standard changes every week and
 * nothing else reads the prose a rule quotes, so a rule can keep enforcing a
 * sentence the spec has since reworded or dropped. The tables of how a
 * framework renders a literal (`literalValues`) are read from the framework's
 * code and documentation, which change as often, so they cite both. This script
 * reads every citation, fetches the page (or reads what stands for it, below), and reports what no longer holds.
 * A scheduled workflow (`.github/workflows/spec-citation-watch.yml`) runs it weekly and
 * keeps one Issue with the state (`issue.ts`); a maintainer decides what follows. Nothing is fixed
 * automatically, and no model is involved: every verdict is a string
 * comparison against the fetched page, against the installed css-tree for the csstree syntax reference, or, for
 * the index of the HTML Standard and the catalogs (below), against the data of `@markuplint/html-spec`.
 *
 * Nothing refreshes the lock (below) but a person: `--update`, in the pull request of the `spec-check` skill that
 * answers the changed passages, is what accepts them, so that a change is accepted together with what follows it.
 * The workflow runs with `--check-lock`, which reports the cited sections that the lock lacks and the ones it holds
 * for nothing (`lock-changes.ts` lists them for that pull request). A pull request that touches the script runs the
 * check read-only.
 *
 * What each kind of change of a specification is noticed by:
 *
 * - an element, an attribute or an event handler of the HTML Standard: the tables of its index (`index-tables.ts`)
 *   and the cited sections;
 * - an element or an attribute of another specification: webref (`catalogs.ts`);
 * - an element that only browsers have: BCD (`catalogs.ts`);
 * - an attribute that only BCD has: the data takes it once someone has decided it is an attribute, and the keys with no
 *   decision, the decisions that no key matches and the ones that a signal contradicts are reported (`bcd-review.ts`);
 * - a value or a content model: the cited section, against the lock;
 * - a role or a property of ARIA: its section (`aria.ts`), and `yarn up:gen`, which the workflow runs to report a
 *   regeneration;
 * - a proposal: `UPSTREAM_TRACKING` (`upstream.ts`) and the stages of the HTML Standard (`proposals.ts`).
 *
 * A proposal of another specification is not noticed before it is published (`proposals.ts` says why).
 *
 * Two kinds of check, which differ in what they need:
 *
 * - Against the page alone: the anchor exists, the quoted text is in the cited
 *   section, the `:~:text=` fragment matches, the cited `§` number is the
 *   section's. These hold on a fresh clone and say the citation is wrong. For a
 *   source file of a framework the anchor is the name of a top-level
 *   declaration, and the quoted text is looked up in that declaration. A text
 *   fragment with no `#fragment` is searched in the whole page, which is how a
 *   passage that no heading anchors is cited. A definition (the first line of the
 *   source file of an element, a role or a property of ARIA) that is cited at an
 *   anchor holding only a few words is reported as `anchor-thin`: it would never
 *   show a change.
 * - Against the lock (`spec-citations.lock.json`): the cited passage is not
 *   the one a maintainer last accepted. The lock stores the text, not only a
 *   hash, so the report can show what changed without a second fetch.
 *
 * Exit codes: 0 nothing to report, 1 findings, 2 only fetch failures. A crash
 * also exits 1, so a caller tells it from findings by whether `--report`
 * produced a file: the report is written once every check has run, and before
 * `--update` touches the lock.
 *
 * Citations are collected from the sources of every package (`src/**.ts`
 * comments), from the rules' READMEs and `schema.json`, from the HTML spec data
 * and from the website's hand-written pages; `discover.ts` lists which files and
 * how each is read. Which hosts are watched is fixed in `collect.ts`: the
 * specifications (WHATWG, W3C, IETF and the others it lists), the previews of the
 * pull requests to the HTML Standard, the explainers of Open UI, the
 * documentation sites of the frameworks, and the source files of the listed
 * repositories. A framework that is not in those lists is not monitored, and no
 * check says so.
 *
 * One cited page is not fetched: the syntax reference of the csstree documentation, which `@markuplint/types`
 * cites for the grammar of a CSS type, is drawn by script in the browser and has no section in its HTML. It is
 * read from the installed css-tree, the data that the page draws (`csstree.ts`).
 *
 * One cited page is read from another host: a ReSpec source that is served unrendered (Media Capture and Streams
 * Extensions has no `/TR/` edition) is rendered by the W3C spec generator, and the rendered page is read under the
 * cited URL (`fetch.ts`).
 *
 * The data of `@markuplint/html-spec` is watched as well, and this monitor, which reads the section itself, is what
 * notices that the specification reworded a definition. The first line of each `html-spec/src/spec.*.jsonc` cites the
 * section that defines the element (`definition.ts`), and `coverage.spec.ts` fails for an element of `index.json`
 * whose first line does not name a section that this monitor reads. What nobody writes as a citation is read from
 * `index.json`: the `cite` of an element whose source file is not tracked yet (`elements.ts`), and one section for
 * each role and property of ARIA (`aria.ts`).
 *
 * The index of the HTML Standard is the one page that is watched whole. Every one of its sections is cited by the
 * script itself (`indices.ts`), so that nothing depends on what the code happens to cite, and a section that the page
 * gains is reported. Its tables of elements, attributes, event handler content attributes and element content
 * categories are also compared with the data of `@markuplint/html-spec` (`index-tables.ts`), which is how an element
 * or an event handler that nothing cites yet is noticed. That is the one kind of finding that is not a passage that
 * changed: it is reported on every run until the data, or an entry of `INDEX_EXCEPTIONS` with the specification that
 * defines the feature, answers it, so refreshing the lock does not silence it. The catalogs are compared the same way.
 *
 * Two more things are read that are not a passage of a cited page, and both are reported the same way:
 *
 * - The pull requests and issues of the specifications' repositories that the open tracking issues of markuplint wait
 *   for (`upstream.ts`). A proposal that is merged or closed is reported with the issue that tracks it, and a
 *   tracking issue that is closed with its entry still listed is reported as stale. The API of GitHub is read with the
 *   token of the workflow (`GITHUB_TOKEN`), which `fetch.ts` sends to `api.github.com` alone. A read that fails (a rate
 *   limit, an outage) is a failure to fetch like a page's: exit code 2 when nothing else is found, which the
 *   workflow retries. Without a token (a local run; `GITHUB_TOKEN=$(gh auth token)` gives one) the API allows 60
 *   requests an hour, and each resource is asked for up to three times (`fetchPage` retries a 403 too), so a second
 *   run in the hour may meet the limit: the findings of the upstream state, of the proposals of the HTML Standard
 *   and of the issues of `CATALOG_TRACKED` are then missing from that run, and nothing else is.
 * - The sections that a citation moved to another host with (`MOVED_PREFIXES` in `check.ts`, empty unless a move waits
 *   for the lock's refresh): the lock holds them under the old URL until it has been refreshed, and a
 *   section whose text differs there is a `section-changed` as for any other.
 */
import type { CatalogException, CatalogItem, CatalogTracked } from './catalogs.ts';
import type { MovedPrefix } from './check.ts';
import type { ReviewedProposal } from './proposals.ts';
import type { CollectResult, PageResult, Problem } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { GENERATED_DATA } from './aria.ts';
import { runBCDReview } from './bcd-review.ts';
import { bcdItems, CATALOG_EXCEPTIONS, CATALOG_TRACKED, checkCatalogs, loadWebref } from './catalogs.ts';
import { check, checkMovedEntries, sortProblems } from './check.ts';
import { loadPages, readCsstreeSyntax } from './csstree.ts';
import { collectAll } from './discover.ts';
import { isCliEntry } from './entry.ts';
import { fetchPages } from './fetch.ts';
import { closeParser } from './extract-source.ts';
import { diffLocks, findCitations } from './lock-changes.ts';
import { EMPTY_LOCK, parseLock, serializeLock } from './lockfile.ts';
import { checkProposals, nextProposalPages, proposalListUrls, PROPOSALS_REVIEWED } from './proposals.ts';
import { NOTE_KINDS, renderReport } from './report.ts';
import { isOpen, ownIssueUrl, UPSTREAM_TRACKING, upstreamUrls } from './upstream.ts';

export type CliOptions = {
	readonly update: boolean;
	readonly help: boolean;
	readonly root: string;
	readonly lock: string;
	readonly report?: string;
	readonly reportFull?: string;
	/** Report the sections that the lock lacks or holds for nothing, which `--update` would add or drop. */
	readonly checkLock?: boolean;
	/** Where to write the keys of the findings (`findingKeys`), for `issue.ts`. */
	readonly keys?: string;
};

export type CliDeps = {
	readonly collect: (root: string) => Promise<CollectResult>;
	readonly fetchPages: (urls: Iterable<string>) => Promise<Map<string, PageResult>>;
	/** The proposals and sections that tracking issues wait for (`upstream.ts`). */
	readonly upstream: readonly UpstreamEntry[];
	/** Reads the API of GitHub for the URLs of `upstreamUrls`; the body of each response is `html` of its result. */
	readonly fetchUpstream: (urls: Iterable<string>) => Promise<Map<string, PageResult>>;
	/** The citations that moved to another URL. Left out, `MOVED_PREFIXES`, which is empty while no citation waits for a lock refresh. */
	readonly moved?: readonly MovedPrefix[];
	/**
	 * What the catalogs list (`catalogs.ts`): BCD and webref. Left out, the data is not compared with them, and the
	 * issues of `catalogTracked` are not read.
	 */
	readonly catalogs?: () => Promise<{
		readonly items: readonly CatalogItem[];
		readonly failures: readonly Problem[];
	}>;
	/**
	 * The decisions of whether a key of BCD is an attribute, against the keys that BCD has (`bcd-review.ts`). Left
	 * out, they are not checked.
	 */
	readonly bcdReview?: () => Promise<readonly Problem[]>;
	/** Left out, `CATALOG_EXCEPTIONS`. */
	readonly catalogExceptions?: readonly CatalogException[];
	/** Left out, `CATALOG_TRACKED`. */
	readonly catalogTracked?: readonly CatalogTracked[];
	/**
	 * The proposals of the HTML Standard that need no tracking issue (`proposals.ts`). Left out, the open proposals are
	 * not read.
	 */
	readonly proposals?: readonly ReviewedProposal[];
	/** The places that cite each key, for the sections that `checkLock` finds the lock holding for nothing. */
	readonly findCitations?: (keys: readonly string[]) => Promise<ReadonlyMap<string, readonly string[]>>;
	readonly readText: (path: string) => string | null;
	readonly writeText: (path: string, text: string) => void;
	readonly write: (line: string) => void;
	readonly now: () => string;
};

const USAGE = `Usage: yarn spec-citations [options]

Checks the passages that rules and framework declarations cite against the live specifications,
framework documentation and framework sources, and compares the tables of the index of the HTML Standard
with the data of @markuplint/html-spec.

Options:
  --update              Rewrite the lock file with the sections as they are now
  --report <file>       Write a Markdown report sized for an Issue comment
  --report-full <file>  Write the same report without the size limit
  --lock <file>         Lock file (default: scripts/spec-citations/spec-citations.lock.json)
  --check-lock          Report the cited sections that the lock lacks and the ones it holds for nothing
  --keys <file>         Write the keys of the findings as JSON, for scripts/spec-citations/issue.ts
  --help                Show this help

Exit codes: 0 nothing to report, 1 findings, 2 only fetch failures.
A run that crashes writes no report file; that is how a caller tells a crash from exit code 1.
`;

export function parseCliArgs(argv: readonly string[], root: string): CliOptions {
	const { values } = parseArgs({
		args: [...argv],
		options: {
			update: { type: 'boolean', default: false },
			help: { type: 'boolean', default: false },
			report: { type: 'string' },
			'report-full': { type: 'string' },
			lock: { type: 'string' },
			'check-lock': { type: 'boolean', default: false },
			keys: { type: 'string' },
		},
		strict: true,
	});
	return {
		update: values.update,
		help: values.help,
		root,
		lock: values.lock ?? join(root, 'scripts/spec-citations/spec-citations.lock.json').replaceAll('\\', '/'),
		...(values.report === undefined ? {} : { report: values.report }),
		...(values['report-full'] === undefined ? {} : { reportFull: values['report-full'] }),
		...(values['check-lock'] ? { checkLock: true } : {}),
		...(values.keys === undefined ? {} : { keys: values.keys }),
	};
}

/** Runs the checks and returns the exit code. */
export async function run(options: CliOptions, deps: CliDeps): Promise<number> {
	const collected = await deps.collect(options.root);
	const needed = new Set(
		collected.citations
			.filter(c => c.fragment !== null || c.textDirective !== null || c.quotes.length > 0 || c.secno !== null)
			.map(c => c.page),
	);
	const pages = await deps.fetchPages(needed);
	const tracked = deps.catalogs === undefined ? [] : (deps.catalogTracked ?? CATALOG_TRACKED);
	const trackedUrls = tracked.map(entry => ownIssueUrl(entry.issue));
	const upstreamResults = await deps.fetchUpstream([
		...new Set([
			...upstreamUrls(deps.upstream),
			...(deps.proposals === undefined ? [] : proposalListUrls()),
			...trackedUrls,
		]),
	]);
	// A stage whose page is full asks for the next one, a round at a time.
	if (deps.proposals !== undefined) {
		for (
			let next = nextProposalPages(upstreamResults);
			next.length > 0;
			next = nextProposalPages(upstreamResults)
		) {
			const fetched = await deps.fetchUpstream(next);
			// A page that the answer leaves out is a failure, which ends its stage rather than asking for it again.
			for (const url of next) {
				upstreamResults.set(url, fetched.get(url) ?? { status: 'failed', message: 'not fetched' });
			}
		}
	}
	const upstream = { entries: deps.upstream, results: upstreamResults };

	const lockText = deps.readText(options.lock);
	const lock = lockText === null ? EMPTY_LOCK : parseLock(lockText);
	const now = deps.now();
	// Forward slashes on every platform, as the lock path is: what `readText` is asked for must not depend on it.
	const indexJson = deps.readText(join(options.root, GENERATED_DATA).replaceAll('\\', '/'));
	const { problems: checked, lock: next } = await check({
		...collected,
		pages,
		lock,
		now,
		indexJson,
		upstream,
		moved: deps.moved,
	});
	const extra: Problem[] = [];
	if (deps.catalogs !== undefined && indexJson !== null) {
		const loaded = await deps.catalogs();
		extra.push(...loaded.failures);
		for (const url of new Set(trackedUrls)) {
			const result = upstreamResults.get(url);
			if (result?.status !== 'ok') {
				extra.push({
					kind: 'fetch-failed',
					citation: null,
					message: `${url}: ${result?.message ?? 'not fetched'}`,
				});
			}
		}
		extra.push(
			...checkCatalogs(indexJson, loaded.items, {
				exceptions: deps.catalogExceptions ?? CATALOG_EXCEPTIONS,
				tracked,
				issueOpen: issue => isOpen(upstreamResults.get(ownIssueUrl(issue))),
				complete: loaded.failures.length === 0,
			}),
		);
	}
	if (deps.bcdReview !== undefined) {
		extra.push(...(await deps.bcdReview()));
	}
	if (deps.proposals !== undefined) {
		extra.push(...checkProposals(upstreamResults, deps.upstream, deps.proposals));
	}
	if (options.checkLock === true) {
		extra.push(...(await lockGaps(lock, next, deps.findCitations)));
	}
	const problems = sortProblems([...checked, ...checkMovedEntries(lock, deps.moved), ...extra]);

	for (const problem of problems) {
		const place = problem.citation ?? problem.quote;
		deps.write(
			`[${problem.kind}] ${place === undefined || place === null ? '' : `${place.file}:${place.line} `}${problem.message}`,
		);
	}

	// The keys come before the reports, which come before the lock: a run that fails while rendering leaves no
	// report, which a caller reads as a crash, and must not have changed the lock either.
	if (options.keys !== undefined) {
		const keys: FindingKeys = {
			findings: findingKeys(problems),
			fetchFailed: problems.some(problem => problem.kind === 'fetch-failed'),
		};
		deps.writeText(options.keys, `${JSON.stringify(keys, null, '\t')}\n`);
	}
	const report = renderReport(problems, collected.citations, { date: now.slice(0, 10) });
	if (options.report !== undefined) {
		deps.writeText(options.report, report.summary);
	}
	if (options.reportFull !== undefined) {
		deps.writeText(options.reportFull, report.full);
	}

	if (options.update) {
		const text = serializeLock(next);
		if (text !== (lockText ?? serializeLock(EMPTY_LOCK))) {
			deps.writeText(options.lock, text);
		}
	}
	if (report.findings > 0) {
		return 1;
	}
	return report.failures > 0 ? 2 : 0;
}

/**
 * The sections that the lock lacks and the ones it holds for nothing: what `--update` would add and drop.
 *
 * Nothing refreshes the lock but a person, so a section that a file starts to cite stays outside the lock, and a change
 * of it goes unreported, until someone runs `--update`; a section that nothing cites any more stays in it. Both are
 * findings, so that the refresh is asked for. A section that the lock lacks because its page could not be fetched is
 * not one: the failure is reported.
 */
async function lockGaps(
	before: Parameters<typeof diffLocks>[0],
	after: Parameters<typeof diffLocks>[1],
	cite: CliDeps['findCitations'],
): Promise<Problem[]> {
	const { added, removed } = diffLocks(before, after);
	const citing =
		cite === undefined || removed.length === 0 ? new Map<string, readonly string[]>() : await cite(removed);
	return [
		...added.map((key): Problem => ({
			kind: 'lock-section-missing',
			citation: null,
			message: `${key} is cited, and the lock does not hold it, so a change of it is not reported. Run \`yarn spec-citations --update\` to add it.`,
			subject: key,
		})),
		...removed.map((key): Problem => {
			const places = citing.get(key) ?? [];
			return {
				kind: 'lock-section-unused',
				citation: null,
				message:
					places.length === 0
						? `${key} is in the lock, and no file that the monitor reads cites it. \`yarn spec-citations --update\` drops it.`
						: `${key} is in the lock, and no file that the monitor reads cites it, but ${places.map(place => `\`${place}\``).join(', ')} still name it: the monitor does not read those files, so dropping the section stops watching it.`,
				// The places carry their lines, which an edit above them moves.
				subject: key,
			};
		}),
	];
}

/** A finding of the run, as `issue.ts` compares two runs by. */
export type FindingKey = { readonly key: string; readonly kind: string; readonly message: string };

/** What `--keys` writes. */
export type FindingKeys = {
	readonly findings: readonly FindingKey[];
	/**
	 * Something could not be fetched, so the findings of what it would have given are missing from the run, not
	 * answered: `issue.ts` keeps the keys of the previous run then, so that they are not announced again as new.
	 */
	readonly fetchFailed: boolean;
};

/**
 * The keys of the findings: the kind, the URL that a finding is about, its subject (the message when it has none),
 * and the file and the quote it was found at, hashed. The line of the citation is left out, so that a finding does not count as new because a line was added above
 * it, and so is what the subject leaves out of a message (a title, a status).
 *
 * @param problems - The problems of the run
 * @returns One key for each finding, the failures to fetch and the notes left out
 */
export function findingKeys(problems: readonly Problem[]): FindingKey[] {
	return problems
		.filter(problem => problem.kind !== 'fetch-failed' && !NOTE_KINDS.has(problem.kind))
		.map(problem => ({
			key: createHash('sha256')
				.update(
					[
						problem.kind,
						problem.citation?.url ?? '',
						problem.subject ?? problem.message,
						// Findings of one generic message at one URL are told apart by their file and their quote.
						problem.citation?.file ?? problem.quote?.file ?? '',
						problem.quote?.text ?? '',
					].join('\n'),
				)
				.digest('hex')
				.slice(0, 16),
			kind: problem.kind,
			message: problem.message,
		}));
}

export const realDeps: CliDeps = {
	collect: root => collectAll(root),
	fetchPages: urls => loadPages(urls, { fetchPages: list => fetchPages(list), readCsstree: readCsstreeSyntax }),
	upstream: UPSTREAM_TRACKING,
	// The workflow's token raises the limit of the API; without one (a run on a laptop) the few requests are anonymous.
	fetchUpstream: urls => fetchPages(urls, { token: process.env['GITHUB_TOKEN'] }),
	catalogs: async () => {
		// The BCD that the generator reads: the version that `@markuplint/html-spec` pins, resolved from it.
		const require = createRequire(new URL('../../packages/@markuplint/html-spec/package.json', import.meta.url));
		const bcd = require('@mdn/browser-compat-data') as Parameters<typeof bcdItems>[0];
		const webref = await loadWebref(urls => fetchPages(urls));
		return { items: [...bcdItems(bcd), ...webref.items], failures: webref.failures };
	},
	bcdReview: () => runBCDReview(urls => fetchPages(urls)),
	proposals: PROPOSALS_REVIEWED,
	findCitations: keys => findCitations(fileURLToPath(new URL('../../', import.meta.url)), keys),
	readText: path => (existsSync(path) ? readFileSync(path, 'utf8') : null),
	writeText: (path, text) => writeFileSync(path, text),
	write: line => process.stdout.write(`${line}\n`),
	now: () => new Date().toISOString(),
};

if (isCliEntry(import.meta.url)) {
	const options = parseCliArgs(process.argv.slice(2), fileURLToPath(new URL('../../', import.meta.url)));
	if (options.help) {
		process.stdout.write(USAGE);
	} else {
		try {
			process.exitCode = await run(options, realDeps);
		} finally {
			await closeParser();
		}
	}
}
