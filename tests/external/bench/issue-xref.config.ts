/**
 * Config-as-code mapping from GitHub issue number to the benchmark fixture
 * pattern that backs (or fails to back) the issue's claim. Consumed by
 * `xref-issue.ts` to generate a `<!-- bench-xref:begin v1 -->` block at the
 * end of each issue body.
 *
 * Three kinds:
 * - `primary`   — fixtures exist; filter + (optional) note + (optional)
 *                 `bodyOverride` that replaces the issue body before the
 *                 xref block is appended.
 * - `secondary` — no matching fixture in the current nu-validator suite;
 *                 write a stub explaining why.
 * - `umbrella`  — a meta issue. xref block renders a triage table for the
 *                 primary issues listed in `primaryIssues`.
 */

export type PrimaryMapping = {
	readonly kind: 'primary';
	readonly issue: number;
	readonly filter: RegExp;
	readonly note?: string;
	/**
	 * Factory that returns the full replacement body. Lazy so importing the
	 * config module does not touch the filesystem just to register the
	 * mapping — only builds that actually render the primary block call
	 * through. Reading from a co-located `.md` file is the recommended
	 * pattern; recreate `tests/external/bench/issue-xref/<name>.md` if needed.
	 */
	readonly bodyOverride?: () => string;
};

export type SecondaryMapping = {
	readonly kind: 'secondary';
	readonly issue: number;
	readonly reason: string;
};

export type UmbrellaMapping = {
	readonly kind: 'umbrella';
	readonly issue: number;
	/**
	 * Explicit roll-up list. Omit to auto-derive from every `primary`
	 * mapping in the config — preferred, because manual lists drift every
	 * time a new primary issue is added.
	 */
	readonly primaryIssues?: readonly number[];
};

export type XrefMapping = PrimaryMapping | SecondaryMapping | UmbrellaMapping;

export const xrefMappings: readonly XrefMapping[] = [
	// === 1 次群: bench で裏取れる Issue ===
	{
		kind: 'primary',
		issue: 293,
		filter: /html-svg\/filters-/,
		note: '`ml-only` fixtures here are all W3C SVG 1.1 test-suite files; their violations are `no-obsolete-element` / `no-obsolete-attr` / `no-unknown-attr` / `no-disallowed-attr` / `permitted-contents` on SVG 1.1 remnants (`version`, `baseProfile`, `xmlns:xlink`, `<font-face>` and the other elements SVG 2 removed, `font-family` with a custom family), not on filter references. markuplint is spec-correct under SVG 2; nu-validator is lax on these SVG 1.1 features. The proposed `svg-filter-reference-relationship` rule is unrelated and not blocked by this noise.',
	},
	{
		kind: 'primary',
		issue: 3946,
		filter: /^html\/elements\/style\/(?:css-(?:property-error|anchor|highlight|part|picker|position|scroll-button|unknown-functional|view-transition).*-novalid|(?:font-face|keyframes|page)-nested-.*-novalid|(?:nesting|scope)-property-error-novalid|missing-semicolon-.*-novalid|in-body-(?:bare-block|charset-not-first|scope-start-in-when|style-rule-in-when)-novalid)/,
		note: "What a conformant style sheet is, the CSS specifications say. They are in markuplint's reference scope (`website/community/support-policy.mdx`), but no rule reads the content of `<style>`, so the fixtures are `deferred-CSS` until one does: the pattern `CSS: ` in `excluded-ids.json#patterns[]` makes them `nu-over`. They will flip to `match-error` when a rule checks the grammar of CSS (css-tree, already a dependency of `packages/@markuplint/types`, is a plausible candidate for the syntax).",
	},
	{
		kind: 'primary',
		issue: 5707,
		filter: /^html\/elements\/style\/in-body-(?:group-style-rule|import|noscript|scope-start|style-rule)/,
		note: 'nu-validator is right on these. No rule reads the content of `<style>`, so the fixtures are `deferred-style-in-body` in `excluded-ids.json#patterns[]`, and will flip to `match-error` when a rule checks it.',
	},
	{
		kind: 'primary',
		issue: 5708,
		filter: /^html-aria\/misc\/(?:menu-owns-button|menubar-child-button)-novalid/,
		note: 'nu-validator is right on these. `require-owned-elements` reports an element that owns no allowed child at all, and these own a menuitem beside the button. They are `deferred-allowed-child-roles` in `excluded-ids.json#entries[]`, and will flip to `match-error` when a rule checks each child.',
	},
	// === 2 次群: bench では裏取れない Issue（ステルブロック） ===
	{
		kind: 'secondary',
		issue: 296,
		reason: 'No fixture covers the `<svg><title>` accessibility requirement in the nu-validator suite.',
	},
	{
		kind: 'secondary',
		issue: 359,
		reason: 'Proposed new rule; no fixture in the nu-validator suite probes case-sensitive attribute values.',
	},
	{
		kind: 'secondary',
		issue: 358,
		reason: 'Proposed new rule; no fixture in the nu-validator suite probes whitespace inside attribute values.',
	},
];
