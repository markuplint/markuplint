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
 * opens an Issue; a maintainer decides what follows. Nothing is fixed
 * automatically, and no model is involved: every verdict is a string
 * comparison against the fetched page, against the installed css-tree for the csstree syntax reference, or, for
 * the index of the HTML Standard (below), against the data of `@markuplint/html-spec`.
 *
 * The same workflow refreshes the lock (below) through a pull request that
 * names the Issue; merging that pull request is what accepts the changed
 * passages. A pull request that touches the script runs the check read-only.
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
 * specifications (WHATWG, W3C, IETF and the others it lists), the documentation
 * sites of the frameworks, and the source files of the listed repositories. A
 * framework that is not in those lists is not monitored, and no check says so.
 *
 * One cited page is not fetched: the syntax reference of the csstree documentation, which `@markuplint/types`
 * cites for the grammar of a CSS type, is drawn by script in the browser and has no section in its HTML. It is
 * read from the installed css-tree, the data that the page draws (`csstree.ts`).
 *
 * The lock PR's body lists what it adds to and removes from the lock
 * (`lock-changes.ts`), and names the removed sections that a file still cites.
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
 * defines the feature, answers it, so merging the lock pull request does not silence it.
 *
 * Two more things are read that are not a passage of a cited page, and both are reported the same way:
 *
 * - The pull requests and issues of the specifications' repositories that the open tracking issues of markuplint wait
 *   for (`upstream.ts`). A proposal that is merged or closed is reported with the issue that tracks it, and a
 *   tracking issue that is closed with its entry still listed is reported as stale. The API of GitHub is read with the
 *   token of the workflow (`GITHUB_TOKEN`), which `fetch.ts` sends to `api.github.com` alone. A read that fails (a rate
 *   limit, an outage) is a failure to fetch like a page's: exit code 2 when nothing else is found, which the
 *   workflow retries, and the lock is written by `--update` before the code is returned, so it does not hold the lock's
 *   pull request back. Without a token (a local run) the API allows 60 requests an hour, and each resource is asked for
 *   up to three times (`fetchPage` retries a 403 too), so a second run in the hour may meet the limit: the findings of
 *   the upstream state are then missing from that run, and nothing else is.
 * - The sections that a citation moved to another host with (`MOVED_PREFIXES` in `check.ts`, empty unless a move waits
 *   for the lock's refresh): the lock holds them under the old URL until its pull request has been merged, and a
 *   section whose text differs there is a `section-changed` as for any other.
 */
import type { MovedPrefix } from './check.ts';
import type { CollectResult, PageResult } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { GENERATED_DATA } from './aria.ts';
import { check, checkMovedEntries, sortProblems } from './check.ts';
import { loadPages, readCsstreeSyntax } from './csstree.ts';
import { collectAll } from './discover.ts';
import { isCliEntry } from './entry.ts';
import { fetchPages } from './fetch.ts';
import { EMPTY_LOCK, parseLock, serializeLock } from './lockfile.ts';
import { renderReport } from './report.ts';
import { UPSTREAM_TRACKING, upstreamUrls } from './upstream.ts';

export type CliOptions = {
	readonly update: boolean;
	readonly help: boolean;
	readonly root: string;
	readonly lock: string;
	readonly report?: string;
	readonly reportFull?: string;
};

export type CliDeps = {
	readonly collect: (root: string) => CollectResult;
	readonly fetchPages: (urls: Iterable<string>) => Promise<Map<string, PageResult>>;
	/** The proposals and sections that tracking issues wait for (`upstream.ts`). */
	readonly upstream: readonly UpstreamEntry[];
	/** Reads the API of GitHub for the URLs of `upstreamUrls`; the body of each response is `html` of its result. */
	readonly fetchUpstream: (urls: Iterable<string>) => Promise<Map<string, PageResult>>;
	/** The citations that moved to another URL. Left out, `MOVED_PREFIXES`, which is empty while no citation waits for a lock refresh. */
	readonly moved?: readonly MovedPrefix[];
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
	};
}

/** Runs the checks and returns the exit code. */
export async function run(options: CliOptions, deps: CliDeps): Promise<number> {
	const collected = deps.collect(options.root);
	const needed = new Set(
		collected.citations
			.filter(c => c.fragment !== null || c.textDirective !== null || c.quotes.length > 0 || c.secno !== null)
			.map(c => c.page),
	);
	const pages = await deps.fetchPages(needed);
	const upstream = { entries: deps.upstream, results: await deps.fetchUpstream(upstreamUrls(deps.upstream)) };

	const lockText = deps.readText(options.lock);
	const lock = lockText === null ? EMPTY_LOCK : parseLock(lockText);
	const now = deps.now();
	// Forward slashes on every platform, as the lock path is: what `readText` is asked for must not depend on it.
	const indexJson = deps.readText(join(options.root, GENERATED_DATA).replaceAll('\\', '/'));
	const { problems: checked, lock: next } = check({
		...collected,
		pages,
		lock,
		now,
		indexJson,
		upstream,
		moved: deps.moved,
	});
	const problems = sortProblems([...checked, ...checkMovedEntries(lock, deps.moved)]);

	for (const problem of problems) {
		const place = problem.citation ?? problem.quote;
		deps.write(
			`[${problem.kind}] ${place === undefined || place === null ? '' : `${place.file}:${place.line} `}${problem.message}`,
		);
	}

	// The reports come before the lock: a run that fails while rendering leaves no report, which a caller reads as
	// a crash, and must not have changed the lock either.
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

export const realDeps: CliDeps = {
	collect: root => collectAll(root),
	fetchPages: urls => loadPages(urls, { fetchPages: list => fetchPages(list), readCsstree: readCsstreeSyntax }),
	upstream: UPSTREAM_TRACKING,
	// The workflow's token raises the limit of the API; without one (a run on a laptop) the few requests are anonymous.
	fetchUpstream: urls => fetchPages(urls, { token: process.env['GITHUB_TOKEN'] }),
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
		process.exitCode = await run(options, realDeps);
	}
}
