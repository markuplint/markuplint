import type { ARIAVersion, ComputedRole } from '../../types/index.js';

import specs from '@markuplint/html-spec';
import { createSelector } from '@markuplint/selector';
import { createJSDOMElement, markAttrAsDynamic, markElementAsComponent } from '@markuplint/test-tools';
import { describe, test, expect, vi } from 'vitest';

import { askOfRole, getComputedRole } from './get-computed-role.js';

function _(html: string, selector?: string) {
	return createJSDOMElement(html, selector, function (selector) {
		// JSDOM supports no level 4 selectors yet.
		return createSelector(selector, specs).match(this) !== false;
	});
}

function c(html: string, version: ARIAVersion, selector?: string) {
	return getComputedRole(specs, _(html, selector), version);
}

function tree(html: string, version: ARIAVersion) {
	const el = _(html);
	const tree = [];
	let current: Element | null = el;

	while (current != null) {
		const role = getComputedRole(specs, current, version);
		const result = [current.localName, role.role?.name ?? null];
		if (role.errorType) {
			result.push(role.errorType);
		}
		tree.push(result);
		current = current.children.item(0);
	}
	return tree;
}

describe('1.2', () => {
	test('the a element', () => {
		expect(c('<a></a>', '1.2').role?.name).toBe('generic');
		expect(c('<a href></a>', '1.2').role?.name).toBe('link');
		expect(c('<a role="button"></a>', '1.2').role?.name).toBe('button');
		expect(c('<a role="button" href></a>', '1.2').role?.name).toBe('button');
		expect(c('<a role="foo" href></a>', '1.2').role?.name).toBe('link');
	});

	test('the heading role', () => {
		expect(c('<h1></h1>', '1.2').role?.name).toBe('heading');
		expect(c('<h1></h1>', '1.2').role?.isImplicit).toBe(true);
		expect(c('<div role="heading"></div>', '1.2').role?.name).toBe('heading');
		expect(c('<div role="heading"></div>', '1.2').role?.isImplicit).toBe(false);
	});

	test('multiple', () => {
		expect(c('<div role="presentation heading"></div>', '1.2').role?.name).toBe('presentation');
		expect(c('<div role="roletype heading"></div>', '1.2').role?.name).toBe('heading');
		expect(c('<img alt="alt" role="banner button"/>', '1.2').role?.name).toBe('banner');
		expect(c('<img alt="alt" role="foo button"/>', '1.2').role?.name).toBe('button');
		expect(c('<img alt="alt" role="graphics-symbol button"/>', '1.2').role?.name).toBe('button');
	});

	test('svg', () => {
		expect(c('<svg><rect role="graphics-symbol img"></rect></svg>', '1.2', 'rect').role?.name).toBe(
			'graphics-symbol',
		);
		expect(c('<svg><rect role="roletype img" aria-label="accname"></rect></svg>', '1.2', 'rect').role?.name).toBe(
			'img',
		);
		expect(c('<svg><rect role="roletype" aria-label="accname"></rect></svg>', '1.2', 'rect').role?.name).toBe(
			'graphics-symbol',
		);
	});

	test('landmark', () => {
		expect(c('<div role="region"></div>', '1.2').role?.name).toBe('generic');
		expect(c('<div role="region" aria-label="foo"></div>', '1.2').role?.name).toBe('region');
		expect(c('<div role="form"></div>', '1.2').role?.name).toBe('generic');
		expect(c('<div role="form" aria-label="foo"></div>', '1.2').role?.name).toBe('form');
		expect(c('<div role="navigation"></div>', '1.2').role?.name).toBe('navigation');
		expect(c('<div role="navigation" aria-label="foo"></div>', '1.2').role?.name).toBe('navigation');
	});

	/**
	 * The `toolbar` element of the proposal that whatwg/html#12255 tracks disables the descendants that support a disabled
	 * state, so a control in it is not focusable and its presentational role is exposed, as it is in a disabled fieldset.
	 *
	 * @see https://open-ui.org/components/toolbar.explainer/#new-toolbar-element
	 * > Toolbars will support a disabled attribute, when specified it will cause all descendents that support a disabled state to be disabled
	 */
	test('Presentational Roles Conflict Resolution (1) Interactive Elements in a disabled toolbar', () => {
		// An enabled toolbar: the button is focusable, so the presentational role is not applied
		expect(c('<toolbar><button role="none"></button></toolbar>', '1.2', 'button').role?.name).toBe('button'); // No permitted role
		expect(c('<toolbar disabled><button role="none"></button></toolbar>', '1.2', 'button').role?.name).toBe('none');
		expect(c('<fieldset disabled><button role="none"></button></fieldset>', '1.2', 'button').role?.name).toBe(
			'none',
		);
	});

	test('Presentational Roles Conflict Resolution (1) Interactive Elements', () => {
		expect(c('<a href="path/to"></a>', '1.2').role?.name).toBe('link');
		expect(c('<a role="none" href="path/to"></a>', '1.2').role?.name).toBe('link'); // No permitted role
		expect(c('<a></a>', '1.2').role?.name).toBe('generic');
		expect(c('<a role="none"></a>', '1.2').role?.name).toBe('none');
		expect(c('<a role="none" href="path/to" disabled></a>', '1.2').role?.name).toBe('link'); // No permitted role
		expect(c('<button></button>', '1.2').role?.name).toBe('button');
		expect(c('<button disabled></button>', '1.2').role?.name).toBe('button');
		expect(c('<button role="none"></button>', '1.2').role?.name).toBe('button'); // No permitted role
		expect(c('<button role="none" disabled></button>', '1.2').role?.name).toBe('none'); // Not permitted, but exposed: a disabled button is not focusable
		expect(c('<div></div>', '1.2').role?.name).toBe('generic');
		expect(c('<div role="none"></div>', '1.2').role?.name).toBe('none');
		expect(c('<div tabindex="0"></div>', '1.2').role?.name).toBe('generic');
		expect(c('<div tabindex="0" role="none"></div>', '1.2').role?.name).toBe('generic');
		expect(c('<div><span></span></div>', '1.2', 'span').role?.name).toBe('generic');
		expect(c('<div><span role="none"></span></div>', '1.2', 'span').role?.name).toBe('none');
		expect(c('<div><span tabindex="0"></span></div>', '1.2', 'span').role?.name).toBe('generic');
		expect(c('<div><span tabindex="0" role="none"></span></div>', '1.2', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span></span></div>', '1.2', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span role="none"></span></div>', '1.2', 'span').role?.name).toBe('none');
		expect(c('<div hidden><span tabindex="0"></span></div>', '1.2', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span tabindex="0" role="none"></span></div>', '1.2', 'span').role?.name).toBe('none');
	});

	test('Presentational Roles Conflict Resolution (2-1) Allowed Accessibility Child Roles', () => {
		expect(c('<table><tr><td>foo</td></tr></table>', '1.2', 'td').role?.name).toBe('cell');
		expect(c('<table><tr><td role="none">foo</td></tr></table>', '1.2', 'td').role?.name).toBe('cell');
		expect(c('<table><tbody role="none"><tr><td>foo</td></tr></tbody></table>', '1.2', 'tbody').role?.name).toBe(
			'rowgroup',
		);
		expect(c('<ul><li></li></ul>', '1.2', 'li').role?.name).toBe('listitem');
		expect(c('<ul><li role="presentation"></li></ul>', '1.2', 'li').role?.name).toBe('listitem');
	});

	test('Presentational Roles Conflict Resolution (2-2) the accessibility tree to be malformed', () => {
		expect(c('<table><tr><td>foo</td></tr></table>', '1.2', 'td').role?.name).toBe('cell');
		expect(c('<table role="none"><tr><td>foo</td></tr></table>', '1.2', 'td').role?.name).toBe(undefined);
		expect(tree('<table><tr><td>foo</td></tr></table>', '1.2')).toStrictEqual([
			['table', 'table'],
			['tbody', 'rowgroup'],
			['tr', 'row'],
			['td', 'cell'],
		]);
		expect(tree('<table role="none"><tr><td>foo</td></tr></table>', '1.2')).toStrictEqual([
			['table', 'none'],
			['tbody', null, 'NO_OWNER'],
			['tr', null, 'NO_OWNER'],
			['td', null /* NOT MATCHING THE CONDITIONS */],
		]);
		expect(
			tree(
				'<table role="table"><tbody role="rowgroup"><tr role="row"><td role="gridcell"></td></tr></tbody></table>',
				'1.2',
			),
		).toStrictEqual([
			['table', 'table'],
			['tbody', 'rowgroup'],
			// Per ARIA in HTML §3.4 `tr` conditional: "No role permitted" inside a
			// table with default/table/grid/treegrid role — even `role="row"` matching
			// the implicit role is disallowed.
			['tr', 'row', 'NO_PERMITTED'],
			['td', 'gridcell', 'NO_PERMITTED'],
		]);
		expect(
			tree(
				'<table role="grid"><tbody role="rowgroup"><tr role="row"><td role="gridcell"></td></tr></tbody></table>',
				'1.2',
			),
		).toStrictEqual([
			['table', 'grid'],
			['tbody', 'rowgroup'],
			// Per ARIA in HTML §3.4 `tr` conditional: "No role permitted" when parent
			// table has default/table/grid/treegrid role. `td` inherits the same.
			['tr', 'row', 'NO_PERMITTED'],
			['td', 'gridcell', 'NO_PERMITTED'],
		]);
	});

	test('Presentational Roles Conflict Resolution (3) Global Props', () => {
		/**
		 * @see https://w3c.github.io/aria/#example-41
		 */
		expect(c('<h1 role="presentation" aria-describedby="comment-1"> Sample Content </h1>', '1.2').role?.name).toBe(
			'heading',
		);
		expect(c('<h1 role="presentation" aria-level="2"> Sample Content </h1>', '1.2').role?.name).toBe(
			'presentation',
		);
	});

	test('a global prop is read through the lookups of the element, whatever case its source spells', () => {
		// `MLElement` keeps the source spelling in `attributes` and folds in `hasAttribute`.
		const el = _('<h1 role="presentation" aria-describedby="comment-1"> Sample Content </h1>');
		Object.defineProperty(el, 'attributes', {
			value: [
				{ name: 'role', localName: 'role', value: 'presentation', namespaceURI: null },
				{ name: 'ARIA-DESCRIBEDBY', localName: 'ARIA-DESCRIBEDBY', value: 'comment-1', namespaceURI: null },
			],
		});
		expect(getComputedRole(specs, el, '1.2').role?.name).toBe('heading');
		// Control: no global prop, so the presentational role is kept
		const control = _('<h1 role="presentation" aria-level="2"> Sample Content </h1>');
		expect(getComputedRole(specs, control, '1.2').role?.name).toBe('presentation');
	});

	test('Presentational Roles Conflict Resolution with generic wrapper', () => {
		// In 1.2, generic <div> is NOT transparent. The non-presentational
		// ancestor is <div> (generic), which has no requiredOwnedElements.
		// Conflict resolution does not trigger → presentation is kept.
		expect(c('<ul><div><li role="presentation"></li></div></ul>', '1.2', 'li').role?.name).toBe('presentation');
	});
});

describe('1.3', () => {
	test('the a element', () => {
		expect(c('<a></a>', '1.3').role?.name).toBe('generic');
		expect(c('<a href></a>', '1.3').role?.name).toBe('link');
		expect(c('<a role="button"></a>', '1.3').role?.name).toBe('button');
		expect(c('<a role="button" href></a>', '1.3').role?.name).toBe('button');
		expect(c('<a role="foo" href></a>', '1.3').role?.name).toBe('link');
	});

	test('the heading role', () => {
		expect(c('<h1></h1>', '1.3').role?.name).toBe('heading');
		expect(c('<h1></h1>', '1.3').role?.isImplicit).toBe(true);
		expect(c('<div role="heading"></div>', '1.3').role?.name).toBe('heading');
		expect(c('<div role="heading"></div>', '1.3').role?.isImplicit).toBe(false);
	});

	test('multiple', () => {
		expect(c('<div role="presentation heading"></div>', '1.3').role?.name).toBe('presentation');
		expect(c('<div role="roletype heading"></div>', '1.3').role?.name).toBe('heading');
		expect(c('<img alt="alt" role="banner button"/>', '1.3').role?.name).toBe('banner');
		expect(c('<img alt="alt" role="foo button"/>', '1.3').role?.name).toBe('button');
		expect(c('<img alt="alt" role="graphics-symbol button"/>', '1.3').role?.name).toBe('button');
	});

	test('svg', () => {
		expect(c('<svg><rect role="graphics-symbol img"></rect></svg>', '1.3', 'rect').role?.name).toBe(
			'graphics-symbol',
		);
		expect(c('<svg><rect role="roletype img" aria-label="accname"></rect></svg>', '1.3', 'rect').role?.name).toBe(
			'img',
		);
		expect(c('<svg><rect role="roletype" aria-label="accname"></rect></svg>', '1.3', 'rect').role?.name).toBe(
			'graphics-symbol',
		);
	});

	test('a landmark named by the id that a DOM has, whose characters look like a character reference', () => {
		// The DOM has resolved the character references, so `a&amp;b` is the id as it is: the attribute
		// value `a&amp;amp;b` in the markup
		expect(
			c('<div role="region" aria-labelledby="a&amp;amp;b"></div><h2 id="a&amp;amp;b">x</h2>', '1.3').role?.name,
		).toBe('region');
	});

	test('landmark', () => {
		expect(c('<div role="region"></div>', '1.3').role?.name).toBe('generic');
		expect(c('<div role="region" aria-label="foo"></div>', '1.3').role?.name).toBe('region');
		expect(c('<div role="form"></div>', '1.3').role?.name).toBe('form');
		expect(c('<div role="form" aria-label="foo"></div>', '1.3').role?.name).toBe('form');
		expect(c('<div role="navigation"></div>', '1.3').role?.name).toBe('navigation');
		expect(c('<div role="navigation" aria-label="foo"></div>', '1.3').role?.name).toBe('navigation');
	});

	test('Presentational Roles Conflict Resolution (1) Interactive Elements', () => {
		expect(c('<a href="path/to"></a>', '1.3').role?.name).toBe('link');
		expect(c('<a role="none" href="path/to"></a>', '1.3').role?.name).toBe('link'); // No permitted role
		expect(c('<a></a>', '1.3').role?.name).toBe('generic');
		expect(c('<a role="none"></a>', '1.3').role?.name).toBe('none');
		expect(c('<a role="none" href="path/to" disabled></a>', '1.3').role?.name).toBe('link'); // No permitted role
		expect(c('<button></button>', '1.3').role?.name).toBe('button');
		expect(c('<button disabled></button>', '1.3').role?.name).toBe('button');
		expect(c('<button role="none"></button>', '1.3').role?.name).toBe('button'); // No permitted role
		expect(c('<button role="none" disabled></button>', '1.3').role?.name).toBe('none'); // Not permitted, but exposed: a disabled button is not focusable
		expect(c('<div></div>', '1.3').role?.name).toBe('generic');
		expect(c('<div role="none"></div>', '1.3').role?.name).toBe('none');
		expect(c('<div tabindex="0"></div>', '1.3').role?.name).toBe('generic');
		expect(c('<div tabindex="0" role="none"></div>', '1.3').role?.name).toBe('generic');
		expect(c('<div><span></span></div>', '1.3', 'span').role?.name).toBe('generic');
		expect(c('<div><span role="none"></span></div>', '1.3', 'span').role?.name).toBe('none');
		expect(c('<div><span tabindex="0"></span></div>', '1.3', 'span').role?.name).toBe('generic');
		expect(c('<div><span tabindex="0" role="none"></span></div>', '1.3', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span></span></div>', '1.3', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span role="none"></span></div>', '1.3', 'span').role?.name).toBe('none');
		expect(c('<div hidden><span tabindex="0"></span></div>', '1.3', 'span').role?.name).toBe('generic');
		expect(c('<div hidden><span tabindex="0" role="none"></span></div>', '1.3', 'span').role?.name).toBe('none');
	});

	test('Presentational Roles Conflict Resolution (2-1) Allowed Accessibility Child Roles', () => {
		expect(c('<table><tr><td>foo</td></tr></table>', '1.3', 'td').role?.name).toBe('cell');
		expect(c('<table><tr><td role="none">foo</td></tr></table>', '1.3', 'td').role?.name).toBe('cell');
		expect(c('<table><tbody role="none"><tr><td>foo</td></tr></tbody></table>', '1.3', 'tbody').role?.name).toBe(
			'rowgroup',
		);
		expect(c('<ul><li></li></ul>', '1.3', 'li').role?.name).toBe('listitem');
		expect(c('<ul><li role="presentation"></li></ul>', '1.3', 'li').role?.name).toBe('listitem');
	});

	test('Presentational Roles Conflict Resolution (2-2) the accessibility tree to be malformed', () => {
		expect(c('<table><tr><td>foo</td></tr></table>', '1.3', 'td').role?.name).toBe('cell');
		expect(c('<table role="none"><tr><td>foo</td></tr></table>', '1.3', 'td').role?.name).toBe(undefined);
		expect(tree('<table><tr><td>foo</td></tr></table>', '1.3')).toStrictEqual([
			['table', 'table'],
			['tbody', 'rowgroup'],
			['tr', 'row'],
			['td', 'cell'],
		]);
		// <td> gets null because its implicit role condition requires
		// table:is(:not([role]), [role=table]), which doesn't match role="none".
		expect(tree('<table role="none"><tr><td>foo</td></tr></table>', '1.3')).toStrictEqual([
			['table', 'none'],
			['tbody', null, 'NO_OWNER'],
			['tr', null, 'NO_OWNER'],
			['td', null /* NOT MATCHING THE CONDITIONS */],
		]);
		expect(
			tree(
				'<table role="table"><tbody role="rowgroup"><tr role="row"><td role="gridcell"></td></tr></tbody></table>',
				'1.3',
			),
		).toStrictEqual([
			['table', 'table'],
			['tbody', 'rowgroup'],
			// Per ARIA in HTML §3.4 `tr` conditional: "No role permitted" inside a
			// table — even `role="row"` matching the implicit role is disallowed.
			['tr', 'row', 'NO_PERMITTED'],
			['td', 'gridcell', 'NO_PERMITTED'],
		]);
		expect(
			tree(
				'<table role="grid"><tbody role="rowgroup"><tr role="row"><td role="gridcell"></td></tr></tbody></table>',
				'1.3',
			),
		).toStrictEqual([
			['table', 'grid'],
			['tbody', 'rowgroup'],
			// Per ARIA in HTML §3.4 `tr` conditional: "No role permitted" when parent
			// table has default/table/grid/treegrid role.
			['tr', 'row', 'NO_PERMITTED'],
			['td', 'gridcell', 'NO_PERMITTED'],
		]);
	});

	test('Presentational Roles Conflict Resolution (3) Global Props', () => {
		/**
		 * @see https://w3c.github.io/aria/#example-41
		 */
		expect(c('<h1 role="presentation" aria-describedby="comment-1"> Sample Content </h1>', '1.3').role?.name).toBe(
			'heading',
		);
		expect(c('<h1 role="presentation" aria-level="2"> Sample Content </h1>', '1.3').role?.name).toBe(
			'presentation',
		);
	});

	test('a role that an element has by its name is lost with that of the element above, one that is written is not', () => {
		expect(c('<table role="none"><thead><tr></tr></thead></table>', '1.3', 'tr').role).toBe(null);
		expect(c('<table role="none"><tbody role="rowgroup"><tr></tr></tbody></table>', '1.3', 'tr').role?.name).toBe(
			'row',
		);
		expect(c('<div><div role="rowgroup"><div role="row" id="a"></div></div></div>', '1.3', '#a').role?.name).toBe(
			'row',
		);
	});

	test('Presentational Roles Conflict Resolution with generic wrapper', () => {
		// In 1.3, generic <div> is transparent for getNonPresentationalAncestor,
		// so <ul> (list) is found as the ancestor with requiredOwnedElements.
		// <li role="presentation"> matches listitem → conflict resolution triggers.
		expect(c('<ul><div><li role="presentation"></li></div></ul>', '1.3', 'li').role?.name).toBe('listitem');
		expect(c('<ul><div><li role="presentation"></li></div></ul>', '1.3', 'li').errorType).toBe(
			'REQUIRED_OWNED_ELEMENT_MUST_NOT_BE_PRESENTATIONAL',
		);
	});
});

describe('Issues', () => {
	test('#778', () => {
		expect(c('<td role="gridcell"></td>', '1.2').role?.name).toBe('gridcell');
		expect(c('<td role="gridcell"></td>', '1.3').role?.name).toBe('gridcell');
	});

	test('#1026', () => {
		expect(c('<svg><rect width="30" height="30" /></svg>', '1.2', 'rect').role?.name).toBe(undefined);
		expect(
			c('<svg><rect width="30" height="30"><title>Accname</title></rect></svg>', '1.2', 'rect').role?.name,
		).toBe('graphics-symbol');
		expect(c('<svg><rect aria-label="accname" width="30" height="30" /></svg>', '1.2', 'rect').role?.name).toBe(
			'graphics-symbol',
		);
		expect(
			c('<svg role="img"><rect aria-label="accname" width="30" height="30" /></svg>', '1.2', 'rect').role?.name,
		).toBe('graphics-symbol');
	});
});

describe('isNativeContextIntact — implicit role context check skip (#3214)', () => {
	test('option inside select retains implicit role', () => {
		// <option> has requiredAccessibilityParentRole ["listbox"] but <select> maps to "combobox".
		// isNativeContextIntact returns true, so the context check is skipped.
		expect(c('<select><option>A</option></select>', '1.2', 'option').role?.name).toBe('option');
		expect(c('<select><option>A</option></select>', '1.3', 'option').role?.name).toBe('option');
	});

	test('option inside select with explicit role — context check proceeds', () => {
		// Parent has explicit role="listbox" — isNativeContextIntact returns false.
		// Context check proceeds and "listbox" satisfies option's requirement.
		expect(c('<select role="listbox"><option>A</option></select>', '1.2', 'option').role?.name).toBe('option');
		expect(c('<select role="listbox"><option>A</option></select>', '1.3', 'option').role?.name).toBe('option');
	});

	test('table role="none" cascades to td (context is not intact)', () => {
		// Parent chain: <table role="none"> makes tbody computed role null → context not intact.
		expect(c('<table role="none"><tr><td>C</td></tr></table>', '1.2', 'td').role?.name).toBe(undefined);
		expect(c('<table role="none"><tr><td>C</td></tr></table>', '1.3', 'td').role?.name).toBe(undefined);
	});

	test('li inside ul retains implicit role (native context intact)', () => {
		expect(c('<ul><li>Item</li></ul>', '1.2', 'li').role?.name).toBe('listitem');
		expect(c('<ul><li>Item</li></ul>', '1.3', 'li').role?.name).toBe('listitem');
	});

	test('option inside select > optgroup retains implicit role', () => {
		// Optgroup intermediary — parent (optgroup) has no explicit role, computed role is non-null.
		expect(c('<select><optgroup><option>A</option></optgroup></select>', '1.2', 'option').role?.name).toBe(
			'option',
		);
		expect(c('<select><optgroup><option>A</option></optgroup></select>', '1.3', 'option').role?.name).toBe(
			'option',
		);
	});
});

describe('a role that ARIA in HTML does not permit', () => {
	test.each([
		['1.2', '<img src="s.svg" alt="Save" role="none">', 'none'],
		['1.3', '<img src="s.svg" alt="Save" role="none">', 'none'],
		['1.2', '<area href="/" alt="Home" role="button">', 'button'],
		['1.3', '<area href="/" alt="Home" role="button">', 'button'],
	] as const)('is exposed with the error, as user agents still use it (%s: %s)', (version, html, role) => {
		const computed = c(html, version);
		expect([computed.role?.name, computed.role?.isImplicit, computed.errorType]).toStrictEqual([
			role,
			false,
			'NO_PERMITTED',
		]);
	});

	test.each([
		['1.2', '<script role="button"></script>'],
		['1.3', '<script role="button"></script>'],
		['1.2', '<input type="hidden" role="button">'],
		['1.3', '<input type="hidden" role="button">'],
		['1.2', '<input type="HIDDEN" role="button">'],
		['1.2', '<template role="button"></template>'],
	] as const)('is dropped on an element that is never rendered (%s: %s)', (version, html) => {
		const computed = c(html, version);
		expect([computed.role?.name ?? null, computed.errorType]).toStrictEqual([null, 'NO_PERMITTED']);
	});

	test('does not take the place of a landmark that needs a name', () => {
		// `region` is not permitted on an image with alt, but it is checked for a name first
		const computed = c('<img src="s.svg" alt="Save" role="region">', '1.2');
		expect([computed.role?.name, computed.errorType]).toStrictEqual(['img', 'INVALID_LANDMARK']);
	});
});

describe('aria-owns', () => {
	test('an implicit role that aria-owns moves away from its native parent is judged by its owner', () => {
		const computed = c('<div><ul><li id="x">a</li></ul><div role="group" aria-owns="x"></div></div>', '1.3', '#x');
		expect([computed.role, computed.errorType]).toStrictEqual([null, 'INVALID_REQUIRED_CONTEXT_ROLE']);
	});

	test('an element at the top of a fragment has the parent that owns it, though what is above the fragment is not known', () => {
		const owned = (owner: string) => {
			const computed = c(`<div>${owner}</div><div id="x" role="listitem"></div>`, '1.3', '#x');
			return [computed.role?.name ?? null, computed.errorType];
		};
		expect(owned('<div role="group" aria-owns="x"></div>')).toStrictEqual([null, 'INVALID_REQUIRED_CONTEXT_ROLE']);
		expect(owned('<div role="list" aria-owns="x"></div>')).toStrictEqual(['listitem', undefined]);
		expect(owned('<div role="group"></div>')).toStrictEqual(['listitem', 'NO_OWNER']);
	});

	test('an explicit role owned through aria-owns by its required parent keeps its role', () => {
		const computed = c(
			'<div><div role="listbox" aria-owns="x"></div><div id="x" role="option"></div></div>',
			'1.3',
			'#x',
		);
		expect(computed.role?.name).toBe('option');
	});
});

describe('a role that requires a parent that the markup does not tell', () => {
	const roleIn = (version: ARIAVersion, html: string, mark: (parent: Element) => void) => {
		const el = _(html, '#x');
		mark(el.closest('x-x')!);
		const computed = getComputedRole(specs, el, version);
		return [computed.role?.name ?? null, computed.errorType];
	};

	test.each(['1.2', '1.3'] as const)('is kept in a component whose output is not known (%s)', version => {
		const mark = (parent: Element) => markElementAsComponent(parent, 'unknown');
		expect(roleIn(version, '<x-x><div id="x" role="listitem"></div></x-x>', mark)).toStrictEqual([
			'listitem',
			'NO_OWNER',
		]);
		expect(roleIn(version, '<x-x><li id="x"></li></x-x>', mark)).toStrictEqual(['listitem', 'NO_OWNER']);
		expect(roleIn(version, '<x-x><i role="group"><b id="x" role="listitem"></b></i></x-x>', mark)).toStrictEqual([
			null,
			'INVALID_REQUIRED_CONTEXT_ROLE',
		]);
	});

	test.each(['1.2', '1.3'] as const)('is kept in an element whose role is written as code (%s)', version => {
		const mark = (parent: Element) => markAttrAsDynamic(parent, 'role');
		expect(roleIn(version, '<x-x role="x"><b id="x" role="option"></b></x-x>', mark)).toStrictEqual([
			'option',
			'NO_OWNER',
		]);
	});
});

describe.each(['1.1', '1.2', '1.3'] as const)('the role `none` that is inherited (%s)', version => {
	test.each([
		['<div role="grid"><table role="none"><tbody><tr><td></td></tr></tbody></table></div>', 'tr', undefined],
		['<div role="grid"><table role="none"><tbody><tr><td></td></tr></tbody></table></div>', 'td', undefined],
		['<div role="list"><ul role="none"><li></li></ul></div>', 'li', undefined],
		// It has a role of its own
		['<div role="list"><ul role="none"><li role="listitem"></li></ul></div>', 'li', 'listitem'],
		// A focusable element does not have the role `none`
		['<ul role="none" tabindex="0"><li></li></ul>', 'li', 'listitem'],
		['<ul role="none" aria-label="a"><li></li></ul>', 'li', 'listitem'],
		['<ul role="none" tabindex="0"><li role="listitem"></li></ul>', 'li', 'listitem'],
		['<table role="none" tabindex="0"><tbody><tr><td></td></tr></tbody></table>', 'td', 'cell'],
		['<table role="none" tabindex="0"><tr><th scope="row"></th></tr></table>', 'th', 'rowheader'],
	])('%s: %s', (html, selector, expected) => {
		expect(c(html, version, selector).role?.name).toBe(expected);
	});
});

describe('askOfRole', () => {
	test('an answer that is the same with and without the name of an element is kept', () => {
		const aside = _('<article><aside aria-label="a"></aside></article>', 'aside');
		const read = vi.fn(({ role }: ComputedRole) => !!role);
		expect(askOfRole(specs, aside, '1.3', 'same', read)).toBe(true);
		const times = read.mock.calls.length;
		expect(askOfRole(specs, aside, '1.3', 'same', read)).toBe(true);
		expect(read).toHaveBeenCalledTimes(times);
	});

	test('an answer that depends on the name is read with the name', () => {
		const isGeneric = (html: string) =>
			askOfRole(specs, _(html, 'aside'), '1.3', 'generic', ({ role }) => role?.name === 'generic');
		expect(isGeneric('<article><aside aria-label="a"></aside></article>')).toBe(false);
		expect(isGeneric('<article><aside></aside></article>')).toBe(true);
	});

	test('the versions of ARIA and the questions have answers of their own', () => {
		const aside = _('<article><aside></aside></article>', 'aside');
		expect(askOfRole(specs, aside, '1.2', 'generic', ({ role }) => role?.name === 'generic')).toBe(false);
		expect(askOfRole(specs, aside, '1.3', 'generic', ({ role }) => role?.name === 'generic')).toBe(true);
		expect(askOfRole(specs, aside, '1.3', 'any', () => false)).toBe(false);
	});
});
