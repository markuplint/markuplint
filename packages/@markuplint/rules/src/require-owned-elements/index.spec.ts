import type { Config, Pretender } from '@markuplint/ml-config';

import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

test('[require-owned-elements-001] list with listitem', async () => {
	expect((await mlRuleTest(rule, '<div role="list"><div role="listitem">item</div></div>')).violations).toStrictEqual(
		[],
	);
});

test('[require-owned-elements-002] no role', async () => {
	expect((await mlRuleTest(rule, '<div></div>')).violations).toStrictEqual([]);
});

test('[require-owned-elements-003] a listbox that owns an option through aria-owns', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div role="listbox" aria-owns="existing-id nonexistent-id">Listbox</div><div id="existing-id" role="option">Option 1</div>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[require-owned-elements-004] a listbox that owns, through aria-owns, a generic with an option in it', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div role="listbox" aria-owns="id1"></div><div id="id1"><div><div role="option">option text</div></div></div>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[require-owned-elements-005] list without listitem', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="list"><div>not a listitem</div></div>');
	expect(violations.length).toBe(1);
	expect(violations[0]!.severity).toBe('error');
});

test('[require-owned-elements-006] a child that another element owns through aria-owns is not a child of its parent', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div role="listbox"><div id="o" role="option"></div></div><div role="group" aria-owns="o"></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the roles: "group > option", "option". Or, require aria-busy="true"',
			raw: '<div role="listbox">',
		},
	]);
});

test('[require-owned-elements-007] aria-owns in a declarative shadow root moves the child it refers to', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div role="list"><template shadowrootmode="open"><div role="listitem" id="i"></div><div role="group" aria-owns="i"></div></template></div>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "list" role expects the "listitem" role',
			raw: '<div role="list">',
		},
	]);
});

test('[require-owned-elements-008] what aria-owns moves is not known in a document with a block of template syntax', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div role="listbox" aria-owns="o"></div>{#if a}<div id="o" role="listitem"></div>{:else}<div id="o" role="option"></div>{/if}',
				{ parser: { '.*': '@markuplint/svelte-parser' } },
			)
		).violations,
	).toStrictEqual([]);
});

test('[require-owned-elements-009] an aria-owns whose value is not known until it is rendered may own the owned element', async () => {
	expect(
		(
			await mlRuleTest(rule, '<div role="listbox" aria-owns={ids}></div>', {
				parser: { '.*': '@markuplint/jsx-parser' },
			})
		).violations,
	).toStrictEqual([]);
});

// Empty containers warn with busy suggestion (not error)
test('[require-owned-elements-010] empty ul warns with busy suggestion', async () => {
	const { violations } = await mlRuleTest(rule, '<ul></ul>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<ul>',
		},
	]);
});

test('[require-owned-elements-011] empty div[role=list] warns with busy suggestion', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="list"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<div role="list">',
		},
	]);
});

test('[require-owned-elements-012] empty menu warns with busy suggestion', async () => {
	const { violations } = await mlRuleTest(rule, '<menu></menu>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<menu>',
		},
	]);
});

test('[require-owned-elements-013] ul with aria-busy="true" is valid', async () => {
	expect((await mlRuleTest(rule, '<ul aria-busy="true"></ul>')).violations).toStrictEqual([]);
});

// A pretended component renders owned elements itself (`contents` / `slots`)
const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

const EXPECTS_LISTITEM = 'The "list" role expects the "listitem" role';
const REQUIRES_LISTITEM = 'The child element requires the "listitem" role. Or, require aria-busy="true"';

test('[require-owned-elements-014] the owned element the component renders itself satisfies the role', async () => {
	const { violations } = await mlRuleTest(rule, '<List />', {
		...jsx,
		pretenders: [{ selector: 'List', as: { element: 'ul', contents: [{ element: 'li' }] } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-015] rendered elements that are not owned elements do not satisfy the role', async () => {
	const { violations } = await mlRuleTest(rule, '<List />', {
		...jsx,
		pretenders: [{ selector: 'List', as: { element: 'ul', contents: [{ element: 'div' }] } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: EXPECTS_LISTITEM,
			raw: '<List />',
		},
	]);
});

test('[require-owned-elements-016] children given at the usage site still count next to the rendered elements', async () => {
	const config = {
		...jsx,
		pretenders: [
			{
				selector: 'List',
				as: { element: 'ul', slots: true, contents: [{ element: 'div' }, { slot: true }] },
			},
		] as const,
	};
	expect((await mlRuleTest(rule, '<List><li>a</li></List>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<List />', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: EXPECTS_LISTITEM,
			raw: '<List />',
		},
	]);
});

test('[require-owned-elements-017] children written inside a component that never renders them are not owned', async () => {
	const { violations } = await mlRuleTest(rule, '<List><li>a</li></List>', {
		...jsx,
		pretenders: [{ selector: 'List', as: { element: 'ul', slots: null, contents: [{ element: 'div' }] } }],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: EXPECTS_LISTITEM,
			raw: '<List>',
		},
	]);
});

test('[require-owned-elements-018] content of unknown shape (dynamic) may be the owned element', async () => {
	const { violations } = await mlRuleTest(rule, '<List />', {
		...jsx,
		pretenders: [{ selector: 'List', as: { element: 'ul', contents: [{ dynamic: true }] } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-019] a generic slot wrapper is transparent for ownership in ARIA 1.3', async () => {
	const { violations } = await mlRuleTest(rule, '<List><li>a</li></List>', {
		...jsx,
		rule: { options: { version: '1.3' } },
		pretenders: [
			{
				selector: 'List',
				as: {
					element: 'div',
					attrs: [{ name: 'role', value: 'list' }],
					slots: [{ element: 'div', contents: [{ slot: true }] }],
				},
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-020] a slot wrapper that has a role requiring owned elements is checked and reported on the component', async () => {
	const config = {
		...jsx,
		pretenders: [{ selector: 'Card', as: { element: 'div', slots: [{ element: 'ul' }] } }],
	};
	expect((await mlRuleTest(rule, '<Card><li>a</li></Card>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Card />', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: REQUIRES_LISTITEM,
			raw: '<Card />',
		},
	]);
	expect((await mlRuleTest(rule, '<Card><p>a</p></Card>', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: EXPECTS_LISTITEM,
			raw: '<Card>',
		},
	]);
});

test('[require-owned-elements-021] an explicit role on a slot wrapper owns the children given at the usage site', async () => {
	const { violations } = await mlRuleTest(rule, '<Tabs><button role="tab">A</button></Tabs>', {
		...jsx,
		pretenders: [
			{
				selector: 'Tabs',
				as: { element: 'div', slots: [{ element: 'div', attrs: [{ name: 'role', value: 'tablist' }] }] },
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-022] several slot wrappers leave the owner of the children unknown', async () => {
	const { violations } = await mlRuleTest(rule, '<List />', {
		...jsx,
		pretenders: [
			{
				selector: 'List',
				as: {
					element: 'div',
					attrs: [{ name: 'role', value: 'list' }],
					slots: [
						{ element: 'p', contents: [{ slot: true }] },
						{ element: 'ul', contents: [{ slot: true }] },
					],
				},
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-023] a fragment component supplies the owned element in place', async () => {
	const { violations } = await mlRuleTest(rule, '<List><Items /></List>', {
		...jsx,
		pretenders: [
			{ selector: 'List', as: 'ul' },
			{ selector: 'Items', as: { element: '#fragment', contents: [{ element: 'li' }] } },
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-024] a transparent component whose content is unknown may supply the owned element', async () => {
	const config = {
		...jsx,
		rule: { options: { version: '1.3' as const } },
		pretenders: [
			{ selector: 'List', as: 'ul' },
			{ selector: 'Wrap', as: { element: 'div', contents: [{ dynamic: true }] } },
		] as const,
	};
	expect((await mlRuleTest(rule, '<List><Wrap /></List>', config)).violations).toStrictEqual([]);
});

test('[require-owned-elements-025] a fragment component whose content is unknown may supply the owned element', async () => {
	const { violations } = await mlRuleTest(rule, '<List><Items /></List>', {
		...jsx,
		pretenders: [
			{ selector: 'List', as: 'ul' },
			{ selector: 'Items', as: { element: '#fragment', contents: [{ dynamic: true }] } },
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-026] an expression given to a slot wrapper may be the owned element', async () => {
	const { violations } = await mlRuleTest(rule, '<Card>{items}</Card>', {
		...jsx,
		pretenders: [{ selector: 'Card', as: { element: 'div', slots: [{ element: 'ul' }] } }],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-027] a component that renders none of its own still depends on the usage site', async () => {
	const config = { ...jsx, pretenders: [{ selector: 'List', as: 'ul' }] };
	expect((await mlRuleTest(rule, '<List><li>a</li></List>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<List><p>a</p></List>', config)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: EXPECTS_LISTITEM,
			raw: '<List>',
		},
	]);
});

test('[require-owned-elements-028] the roles are shown as written with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="listbox"></div>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: '子要素にロール: 「group > option」「option」が必要です。または、aria-busy="true"が必要です',
			raw: '<div role="listbox">',
		},
	]);
});

test('[require-owned-elements-029] the roles are shown as written (`row` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="table"></div>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message:
				'子要素にロール: 「caption」「row」「rowgroup > row」が必要です。または、aria-busy="true"が必要です',
			raw: '<div role="table">',
		},
	]);
});

test('[require-owned-elements-030] aria-busy that is a literal is what a string is: the contents are loading', async () => {
	const { violations } = await mlRuleTest(rule, '<ul role="list" aria-busy={true}></ul>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-031] aria-busy of a string literal is the same', async () => {
	const { violations } = await mlRuleTest(rule, '<ul role="list" aria-busy={"true"}></ul>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-032] aria-busy that is false is not', async () => {
	const { violations } = await mlRuleTest(rule, '<ul role="list" aria-busy={false}></ul>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<ul role="list" aria-busy={false}>',
		},
	]);
});

test('[require-owned-elements-033] the component that has aria-busy={true} is as the element is', async () => {
	const { violations } = await mlRuleTest(rule, '<BusyList />', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'BusyList',
				as: {
					element: 'ul',
					attrs: [
						{ name: 'role', value: 'list' },
						{ name: 'aria-busy', value: { expression: 'true' } },
					],
				},
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-034] the component that has aria-busy={"true"} is as the element is', async () => {
	const { violations } = await mlRuleTest(rule, '<BusyList />', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'BusyList',
				as: {
					element: 'ul',
					attrs: [
						{ name: 'role', value: 'list' },
						{ name: 'aria-busy', value: { expression: '"true"' } },
					],
				},
			},
		],
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-035] the component that has aria-busy={false} is as the element is', async () => {
	const { violations } = await mlRuleTest(rule, '<BusyList />', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'BusyList',
				as: {
					element: 'ul',
					attrs: [
						{ name: 'role', value: 'list' },
						{ name: 'aria-busy', value: { expression: 'false' } },
					],
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<BusyList />',
		},
	]);
});

test('[require-owned-elements-036] a component that no pretender resolved may render the owned element', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="tablist" aria-label="Examples"><Tab /></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[require-owned-elements-037] an element that is not the owned element is reported', async () => {
	const { violations } = await mlRuleTest(rule, '<div role="tablist"><span></span></div>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "tablist" role expects the "tab" role',
			raw: '<div role="tablist">',
		},
	]);
});

describe('the declarative shadow root of a host', () => {
	const REQUIRES_LISTITEM = 'The child element requires the "listitem" role. Or, require aria-busy="true"';
	const EXPECTS_LISTITEM = 'The "list" role expects the "listitem" role';

	const nunjucks = { parser: { '.*': '@markuplint/nunjucks-parser' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const pretendedHost = { pretenders: [{ selector: 'x-list', as: { element: 'div', inheritAttrs: true } }] };
	const unknownFragment = {
		pretenders: [{ selector: 'x-items', as: { element: '#fragment', contents: [{ dynamic: true as const }] } }],
	};

	function reportedAt(line: number, message: string, raw = '<div role="list">') {
		return { severity: 'error', line, col: 1, message, raw };
	}

	test('[require-owned-elements-038] the elements of a declarative shadow root are owned by its host', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><div role="listitem">x</div></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-039] a closed shadow root is rendered in its host too', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="closed"><div role="listitem">x</div></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-040] a host whose shadow root is empty is reported, whatever its light children are', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"></template><div role="listitem">y</div></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, REQUIRES_LISTITEM)]);
	});

	test('[require-owned-elements-041] a host whose shadow root has no owned element is reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><p>x</p></template></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-042] a transparent element in the shadow root is passed through', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><div role="none"><div role="listitem">x</div></div></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-043] an element that cannot be a shadow host keeps the template an ordinary one', async () => {
		const { violations } = await mlRuleTest(rule, '<ul><template shadowrootmode="open"><li>x</li></template></ul>');
		expect(violations).toStrictEqual([reportedAt(1, REQUIRES_LISTITEM, '<ul>')]);
	});

	test('[require-owned-elements-044] a light child that no slot places is not rendered, so it is not owned', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><p>x</p></template><div role="listitem">y</div></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-045] a shadow root nested in a transparent child is owned through it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><div role="none"><template shadowrootmode="open"><div role="listitem">x</div></template></div></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-046] the content of an ordinary template is not owned', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template><div role="listitem">x</div></template></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, REQUIRES_LISTITEM)]);
	});

	test('[require-owned-elements-047] the content of an ordinary template in a transparent child is not owned', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><div role="none"><template><div role="listitem">x</div></template></div></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-048] a slot in the shadow root places the light children, so the host is reported when none of them is owned', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><p>y</p></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-049] a mutable light child that no slot places does not keep the host from being reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><p>x</p></template>{#if a}<div role="listitem">y</div>{/if}</div>',
			svelte,
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-050] mutable content in the shadow root may be the owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open">{% if a %}<div role="listitem">y</div>{% endif %}</template></div>',
			nunjucks,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-051] a pretended host reads its declarative shadow root', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<x-list role="list"><template shadowrootmode="open"><div role="listitem">x</div></template></x-list>',
			pretendedHost,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-052] a pretended host whose shadow root has no owned element is reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<x-list role="list"><template shadowrootmode="open"><p>x</p></template></x-list>',
			pretendedHost,
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM, '<x-list role="list">')]);
	});

	test('[require-owned-elements-053] a fragment component of unknown content in the shadow root may supply the owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><x-items></x-items></template></div>',
			unknownFragment,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-054] the same holds for a shadow root in a transparent child', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><div role="none"><template shadowrootmode="open"><x-items></x-items></template></div></div>',
			unknownFragment,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-055] only the first template that asks for a shadow root declares it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><p>z</p></template><template shadowrootmode="open"><div role="listitem">x</div></template></div>\n' +
				'<div role="list"><template shadowrootmode="open"><div role="listitem">x</div></template><template shadowrootmode="open"><p>z</p></template></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, EXPECTS_LISTITEM)]);
	});

	test('[require-owned-elements-056] a template with an invalid mode is an ordinary one', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="foo"><div role="listitem">x</div></template></div>',
		);
		expect(violations).toStrictEqual([reportedAt(1, REQUIRES_LISTITEM)]);
	});

	test('[require-owned-elements-057] whitespace around the template does not change what the host owns', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list">\n  <template shadowrootmode="open">\n    <div role="listitem">x</div>\n  </template>\n</div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-058] aria-busy on an element in the shadow root stops the check', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><div aria-busy="true"></div></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-059] a mode that is not known until rendered leaves the host unreported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode={mode}><p>x</p></template></div>',
			{ parser: { '.*': '@markuplint/jsx-parser' } },
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-060] a shadow root declared under a condition leaves what the host owns unknown', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list">{#if a}<template shadowrootmode="open"><p>x</p></template>{/if}<div role="listitem">y</div></div>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-061] a block whose range the syntax tree does not give leaves it unknown too', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list">{% if a %}<template shadowrootmode="open"><p>x</p></template>{% endif %}<div role="listitem">y</div></div>',
			nunjucks,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-062] a component that drops its children owns none of them', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<List role="list"><template shadowrootmode="open"><div role="listitem">x</div></template></List>',
			{
				parser: { '.*': '@markuplint/svelte-parser' },
				pretenders: [{ selector: 'List', as: { element: 'div', inheritAttrs: true, slots: null } }],
			},
		);
		expect(violations).toStrictEqual([reportedAt(1, REQUIRES_LISTITEM, '<List role="list">')]);
	});
});

describe('a slot among the descendants of a host', () => {
	const EXPECTS_LISTITEM = 'The "list" role expects the "listitem" role';

	const nunjucks = { parser: { '.*': '@markuplint/nunjucks-parser' } };
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };
	const astro = { parser: { '.*': '@markuplint/astro-parser' } };
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

	function reported() {
		return { severity: 'error', line: 1, col: 1, message: EXPECTS_LISTITEM, raw: '<div role="list">' };
	}

	test('[require-owned-elements-063] a slot in a p does not place anything as an owned element of the list', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="list"><p><slot></slot></p></div>');
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-064] a slot in a p of the shadow root places the light children under the p', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><p><slot></slot></p></template><p>a</p></div>',
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-065] a slot of an inner shadow root places the light children of the inner host, not those of the list', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><div><template shadowrootmode="open"><slot></slot></template></div></template></div>',
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-066] a light child that a slot of the shadow root takes is an owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><div role="listitem">y</div></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-067] a slot reached through an element that is transparent for ownership places its light children', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><div><slot></slot></div></template><div role="listitem">y</div></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-068] the fallback children of a slot that takes none are owned', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot><div role="listitem">fb</div></slot></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-069] the fallback children of a slot that takes none are judged as any other', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot><p>fb</p></slot></template></div>',
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-070] the fallback children of a slot are not owned when a node is assigned to it', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot><div role="listitem">fb</div></slot></template><p>y</p></div>',
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-071] manual slot assignment is not known, so the host is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open" shadowrootslotassignment="manual"><slot></slot></template><p>y</p></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-072] a slot of a framework is not the HTML slot, so the host is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template></div>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-073] a slot that is not in a shadow root may render anything, so the element is not reported', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="list"><slot></slot></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-074] an output of a template language among the light children may be what the slot places', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template>{{ item }}</div>',
			nunjucks,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-075] a slot whose assignment is not known, reached through an element that is transparent for ownership, keeps the host from being reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open" shadowrootslotassignment="manual"><div><slot></slot></div></template></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-076] a slot in an element that is not transparent for ownership in ARIA 1.2 places nothing as an owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open" shadowrootslotassignment="manual"><div><slot></slot></div></template></div>',
			{ rule: { options: { version: '1.2' as const } } },
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-077] a light child that a slot takes is no owned element for a class that code gives', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><p className={name}>y</p></div>',
			jsx,
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-130] a light child that a slot takes and that has a mutable attribute may be the owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><p role={role}>y</p></div>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-078] a light child that a slot takes is judged as any other when its attributes are static', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><p className="x">y</p></div>',
			jsx,
		);
		expect(violations).toStrictEqual([reported()]);
	});

	test('[require-owned-elements-079] a light child that is a slot of unknown assignment may render anything', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><slot></slot></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-080] a slot of unknown assignment inside a light child that is transparent for ownership may render anything', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template><div><slot></slot></div></div>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-081] a slot of Vue is not the HTML slot, so the host is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<template><div role="list"><template shadowrootmode="open"><slot></slot></template></div></template>',
			vue,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-082] a slot of Astro is not the HTML slot, so the host is not reported', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list"><template shadowrootmode="open"><slot></slot></template></div>',
			astro,
		);
		expect(violations).toStrictEqual([]);
	});
});

describe('a branch of a conditional block', () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' } };

	test('[require-owned-elements-083] an expression of Svelte in a branch of a conditional block renders a text, not the owned element', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="list">{#if a}{item}{/if}</div>', svelte);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
				raw: '<div role="list">',
			},
		]);
	});

	test('[require-owned-elements-084] a component in a branch of a conditional block may render the owned element', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="list">{#if a}<Item />{/if}</div>', svelte);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-085] an owned element in a branch is an owned element', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div role="list">{#if a}<div role="listitem">a</div>{/if}</div>',
			svelte,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[require-owned-elements-086] an expression of Svelte in a loop block renders a text, not the owned element', async () => {
		const { violations } = await mlRuleTest(rule, '<div role="list">{#each xs as x}{x}{/each}</div>', svelte);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
				raw: '<div role="list">',
			},
		]);
	});
});

describe('a template that Vue renders away', () => {
	/**
	 * What the framework renders away is not an element of the output, so what is written in it is owned by
	 * what is above it: Vue renders a `<template>` that has `v-if`, `v-else-if`, `v-else`, `v-for` or `v-slot` away.
	 * It holds without `@markuplint/vue-spec`, as the parser says it.
	 */
	const vueWithoutSpec = {
		parser: { '.*': '@markuplint/vue-parser' },
		pretenders: [{ selector: 'List', as: 'ul' }],
	};
	const vue = { ...vueWithoutSpec, specs: { '.*': '@markuplint/vue-spec' } };

	describe.each([
		['with @markuplint/vue-spec', vue],
		['without @markuplint/vue-spec', vueWithoutSpec],
	])('Vue %s', (_, config) => {
		test.each([
			['v-if', '<ul><template v-if="x"><li>a</li></template></ul>'],
			['v-else', '<ul><template v-if="x"><li>a</li></template><template v-else><li>b</li></template></ul>'],
			['v-for', '<ul><template v-for="i in xs" :key="i"><li>a</li></template></ul>'],
			['a default slot', '<List><template #default><li>a</li></template></List>'],
			['a named slot', '<List><template #item><li>a</li></template></List>'],
		])('[require-owned-elements-087] %s is not reported', async (_, code) => {
			const { violations } = await mlRuleTest(rule, `<template>${code}</template>`, config);
			expect(violations).toStrictEqual([]);
		});

		test.each([
			[
				'a template of v-if is rendered in its place',
				'<ul><template v-if="x"><p>a</p></template></ul>',
				[
					{
						severity: 'error' as const,
						line: 1,
						col: 11,
						message: 'The "list" role expects the "listitem" role',
						raw: '<ul>',
					},
				],
			],
			['a named slot may be rendered anywhere', '<List><template #item><p>a</p></template></List>', []],
			['a dynamic slot may be rendered anywhere', '<List><template #[name]><p>a</p></template></List>', []],
		])(
			'[require-owned-elements-088] what is in a template that is rendered away is judged when its place is known: %s',
			async (_, code, expected) => {
				const { violations } = await mlRuleTest(rule, `<template>${code}</template>`, config);
				expect(violations).toStrictEqual(expected);
			},
		);

		test('[require-owned-elements-089] an element that is not rendered away does not own what is in it', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template><li>a</li></template></ul></template>',
				config,
			);
			expect(violations.map(v => v.raw)).toStrictEqual(['<ul>']);
		});
	});

	describe('Vue without @markuplint/vue-spec', () => {
		test('[require-owned-elements-090] a template with v-show stays an element, so it owns nothing', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-show="x"><li>a</li></template></ul></template>',
				vueWithoutSpec,
			);
			expect(violations.map(v => v.raw)).toStrictEqual(['<ul>']);
		});
	});

	describe('Svelte', () => {
		test('[require-owned-elements-091] a block of Svelte is not reported', async () => {
			const { violations } = await mlRuleTest(rule, '<ul>{#if a}<li>1</li>{/if}</ul>', {
				parser: { '.*': '@markuplint/svelte-parser' },
			});
			expect(violations).toStrictEqual([]);
		});
	});

	describe('Fragments', () => {
		test('[require-owned-elements-092] a fragment of JSX is not what the element owns', async () => {
			const { violations } = await mlRuleTest(rule, 'const a = <ul><><li>a</li></></ul>;', {
				parser: { '.*': '@markuplint/jsx-parser' },
			});
			expect(violations).toStrictEqual([]);
		});

		test('[require-owned-elements-093] a fragment of JSX is not an owned element itself', async () => {
			const { violations } = await mlRuleTest(rule, 'const a = <ul><><p>a</p></></ul>;', {
				parser: { '.*': '@markuplint/jsx-parser' },
			});
			expect(violations.map(v => v.raw)).toStrictEqual(['<ul>']);
		});
	});
});

describe('a loop block that may render nothing', () => {
	/**
	 * Whether a loop renders anything is known only at run time, so the body of a loop is owned as it is written:
	 * a list whose items are all in a loop is not reported, though it owns none when the loop has no items.
	 */
	const vue = { parser: { '.*': '@markuplint/vue-parser' } };
	const vueWithSpec = { ...vue, specs: { '.*': '@markuplint/vue-spec' } };

	describe('The body of a loop', () => {
		test('[require-owned-elements-094] {#each} of Svelte is owned as it is written', async () => {
			const { violations } = await mlRuleTest(rule, '<ul>{#each xs as i}<li>a</li>{/each}</ul>', {
				parser: { '.*': '@markuplint/svelte-parser' },
			});
			expect(violations).toStrictEqual([]);
		});

		test.each([
			['without @markuplint/vue-spec', vue],
			['with @markuplint/vue-spec', vueWithSpec],
		])('[require-owned-elements-095] <template v-for> of Vue is owned as it is written %s', async (_, config) => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><ul><template v-for="i in xs"><li>a</li></template></ul></template>',
				config,
			);
			expect(violations).toStrictEqual([]);
		});

		test.each([
			['without @markuplint/vue-spec', vue],
			['with @markuplint/vue-spec', vueWithSpec],
		])(
			'[require-owned-elements-096] an element with v-for of Vue is owned as it is written %s',
			async (_, config) => {
				const { violations } = await mlRuleTest(
					rule,
					'<template><ul><li v-for="i in xs">a</li></ul></template>',
					config,
				);
				expect(violations).toStrictEqual([]);
			},
		);
	});
});

describe('a role that code gives in JSX', () => {
	const parser = { '.*': '@markuplint/jsx-parser' };

	test('[require-owned-elements-097] JSX: an element whose role is not known until it is rendered does not need what its implicit role needs', async () => {
		const source = [
			'<>',
			'<ul role={props.role}><div>x</div></ul>',
			'<ul {...props}><div>y</div></ul>',
			'<ul role="list" {...props}><div>z</div></ul>',
			'</>',
		].join('\n');
		expect((await mlRuleTest(rule, source, { parser })).violations).toStrictEqual([]);

		// Control: the role that the markup tells is judged
		const { violations } = await mlRuleTest(rule, '<ul><div>x</div></ul>', { parser });
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "list" role expects the "listitem" role',
				raw: '<ul>',
			},
		]);
	});

	test('[require-owned-elements-098] JSX: a child whose role is not known until it is rendered may be the owned role', async () => {
		const source = [
			'<>',
			'<ul><div role={props.role}>x</div></ul>',
			'<ul><div {...props}>y</div></ul>',
			// `group` is not the owned role: the spread after it may bring `listitem`
			'<ul><div role="group" {...props}>z</div></ul>',
			'</>',
		].join('\n');
		expect((await mlRuleTest(rule, source, { parser })).violations).toStrictEqual([]);

		// Control: a child that has no attribute that may change, and whose role the markup tells, is judged
		expect((await mlRuleTest(rule, '<ul><div role="group">x</div></ul>', { parser })).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "list" role expects the "listitem" role',
				raw: '<ul>',
			},
		]);
	});

	test('[require-owned-elements-099] JSX: the role that the element has is the one written where no spread attribute is after it, and a spread attribute may set `aria-busy`', async () => {
		expect(
			(await mlRuleTest(rule, '<ul role="list" {...props}><div>x</div></ul>', { parser })).violations,
		).toStrictEqual([]);

		// The spread is before the `role` attribute, so the role is the one written; it may set `aria-busy` as well
		expect(
			(await mlRuleTest(rule, '<ul {...props} role="list"><div>x</div></ul>', { parser })).violations,
		).toStrictEqual([]);
	});

	test('[require-owned-elements-102] JSX: the `aria-busy` that is written before the spread attribute is the one that the element has', async () => {
		// The spread is before the `role` attribute and the `aria-busy` attribute, so what is written decides both
		expect(
			(await mlRuleTest(rule, '<ul {...props} role="list" aria-busy="false"><div>x</div></ul>', { parser }))
				.violations,
		).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "list" role expects the "listitem" role',
				raw: '<ul {...props} role="list" aria-busy="false">',
			},
		]);
	});
});

test('[require-owned-elements-100] an owner that has a text and no element is reported the same, whatever the text is', async () => {
	// An owner that has no element yet may get its owned elements later
	const expected = [
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<div role="list">',
		},
	];
	expect((await mlRuleTest(rule, '<div role="list"> \t\n</div>')).violations).toStrictEqual(expected);
	expect((await mlRuleTest(rule, '<div role="list">\u00A0</div>')).violations).toStrictEqual(expected);
});

test('[require-owned-elements-101] an aria-owns that refers to an element a component renders owns it', async () => {
	const pretenders = [
		{
			selector: 'Item',
			as: {
				element: 'div',
				contents: [
					{
						element: 'div',
						attrs: [
							{ name: 'id', value: 'i' },
							{ name: 'role', value: 'listitem' },
						],
					},
				],
			},
		},
	] as const;
	const code = '<><div role="list" aria-owns="i"></div><Item /></>';
	expect((await mlRuleTest(rule, code, { ...jsx, pretenders })).violations).toStrictEqual([]);

	// Control: a reference to an id that nothing renders owns nothing
	expect(
		(await mlRuleTest(rule, '<><div role="list" aria-owns="x"></div><Item /></>', { ...jsx, pretenders }))
			.violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 3,
			message: REQUIRES_LISTITEM,
			raw: '<div role="list" aria-owns="x">',
		},
	]);
});

test('[require-owned-elements-103] a submenu between a menu and its items does not hide them', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><submenu><menuitem>F</menuitem><menulist><menuitem>x</menuitem></menulist></submenu></menubar><menulist><submenu><menuitem>F</menuitem><menulist><menuitem>a</menuitem></menulist></submenu></menulist></div>',
			)
		).violations,
	).toStrictEqual([]);
});

test.each([
	'<ul><<%= li %>>a</<%= li %>></ul>',
	'<ul><l<%= li %>>a</l<%= li %>></ul>',
	'<div role="list"><<%= t %>>a</<%= t %>></div>',
])('[require-owned-elements-104] an element whose name a block gives may be the owned one: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual([]);
});

test.each([
	['svelte', '<div role="list">{#key a}<div>b</div>{/key}</div>', true],
	['svelte', '<div role="list">{#key a}<div role="listitem">b</div>{/key}</div>', false],
	['jsx', '<div role="list">{/* a */}<p>b</p></div>', true],
	['jsx', '<div role="list">{a}<p>b</p></div>', false],
])(
	'[require-owned-elements-105] a block that renders what is written in it: %s %s',
	async (parser, code, isReported) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
		expect(violations).toStrictEqual(
			isReported
				? [
						{
							severity: 'error',
							line: 1,
							col: 1,
							message: 'The "list" role expects the "listitem" role',
							raw: '<div role="list">',
						},
					]
				: [],
		);
	},
);

const listWithoutItem = {
	severity: 'error',
	line: 1,
	col: 1,
	message: 'The "list" role expects the "listitem" role',
	raw: '<div role="list">',
};

test.each([
	['<div role="list"><% if (a) { %><div role="listitem">b</div><% } %></div>', []],
	['<div role="list"><% if (a) { %><p>b</p><% } else { %><div role="listitem">c</div><% } %></div>', []],
	['<div role="list"><% for (const a of b) { %><div role="listitem">c</div><% } %></div>', []],
	['<div role="list"><% for (const a of b) { %><p>c</p><% } %></div>', [listWithoutItem]],
	['<div role="list"><p>a</p><%# b %></div>', [listWithoutItem]],
	['<div role="list"><p>a</p><%- b %></div>', []],
])('[require-owned-elements-106] the branches of a template language: %s', async (code, expected) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } });
	expect(violations).toStrictEqual(expected);
});

test.each([
	'<% for (const b of c) { %><p>d</p><% } %>',
	'<% c.forEach(b => { %><p>d</p><% }) %>',
	'<% c.forEach(function (b) { %><p>d</p><% }); %>',
])('[require-owned-elements-107] the tags of a loop render nothing: %s', async code => {
	const { violations } = await mlRuleTest(rule, `<div role="list">${code}</div>`, {
		parser: { '.*': '@markuplint/ejs-parser' },
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "list" role expects the "listitem" role',
			raw: '<div role="list">',
		},
	]);
});

describe('an element that the aria-owns of two lists lists', () => {
	const item = '<div id="i" role="listitem">a</div>';

	test('[require-owned-elements-108] v-if and v-else: each list owns it where it is rendered', async () => {
		const code = `<template><div><div v-if="a" role="list" aria-owns="i"></div><div v-else role="list" aria-owns="i"></div>${item}</div></template>`;
		expect((await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/vue-parser' } })).violations).toStrictEqual(
			[],
		);
	});

	test('[require-owned-elements-109] two components of one file: which one is used with it is not known', async () => {
		const code = `const A = () => <div role="list" aria-owns="i" />; const B = () => <div role="list" aria-owns="i" />; const C = () => ${item};`;
		expect((await mlRuleTest(rule, code, jsx)).violations).toStrictEqual([]);
	});

	test('[require-owned-elements-110] of two that every render has, the first owns it', async () => {
		const code = `<div role="list" aria-owns="i"></div><div role="list" aria-owns="i"></div>${item}`;
		expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col: 38, message: REQUIRES_LISTITEM, raw: '<div role="list" aria-owns="i">' },
		]);
	});
});

describe('the parent and the children as they are rendered', () => {
	const slot = { slot: true } as const;
	const jsx = { '.*': '@markuplint/jsx-parser' };
	const list = [
		{
			selector: 'List',
			as: {
				element: 'div',
				contents: [{ element: 'div', attrs: [{ name: 'role', value: 'list' }], contents: [slot] }],
			},
		},
	];

	test.each([
		['jsx', '<table role="grid"><tbody><><tr><td>a</td></tr></></tbody></table>'],
		['jsx', '<select size={2}><><option>a</option></></select>'],
		['astro', '<table role="grid"><tbody><Fragment><tr><td>a</td></tr></Fragment></tbody></table>'],
		[
			'vue',
			'<template><table role="grid"><tbody><template v-if="a"><tr><td>a</td></tr></template></tbody></table></template>',
		],
	])(
		'[require-owned-elements-111] what is rendered away is between no parent and child (%s: %s)',
		async (language, code) => {
			const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
			expect(violations).toStrictEqual([]);
		},
	);

	test.each([
		['no role', undefined],
		['the grid role', [{ name: 'role', value: 'grid' }]],
	])(
		'[require-owned-elements-112] a row given to a component is in the table that the component renders it in: %s',
		async (_, attrs) => {
			const table = { element: 'table', attrs, contents: [{ element: 'tbody', contents: [slot] }] };
			const { violations } = await mlRuleTest(rule, '<Table><tr><td>a</td></tr></Table>', {
				parser: jsx,
				pretenders: [{ selector: 'Table', as: { element: 'div', contents: [table] } }],
			});
			expect(violations).toStrictEqual([]);
		},
	);

	test('[require-owned-elements-113] the element that a component renders its children in is judged where it is used', async () => {
		const options = { parser: jsx, pretenders: list };
		expect((await mlRuleTest(rule, '<List><div role="listitem">a</div></List>', options)).violations).toStrictEqual(
			[],
		);
		expect((await mlRuleTest(rule, '<List><div role="button">a</div></List>', options)).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "list" role expects the "listitem" role',
				raw: '<List>',
			},
		]);
	});
});

describe('a role that is expected with what it owns (`rowgroup > row`)', () => {
	const slot = { slot: true } as const;
	const role = (value: string) => [{ name: 'role', value }];
	const row = { element: 'tr', contents: [{ element: 'td', contents: [] }] };
	const pretenders = [
		{ selector: 'Rows', as: { element: 'tbody', contents: [row] } },
		{ selector: 'Body', as: { element: 'tbody', contents: [slot] } },
		{ selector: 'Any', as: { element: 'tbody', contents: [{ dynamic: true }] } },
		{ selector: 'Empty', as: { element: 'tbody', contents: [] } },
		{ selector: 'Pass', as: '#fragment' },
		{ selector: 'AnyRow', as: { element: '#fragment', contents: [{ dynamic: true }] } },
		{
			selector: 'Options',
			as: {
				element: 'div',
				attrs: role('group'),
				contents: [{ element: 'div', attrs: role('option'), contents: [{ text: 'a' }] }],
			},
		},
	] satisfies Pretender[];
	const grid = (raw: string) => ({
		severity: 'error',
		line: 1,
		col: 1,
		message: 'The "grid" role expects the roles: "caption", "row", "rowgroup > row"',
		raw,
	});

	test.each([
		['jsx', '<table role="grid"><Rows /></table>'],
		['jsx', '<table role="grid"><Body><tr><td>a</td></tr></Body></table>'],
		['jsx', '<table role="grid"><tbody><Pass><tr><td>a</td></tr></Pass></tbody></table>'],
		['jsx', '<table role="grid"><tbody>{a && <tr><td>a</td></tr>}</tbody></table>'],
		['jsx', '<div role="listbox"><Options /></div>'],
		[
			'svelte',
			'<div role="grid"><div role="rowgroup">{#if a}<div role="row"><div role="gridcell">a</div></div>{/if}</div></div>',
		],
		[
			'vue',
			'<template><table role="grid"><tbody><template v-if="a"><tr><td>a</td></tr></template></tbody></table></template>',
		],
	])('[require-owned-elements-114] is there with one that is rendered in it (%s: %s)', async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser, pretenders })).violations).toStrictEqual([]);
	});

	test.each([
		['jsx', '<table role="grid"><Any /></table>'],
		['jsx', '<table role="grid"><tbody><AnyRow /></tbody></table>'],
		['jsx', '<table role="grid"><tbody>{rows}</tbody></table>'],
		['jsx', '<table role="grid"><tbody><Unknown /></tbody></table>'],
	])(
		'[require-owned-elements-115] may be there when what it renders is not told (%s: %s)',
		async (language, code) => {
			const parser = { '.*': `@markuplint/${language}-parser` };
			expect((await mlRuleTest(rule, code, { parser, pretenders })).violations).toStrictEqual([]);
		},
	);

	test('[require-owned-elements-116] is not there without one', async () => {
		const parser = { '.*': '@markuplint/jsx-parser' };
		const { violations } = await mlRuleTest(rule, '<table role="grid"><Empty /></table>', { parser, pretenders });
		expect(violations).toStrictEqual([
			grid('<table role="grid">'),
			{
				severity: 'error',
				line: 1,
				col: 20,
				message: 'The child element requires the "row" role. Or, require aria-busy="true"',
				raw: '<Empty />',
			},
		]);
		const other = '<table role="grid"><tbody><Pass><div role="button">a</div></Pass></tbody></table>';
		expect((await mlRuleTest(rule, other, { parser, pretenders })).violations).toStrictEqual([
			grid('<table role="grid">'),
			{
				severity: 'error',
				line: 1,
				col: 20,
				message: 'The "rowgroup" role expects the "row" role',
				raw: '<tbody>',
			},
		]);
	});
});

test('[require-owned-elements-117] an element that a component renders on a condition is judged when what is given to the component is in it', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Tabs',
				as: {
					element: 'div',
					contents: [
						{
							element: 'div',
							attrs: [{ name: 'role', value: 'tablist' }],
							optional: true,
							contents: [{ slot: true as const }],
						},
					],
				},
			},
		],
	};
	expect((await mlRuleTest(rule, '<Tabs />', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Tabs><p>a</p></Tabs>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The "tablist" role expects the "tab" role',
			raw: '<Tabs>',
		},
	]);
});

test('[require-owned-elements-118] what a slot that the pretender does not tell is given may be what an element owns', async () => {
	const options = (contents: object[]) => ({
		parser: { '.*': '@markuplint/svelte-parser' },
		pretenders: [{ selector: 'X', as: { element: 'section', contents } as never }],
	});
	const violations = async (code: string, contents: object[]) =>
		(await mlRuleTest(rule, code, options(contents))).violations;
	const list = (contents?: object[]) => ({ element: 'div', attrs: [{ name: 'role', value: 'list' }], contents });
	const given = '<X><p slot="a">b</p></X>';
	expect(await violations(given, [list([{ dynamic: true }])])).toStrictEqual([]);
	expect(await violations(given, [list(), { slot: true }])).toStrictEqual([]);
	// It is not in the list, which has a place for the children only
	expect(await violations(given, [list([{ slot: true }]), { dynamic: true }])).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 1,
			message: 'The child element requires the "listitem" role. Or, require aria-busy="true"',
			raw: '<X>',
		},
	]);
});

test.each([
	['<ul>{a.map(b => <p>c</p>)}</ul>', '<ul>'],
	['<ul>{a.map(b => { return <p>c</p>; })}</ul>', '<ul>'],
	['<div role="list">{a.map(b => (<p>c</p>))}</div>', '<div role="list">'],
])('[require-owned-elements-119] what a loop of Astro renders is all that the element owns: %s', async (code, raw) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 1, message: 'The "list" role expects the "listitem" role', raw },
	]);
});

test.each([
	['<ul>{a.map(b => <li>{b}</li>)}</ul>'],
	['<ul>{a.map(b => (b ? <p>{b}</p> : c))}</ul>'],
	[
		'<ul>{a && <p>{b}</p>}</ul>',
		// What is in the `p` is owned by it, whatever it is
		[
			{
				severity: 'error',
				line: 1,
				col: 1,
				message: 'The "list" role expects the "listitem" role',
				raw: '<ul>',
			},
		],
	],
])(
	'[require-owned-elements-120] an expression of Astro may render what the element has to own, unless another element owns it: %s',
	async (code, expected = []) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations).toStrictEqual(expected);
	},
);

test.each([
	['jsx', '<tr><td>a</td></tr>'],
	['jsx', '<><tr><th>a</th></tr></>'],
	['astro', '<><tr><td>a</td></tr></>'],
	['jsx', '<tbody><tr><td>a</td></tr></tbody>'],
	['jsx', '<Table><tr><td>a</td></tr></Table>'],
	['html', '<template><tr><td>a</td></tr></template>'],
])(
	'[require-owned-elements-121] a row whose table is not in the markup may own a cell (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
	},
);

test.each([
	['jsx', '<><tr><p>a</p></tr></>', 3],
	['jsx', '<div><tr><td>a</td></tr></div>', 6],
])('[require-owned-elements-122] a row that has no cell of a table (%s: %s)', async (language, code, col) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col,
			message: 'The "row" role expects the roles: "cell", "columnheader", "gridcell", "rowheader"',
			raw: '<tr>',
		},
	]);
});

describe('a table that is presentational', () => {
	const jsx = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };

	test.each<[string, Pick<Config, 'parser' | 'specs'>]>([
		['<table role="none"><tr><td>a</td></tr></table>', {}],
		['<table role="presentation"><thead><tr><th>a</th></tr></thead><tbody><tr><td>a</td></tr></tbody></table>', {}],
		['<table role="presentation"><tbody><tr><td>a</td></tr></tbody></table>', jsx],
		['<ul role="none"><li>a</li></ul>', {}],
	])('[require-owned-elements-123] its rows are none, so they own no cell: %s', async (code, config) => {
		expect((await mlRuleTest(rule, code, config)).violations).toStrictEqual([]);
	});

	test('[require-owned-elements-124] a row of a table that is not is still asked for its cells', async () => {
		expect((await mlRuleTest(rule, '<table><tr></tr></table>')).violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 8,
				message:
					'The child element requires the roles: "cell", "columnheader", "gridcell", "rowheader". Or, require aria-busy="true"',
				raw: '<tr>',
			},
		]);
	});
});

describe('the branches of a condition', () => {
	const parserOf = (language: string) => ({ parser: { '.*': `@markuplint/${language}-parser` } });
	const listExpectsItem = (col: number, raw: string) => ({
		severity: 'error',
		line: 1,
		col,
		message: 'The "list" role expects the "listitem" role',
		raw,
	});

	test.each([
		['jsx', '<ul>{a && <p>a</p>}</ul>', 1, '<ul>'],
		['jsx', '<ul>{a ? <p>a</p> : <b>b</b>}</ul>', 1, '<ul>'],
		['svelte', '<ul>{#if a}<p>a</p>{/if}</ul>', 1, '<ul>'],
		['svelte', '<ul>{#if a}<p>a</p>{:else}<p>b</p>{/if}</ul>', 1, '<ul>'],
		['svelte', '<ul>{#if a}{#if b}<p>a</p>{/if}{/if}</ul>', 1, '<ul>'],
		['svelte', '<ul>{#key a}<p>a</p>{/key}</ul>', 1, '<ul>'],
		['vue', '<template><ul><p v-if="a">a</p><p v-else>b</p></ul></template>', 11, '<ul>'],
		['pug', 'ul\n  case a\n    when 1\n      p a\n    default\n      p b', 1, 'ul'],
		['erb', '<ul><% if a %><p>a</p><% end %></ul>', 1, '<ul>'],
	])('[require-owned-elements-125] none of them has the owned element (%s: %s)', async (language, code, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, parserOf(language));
		expect(violations).toStrictEqual([listExpectsItem(col, raw)]);
	});

	test.each([
		['jsx', '<ul>{a && <li>a</li>}</ul>'],
		['jsx', '<ul>{a ? <p>a</p> : b}</ul>'],
		['jsx', '<ul>{a && <>{b}</>}</ul>'],
		['svelte', '<ul>{#if a}<p>a</p>{:else}<li>b</li>{/if}</ul>'],
		['svelte', '<ul>{#if a}<p>a</p>{:else}{@render b()}{/if}</ul>'],
		['svelte', '<ul>{#if a}<p>a</p>{:else}{@html b}{/if}</ul>'],
		['vue', '<template><ul><p v-if="a">a</p><li v-else>b</li></ul></template>'],
		['vue', '<template><ul><template v-if="a"><p>a</p></template><Item v-else /></ul></template>'],
		['pug', 'ul\n  case a\n    when 1\n      p a\n    default\n      li b'],
		['pug', 'ul\n  if a\n    include b'],
		['erb', '<ul><% if a %><p>a</p><% else %><%= b %><% end %></ul>'],
	])('[require-owned-elements-126] one of them may have the owned element (%s: %s)', async (language, code) => {
		expect((await mlRuleTest(rule, code, parserOf(language))).violations).toStrictEqual([]);
	});

	test.each([
		['jsx', '<ul onClick={a}><p>a</p></ul>', [listExpectsItem(1, '<ul onClick={a}>')]],
		['jsx', '<ul><p onClick={a}>a</p></ul>', [listExpectsItem(1, '<ul>')]],
		['vue', '<template><ul><p @click="a">a</p></ul></template>', [listExpectsItem(11, '<ul>')]],
		['jsx', '<ul><p role={a}>a</p></ul>', []],
	])('[require-owned-elements-127] an event gives an element no role (%s: %s)', async (language, code, expected) => {
		expect((await mlRuleTest(rule, code, parserOf(language))).violations).toStrictEqual(expected);
	});
});

describe('what the element owns', () => {
	const lint = async (language: string, code: string) =>
		(
			await mlRuleTest(rule, code, {
				parser: { '.*': `@markuplint/${language}-parser` },
				...(language === 'vue' ? { specs: { '.*': '@markuplint/vue-spec' } } : {}),
				...(language === 'jsx' ? { specs: { '.*': '@markuplint/react-spec' } } : {}),
			})
		).violations;

	test.each([
		['jsx', '<ul><p>{b}</p></ul>', 1],
		['jsx', '<ul><p><X /></p></ul>', 1],
		['jsx', '<ul><p className={a}>b</p></ul>', 1],
		['vue', '<template><ul><p :class="a">b</p></ul></template>', 11],
		['svelte', '<ul><p>{@render a()}</p></ul>', 1],
		['ejs', '<ul><p><%- a %></p></ul>', 1],
	])(
		'[require-owned-elements-128] is not what another element owns, though it is not told (%s: %s)',
		async (language, code, col) => {
			expect(await lint(language, code)).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col,
					message: 'The "list" role expects the "listitem" role',
					raw: '<ul>',
				},
			]);
		},
	);

	test.each([
		['jsx', '<ul><div>{b}</div></ul>'],
		['jsx', '<ul><div><div><X /></div></div></ul>'],
		['jsx', '<ul><p role={a}>b</p></ul>'],
		['jsx', '<ul><p {...a}>b</p></ul>'],
		['vue', '<template><ul><div><slot /></div></ul></template>'],
		// An attribute gives the content
		['vue', '<template><ul v-html="a"></ul></template>'],
		['vue', '<template><ul><p>a</p><div v-html="b"></div></ul></template>'],
		['jsx', '<ul dangerouslySetInnerHTML={a} />'],
		['astro', '<div role="list"><h2>1</h2><Fragment set:html={a} /></div>'],
		['astro', '<ul><p>1</p>{a && <Fragment set:html={b} />}</ul>'],
	])('[require-owned-elements-129] may be what is not told (%s: %s)', async (language, code) => {
		expect(await lint(language, code)).toStrictEqual([]);
	});
});

describe('content that is known in part', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([
		['astro', '<ul><Fragment set:html={b} /></ul>'],
		['vue', '<template><ul :innerHTML="a"></ul></template>'],
		['jsx', '<ul children={a} />'],
	])(
		'[require-owned-elements-131] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);

	test.each([
		[
			'html',
			'<div role="list"><ul role="none"><li>x</li></ul></div>',
			[
				{
					severity: 'error',
					line: 1,
					col: 1,
					message: 'The "list" role expects the "listitem" role',
					raw: '<div role="list">',
				},
			],
		],
		[
			'html',
			'<div role="grid"><table role="none"><tr><td>a</td></tr></table></div>',
			[
				{
					severity: 'error',
					line: 1,
					col: 1,
					message: 'The "grid" role expects the roles: "caption", "row", "rowgroup > row"',
					raw: '<div role="grid">',
				},
			],
		],
	])(
		'[require-owned-elements-132] what the markup tells is reported, whatever is in code beside it (%s: %s)',
		async (language, code, expected) => {
			expect(await lint(language, code)).toStrictEqual(expected);
		},
	);
});

describe('content that code or a slot may render', () => {
	const lint = async (language: string, code: string) => {
		const specs: Record<string, string> = {
			jsx: 'react-spec',
			vue: 'vue-spec',
			svelte: 'svelte-spec',
			alpine: 'alpine-spec',
		};
		return (
			await mlRuleTest(rule, code, {
				...(language === 'html' ? {} : { parser: { '.*': `@markuplint/${language}-parser` } }),
				...(specs[language] ? { specs: { '.*': `@markuplint/${specs[language]}` } } : {}),
			})
		).violations;
	};

	test.each([
		['ejs', '<% function item(x) { %><li>a</li><% } %><ul><% xs.forEach(item) %></ul>'],
		['pug', '- function item(x)\n  li a\nul\n  - item(1)'],
	])(
		'[require-owned-elements-133] nothing is reported of what the markup does not tell (%s: %s)',
		async (language, code) => {
			expect(await lint(language, code)).toStrictEqual([]);
		},
	);
});

test.each([
	['<ul role="none" tabindex="0"><li>a</li></ul>'],
	['<ul role="none" tabindex="0"><li role="listitem">a</li></ul>'],
	['<ul role="none" aria-label="a"><li role="listitem">a</li></ul>'],
	['<table role="none" tabindex="0"><tr><td>a</td></tr></table>'],
	['<table role="none" tabindex="0"><tr role="row"><td role="cell">a</td></tr></table>'],
])('[require-owned-elements-134] an element keeps its role when its `none` is ignored: %s', async code => {
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

describe('a custom element that asks for a slot', () => {
	const lint = async (shadowRoot: string, inheritAttrs: boolean) => {
		const code = `<div><template shadowrootmode="open">${shadowRoot}</template><x-item slot="q">x</x-item></div>`;
		const { violations } = await mlRuleTest(rule, code, {
			pretenders: { data: [{ selector: 'x-item', as: { element: 'li', inheritAttrs } }] },
		});
		return violations.map(({ line, col, raw }) => ({ line, col, raw }));
	};

	test.each([true, false])(
		'[require-owned-elements-135] is in the slot of that name, whether its pretender passes the attributes on (%s) or not',
		async inheritAttrs => {
			expect(await lint('<ul><slot name="q"></slot></ul>', inheritAttrs)).toStrictEqual([]);
			expect(await lint('<ul><slot></slot></ul><slot name="q"></slot>', inheritAttrs)).toStrictEqual([
				{ line: 1, col: 38, raw: '<ul>' },
			]);
		},
	);
});

test.each([
	['<ul><template><li>a</li></template></ul>', ['<ul>']],
	['<ul><template x-ref="row"><li>a</li></template></ul>', ['<ul>']],
	['<ul><template x-for="a in b"><li>a</li></template></ul>', []],
])(
	'[require-owned-elements-136] the content of a template is owned only if a directive renders it: %s',
	async (code, expected) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(expected);
	},
);

test.each<[string, string[]]>([
	['<ul><template x-teleport="body"><li>a</li></template></ul>', ['<ul>']],
	['<ul><template x-teleport.append="body"><li>a</li></template></ul>', ['<ul>']],
	['<ul><li>b</li><template x-teleport="body"><li>a</li></template></ul>', []],
	['<template x-teleport="body"><ul><li>a</li></ul></template>', []],
	['<template x-teleport="body"><ul><div>a</div></ul></template>', ['<ul>']],
	['<ul><template x-teleport="body" x-if="a"><li>a</li></template></ul>', []],
])(
	'[require-owned-elements-137] what `x-teleport` renders is not owned by the element that it is written in: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test.each<[string, string[]]>([
	['<ul>{createPortal(<li>a</li>, b)}</ul>', ['<ul>']],
	['const f = () => { const a = <li>a</li>; return <ul>{a}</ul>; };', []],
	['const f = () => { const a = <b>a</b>; return <ul>{a}</ul>; };', ['<ul>']],
	['<ul>{a(<b>a</b>)}</ul>', []],
])('[require-owned-elements-138] JSX: an element owns what an expression renders in it: %s', async (code, raws) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/jsx-parser' } });
	expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
});

test.each<[string, string[]]>([
	['<ul>{a.map(({ b = <i /> }) => <p>{b}</p>)}</ul>', ['<ul>']],
	['<ul>{a.map(b => { const c = <li />; return <p>{c}</p>; })}</ul>', ['<ul>']],
	['<ul>{a.map(({ b = <i /> }) => <li>{b}</li>)}</ul>', []],
	['<ul>{a.map(b => { const c = <li />; return c; })}</ul>', []],
	['<ul>{a.map(({ b = <i /> }) => <C>{b}</C>)}</ul>', []],
])(
	'[require-owned-elements-139] Astro: an element that another part of the expression renders is none of the element around it: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/astro-parser' } });
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);

test('[require-owned-elements-140] an attribute that tells no role does not stop the rule when the value is unknown on what a `slot` renders', async () => {
	const lint = async (attr: string) =>
		(
			await mlRuleTest(
				rule,
				`<x-a><template shadowrootmode="open"><div role="list"><slot></slot></div></template><p ${attr}>a</p></x-a>`,
				{ parser: { '.*': '@markuplint/nunjucks-parser' } },
			)
		).violations.map(({ raw }) => raw);
	expect(await lint('id="{{ a }}"')).toStrictEqual(['<div role="list">']);
	expect(await lint('role="{{ a }}"')).toStrictEqual([]);
	// It may be `true`, which the rule asks for in place of the children
	expect(await lint('aria-busy="{{ a }}"')).toStrictEqual([]);
});
