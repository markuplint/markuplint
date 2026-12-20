import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

function wrap(content: string): string {
	return `<!doctype html><html><head><title>t</title>${content}</head><body></body></html>`;
}

test('[valid-speculation-rules-001] script without type attribute is ignored', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script>console.log("ok");</script>'));
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-002] script type=module is ignored', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="module">import "./a.js";</script>'));
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-003] minimal valid list rule', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["https://example.com"]}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-004] minimal valid document rule', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":"/*"}}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-005] both prefetch and prerender rule sets', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"]}],"prerender":[{"source":"document","where":{"href_matches":"/*"}}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-006] source inferred as list from urls', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"urls":["/page1.html"]}]}</script>'),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-007] source inferred as document from where', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"eagerness":"moderate","where":{"href_matches":"/*"}}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-008] href_matches accepts an array of strings', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":["/blog/*","/news/*"]}}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-009] nested and / or / not predicates', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"and":[{"or":[{"href_matches":"/articles/*"},{"href_matches":"/blog/*"}]},{"not":{"selector_matches":[".no-prefetch","a[rel~=nofollow]"]}}]},"eagerness":"conservative"}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-010] type matching is case-insensitive', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="SpeculationRules">{"prefetch":[{"source":"list","urls":["/a"]}]}</script>'),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-011] empty rule set array is allowed', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="speculationrules">{"prefetch":[]}</script>'));
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-012] eagerness "immediate" is allowed (HTML LS §7.6)', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"eagerness":"immediate"}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-013] additional spec rule keys are allowed (HTML LS §7.6.1.2)', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"relative_to":"document","referrer_policy":"no-referrer","requires":["anonymous-client-ip-when-cross-origin"],"expects_no_vary_search":"params=(\\"a\\")","target_hint":"_blank","tag":"my-tag"}]}</script>',
		),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-014] top-level "tag" is allowed alongside a rule set', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"tag":"my-tag","prefetch":[{"source":"list","urls":["/a"]}]}</script>'),
	);
	expect(violations.length).toBe(0);
});

test('[valid-speculation-rules-015] empty content', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="speculationrules"></script>'));
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Speculation rules must contain a JSON object',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-016] content is not JSON', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="speculationrules">{ invalid json</script>'));
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Speculation rules must be valid JSON',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-017] top-level value is an array', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="speculationrules">["a","b"]</script>'));
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Speculation rules must be a JSON object',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-018] missing both prefetch and prerender', async () => {
	const { violations } = await mlRuleTest(rule, wrap('<script type="speculationrules">{}</script>'));
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Speculation rules must be an object with a "prefetch" or "prerender" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-019] forbidden top-level key', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[],"unknownProp":true}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The speculation rules top-level key "unknownProp" is not allowed (use "tag", "prefetch", or "prerender")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-020] rule set is not an array', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":"not-array"}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "prefetch" property of speculation rules must be a JSON array',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-021] rule is not an object', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":["not-an-object"]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The speculation rule prefetch[0] must be a JSON object',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-022] forbidden rule key', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"unknownProp":true}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The speculation rule key "unknownProp" is not allowed (use "source", "urls", "where", "relative_to", "eagerness", "referrer_policy", "tag", "requires", "expects_no_vary_search", or "target_hint")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-023] source is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":123}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "source" of prefetch[0] must be a string',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-024] source has an invalid value', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"invalid"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "source" value "invalid" is not allowed (use "list" or "document")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-025] list rule is missing urls', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The list rule prefetch[0] must have a "urls" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-026] list rule has a where', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"where":{"href_matches":"*"}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The list rule prefetch[0] must not have a "where" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-027] document rule is missing where', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The document rule prefetch[0] must have a "where" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-028] document rule has urls', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":"*"},"urls":["/a"]}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The document rule prefetch[0] must not have a "urls" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-029] rule has neither source, urls, nor where', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"eagerness":"moderate"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The speculation rule prefetch[0] must have a "source", or exactly one of "urls" or "where"',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-030] rule has both urls and where without source', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"urls":["/a"],"where":{"href_matches":"/*"}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The speculation rule prefetch[0] must have a "source", or exactly one of "urls" or "where"',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-031] urls is not an array', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list","urls":"not-array"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "urls" of prefetch[0] must be a JSON array',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-032] urls is empty', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list","urls":[]}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "urls" of prefetch[0] must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-033] a url item is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list","urls":[123]}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The URL at index 0 in "urls" must be a string',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-034] a url item is an empty string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list","urls":[""]}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The URL at index 0 in "urls" must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-035] eagerness is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"eagerness":123}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "eagerness" of prefetch[0] must be a string',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-036] eagerness has an invalid value', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"list","urls":["/a"],"eagerness":"invalid"}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The "eagerness" value "invalid" is not allowed (use "immediate", "eager", "moderate", or "conservative")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-037] where is not an object', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":"not-object"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "where" condition of prefetch[0] must be a JSON object',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-038] where has no predicate', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":{}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The "where" condition of prefetch[0] must have exactly one predicate ("and", "or", "not", "href_matches", or "selector_matches")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-039] where has multiple predicates', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":"*","selector_matches":"a"}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "where" condition of prefetch[0] must have exactly one predicate, but has multiple',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-040] and predicate is empty', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":{"and":[]}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "and" predicate must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-041] and predicate is not an array', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"and":"not-array"}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "and" predicate must be a JSON array',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-042] href_matches is an empty string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":""}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "href_matches" pattern must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-043] href_matches is an empty array', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":[]}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "href_matches" pattern must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-044] href_matches is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":123}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "href_matches" pattern must be a string or an array of strings',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-045] selector_matches is an empty string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"selector_matches":""}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "selector_matches" pattern must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-046] selector_matches is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"selector_matches":123}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "selector_matches" pattern must be a string or an array of strings',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-047] unknown predicate key', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":{"unknown":"x"}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The predicate key "unknown" is not allowed (use "and", "or", "not", "href_matches", or "selector_matches")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-048] a pattern array item is not a string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"href_matches":["/ok/*",123]}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Item [1] of the "href_matches" pattern must be a string',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-049] a pattern array item is an empty string', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"selector_matches":["a",""]}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'Item [1] of the "selector_matches" pattern must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-050] a not predicate value is not an object', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":{"not":"x"}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "not" predicate must be a JSON object',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-051] prerender rule set is validated like prefetch', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prerender":[{"source":"list"}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The list rule prerender[0] must have a "urls" property',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-052] or predicate is not an array', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"or":"not-array"}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "or" predicate must be a JSON array',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-053] or predicate is empty', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap('<script type="speculationrules">{"prefetch":[{"source":"document","where":{"or":[]}}]}</script>'),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message: 'The "or" predicate must not be empty',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-054] a nested predicate inside and is invalid', async () => {
	const { violations } = await mlRuleTest(
		rule,
		wrap(
			'<script type="speculationrules">{"prefetch":[{"source":"document","where":{"and":[{"href_matches":"/ok/*"},{"unknown":"x"}]}}]}</script>',
		),
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The predicate key "unknown" is not allowed (use "and", "or", "not", "href_matches", or "selector_matches")',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-055] a top-level key that is not allowed is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<script type="speculationrules">{"foo":[]}</script>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message:
				'投機的ルールのトップレベルキー「foo」は許可されていません(「tag」「prefetch」「prerender」のいずれかを使用してください)',
			raw: '<script type="speculationrules">',
		},
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: '投機的ルールは「prefetch」または「prerender」プロパティを持つオブジェクトにするべきです',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-056] a list rule without urls is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<script type="speculationrules">{"prefetch":[{"source":"list"}]}</script>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'リストルール「prefetch[0]」は「urls」プロパティを持つべきです',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-057] the eagerness value is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<script type="speculationrules">{"prefetch":[{"source":"list","eagerness":"x"}]}</script>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message:
				'「eagerness」の値「x」は許可されていません(「immediate」「eager」「moderate」「conservative」のいずれかを使用してください)',
			raw: '<script type="speculationrules">',
		},
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'リストルール「prefetch[0]」は「urls」プロパティを持つべきです',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-058] a pattern is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":1}]}}]}</script>',
		undefined,
		false,
		'ja',
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: '「href_matches」パターンは文字列または文字列の配列にするべきです',
			raw: '<script type="speculationrules">',
		},
	]);
});

test.each([
	[' \n\t\r ', 'Speculation rules must contain a JSON object'],
	['\f', 'Speculation rules must be valid JSON'],
	['\u00A0', 'Speculation rules must be valid JSON'],
])(
	'[valid-speculation-rules-059] the white space of JSON is ASCII white space without form feed: %j',
	async (content, message) => {
		const { violations } = await mlRuleTest(rule, `<script type="speculationrules">${content}</script>`);
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 1, message, raw: '<script type="speculationrules">' },
		]);
	},
);

test('[valid-speculation-rules-060] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-script as="script" type="speculationrules">{</x-script>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Speculation rules must be valid JSON',
			raw: '<x-script as="script" type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-061] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<Script as="script" type="speculationrules">not json</Script>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[valid-speculation-rules-062] a component that a pretender with `inheritAttrs` makes the element is judged, with no `as` written', async () => {
	const { violations } = await mlRuleTest(rule, '<x-script type="speculationrules">{</x-script>', {
		pretenders: [{ selector: 'x-script', as: { element: 'script', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Speculation rules must be valid JSON',
			raw: '<x-script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-063] content that is an expression is not known, and is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<script type="speculationrules">{JSON.stringify(data)}</script>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[valid-speculation-rules-064] content that is written as JSX text is judged', async () => {
	const { violations } = await mlRuleTest(rule, '<script type="speculationrules">not json</script>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Speculation rules must be valid JSON',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-065] the value of a string literal is the text that is judged', async () => {
	const { violations } = await mlRuleTest(rule, `<script type="speculationrules">{'{"a":'}</script>`, {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Speculation rules must be valid JSON',
			raw: '<script type="speculationrules">',
		},
	]);
});

test('[valid-speculation-rules-066] the value of a string literal that is valid is not reported', async () => {
	const { violations } = await mlRuleTest(rule, `<script type="speculationrules">{'{"prefetch":[]}'}</script>`, {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[valid-speculation-rules-067] the content of a component whose pretender declares what it renders around the children is not known', async () => {
	const { violations } = await mlRuleTest(rule, '<x-script type="speculationrules"></x-script>', {
		pretenders: [
			{
				selector: 'x-script',
				as: { element: 'script', inheritAttrs: true, contents: [{ dynamic: true }, { slot: true }] },
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[valid-speculation-rules-068] the content of a component that a pretender makes a script is read as the JSX it is', async () => {
	const { violations } = await mlRuleTest(rule, `<MyScript type="speculationrules">{'{"prefetch":[]}'}</MyScript>`, {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'MyScript', as: { element: 'script', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[valid-speculation-rules-069] the content of a component that a pretender makes a script is judged', async () => {
	const { violations } = await mlRuleTest(rule, `<MyScript type="speculationrules">{'not json'}</MyScript>`, {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'MyScript', as: { element: 'script', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'Speculation rules must be valid JSON',
			raw: '<MyScript type="speculationrules">',
		},
	]);
});

test.each([
	`<template><MyScript type="speculationrules">{"prefetch":[]}</MyScript></template>`,
	'<template><MyScript type="speculationrules">{{ map }}</MyScript></template>',
])(
	'[valid-speculation-rules-070] the text of a Vue component that a pretender makes a script is read, and a mustache is not known (%s)',
	async source => {
		const { violations } = await mlRuleTest(rule, source, {
			parser: { '.*': '@markuplint/vue-parser' },
			pretenders: [{ selector: 'MyScript', as: { element: 'script', inheritAttrs: true } }],
		});
		expect(violations).toStrictEqual([]);
	},
);

test('[valid-speculation-rules-071] the text of a Vue component that a pretender makes a script is judged', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><MyScript type="speculationrules">not json</MyScript></template>',
		{
			parser: { '.*': '@markuplint/vue-parser' },
			pretenders: [{ selector: 'MyScript', as: { element: 'script', inheritAttrs: true } }],
		},
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 11,
			message: 'Speculation rules must be valid JSON',
			raw: '<MyScript type="speculationrules">',
		},
	]);
});
