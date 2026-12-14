/**
 * The body and the comment of the one Issue that the weekly spec watch keeps (`.github/workflows/spec-citation-watch.yml`).
 *
 * Nothing refreshes the lock or commits the regenerated data but a person (the `spec-check` skill), so every finding
 * is reported on every run until it is answered. The body of the Issue is therefore rewritten to the state of each run:
 * appending a comment for every run would repeat the same findings week after week. A rewritten body notifies nobody,
 * so the keys of the findings (`findingKeys` of `cli.ts`) are kept in the body, hidden, and the run comments only with
 * the findings whose keys the previous body did not hold. A run that could not fetch everything keeps the keys of the
 * previous body as well: the findings of what it could not read are missing from it, not answered, and would be
 * announced again by the next run.
 *
 * `node --experimental-strip-types scripts/spec-citations/issue.ts --report <file> --keys <file> --body <file>
 * [--regeneration <file>] [--previous <file>] [--comment <file>]` writes the body, and writes the comment only when
 * something is new since `--previous`.
 */
import type { FindingKey, FindingKeys } from './cli.ts';

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { isCliEntry } from './entry.ts';

/** GitHub refuses an Issue body or comment longer than 65,536 characters. */
export const MAX_BODY = 65_536;

/** The key of the regeneration, which is not a problem of `cli.ts`. */
export const REGENERATION_KEY = 'regeneration';

/** How many new findings one comment lists; the rest are counted. */
const LIST_LIMIT = 30;
/** How much of a message the comment shows. */
const MESSAGE_LIMIT = 300;

/**
 * The line of the keys. The last one is read: `composeBody` writes it at the end, after the report, whose text
 * comes from upstream (the title of a proposal) and could hold a line of the same form.
 */
const KEYS = /<!-- finding-keys:([^>]*)-->/g;

function keysLine(keys: readonly string[]): string {
	return `<!-- finding-keys: ${keys.join(' ')} -->\n`;
}

/** The heading of the section of the regeneration. */
const REGENERATION_HEADING = '## Regeneration of `@markuplint/html-spec`';

/**
 * The report of a body, without the regeneration and the keys.
 *
 * @param body - The body of the Issue
 * @returns What `composeBody` was given as the report
 */
export function reportOf(body: string): string {
	const keys = [...body.matchAll(KEYS)].at(-1)?.index ?? body.length;
	const regeneration = body.lastIndexOf(`\n${REGENERATION_HEADING}\n`);
	return body.slice(0, regeneration === -1 ? keys : Math.min(regeneration, keys)).replace(/\n+$/, '\n');
}

/**
 * The keys that a body holds.
 *
 * @param body - The body of the Issue
 * @returns The keys of its last line of keys, none when it has none
 */
export function previousKeys(body: string): string[] {
	return ([...body.matchAll(KEYS)].at(-1)?.[1] ?? '').trim().split(/\s+/).filter(Boolean);
}

/**
 * The body of the Issue: the report, the regeneration when `yarn up:gen` changed the data, and the keys.
 *
 * @param report - The summary report of `cli.ts`, which already fits under the limit
 * @param keys - The keys of the findings of the report
 * @param regeneration - The summary that the generator writes, or `null` when the data did not change
 * @param carried - Keys of the previous body to keep: those of a run that could not fetch everything, whose findings
 *   are missing from this one rather than answered
 * @returns The body, at most `MAX_BODY` characters long: the regeneration is cut to fit, then the report
 */
export function composeBody(
	report: string,
	keys: readonly FindingKey[],
	regeneration: string | null,
	carried: readonly string[] = [],
): string {
	const own = [...new Set([...keys.map(k => k.key), ...carried.filter(key => key !== REGENERATION_KEY)])];
	const cut = '\n\n_The report is cut here; the job summary of the run has all of it._\n';
	// The keys are kept whole, as a key that is left out is announced as new by the next run: the report gives way.
	// Only keys too many for a body at all (some four thousand) are cut, and those are then announced again.
	const fit = (list: readonly string[]) => {
		let kept = list;
		while (kept.length > 0 && `\n${keysLine(kept)}`.length + cut.length > MAX_BODY) {
			kept = kept.slice(0, -1);
		}
		return `\n${keysLine(kept)}`;
	};
	const tail = fit(own);
	const shown =
		report.length + tail.length <= MAX_BODY
			? report
			: `${report.slice(0, MAX_BODY - tail.length - cut.length)}${cut}`;
	if (regeneration === null) {
		return `${shown}${tail}`;
	}
	const head = [
		'',
		REGENERATION_HEADING,
		'',
		'`yarn up:gen` changes `index.json` from what `dev` holds: the ARIA documents or the pinned BCD moved. Regenerate in a pull request of its own (the `spec-check` skill).',
		'',
		'',
	].join('\n');
	// The key of the regeneration goes in only with its section: a body that has no room for the section must not
	// record it as reported.
	const withRegeneration = fit([...own, REGENERATION_KEY]);
	const room = MAX_BODY - shown.length - head.length - withRegeneration.length;
	if (room < cut.length) {
		return `${shown}${tail}`;
	}
	const text = regeneration.length <= room ? regeneration : `${regeneration.slice(0, room - cut.length)}${cut}`;
	return `${shown}${head}${text}${withRegeneration}`;
}

/**
 * The comment that announces what is new since the previous body, or `null` when nothing is.
 *
 * @param previous - The body that the Issue had before this run
 * @param keys - The keys of the findings of this run
 * @param regenerated - Whether `yarn up:gen` changed the data in this run
 * @returns The comment, or `null`
 */
export function newFindingsComment(previous: string, keys: readonly FindingKey[], regenerated: boolean): string | null {
	const before = new Set(previousKeys(previous));
	const fresh = keys.filter(k => !before.has(k.key));
	const regeneration = regenerated && !before.has(REGENERATION_KEY);
	if (fresh.length === 0 && !regeneration) {
		return null;
	}
	const lines = [
		`${fresh.length} new ${fresh.length === 1 ? 'finding' : 'findings'} since the last report${regeneration ? ', and `yarn up:gen` now changes the data' : ''}. The body above has the whole report.`,
		'',
		...fresh.slice(0, LIST_LIMIT).map(k => {
			const message = k.message.length > MESSAGE_LIMIT ? `${k.message.slice(0, MESSAGE_LIMIT)}…` : k.message;
			return `- \`${k.kind}\`: ${message}`;
		}),
		...(fresh.length > LIST_LIMIT ? [`- …and ${fresh.length - LIST_LIMIT} more`] : []),
	];
	return `${lines.join('\n')}\n`;
}

if (isCliEntry(import.meta.url)) {
	const { values } = parseArgs({
		options: {
			report: { type: 'string' },
			keys: { type: 'string' },
			regeneration: { type: 'string' },
			previous: { type: 'string' },
			body: { type: 'string' },
			comment: { type: 'string' },
		},
		strict: true,
	});
	if (values.report === undefined || values.keys === undefined || values.body === undefined) {
		throw new Error('--report, --keys and --body are required');
	}
	const read = JSON.parse(readFileSync(values.keys, 'utf8')) as Partial<FindingKeys> | null;
	if (read === null || !Array.isArray(read.findings) || typeof read.fetchFailed !== 'boolean') {
		throw new Error(`${values.keys} is not what \`yarn spec-citations --keys\` writes`);
	}
	const keys = read.findings;
	const regeneration = values.regeneration === undefined ? null : readFileSync(values.regeneration, 'utf8');
	const previous = values.previous === undefined ? null : readFileSync(values.previous, 'utf8');
	const carried = read.fetchFailed && previous !== null ? previousKeys(previous) : [];
	// A run that found nothing and could not fetch everything has nothing to say of the findings: the previous report
	// stays, and the run adds the regeneration to it.
	const report =
		read.fetchFailed && keys.length === 0 && previous !== null
			? reportOf(previous)
			: readFileSync(values.report, 'utf8');
	writeFileSync(values.body, composeBody(report, keys, regeneration, carried));
	if (previous !== null && values.comment !== undefined) {
		const comment = newFindingsComment(previous, keys, regeneration !== null);
		if (comment !== null) {
			writeFileSync(values.comment, comment);
		}
	}
}
