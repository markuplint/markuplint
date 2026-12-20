import type { BCDCandidate, BCDReview, BCDSignals } from '../../packages/@markuplint/html-spec/generator/bcd.ts';
import type { MDNListing } from './mdn-attributes.ts';
import type { PageResult, Problem } from './types.ts';

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyBCD, loadBCD, readSignals } from '../../packages/@markuplint/html-spec/generator/bcd.ts';
import { BCD_ATTRIBUTE_REVIEW } from '../../packages/@markuplint/html-spec/generator/bcd-attribute-review.ts';
import { getGlobalAttrs } from '../../packages/@markuplint/html-spec/generator/global-attrs.ts';
import { getElements } from '../../packages/@markuplint/html-spec/generator/html-elements.ts';
import { readMDNListings } from './mdn-attributes.ts';

/**
 * @module The decisions of whether a key of BCD that the sources of `@markuplint/html-spec` lack is an attribute
 * (`generator/bcd-attribute-review.ts`, which says why it is a decision), against the keys that BCD has now. The
 * generator adds such a key only where a decision says `attribute`, so a key with no decision changes nothing in
 * `index.json`: it would be seen only here, which is why the finding is made by the watch and does not wait for a
 * regeneration. It is reported on every run until a decision answers it:
 *
 * - `bcd-key-undecided`: BCD has the key, the sources lack it, and no decision covers it. The finding carries what a
 *   script can read of the feature (BCD's description, its specification and MDN page, its status, and whether the
 *   Attributes section of MDN's page lists it). These are evidence for whoever decides, never the decision.
 * - `bcd-decision-stale`: a decision that no key matches (BCD dropped the key, or the sources define the attribute
 *   now).
 * - `bcd-decision-contradicted`: a decision against a signal: `not-attribute` for a key that MDN lists, or `attribute`
 *   for a key that BCD describes as something else than the attribute. A signal can be wrong (a description can carry
 *   a note), so this asks for the decision to be read again, and the decision stays if it is right.
 */

/** The fewest pages of one namespace that say something about where MDN keeps its pages. */
const MIN_PAGES = 3;

/**
 * @param signals - What BCD says of the feature
 * @param listing - What MDN says of it
 * @returns The signals in a line, for a finding
 */
export function describeSignals(signals: BCDSignals | undefined, listing: MDNListing | undefined): string {
	if (!signals) {
		return `BCD has no feature at this path; MDN: ${listing ?? 'unknown'}`;
	}
	return [
		signals.describesAnotherThing ? `description names another thing: "${signals.description}"` : null,
		signals.specUrls.length > 0 ? `spec_url: ${signals.specUrls.join(' ')}` : 'no spec_url',
		signals.mdnUrl ? `mdn_url: ${signals.mdnUrl}` : 'no mdn_url',
		signals.status.length > 0 ? signals.status.join(', ') : null,
		`MDN Attributes section: ${listing ?? 'unknown'}`,
	]
		.filter(part => part !== null)
		.join('; ');
}

/**
 * @param input.candidates - The keys of BCD that the sources lack (`applyBCD`)
 * @param input.review - The decisions
 * @param input.signals - What BCD says of each key, by path
 * @param input.listings - What MDN says of each key, by path
 * @returns The findings
 */
export function checkBCDReview(input: {
	readonly candidates: readonly BCDCandidate[];
	readonly review: BCDReview;
	readonly signals: ReadonlyMap<string, BCDSignals | undefined>;
	readonly listings: ReadonlyMap<string, MDNListing>;
}): Problem[] {
	const { candidates, review, signals, listings } = input;
	const problems: Problem[] = [];
	const keys = new Set(candidates.map(candidate => candidate.key));
	for (const candidate of candidates) {
		const entry = Object.hasOwn(review, candidate.key) ? review[candidate.key] : undefined;
		const evidence = describeSignals(signals.get(candidate.key), listings.get(candidate.key));
		if (!entry) {
			problems.push({
				kind: 'bcd-key-undecided',
				citation: null,
				subject: candidate.key,
				message: `\`${candidate.key}\`: BCD has it, the sources lack it, and no decision says whether \`${candidate.name}\` is an attribute (${evidence}). Read the feature and decide it in \`generator/bcd-attribute-review.ts\`; a specification of the WHATWG, a W3C Working Group or the CSSWG that defines it is a change of the sources instead.`,
			});
			continue;
		}
		if (entry.verdict === 'not-attribute' && listings.get(candidate.key) === 'listed') {
			problems.push({
				kind: 'bcd-decision-contradicted',
				citation: null,
				subject: candidate.key,
				message: `\`${candidate.key}\` is decided not to be an attribute, and the Attributes section of MDN lists it (${evidence}). Read the decision again.`,
			});
		}
		if (entry.verdict === 'attribute' && signals.get(candidate.key)?.describesAnotherThing === true) {
			problems.push({
				kind: 'bcd-decision-contradicted',
				citation: null,
				subject: candidate.key,
				message: `\`${candidate.key}\` is decided to be an attribute, and BCD describes the feature as something else (${evidence}). Read the decision again.`,
			});
		}
	}
	// The pages of the elements are where MDN's layout shows: when none of the pages of a namespace gives a listing, the
	// layout may have moved, and every `MDN Attributes section` of the findings is a silent "no signal". Fewer than
	// `MIN_PAGES` pages say nothing about a layout (one page that was unreadable is a bad moment, not a move).
	const ofElements = Map.groupBy(
		candidates.filter(candidate => candidate.element !== null && listings.has(candidate.key)),
		candidate => candidate.namespace,
	);
	for (const [namespace, group] of ofElements) {
		if (
			group.length >= MIN_PAGES &&
			group.every(candidate => ['no-page', 'unknown'].includes(listings.get(candidate.key) ?? 'unknown'))
		) {
			problems.push({
				kind: 'fetch-failed',
				citation: null,
				subject: `mdn-attributes-layout-${namespace}`,
				message: `None of the ${group.length} keys of BCD beneath ${namespace} elements got an Attributes section of MDN, because the pages could not be read or have none: the layout of \`mdn/content\` may have moved (\`mdnPageURL\` of \`mdn-attributes.ts\`). The \`MDN Attributes section\` signals of the findings of that namespace are of no use until it is answered.`,
			});
		}
	}
	for (const key of Object.keys(review)) {
		if (!keys.has(key)) {
			problems.push({
				kind: 'bcd-decision-stale',
				citation: null,
				subject: key,
				message: `\`${key}\` has a decision, and no key of BCD that the sources lack matches it: BCD dropped the key, or the sources define the attribute now. Take the entry out of \`generator/bcd-attribute-review.ts\`.`,
			});
		}
	}
	return problems;
}

/**
 * Reads the sources, BCD and the decisions as the generator does, and checks them ({@link checkBCDReview}).
 *
 * @param fetchPages - Reads the pages of MDN
 * @returns The findings
 */
export async function runBCDReview(
	fetchPages: (urls: Iterable<string>) => Promise<Map<string, PageResult>>,
): Promise<Problem[]> {
	const src = fileURLToPath(new URL('../../packages/@markuplint/html-spec/src/', import.meta.url));
	const [specs, categories, bcd] = await Promise.all([
		getElements(join(src, 'spec.*.jsonc')),
		getGlobalAttrs(join(src, 'spec-common.attributes.jsonc')),
		loadBCD(),
	]);
	const { candidates } = applyBCD(
		specs as Parameters<typeof applyBCD>[0],
		categories as Parameters<typeof applyBCD>[1],
		bcd,
		BCD_ATTRIBUTE_REVIEW,
	);
	const signals = new Map(
		candidates.map(candidate => [candidate.key, readSignals(bcd, candidate.key, candidate.name)]),
	);
	const listings = await readMDNListings(candidates, fetchPages);
	return checkBCDReview({ candidates, review: BCD_ATTRIBUTE_REVIEW, signals, listings });
}
