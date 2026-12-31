import type { ARIAVersion } from '../../types/index.js';

import specs from '@markuplint/html-spec';
import { createSelector } from '@markuplint/selector';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, test, expect, vi } from 'vitest';

import { getPermittedRoles } from './get-permitted-roles-spec.js';

function c(html: string, version: ARIAVersion, selector?: string) {
	const el = createJSDOMElement(html, selector);
	const roles = getPermittedRoles(
		specs,
		el.localName,
		el.namespaceURI,
		version,
		selector => createSelector(selector, specs).match(el) !== false,
	);
	if (Array.isArray(roles)) {
		return roles.map(r => r.name);
	}
	return roles;
}

const coreRoles = [
	'alert',
	'alertdialog',
	'application',
	'article',
	'banner',
	'blockquote',
	'button',
	'caption',
	'cell',
	'checkbox',
	'code',
	'columnheader',
	'combobox',
	'complementary',
	'contentinfo',
	'definition',
	'deletion',
	'dialog',
	'directory',
	'document',
	'emphasis',
	'feed',
	'figure',
	'form',
	'generic',
	'grid',
	'gridcell',
	'group',
	'heading',
	'img',
	'insertion',
	'link',
	'list',
	'listbox',
	'listitem',
	'log',
	'main',
	'marquee',
	'math',
	'menu',
	'menubar',
	'menuitem',
	'menuitemcheckbox',
	'menuitemradio',
	'meter',
	'navigation',
	'none',
	'note',
	'option',
	'paragraph',
	'presentation',
	'progressbar',
	'radio',
	'radiogroup',
	'region',
	'row',
	'rowgroup',
	'rowheader',
	'scrollbar',
	'search',
	'searchbox',
	'separator',
	'slider',
	'spinbutton',
	'status',
	'strong',
	'subscript',
	'superscript',
	'switch',
	'tab',
	'table',
	'tablist',
	'tabpanel',
	'term',
	'textbox',
	'time',
	'timer',
	'toolbar',
	'tooltip',
	'tree',
	'treegrid',
	'treeitem',
];

const dpubRoles = [
	'doc-abstract',
	'doc-acknowledgments',
	'doc-afterword',
	'doc-appendix',
	'doc-backlink',
	'doc-biblioentry',
	'doc-bibliography',
	'doc-biblioref',
	'doc-chapter',
	'doc-colophon',
	'doc-conclusion',
	'doc-cover',
	'doc-credit',
	'doc-credits',
	'doc-dedication',
	'doc-endnote',
	'doc-endnotes',
	'doc-epigraph',
	'doc-epilogue',
	'doc-errata',
	'doc-example',
	'doc-footnote',
	'doc-foreword',
	'doc-glossary',
	'doc-glossref',
	'doc-index',
	'doc-introduction',
	'doc-noteref',
	'doc-notice',
	'doc-pagebreak',
	'doc-pagefooter',
	'doc-pageheader',
	'doc-pagelist',
	'doc-part',
	'doc-preface',
	'doc-prologue',
	'doc-pullquote',
	'doc-qna',
	'doc-subtitle',
	'doc-tip',
	'doc-toc',
];

const anyRoles = [...coreRoles, ...dpubRoles];

describe('getPermittedRoles', () => {
	test('the a element', () => {
		expect(c('<a></a>', '1.2')).toStrictEqual(anyRoles);
		expect(c('<a href="path/to"></a>', '1.2')).toStrictEqual([
			'link',
			'button',
			'checkbox',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'switch',
			'tab',
			'treeitem',
		]);
	});

	test('the area element', () => {
		expect(c('<area></area>', '1.2')).toStrictEqual(['generic', 'button', 'link']);
		expect(c('<area></area>', '1.1')).toStrictEqual([]);
		// Per ARIA in HTML §3.4 `area (with href)`: "No role permitted".
		expect(c('<area href="path/to"></area>', '1.2')).toStrictEqual([]);
	});

	test('the figure element', () => {
		expect(c('<figure></figure>', '1.2')).toStrictEqual(anyRoles);
		// Per ARIA in HTML §3.4 `figure (with figcaption)`: "No role permitted".
		expect(c('<figure><figcaption></figcaption></figure>', '1.2')).toStrictEqual([]);
	});

	test('the img element', () => {
		// > If the img has no alt attribute or no accessible name: No role other than the role=none or presentation
		// > roles.
		// @see https://www.w3.org/TR/html-aria/#el-img
		expect(c('<img>', '1.2')).toStrictEqual(['img', 'none', 'presentation']);
		// > No role other than the role=none or presentation roles, which are NOT RECOMMENDED.
		// @see https://www.w3.org/TR/html-aria/#el-img-no-name
		expect(c('<img alt="">', '1.2')).toStrictEqual(['none', 'presentation']);
		expect(c('<img alt="photo: something">', '1.2')).toStrictEqual([
			'img',
			'button',
			'checkbox',
			'link',
			'math',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'meter',
			'option',
			'progressbar',
			'radio',
			'scrollbar',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
		expect(c('<img alt="photo: something">', '1.1')).toStrictEqual([
			'img',
			'button',
			'checkbox',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'progressbar',
			'scrollbar',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
	});

	test('the input element', () => {
		expect(c('<input>', '1.2')).toStrictEqual(['textbox', 'combobox', 'searchbox', 'spinbutton']);
		expect(c('<input>', '1.1')).toStrictEqual(['textbox', 'combobox', 'searchbox', 'spinbutton']);
		expect(c('<input type="button">', '1.2')).toStrictEqual([
			'button',
			'checkbox',
			'combobox',
			'gridcell',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
		expect(c('<input type="button">', '1.1')).toStrictEqual([
			'button',
			'checkbox',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'switch',
			'tab',
		]);
		expect(c('<input type="checkbox" aria-pressed="true">', '1.2')).toStrictEqual(['checkbox', 'button']);
	});

	test('the input element — reset, submit, image (#3588)', () => {
		// input[type=reset] — same permitted roles as button element
		expect(c('<input type="reset">', '1.2')).toStrictEqual([
			'button',
			'checkbox',
			'combobox',
			'gridcell',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
		expect(c('<input type="reset">', '1.1')).toStrictEqual([
			'button',
			'checkbox',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'switch',
			'tab',
		]);

		// input[type=submit] — same permitted roles as button element
		expect(c('<input type="submit">', '1.2')).toStrictEqual([
			'button',
			'checkbox',
			'combobox',
			'gridcell',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
		expect(c('<input type="submit">', '1.1')).toStrictEqual([
			'button',
			'checkbox',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'switch',
			'tab',
		]);

		// input[type=image] — same as button but WITHOUT combobox
		expect(c('<input type="image">', '1.2')).toStrictEqual([
			'button',
			'checkbox',
			'gridcell',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		]);
		expect(c('<input type="image">', '1.1')).toStrictEqual([
			'button',
			'checkbox',
			'link',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'option',
			'radio',
			'switch',
			'tab',
		]);
	});

	test('the img element', () => {
		const imgPermitted = [
			'img',
			'button',
			'checkbox',
			'link',
			'math',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'meter',
			'option',
			'progressbar',
			'radio',
			'scrollbar',
			'separator',
			'slider',
			'switch',
			'tab',
			'treeitem',
		];
		expect(c('<img />', '1.2')).toStrictEqual(['img', 'none', 'presentation']);
		expect(c('<img alt />', '1.2')).toStrictEqual(['none', 'presentation']);
		expect(c('<img alt="" />', '1.2')).toStrictEqual(['none', 'presentation']);
		expect(c('<img alt="foo" />', '1.2')).toStrictEqual(imgPermitted);
		expect(c('<img aria-label="foo" />', '1.2')).toStrictEqual(imgPermitted);
	});

	test('the img element (1.3: image/img synonym)', () => {
		// In ARIA 1.3, `image` and `img` are synonyms.
		expect(c('<img />', '1.3')).toStrictEqual(['image', 'img', 'none', 'presentation']);
		expect(c('<img alt />', '1.3')).toStrictEqual(['none', 'presentation']);
		expect(c('<img alt="" />', '1.3')).toStrictEqual(['none', 'presentation']);
		const permitted13 = c('<img alt="foo" />', '1.3');
		expect(permitted13).toContain('img');
		expect(permitted13).toContain('image');
	});

	test('the form element', () => {
		expect(c('<form></form>', '1.2')).toStrictEqual(['none', 'presentation', 'search']);
		expect(c('<form></form>', '1.1')).toStrictEqual(['none', 'presentation', 'search']);
		expect(c('<form aria-label="foo"></form>', '1.2')).toStrictEqual(['form', 'none', 'presentation', 'search']);
		expect(c('<form aria-label="foo"></form>', '1.1')).toStrictEqual(['form', 'none', 'presentation', 'search']);
	});

	test('the svg element', () => {
		expect(c('<svg></svg>', '1.2')).toStrictEqual([
			'alert',
			'alertdialog',
			'application',
			'article',
			'banner',
			'blockquote',
			'button',
			'caption',
			'cell',
			'checkbox',
			'code',
			'columnheader',
			'combobox',
			'complementary',
			'contentinfo',
			'definition',
			'deletion',
			'dialog',
			'directory',
			'document',
			'emphasis',
			'feed',
			'figure',
			'form',
			'generic',
			'grid',
			'gridcell',
			'group',
			'heading',
			'img',
			'insertion',
			'link',
			'list',
			'listbox',
			'listitem',
			'log',
			'main',
			'marquee',
			'math',
			'menu',
			'menubar',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'meter',
			'navigation',
			'none',
			'note',
			'option',
			'paragraph',
			'presentation',
			'progressbar',
			'radio',
			'radiogroup',
			'region',
			'row',
			'rowgroup',
			'rowheader',
			'scrollbar',
			'search',
			'searchbox',
			'separator',
			'slider',
			'spinbutton',
			'status',
			'strong',
			'subscript',
			'superscript',
			'switch',
			'tab',
			'table',
			'tablist',
			'tabpanel',
			'term',
			'textbox',
			'time',
			'timer',
			'toolbar',
			'tooltip',
			'tree',
			'treegrid',
			'treeitem',
			'graphics-document',
			'graphics-object',
			'graphics-symbol',
		]);
	});

	test('the rect element', () => {
		expect(c('<svg><rect></rect></svg>', '1.2')).toStrictEqual([
			'alert',
			'alertdialog',
			'application',
			'article',
			'banner',
			'blockquote',
			'button',
			'caption',
			'cell',
			'checkbox',
			'code',
			'columnheader',
			'combobox',
			'complementary',
			'contentinfo',
			'definition',
			'deletion',
			'dialog',
			'directory',
			'document',
			'emphasis',
			'feed',
			'figure',
			'form',
			'generic',
			'grid',
			'gridcell',
			'group',
			'heading',
			'img',
			'insertion',
			'link',
			'list',
			'listbox',
			'listitem',
			'log',
			'main',
			'marquee',
			'math',
			'menu',
			'menubar',
			'menuitem',
			'menuitemcheckbox',
			'menuitemradio',
			'meter',
			'navigation',
			'none',
			'note',
			'option',
			'paragraph',
			'presentation',
			'progressbar',
			'radio',
			'radiogroup',
			'region',
			'row',
			'rowgroup',
			'rowheader',
			'scrollbar',
			'search',
			'searchbox',
			'separator',
			'slider',
			'spinbutton',
			'status',
			'strong',
			'subscript',
			'superscript',
			'switch',
			'tab',
			'table',
			'tablist',
			'tabpanel',
			'term',
			'textbox',
			'time',
			'timer',
			'toolbar',
			'tooltip',
			'tree',
			'treegrid',
			'treeitem',
			'graphics-document',
			'graphics-object',
			'graphics-symbol',
		]);
	});

	// Per ARIA in HTML §3.4: when `permittedRoles: false` applies, NO explicit role
	// is permitted — not even a value matching the implicit role. Coverage for Issue
	// #3641 impact on elements beyond <img>.
	describe('permittedRoles: false forbids all explicit role values', () => {
		// Elements whose top-level `permittedRoles: false` combined with a non-false
		// implicit role used to allow that implicit value as explicit. After the fix,
		// none of these are permitted.
		test.each([
			{ html: '<progress></progress>', implicit: 'progressbar' },
			{ html: '<textarea></textarea>', implicit: 'textbox' },
			// <select multiple> triggers the listbox conditional.
			{ html: '<select multiple></select>', implicit: 'listbox' },
			{ html: '<main></main>', implicit: 'main' },
			{ html: '<details></details>', implicit: 'group' },
			{ html: '<meter>50%</meter>', implicit: 'meter' },
		])('$html (implicit=$implicit) → [] in 1.2', ({ html }) => {
			expect(c(html, '1.2')).toStrictEqual([]);
		});

		test('<summary> takes a role unless it is the summary of its details', () => {
			expect(c('<summary></summary>', '1.2')).not.toStrictEqual([]);
			expect(c('<details><summary></summary></details>', '1.2', 'summary')).toStrictEqual([]);
		});

		// input type variants that have `permittedRoles: false` via conditionals.
		// Some set `implicitRole: false` as well (truly no role), others retain
		// an implicit role — either way, explicit role is forbidden.
		test.each([
			'<input type="email">',
			'<input type="number">',
			'<input type="password">',
			'<input type="file">',
			'<input type="hidden">',
			'<input type="date">',
			'<input type="color">',
			'<input type="datetime-local">',
		])('%s → [] in 1.2', html => {
			expect(c(html, '1.2')).toStrictEqual([]);
		});

		// <area href> is a hyperlink per ARIA in HTML with "No role permitted".
		test('<area href>', () => {
			expect(c('<area href="path/to"></area>', '1.2')).toStrictEqual([]);
		});

		// Elements with `implicitRole: false` + `permittedRoles: false` were already
		// returning [] before the fix — these guard against regressions in the other
		// direction (must still be []).
		test.each(['<meta>', '<label>label</label>', '<legend>legend</legend>'])(
			'%s remains [] (regression guard)',
			html => {
				expect(c(html, '1.2')).toStrictEqual([]);
			},
		);
	});

	// Regression guard for R3: when `permittedRoles` is undefined (not set) on an
	// element's aria spec — distinct from `false` — the implicit role should still
	// be appended. `<form>` without aria-label uses the `:not(:aria(has name))`
	// conditional which sets permittedRoles to an array (not undefined/false); the
	// top-level form spec sets permittedRoles: true. Here we rely on the form test
	// above to exercise the `true` branch and on the img[alt="foo"] test to exercise
	// the array branch. No production element in html-spec currently leaves
	// permittedRoles undefined on an aria spec that reaches getPermittedRoles.

	describe('the select element', () => {
		test('a select whose display size is 1 permits the combobox and menu roles', () => {
			expect(c('<select></select>', '1.2')).toStrictEqual(['combobox', 'menu']);
			expect(c('<select size="1"></select>', '1.2')).toStrictEqual(['combobox', 'menu']);
			expect(c('<select size="0"></select>', '1.2')).toStrictEqual(['combobox', 'menu']);
			expect(c('<select size="01"></select>', '1.2')).toStrictEqual(['combobox', 'menu']);
			expect(c('<select size="abc"></select>', '1.2')).toStrictEqual(['combobox', 'menu']);
		});

		test('a select with the multiple attribute or a display size greater than 1 permits no role', () => {
			expect(c('<select multiple></select>', '1.2')).toStrictEqual([]);
			expect(c('<select size="2"></select>', '1.2')).toStrictEqual([]);
			expect(c('<select size=" 2"></select>', '1.2')).toStrictEqual([]);
		});

		test('a select with the multiple attribute permits no role whatever its size is', () => {
			expect(c('<select multiple size="0"></select>', '1.2')).toStrictEqual([]);
			expect(c('<select multiple size="1"></select>', '1.2')).toStrictEqual([]);
			expect(c('<select multiple size="abc"></select>', '1.2')).toStrictEqual([]);
		});
	});
});

// It has more than a hundred roles, and each cell asks for it when its table has a `role`
describe('the list of every role', () => {
	const xhtml = 'http://www.w3.org/1999/xhtml';
	const noMatch = () => false;

	const aria = specs.def['#aria'];
	const withARIA = (def: Partial<typeof aria>, elements = specs.specs) =>
		({ ...specs, specs: elements, def: { ...specs.def, '#aria': { ...aria, ...def } } }) as typeof specs;

	test('is built once for a spec, however many times it is asked', () => {
		const build = vi.fn(() => aria['1.2'].roles);
		const spec = withARIA({
			'1.2': {
				...aria['1.2'],
				get roles() {
					return build();
				},
			},
		});
		build.mockClear();
		const table = getPermittedRoles(spec, 'table', xhtml, '1.2', noMatch);
		expect(table.length).toBeGreaterThan(100);
		expect(getPermittedRoles(spec, 'table', xhtml, '1.2', noMatch)).toStrictEqual(table);
		expect(getPermittedRoles(spec, 'table', xhtml, '1.2', noMatch)).toStrictEqual(table);
		expect(build).toHaveBeenCalledTimes(1);
	});

	test('is not changed by a caller that changes the list it got', () => {
		const first = getPermittedRoles(specs, 'table', xhtml, '1.2', noMatch) as { name: string }[];
		const expected = structuredClone(first);
		first[0]!.name = 'changed';
		first.length = 1;
		expect(getPermittedRoles(specs, 'table', xhtml, '1.2', noMatch)).toStrictEqual(expected);
	});

	test('is that of the roles that are permitted on the element, whichever element was asked first', () => {
		const names = (localName: string, namespace: string) =>
			getPermittedRoles(specs, localName, namespace, '1.2', noMatch).map(role => role.name);
		const address = names('address', xhtml);
		const g = names('g', 'http://www.w3.org/2000/svg');
		expect(address).toContain('doc-abstract');
		expect(address).not.toContain('graphics-symbol');
		expect(g).toContain('graphics-symbol');
		expect(g).not.toContain('doc-abstract');
	});

	test('is that of the version of ARIA', () => {
		const names = (version: ARIAVersion) =>
			getPermittedRoles(specs, 'table', xhtml, version, noMatch).map(role => role.name);
		expect(names('1.1')).not.toContain('meter');
		expect(names('1.2')).toContain('meter');
	});

	describe('of a spec that has other roles', () => {
		const xRole = { ...aria['1.2'].roles[0]!, name: 'x-role', isAbstract: false };
		const definition = { ...aria['1.2'], roles: [xRole] };
		const other = withARIA({ '1.2': definition });
		const names = (spec: typeof specs, localName: string) =>
			getPermittedRoles(spec, localName, xhtml, '1.2', noMatch).map(role => role.name);

		test('is not that of the spec that was asked first', () => {
			expect(names(specs, 'table')).not.toContain('x-role');
			expect(names(other, 'table')).toContain('x-role');
		});

		test('has the implicit role of the element that asks', () => {
			expect(names(other, 'table')).toStrictEqual(['table', 'x-role', ...dpubRoles]);
			expect(names(other, 'tbody')).toStrictEqual(['rowgroup', 'x-role', ...dpubRoles]);
		});

		test('has the synonym that ARIA 1.3 adds, also when two versions share a definition', () => {
			const img = {
				...specs.specs.find(el => el.name === 'table')!,
				name: 'x-img',
				aria: { implicitRole: 'img', permittedRoles: true },
			};
			const spec = withARIA({ '1.2': definition, '1.3': definition }, [img] as unknown as typeof specs.specs);
			const namesOf = (version: ARIAVersion) =>
				getPermittedRoles(spec, 'x-img', xhtml, version, noMatch).map(role => role.name);
			expect(namesOf('1.2')).toStrictEqual(['img', 'x-role', ...dpubRoles]);
			expect(namesOf('1.3')).toStrictEqual(['image', 'img', 'x-role', ...dpubRoles]);
		});
	});
});
