import { describe, expect, test } from 'vitest';

import type { FindingKey } from './cli.ts';

import { composeBody, MAX_BODY, newFindingsComment, previousKeys, REGENERATION_KEY, reportOf } from './issue.ts';

const REPORT = '<!-- spec-citation-watch -->\n## Specification citations (2026-12-14)\n\n1 finding.\n';
const key = (k: string, message = `message of ${k}`): FindingKey => ({ key: k, kind: 'catalog-missing', message });

describe('composeBody', () => {
	test('[issue-001] puts the report first and the keys of its findings last, hidden', () => {
		const body = composeBody(REPORT, [key('a'), key('b')], null);
		expect(body.startsWith(REPORT)).toBe(true);
		expect(body.trimEnd().endsWith('<!-- finding-keys: a b -->')).toBe(true);
	});

	test('[issue-002] adds the regeneration as a section with a key of its own', () => {
		const body = composeBody(REPORT, [], '- `a`: 2 attributes changed\n');
		expect(body).toContain('`yarn up:gen`');
		expect(body).toContain('- `a`: 2 attributes changed');
		expect(body).toContain(`<!-- finding-keys: ${REGENERATION_KEY} -->`);
	});

	test('[issue-003] cuts the regeneration so that the body fits an Issue', () => {
		const body = composeBody(REPORT, [key('a')], 'x'.repeat(MAX_BODY));
		expect(body.length).toBeLessThanOrEqual(MAX_BODY);
		expect(body).toContain('cut here');
		expect(body.trimEnd().endsWith(`<!-- finding-keys: a ${REGENERATION_KEY} -->`)).toBe(true);
	});

	test('[issue-004] cuts the report rather than the keys when the keys leave it no room', () => {
		const keys = Array.from({ length: 400 }, (_, i) => key(`k${String(i).padStart(14, '0')}`));
		const body = composeBody(`${REPORT}${'y'.repeat(60_000)}`, keys, 'regeneration');
		expect(body.length).toBeLessThanOrEqual(MAX_BODY);
		expect(body).toContain('The report is cut here');
		expect(body).toContain(`k${'0'.repeat(11)}399`);
	});

	test('[issue-005] records the regeneration as reported only when its section is in the body', () => {
		const keys = Array.from({ length: 400 }, (_, i) => key(`k${String(i).padStart(14, '0')}`));
		const body = composeBody(`${REPORT}${'y'.repeat(MAX_BODY)}`, keys, 'regeneration');
		expect(body).not.toContain('## Regeneration');
		expect(body).not.toContain(REGENERATION_KEY);
	});

	test('[issue-006] keeps the carried keys of the previous body beside those of the run, once each', () => {
		const body = composeBody(REPORT, [key('a')], null, ['a', 'b', REGENERATION_KEY]);
		expect(body.trimEnd().endsWith('<!-- finding-keys: a b -->')).toBe(true);
	});
});

describe('newFindingsComment', () => {
	test('[issue-007] lists the findings whose keys the previous body does not hold', () => {
		const previous = composeBody(REPORT, [key('a')], null);
		const comment = newFindingsComment(previous, [key('a'), key('b', 'the element `geolocation`')], false);
		expect(comment).toContain('1 new finding');
		expect(comment).toContain('the element `geolocation`');
		expect(comment).not.toContain('message of a');
	});

	test('[issue-008] says nothing when no finding is new', () => {
		const previous = composeBody(REPORT, [key('a'), key('b')], null);
		expect(newFindingsComment(previous, [key('b')], false)).toBeNull();
	});

	test('[issue-009] counts a regeneration that the previous body did not have', () => {
		const previous = composeBody(REPORT, [], null);
		expect(newFindingsComment(previous, [], true)).toContain('`yarn up:gen`');
		expect(newFindingsComment(composeBody(REPORT, [], 'x'), [], true)).toBeNull();
	});

	test('[issue-010] takes every finding as new under a body without keys', () => {
		expect(newFindingsComment('An Issue written by hand.', [key('a')], false)).toContain('1 new finding');
	});

	test('[issue-011] reads the keys of the last line, not a line of the same form in the report', () => {
		const previous = composeBody(`${REPORT}\n\`<!-- finding-keys: b -->\`\n`, [key('a')], null);
		const comment = newFindingsComment(previous, [key('a'), key('b', 'the element `install`')], false);
		expect(comment).toContain('1 new finding');
		expect(comment).toContain('the element `install`');
	});
});

describe('previousKeys', () => {
	test('[issue-012] reads the keys of the last line of keys, and none of a body without one', () => {
		expect(previousKeys(composeBody(REPORT, [key('a'), key('b')], null))).toStrictEqual(['a', 'b']);
		expect(previousKeys('An Issue written by hand.')).toStrictEqual([]);
	});
});

describe('reportOf', () => {
	test('[issue-013] gives back the report of a body, without the regeneration and the keys', () => {
		expect(reportOf(composeBody(REPORT, [key('a')], '- `a`: changed\n'))).toBe(REPORT);
		expect(reportOf(composeBody(REPORT, [key('a')], null))).toBe(REPORT);
	});
});

describe('newFindingsComment, its limits', () => {
	test('[issue-014] lists thirty new findings, counts the rest, and cuts a long message', () => {
		const many = Array.from({ length: 32 }, (_, i) => key(`k${i}`, i === 0 ? 'x'.repeat(400) : `message ${i}`));
		const comment = newFindingsComment('', many, false) ?? '';
		expect(comment).toContain('32 new findings');
		expect(comment).toContain(`${'x'.repeat(300)}…`);
		expect(comment).not.toContain('x'.repeat(301));
		expect(comment).toContain('message 29');
		expect(comment).not.toContain('message 30');
		expect(comment).toContain('…and 2 more');
	});
});
