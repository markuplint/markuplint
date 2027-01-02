import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

test('[element-supports-aria-prop-001] element with no element-specific restriction is allowed', async () => {
	expect((await mlRuleTest(rule, '<div aria-pressed="true">y</div>')).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-002] img with no alt and no name takes the global attributes', async () => {
	// ARIA in HTML limits the attributes of an img with an empty alt alone:
	// > Global aria-* attributes and any aria-* attributes applicable to the allowed roles.
	// @see https://www.w3.org/TR/html-aria/#el-img
	const { violations } = await mlRuleTest(rule, '<img src="x.png" aria-relevant="all">');
	expect(violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-003] br aria-atomic is disallowed (properties.only whitelist)', async () => {
	// Mirrors html-aria/misc/br-aria-atomic-novalid.html
	// spec.br.jsonc declares `properties: { only: ["aria-hidden"] }`. Any other
	// aria-* attribute is rejected by the properties.only branch.
	const { violations } = await mlRuleTest(rule, '<br aria-atomic="true">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 5,
			message: 'The "aria-atomic" ARIA property is disallowed on the "br" element',
			raw: 'aria-atomic="true"',
		},
	]);
});

test('[element-supports-aria-prop-004] br aria-hidden is allowed (in properties.only whitelist)', async () => {
	// aria-hidden IS in the only-list, so it must pass.
	expect((await mlRuleTest(rule, '<br aria-hidden="true">')).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-005] wbr aria-atomic is disallowed (same properties.only mechanism)', async () => {
	// Mirrors html-aria/misc/wbr-aria-atomic-novalid.html
	const { violations } = await mlRuleTest(rule, '<wbr aria-atomic="true">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "aria-atomic" ARIA property is disallowed on the "wbr" element',
			raw: 'aria-atomic="true"',
		},
	]);
});

// button[popovertarget] must not have aria-expanded. The popover API
// manages the expanded/collapsed state automatically, so a manual aria-expanded
// is redundant and may drift from the actual state.
test('[element-supports-aria-prop-006] button[popovertarget] aria-expanded is must-not', async () => {
	const { violations } = await mlRuleTest(rule, '<button popovertarget="p" aria-expanded="false">x</button>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message:
				'The "aria-expanded" ARIA state must not use on the "button" element. As its state is already provided by the "popovertarget" attribute',
			raw: 'aria-expanded="false"',
		},
	]);
});

test('[element-supports-aria-prop-007] button without popovertarget allows aria-expanded', async () => {
	// Sanity check: without popovertarget the conditional must not fire.
	expect((await mlRuleTest(rule, '<button aria-expanded="false">x</button>')).violations).toStrictEqual([]);
});

// A button whose command shows or hides a popover must not have aria-expanded: the popover
// gives the expanded state (same reasoning as popovertarget), so a manual aria-expanded is
// redundant and may drift from the actual state.
test('[element-supports-aria-prop-008] button[commandfor] with a popover command: aria-expanded is must-not', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<button command="toggle-popover" commandfor="p" aria-expanded="false">x</button>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 49,
			message:
				'The "aria-expanded" ARIA state must not use on the "button" element. As its state is already provided by the "commandfor" attribute',
			raw: 'aria-expanded="false"',
		},
	]);
});

test('[element-supports-aria-prop-009] button without commandfor allows aria-expanded', async () => {
	// Sanity check: without commandfor the conditional must not fire.
	expect(
		(await mlRuleTest(rule, '<button command="toggle-popover" aria-expanded="false">x</button>')).violations,
	).toStrictEqual([]);
});

// input[type=hidden] sets `properties: false` in spec data, meaning
// any aria-* attribute is disallowed. The check must fire even though the
// element has no implicit role and no explicit role (same root cause as the naming
// prohibition on elements without a role, but element-specific rather than naming-specific).
test('[element-supports-aria-prop-010] aria-hidden on input[type=hidden] is disallowed', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="hidden" aria-hidden="true">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message: 'The "aria-hidden" ARIA state is disallowed on the "input" element',
			raw: 'aria-hidden="true"',
		},
	]);
});

test('[element-supports-aria-prop-011] any aria-* on input[type=hidden] is disallowed', async () => {
	// Confirms the rule fires for arbitrary aria-* attrs, not only aria-hidden.
	const { violations } = await mlRuleTest(rule, '<input type="hidden" aria-label="x">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 22,
			message: 'The "aria-label" ARIA property is disallowed on the "input" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[element-supports-aria-prop-012] input[type=text] aria-hidden is allowed (properties not false)', async () => {
	// Sanity check: properties=false is specific to type=hidden. type=text has
	// implicitRole=textbox and supports global aria-* attrs including aria-hidden.
	expect((await mlRuleTest(rule, '<input type="text" aria-hidden="true">')).violations).toStrictEqual([]);
});

// ARIA in HTML restricts a summary that is a summary for its parent details
// element to "Global aria-* attributes, aria-disabled, and aria-haspopup
// attributes". aria-expanded and aria-pressed conflict with the details.open
// state exposed by the native semantics and must not be used, even though
// markuplint presets summary's implicit role as button.
// https://w3c.github.io/html-aria/#el-summary
test('[element-supports-aria-prop-013] aria-expanded on summary in details is must-not', async () => {
	const { violations } = await mlRuleTest(rule, '<details><summary aria-expanded="false">s</summary></details>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "aria-expanded" ARIA state must not use on the "summary" element',
			raw: 'aria-expanded="false"',
		},
	]);
});

test('[element-supports-aria-prop-014] aria-pressed on summary in details is must-not', async () => {
	const { violations } = await mlRuleTest(rule, '<details><summary aria-pressed="true">s</summary></details>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "aria-pressed" ARIA state must not use on the "summary" element',
			raw: 'aria-pressed="true"',
		},
	]);
});

test('[element-supports-aria-prop-015] aria-disabled on summary in details is allowed', async () => {
	expect(
		(await mlRuleTest(rule, '<details><summary aria-disabled="true">s</summary></details>')).violations,
	).toStrictEqual([]);
});

test('[element-supports-aria-prop-016] aria-haspopup on summary in details is allowed', async () => {
	expect(
		(await mlRuleTest(rule, '<details><summary aria-haspopup="true">s</summary></details>')).violations,
	).toStrictEqual([]);
});

// ARIA in HTML: "otherwise, if the summary element is not a summary for its
// parent details element, authors MAY specify any role, and any global aria-*
// attributes and any aria-* attributes applicable to the allowed roles."
// The must-not is scoped via spec.summary.jsonc conditions to the first
// summary child of details, so a summary outside details keeps button role's
// supported aria-* including aria-expanded and aria-pressed.
test('[element-supports-aria-prop-017] aria-expanded on summary outside details is allowed', async () => {
	expect((await mlRuleTest(rule, '<summary aria-expanded="false">s</summary>')).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-018] aria-pressed on summary outside details is allowed', async () => {
	expect((await mlRuleTest(rule, '<summary aria-pressed="true">s</summary>')).violations).toStrictEqual([]);
});

// A non-first summary in details is not "the summary" per HTML LS §4.11.2; the
// content-model rule already reports the extra summary, so this rule here
// treats it as the "otherwise" ARIA-in-HTML case (button role's supported
// aria-* remain allowed).
test('[element-supports-aria-prop-019] aria-expanded on non-first summary in details is allowed', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<details><summary>first</summary><summary aria-expanded="false">s</summary></details>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[element-supports-aria-prop-020] an upper-case aria-hidden is in the properties.only whitelist', async () => {
	expect((await mlRuleTest(rule, '<br ARIA-HIDDEN="true">')).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-021] an upper-case aria-* outside the properties.only whitelist is reported by the spelling written', async () => {
	const { violations } = await mlRuleTest(rule, '<br ARIA-ATOMIC="true">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 5,
			message: 'The "ARIA-ATOMIC" ARIA property is disallowed on the "br" element',
			raw: 'ARIA-ATOMIC="true"',
		},
	]);
});

test('[element-supports-aria-prop-022] an upper-case aria-* is matched with properties.without', async () => {
	const { violations } = await mlRuleTest(rule, '<button popovertarget="p" ARIA-EXPANDED="false">x</button>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 27,
			message:
				'The "ARIA-EXPANDED" ARIA state must not use on the "button" element. As its state is already provided by the "popovertarget" attribute',
			raw: 'ARIA-EXPANDED="false"',
		},
	]);
});

test('[element-supports-aria-prop-023] JSX: an upper-case aria-hidden on an HTML element is in the whitelist', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<br ARIA-HIDDEN="true" />', { parser })).violations).toStrictEqual([]);

	// Control: an aria-* outside the whitelist is reported on the same element
	const { violations } = await mlRuleTest(rule, '<br ARIA-ATOMIC="true" />', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 5,
			message: 'The "ARIA-ATOMIC" ARIA property is disallowed on the "br" element',
			raw: 'ARIA-ATOMIC="true"',
		},
	]);
});

test('[element-supports-aria-prop-024] JSX: an upper-case aria-* on an svg element is not an ARIA attribute', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg><circle ARIA-LABEL="x" /></svg>', { parser })).violations).toStrictEqual([]);

	// Control: the lower-case name is reported on the same element (it takes no aria-*)
	const { violations } = await mlRuleTest(rule, '<svg><circle aria-label="x" /></svg>', { parser });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "aria-label" ARIA property is disallowed on the "circle" element',
			raw: 'aria-label="x"',
		},
	]);
});

test('[element-supports-aria-prop-025] JSX: an img named by an aria-labelledby whose value is not known until it is rendered is allowed', async () => {
	const source = '<div><img src="a.svg" aria-labelledby={id} /><p id={id}>Label</p></div>';
	expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-026] JSX: an img whose aria-labelledby refers to an element of an id that is not known until it is rendered is allowed', async () => {
	const source = '<div><img src="a.svg" aria-labelledby="label" /><p id={id}>Label</p></div>';
	expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-027] JSX: an aria-labelledby that refers to no element is still reported while every id is known', async () => {
	const source = '<div><img src="a.svg" aria-labelledby="label" /><p id="other">Label</p></div>';
	expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-028] JSX: an img with no alt, whose aria-labelledby the framework does not output, takes the global attributes', async () => {
	const source = '<div><img src="a.svg" aria-labelledby={undefined} aria-relevant="all" /><p id={id}>Label</p></div>';
	expect((await mlRuleTest(rule, source, jsx)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-029] Vue: an img named by a bound aria-labelledby is allowed', async () => {
	const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	const source = '<template><div><img src="a.svg" :aria-labelledby="id" /><p :id="id">Label</p></div></template>';
	expect((await mlRuleTest(rule, source, vue)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-030] Svelte: an img named by a bound aria-labelledby is allowed', async () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const source = '<div><img src="a.svg" aria-labelledby={id} /><p {id}>Label</p></div>';
	expect((await mlRuleTest(rule, source, svelte)).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-031] an img named by an element that a component renders is allowed', async () => {
	const pretenders = [
		{
			selector: 'Heading',
			as: { element: 'div', contents: [{ element: 'h2', attrs: [{ name: 'id', value: 't' }] }] },
		},
	] as const;
	const code = '<div><img src="a.svg" aria-labelledby="t" /><Heading id="t">Label</Heading></div>';
	expect((await mlRuleTest(rule, code, { ...jsx, pretenders })).violations).toStrictEqual([]);

	// An img with no alt takes the global attributes without a name, too
	expect(
		(await mlRuleTest(rule, '<div><img src="a.svg" aria-labelledby="t" /><h2 id="t"></h2></div>', jsx)).violations,
	).toStrictEqual([]);
});

test('[element-supports-aria-prop-032] an img named by an element whose content is not known is allowed', async () => {
	const pretenders = [{ selector: 'Dyn', as: { element: 'span', contents: [{ dynamic: true }] } }] as const;
	const code = '<div><img src="a.svg" aria-labelledby="t" /><p id="t"><Dyn /></p></div>';
	expect((await mlRuleTest(rule, code, { ...jsx, pretenders })).violations).toStrictEqual([]);

	// An img with no alt takes the global attributes without a name, too
	const hidden =
		'<div><img src="a.svg" aria-labelledby="t" /><p id="t"><span aria-hidden="true"><Dyn /></span></p></div>';
	expect((await mlRuleTest(rule, hidden, { ...jsx, pretenders })).violations).toStrictEqual([]);
});

test('[element-supports-aria-prop-033] select first-child button must not have aria-label', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const { violations } = await mlRuleTest(
		rule,
		'<select><button type="button" aria-label="Pick">x</button><option>One</option></select>',
		jsx,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 31,
			message: 'The "aria-label" ARIA property is disallowed on the "button" element',
			raw: 'aria-label="Pick"',
		},
	]);
});

test('[element-supports-aria-prop-034] selectedcontent inside select must not have aria-hidden', async () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
	const { violations } = await mlRuleTest(
		rule,
		'<select><button type="button"><selectedcontent aria-hidden="true"></selectedcontent></button><option>One</option></select>',
		jsx,
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 48,
			message: 'The "aria-hidden" ARIA state is disallowed on the "selectedcontent" element',
			raw: 'aria-hidden="true"',
		},
	]);
});

test('[element-supports-aria-prop-035] a prop of a component that its `as` attribute makes stand for an element is not judged against the element', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<a href="/" aria-disabled="true">t</a>', config)).violations.length).toBe(1);
	expect(
		(await mlRuleTest(rule, '<Box href="/" aria-disabled="true" as="a">t</Box>', config)).violations,
	).toStrictEqual([]);
});

test.each([
	'<button commandfor="p" command="show-modal" aria-expanded="false">x</button>',
	'<button commandfor="p" command="close" aria-expanded="false">x</button>',
	'<button commandfor="p" command="request-close" aria-expanded="false">x</button>',
	'<button commandfor="p" command="--custom" aria-expanded="false">x</button>',
	'<button commandfor="p" command="toggle-overscroll" aria-expanded="false">x</button>',
	'<button commandfor="p" aria-expanded="false">x</button>',
])(
	'[element-supports-aria-prop-036] aria-expanded is allowed beside a command that is no popover command: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	'<button commandfor="p" command={cmd} aria-expanded="false">x</button>',
	'<button commandfor="p" {...p} aria-expanded="false">x</button>',
])(
	'[element-supports-aria-prop-037] aria-expanded is allowed beside a command known only at run time: %s',
	async html => {
		expect((await mlRuleTest(rule, html, jsx)).violations).toStrictEqual([]);
	},
);

test.each([
	['<button commandfor="p" command="show-popover" aria-expanded="false">x</button>', 47],
	['<button commandfor="p" command="hide-popover" aria-expanded="false">x</button>', 47],
	['<button commandfor="p" command="TOGGLE-POPOVER" aria-expanded="false">x</button>', 49],
])('[element-supports-aria-prop-038] aria-expanded must not be beside a popover command: %s', async (html, col) => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col,
			message:
				'The "aria-expanded" ARIA state must not use on the "button" element. As its state is already provided by the "commandfor" attribute',
			raw: 'aria-expanded="false"',
		},
	]);
});

test('[element-supports-aria-prop-039] popovertarget forbids aria-expanded beside a command with no mapping', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<button popovertarget="p" commandfor="d" command="show-modal" aria-expanded="false">x</button>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 63,
			message:
				'The "aria-expanded" ARIA state must not use on the "button" element. As its state is already provided by the "popovertarget" attribute',
			raw: 'aria-expanded="false"',
		},
	]);
});

test('[element-supports-aria-prop-040] an option in a component that nothing resolves may be in a select', async () => {
	const violations = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } })).violations;
	expect(await violations('<Unknown><option aria-checked="true">a</option></Unknown>')).toStrictEqual([]);
	expect(await violations('<Unknown><div><option aria-checked="true">a</option></div></Unknown>')).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 23,
			message: 'The "aria-checked" ARIA state is disallowed on the "option" element',
			raw: 'aria-checked="true"',
		},
	]);
});

describe('an attribute that is allowed with one value alone', () => {
	const violation = (raw: string, col = 25) => ({
		severity: 'error',
		line: 1,
		col,
		message:
			'The value of the "aria-hidden" attribute is disallowed on the "img" element. Allowed values are: "true"',
		raw,
	});

	test.each(['aria-hidden="true"', 'aria-hidden="TRUE"'])(
		'[element-supports-aria-prop-041] an img with an empty alt takes %s',
		async attr => {
			expect((await mlRuleTest(rule, `<img src="a.png" alt="" ${attr}>`)).violations).toStrictEqual([]);
		},
	);

	test.each(['aria-hidden="false"', 'aria-hidden=""', 'aria-hidden', 'aria-hidden="a"'])(
		'[element-supports-aria-prop-042] an img with an empty alt does not take %s',
		async attr => {
			expect((await mlRuleTest(rule, `<img src="a.png" alt="" ${attr}>`)).violations).toStrictEqual([
				violation(attr),
			]);
		},
	);

	test.each(['aria-hidden', 'aria-hidden={true}', 'aria-hidden={x}', 'aria-hidden={undefined}'])(
		'[element-supports-aria-prop-043] JSX: a value that is true, or that code does not tell, is taken: %s',
		async attr => {
			const { violations } = await mlRuleTest(rule, `<img src="a.png" alt="" ${attr} />`, { parser: jsx.parser });
			expect(violations).toStrictEqual([]);
		},
	);

	test('[element-supports-aria-prop-052] JSX: a value that code tells is compared', async () => {
		const { violations } = await mlRuleTest(rule, '<img src="a.png" alt="" aria-hidden={false} />', {
			parser: jsx.parser,
		});
		expect(violations).toStrictEqual([violation('aria-hidden={false}')]);
	});

	test.each([
		'<picture aria-hidden="false"><img src="a.png" alt="a"></picture>',
		'<br aria-hidden="false">',
		'<wbr aria-hidden="false">',
	])('[element-supports-aria-prop-044] picture, br and wbr take aria-hidden with any value: %s', async source => {
		expect((await mlRuleTest(rule, source)).violations).toStrictEqual([]);
	});

	test.each(['1.1', '1.2', '1.3'] as const)(
		'[element-supports-aria-prop-053] an img with an empty alt takes aria-hidden="true" alone in WAI-ARIA %s',
		async version => {
			const { violations } = await mlRuleTest(
				rule,
				'<img src="a.png" alt="" aria-hidden="true"><img src="a.png" alt="" aria-hidden="false">',
				{ rule: { options: { version } } },
			);
			expect(violations.map(v => v.raw)).toStrictEqual(['aria-hidden="false"']);
		},
	);

	test('[element-supports-aria-prop-045] an img with no alt and no name takes aria-hidden with any value', async () => {
		expect((await mlRuleTest(rule, '<img src="a.png" aria-hidden="false">')).violations).toStrictEqual([]);
	});
});

describe('an img with an empty alt', () => {
	test.each(['alt=""', 'alt', 'alt=" "'])(
		'[element-supports-aria-prop-046] %s: takes no attribute but aria-hidden',
		async alt => {
			expect((await mlRuleTest(rule, `<img src="a.png" ${alt} aria-live="off">`)).violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 19 + alt.length,
					message: 'The "aria-live" ARIA property is disallowed on the "img" element',
					raw: 'aria-live="off"',
				},
			]);
		},
	);

	test.each([
		'<img src="a.png" alt="" aria-label="a" aria-describedby="b">',
		'<div><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c" aria-hidden="false"></div>',
	])('[element-supports-aria-prop-047] one that another attribute names is not limited: %s', async source => {
		expect((await mlRuleTest(rule, source)).violations).toStrictEqual([]);
	});

	test.each([
		['aria-label=""', ['aria-label=""']],
		['aria-label=" "', ['aria-label=" "']],
		['aria-label="  " aria-live="off"', ['aria-label="  "', 'aria-live="off"']],
		['aria-label="\n" aria-live="off"', ['aria-label="\n"', 'aria-live="off"']],
		['title="a" aria-live="off"', ['aria-live="off"']],
		['aria-label=" " style="display: block"', ['aria-label=" "']],
	])('[element-supports-aria-prop-048] a blank aria-label, and a title, do not name it: %j', async (attrs, raws) => {
		const { violations } = await mlRuleTest(rule, `<img src="a.png" alt="" ${attrs}>`);
		expect(violations.map(v => v.raw)).toStrictEqual(raws);
	});

	const heading = {
		selector: 'Heading',
		as: { element: 'div', contents: [{ element: 'h2', attrs: [{ name: 'id', value: 't' }] }] },
	} as const;
	const dyn = { selector: 'Dyn', as: { element: 'span', contents: [{ dynamic: true }] } } as const;

	test.each([
		['a value that is not known', '<img alt="" aria-labelledby={id} /><p id={id}>Label</p>'],
		['an element of an id that is not known', '<img alt="" aria-labelledby="t" /><p id={id}>Label</p>'],
		['an element that a component renders', '<img alt="" aria-labelledby="t" /><Heading id="t">Label</Heading>'],
		['an element whose content is not known', '<img alt="" aria-labelledby="t" /><p id="t"><Dyn /></p>'],
	])('[element-supports-aria-prop-049] JSX: one that may be named by %s is not limited', async (_, source) => {
		const { violations } = await mlRuleTest(rule, `<div>${source}</div>`, { ...jsx, pretenders: [heading, dyn] });
		expect(violations).toStrictEqual([]);
	});

	test.each([
		[
			'a reference that is not output',
			'<img alt="" aria-labelledby={undefined} aria-live="off" /><p id={id}>a</p>',
			'aria-live="off"',
		],
		['an element with no text', '<img alt="" aria-labelledby="t" /><h2 id="t"></h2>', 'aria-labelledby="t"'],
		[
			'an element whose content the name does not read',
			'<img alt="" aria-labelledby="t" /><p id="t"><span aria-hidden="true"><Dyn /></span></p>',
			'aria-labelledby="t"',
		],
	])('[element-supports-aria-prop-050] JSX: %s does not name one', async (_, source, raw) => {
		const { violations } = await mlRuleTest(rule, `<div>${source}</div>`, { ...jsx, pretenders: [heading, dyn] });
		expect(violations.map(v => v.raw)).toStrictEqual([raw]);
	});

	test.each([
		'<img src="a.png" alt="a" aria-hidden="true" aria-describedby="b">',
		'<img src="a.png" alt="a" hidden aria-describedby="b">',
		'<div hidden><img src="a.png" alt="a" aria-describedby="b"></div>',
		'<img src="a.png" alt="a" style="display: none" aria-describedby="b">',
		'<img src="a.png" alt="" aria-label="a" aria-hidden="true">',
		'<img src="a.png" alt="" aria-label="a" style="display: none">',
		'<img src="a.png" alt="" aria-label="a" style="DISPLAY:NONE">',
		'<img src="a.png" alt="" aria-label="a" style="visibility: hidden">',
		'<div><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c" aria-hidden="true"></div>',
		'<div><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c" hidden aria-live="off"></div>',
		'<div hidden><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c"></div>',
		'<div aria-hidden="true"><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c"></div>',
		'<div style="display: none"><p id="c">c</p><img src="a.png" alt="" aria-labelledby="c"></div>',
	])(
		'[element-supports-aria-prop-051] an img that has no name for being hidden is not taken for one: %s',
		async source => {
			expect((await mlRuleTest(rule, source)).violations).toStrictEqual([]);
		},
	);
});

test('[element-supports-aria-prop-054] ARIA 1.1 names aria-checked on a checkbox with aria-pressed, whose checked attribute gives it', async () => {
	const { violations } = await mlRuleTest(rule, '<input type="checkbox" aria-pressed="true" aria-checked="true">', {
		rule: { options: { version: '1.1' } },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 44,
			message:
				'The "aria-checked" ARIA state should not use on the "input" element. Add the "checked" attribute if you use the ARIA state',
			raw: 'aria-checked="true"',
		},
	]);
});

const onALink = (col: number, raw = 'aria-disabled="true"') => ({
	severity: 'error',
	line: 1,
	col,
	message:
		'The "aria-disabled" ARIA state is not recommended to use on the "a" element. Remove the "href" attribute if you use the ARIA state',
	raw,
});

// ARIA in HTML restricts `aria-disabled="true"` on an `a` element with an href attribute only
// (https://www.w3.org/TR/html-aria/#el-a)
test.each([
	['1.1', '<a aria-disabled="true">t</a>', []],
	['1.1', '<a role="link" aria-disabled="true">t</a>', []],
	['1.1', '<a role="button" aria-disabled="true">t</a>', []],
	['1.1', '<a href="/" aria-disabled="true">t</a>', [onALink(13)]],
	['1.1', '<a href="" aria-disabled="TRUE">t</a>', [onALink(12, 'aria-disabled="TRUE"')]],
	['1.2', '<a aria-disabled="true">t</a>', []],
	['1.2', '<a role="link" aria-disabled="true">t</a>', []],
	['1.2', '<a role="button" aria-disabled="true">t</a>', []],
	['1.2', '<a href="/" aria-disabled="true">t</a>', [onALink(13)]],
	['1.2', '<a href="" aria-disabled="TRUE">t</a>', [onALink(12, 'aria-disabled="TRUE"')]],
	['1.3', '<a aria-disabled="true">t</a>', []],
	['1.3', '<a role="link" aria-disabled="true">t</a>', []],
	['1.3', '<a role="button" aria-disabled="true">t</a>', []],
	['1.3', '<a href="/" aria-disabled="true">t</a>', [onALink(13)]],
	['1.3', '<a href="" aria-disabled="TRUE">t</a>', [onALink(12, 'aria-disabled="TRUE"')]],
] as const)(
	'[element-supports-aria-prop-055] aria-disabled on an a in ARIA %s: %s',
	async (version, html, expected) => {
		const { violations } = await mlRuleTest(rule, html, { rule: { options: { version } } });
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	'<a href="/" aria-disabled="false">t</a>',
	'<a href="/" aria-disabled="">t</a>',
	// Not trimmed: the value is not `true`, which `no-invalid-aria-prop-value` reports
	'<a href="/" aria-disabled=" true ">t</a>',
	'<a href="/" aria-disabled={x}>t</a>',
	// The code of an expression is not the value, also where it reads as `true`
	'<a href="/" aria-disabled={TRUE}>t</a>',
	'<a {...p} aria-disabled="true">t</a>',
	'<a href={undefined} aria-disabled="true">t</a>',
])('[element-supports-aria-prop-056] aria-disabled that is not restricted or not told: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations).toStrictEqual([]);
});

test.each([
	['<a href={url} aria-disabled="true">t</a>', onALink(15)],
	['<a href="/" {...p} aria-disabled="true">t</a>', onALink(20)],
	['<a {...p} href="/" aria-disabled="true">t</a>', onALink(20)],
	['<a href="/" aria-disabled={true}>t</a>', onALink(13, 'aria-disabled={true}')],
	['<a href="/" aria-disabled={"true"}>t</a>', onALink(13, 'aria-disabled={"true"}')],
])('[element-supports-aria-prop-057] an href that is written restricts aria-disabled: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations).toStrictEqual([expected]);
});

const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

test.each([
	['<template><a :href="url" aria-disabled="true">t</a></template>', vue, [onALink(26)]],
	['<template><a href="/" :aria-disabled="true">t</a></template>', vue, [onALink(23, ':aria-disabled="true"')]],
	['<template><a v-bind="x" aria-disabled="true">t</a></template>', vue, []],
	['<a {href} aria-disabled="true">t</a>', svelte, [onALink(11)]],
	['<a {...p} aria-disabled="true">t</a>', svelte, []],
])('[element-supports-aria-prop-058] aria-disabled on an a in a component: %s', async (code, config, expected) => {
	const { violations } = await mlRuleTest(rule, code, config);
	expect(violations).toStrictEqual(expected);
});

test.each([
	['<MyLink aria-disabled="true">t</MyLink>', []],
	['<MyLink href="/" aria-disabled="true">t</MyLink>', [onALink(18)]],
])('[element-supports-aria-prop-059] aria-disabled on a component that stands for an a: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'MyLink', as: { element: 'a', inheritAttrs: true } }],
	});
	expect(violations).toStrictEqual(expected);
});

test.each([
	['alt="  "', 27],
	['alt="\t"', 26],
])(
	'[element-supports-aria-prop-060] an img whose alt is white space alone takes no ARIA property but aria-hidden="true": %s',
	async (attrs, col) => {
		const { violations } = await mlRuleTest(rule, `<img src="a.png" ${attrs} aria-live="off">`);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col,
				message: 'The "aria-live" ARIA property is disallowed on the "img" element',
				raw: 'aria-live="off"',
			},
		]);
		expect((await mlRuleTest(rule, `<img src="a.png" ${attrs} aria-hidden="true">`)).violations).toStrictEqual([]);
	},
);
