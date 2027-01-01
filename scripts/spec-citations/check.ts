import type { CsstreeSyntax } from './csstree.ts';
import type { Page } from './extract.ts';
import type { IndexFinding } from './index-tables.ts';
import type { Citation, Lock, LockEntry, PageResult, Problem, ProblemKind, Quote } from './types.ts';
import type { UpstreamEntry } from './upstream.ts';

import { extractCsstreeSection, isCsstreePage, parseCsstreeSyntax } from './csstree.ts';
import { definitionOf } from './definition.ts';
import { splitSentences, unifiedDiff } from './diff.ts';
import { extractDeclaration, isSourcePage } from './extract-source.ts';
import { extractSection, pageText, parsePage } from './extract.ts';
import { checkIndex } from './index-tables.ts';
import { INDEX_PAGE, INDEX_SOURCE } from './indices.ts';
import { containsQuote, hashText, matchesDirective } from './normalize.ts';
import { checkUpstream, trackedSections } from './upstream.ts';

export type CheckInput = {
	readonly citations: readonly Citation[];
	readonly orphanQuotes: readonly Quote[];
	readonly inlineQuotes: readonly Quote[];
	/** Fetched pages, keyed by the URL without a fragment. */
	readonly pages: ReadonlyMap<string, PageResult>;
	/**
	 * The text of `@markuplint/html-spec`'s `index.json`, which the tables of the index of the HTML Standard are
	 * compared with (`index-tables.ts`). Left out, or `null` for a file that is not there, nothing is compared.
	 */
	readonly indexJson?: string | null;
	readonly lock: Lock;
	/** Stamped on every lock entry that is added or refreshed. */
	readonly now: string;
	/** The hosts that citations moved from, which the lock may still hold the sections of. Defaults to `MOVED_PREFIXES`. */
	readonly moved?: readonly MovedPrefix[];
	/**
	 * The upstream state that tracking issues wait for (`upstream.ts`): the entries and what the API of GitHub gave for
	 * them. Left out, nothing is compared and no section is named as tracked.
	 */
	readonly upstream?: {
		readonly entries: readonly UpstreamEntry[];
		readonly results: ReadonlyMap<string, PageResult>;
	};
};

/** A citation prefix that was moved: the sections under `to` are the ones that were cited under `from`. */
export type MovedPrefix = { readonly from: string; readonly to: string };

/**
 * The citations that moved to another URL (`from` → `to`, the rest of the URL unchanged), so that the lock's entry
 * of the old key is the baseline of the new one.
 *
 * Without this a moved citation has no entry in the lock, and a new key is stored, not compared: the edits made to
 * the new copy since the old one stopped being updated would enter the lock with no `section-changed` finding
 * (#5067, SVG 2 moving from `svgwg.org` to `w3c.github.io/svgwg`). A pull request that moves citations to
 * another URL adds its entry here. An entry stays until the lock has been refreshed under the new keys
 * (`--update`, in the pull request of the `spec-check` skill that accepts the moved sections) and is then removed: the
 * run after that refresh reports an entry whose old keys the lock no longer holds (`moved-entry-stale`). It is a
 * finding, not a failing spec, because a spec that reads the lock would fail the pull request that refreshes it.
 *
 * The list is empty when no citation waits for a lock refresh, which is its usual state. The one entry so far was
 * `https://svgwg.org/` → `https://w3c.github.io/svgwg/` (#5067), removed once the lock held no key of `svgwg.org`.
 */
export const MOVED_PREFIXES: readonly MovedPrefix[] = [];

/**
 * The entries of the move map that the lock has outlived: an entry is for the lock's keys under the old URL, and once
 * the lock has none it has done its work. A lock with no section at all is a first run, not one that was refreshed.
 *
 * It reads the lock as it was before `--update` rewrote it, so the run that refreshes the lock is still quiet and
 * the run after the refreshed lock has been merged is the one that reports the entry: that lag is intended, as
 * the entry is what compares the refresh against the old keys.
 *
 * This is a function of its own that `cli.ts` calls with the real map, not a part of `check()`: what `check()` is
 * given is a hand-made lock of a few sections, which would all be told that the real map is stale.
 */
export function checkMovedEntries(lock: Lock, moved: readonly MovedPrefix[] = MOVED_PREFIXES): Problem[] {
	const keys = Object.keys(lock.sections);
	if (keys.length === 0) {
		return [];
	}
	return moved
		.filter(({ from }) => !keys.some(key => key.startsWith(from)))
		.map(({ from, to }) => ({
			kind: 'moved-entry-stale' as const,
			citation: null,
			message: `MOVED_PREFIXES maps ${from} to ${to}, but the lock holds no section under ${from}. Remove the entry from scripts/spec-citations/check.ts.`,
		}));
}

/** The lock's entry under the old URL of a moved section, with that URL, or `null` when the key did not move or the lock has no such entry. */
function findMovedEntry(
	key: string,
	lock: Lock,
	moved: readonly MovedPrefix[],
): { readonly key: string; readonly entry: LockEntry } | null {
	for (const { from, to } of moved) {
		if (!key.startsWith(to)) {
			continue;
		}
		const oldKey = from + key.slice(to.length);
		const entry = lock.sections[oldKey];
		if (entry !== undefined) {
			return { key: oldKey, entry };
		}
	}
	return null;
}

export type CheckResult = {
	readonly problems: readonly Problem[];
	/** The lock as it should be written by `--update`. */
	readonly lock: Lock;
};

/**
 * Problems are listed from the one that says most directly that a citation is
 * wrong to the one that only says the cited text moved.
 */
const PRIORITY: readonly ProblemKind[] = [
	'unprocessed-source',
	'page-missing',
	'anchor-missing',
	'anchor-empty',
	'anchor-thin',
	'quote-mismatch',
	'orphan-quote',
	'inline-quote',
	'no-fragment',
	'directive-missing',
	'secno-stale',
	'index-section-unlisted',
	'index-table-unreadable',
	'index-data-mismatch',
	// Short and few, and what the report's size limit would cut after the diffs of `section-changed` (a move of
	// citations alone makes about a hundred of those), so they come first.
	'upstream-settled',
	'upstream-entry-stale',
	'upstream-untracked',
	'moved-entry-stale',
	'catalog-unmapped',
	'catalog-entry-stale',
	'catalog-missing',
	'bcd-key-undecided',
	'bcd-decision-stale',
	'bcd-decision-contradicted',
	'lock-section-unused',
	'lock-section-missing',
	'section-changed',
	'catalog-tracked',
	'fetch-failed',
];

/**
 * What a fetched page is read as: the HTML of a specification or of documentation, the text of a source file, or the
 * definitions of css-tree that stand for the csstree syntax reference (`csstree.ts`).
 */
type Loaded =
	| { readonly kind: 'page'; readonly page: Page }
	| { readonly kind: 'source'; readonly text: string }
	| { readonly kind: 'csstree'; readonly syntax: CsstreeSyntax };

/** The problem of a text fragment (`:~:text=`) that the page no longer has, or `null` when it has it or there is none. */
function missingDirective(citation: Citation, page: Page): Problem | null {
	const directive = citation.textDirective;
	if (directive === null || matchesDirective(pageText(page), directive)) {
		return null;
	}
	return {
		kind: 'directive-missing',
		citation,
		message: `The text fragment \`${directive.start}${directive.end === undefined ? '' : `…${directive.end}`}\` is no longer on the page`,
	};
}

/** A cited number is right when it is the section's own number or one of its ancestors'. */
function secnoMatches(cited: string, actual: string): boolean {
	return actual === cited || actual.startsWith(`${cited}.`);
}

/**
 * Compares every citation with what it cites now: the specification, the documentation of a framework, or the
 * declaration of a source file (`extract-source.ts`).
 *
 * Everything but `section-changed` is decided from the page alone, which is
 * why those checks come first and are reported first: they hold on a fresh
 * clone with no lock. The lock only answers "did this passage change since the
 * last time a maintainer looked", and says nothing about whether the
 * citation was ever right.
 */
export async function check(input: CheckInput): Promise<CheckResult> {
	const { citations, pages, lock, now } = input;
	const problems: Problem[] = [];
	const loaded = new Map<string, Loaded | null>();
	for (const [url, result] of pages) {
		if (result.status === 'failed') {
			problems.push(
				result.permanent === true
					? {
							kind: 'page-missing',
							citation: citations.find(c => c.page === url) ?? null,
							message: `${url} no longer exists (${result.message})`,
						}
					: { kind: 'fetch-failed', citation: null, message: `${url}: ${result.message}` },
			);
			loaded.set(url, null);
		} else {
			loaded.set(
				url,
				isSourcePage(url)
					? { kind: 'source', text: result.html }
					: isCsstreePage(url)
						? { kind: 'csstree', syntax: parseCsstreeSyntax(result.html) }
						: { kind: 'page', page: parsePage(result.html) },
			);
		}
	}

	const reportedUnprocessed = new Set<string>();
	const cited = new Set<string>();
	const units = new Map<string, string>();
	const firstCitation = new Map<string, Citation>();
	const quoteGroups = new Map<string, { quote: Quote; citation: Citation; scopes: string[] }>();
	// A quote that sits beside several links is looked for in each of their sections. When one of those sections
	// cannot be read (its page failed, its anchor is gone or empty, the link has no fragment), the quote may be in it,
	// so the group is not judged: what kept the section from being read is what the run reports.
	const unreadQuoteGroups = new Set<string>();
	const leaveQuotesUnjudged = (citation: Citation) => {
		for (const quote of citation.quotes) {
			unreadQuoteGroups.add(quote.group);
		}
	};

	for (const citation of citations) {
		const key = citation.fragment === null ? null : `${citation.page}#${citation.fragment}`;
		if (key !== null) {
			cited.add(key);
		}
		const target = loaded.get(citation.page);
		if (target === undefined || target === null) {
			leaveQuotesUnjudged(citation);
			continue;
		}
		const page = target.kind === 'page' ? target.page : null;
		if (page?.unprocessed === true) {
			leaveQuotesUnjudged(citation);
			if (!reportedUnprocessed.has(citation.page)) {
				reportedUnprocessed.add(citation.page);
				problems.push({
					kind: 'unprocessed-source',
					citation,
					message: `${citation.page} is a ReSpec source that the W3C spec generator did not render, so its anchors cannot be checked; run the monitor again, and if it persists, cite the processed edition (https://www.w3.org/TR/…) where there is one`,
				});
			}
			continue;
		}
		if (key === null || citation.fragment === null) {
			leaveQuotesUnjudged(citation);
			if (citation.quotes.length > 0 || citation.secno !== null) {
				problems.push({
					kind: 'no-fragment',
					citation,
					message: `${citation.url} has no fragment, so the section it quotes or numbers cannot be located`,
				});
			}
			// A text fragment alone is the only way to point at a passage that no heading anchors (the introduction
			// of a page), and it is searched in the whole page, which needs no section.
			const missing = page === null ? null : missingDirective(citation, page);
			if (missing !== null) {
				problems.push(missing);
			}
			continue;
		}

		const section =
			target.kind === 'page'
				? extractSection(target.page, citation.fragment)
				: target.kind === 'csstree'
					? extractCsstreeSection(target.syntax, citation.fragment)
					: await extractDeclaration(target.text, citation.fragment);
		if (section.status === 'missing') {
			leaveQuotesUnjudged(citation);
			problems.push({
				kind: 'anchor-missing',
				citation,
				message:
					target.kind === 'page'
						? `\`#${citation.fragment}\` is not on ${citation.page}`
						: target.kind === 'csstree'
							? `\`${citation.fragment}\` is not defined by css-tree ${target.syntax.version}`
							: `\`${citation.fragment}\` is not declared at the top level of ${citation.url.split('#')[0]}`,
			});
			continue;
		}
		if (section.unit === '') {
			leaveQuotesUnjudged(citation);
			// Nothing to hash: the hash of no text never changes, so a stale alias would stay silent for good.
			problems.push({
				kind: 'anchor-empty',
				citation,
				message: `\`#${citation.fragment}\` has no text on ${citation.page}, so nothing cited there can be checked; it is probably an alias for another anchor`,
			});
			continue;
		}
		// The few words of a term would never show a change of the definition, so this citation does not put its
		// section into the lock, which would say it is watched. What else the citation says (a quote, a text
		// fragment, a section number) is still checked.
		const definition = definitionOf(citation);
		if (definition !== null && section.unit.length < definition.minimum) {
			problems.push({
				kind: 'anchor-thin',
				citation,
				message: `\`#${citation.fragment}\` holds ${section.unit.length} characters on ${citation.page}, too little to be the section that defines the ${definition.what}; it is probably the anchor of a term; ${definition.advice}`,
			});
		} else {
			units.set(key, section.unit);
			if (!firstCitation.has(key)) {
				firstCitation.set(key, citation);
			}
		}

		for (const quote of citation.quotes) {
			const group = quoteGroups.get(quote.group) ?? { quote, citation, scopes: [] };
			group.scopes.push(section.scope);
			quoteGroups.set(quote.group, group);
		}

		const missing = page === null ? null : missingDirective(citation, page);
		if (missing !== null) {
			problems.push(missing);
		}

		if (citation.secno !== null && section.secno !== null && !secnoMatches(citation.secno, section.secno)) {
			problems.push({
				kind: 'secno-stale',
				citation,
				message: `Cites §${citation.secno}, but \`#${citation.fragment}\` is now in \`§${section.secno}\``,
			});
		}
	}

	for (const [group, { quote, citation, scopes }] of quoteGroups) {
		if (!unreadQuoteGroups.has(group) && !scopes.some(scope => containsQuote(scope, quote.text))) {
			problems.push({
				kind: 'quote-mismatch',
				citation,
				quote,
				message: 'The quoted text is not in the cited section',
			});
		}
	}

	for (const quote of input.orphanQuotes) {
		problems.push({
			kind: 'orphan-quote',
			citation: null,
			quote,
			message: 'A blockquote with no specification link beside it',
		});
	}
	for (const quote of input.inlineQuotes) {
		problems.push({
			kind: 'inline-quote',
			citation: null,
			quote,
			message: 'A specification sentence is quoted inline; write it as "> " lines so it can be checked',
		});
	}

	// Not a citation: what the tables of the index say about the data, against the section that holds each table
	// (or, for a section that the page gained, the first one that is listed).
	const index = loaded.get(INDEX_PAGE);
	if (input.indexJson !== undefined && index?.kind === 'page' && !index.page.unprocessed) {
		// The citations of the script come first: a finding is about the index, not about the file of an algorithm
		// that happens to cite the same section, and that file is where a reader would be sent otherwise.
		const indexCitations = citations
			.filter(c => c.page === INDEX_PAGE)
			.toSorted((a, b) => Number(b.file === INDEX_SOURCE) - Number(a.file === INDEX_SOURCE));
		// A file that is not there is a broken tree, not something to compare nothing for without a word.
		const findings: readonly IndexFinding[] =
			input.indexJson === null
				? [
						{
							kind: 'index-table-unreadable',
							section: 'index',
							message:
								'The data of `@markuplint/html-spec` (`index.json`) is not there, so the index cannot be compared with it',
						},
					]
				: checkIndex(index.page, input.indexJson);
		for (const finding of findings) {
			problems.push({
				kind: finding.kind,
				citation: indexCitations.find(c => c.fragment === finding.section) ?? indexCitations[0] ?? null,
				message: finding.message,
			});
		}
	}

	// Not a citation either: what the proposals that tracking issues wait for have become.
	const tracked = input.upstream === undefined ? new Map<string, number>() : trackedSections(input.upstream.entries);
	if (input.upstream !== undefined) {
		problems.push(...checkUpstream(input.upstream.entries, input.upstream.results));
	}
	// The annotation of a tracked section goes into the report of that section, so an entry that nothing cites any
	// more would stay unseen.
	for (const [section, issue] of tracked) {
		if (!cited.has(section)) {
			problems.push({
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#${issue} is tracked at ${section} in UPSTREAM_TRACKING, but no file cites it any more. Remove the entry from scripts/spec-citations/upstream.ts.`,
			});
		}
	}

	const sections: Record<string, LockEntry> = {};
	for (const key of [...cited].toSorted()) {
		const own = lock.sections[key];
		const unit = units.get(key);
		if (unit === undefined) {
			if (own !== undefined) {
				sections[key] = own;
			}
			continue;
		}
		// A section with no entry of its own may have been accepted under the host it moved from.
		const movedFrom = own === undefined ? findMovedEntry(key, lock, input.moved ?? MOVED_PREFIXES) : null;
		const stored = own ?? movedFrom?.entry;
		const hash = hashText(unit);
		if (stored?.hash === hash) {
			sections[key] = stored;
			continue;
		}
		// Spec prose is stored one sentence to a line so that the diff points at the changed sentence; the lines
		// of a declaration, and of a definition of css-tree, are already the unit of its diff.
		const [page = key] = key.split('#');
		const text = isSourcePage(key) || isCsstreePage(page) ? unit : splitSentences(unit);
		if (stored !== undefined) {
			problems.push({
				kind: 'section-changed',
				citation: firstCitation.get(key) ?? null,
				message: `The cited ${isSourcePage(key) ? 'declaration' : isCsstreePage(page) ? 'definition' : 'section'} changed since ${stored.updatedAt.slice(0, 10)}${movedFrom === null ? '' : ` (moved from ${movedFrom.key})`}${tracked.has(key) ? `. Tracked by #${tracked.get(key)}.` : ''}`,
				diff: unifiedDiff(stored.text, text),
				// The text of now: a second change of a section that is already reported is a finding of its own.
				subject: `${key} ${hash}`,
			});
		}
		sections[key] = { hash, text, updatedAt: now };
	}

	return { problems: sortProblems(problems), lock: { sections } };
}

/** The problems in the order of `PRIORITY`, and by place within a kind. */
export function sortProblems(problems: readonly Problem[]): Problem[] {
	const rank = (problem: Problem) => PRIORITY.indexOf(problem.kind);
	const where = (problem: Problem) =>
		`${problem.citation?.file ?? problem.quote?.file ?? ''}:${String(problem.citation?.line ?? problem.quote?.line ?? 0).padStart(6, '0')}`;
	return problems.toSorted((a, b) => rank(a) - rank(b) || where(a).localeCompare(where(b)));
}
