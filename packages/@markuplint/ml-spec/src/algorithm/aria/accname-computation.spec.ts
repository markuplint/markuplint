import specs from '@markuplint/html-spec';
import { createJSDOMElement as c } from '@markuplint/test-tools';
import { test, expect, describe, vi } from 'vitest';

import { hasNameOrAssumed } from '../../utils/answer-memo.js';
import { getAccname } from './accname-computation.js';

const version = '1.2' as const;

test('Get accessible name', () => {
	expect(getAccname(c('<button>label</button>'), specs, version)).toBe('label');
	expect(getAccname(c('<div>text</div>'), specs, version)).toBe('');
	expect(getAccname(c('<div aria-label="label">text</div>'), specs, version)).toBe('label');
	expect(getAccname(c('<span aria-label="label">text</span>'), specs, version)).toBe('label');
	expect(getAccname(c('<img alt="alternative-text" />'), specs, version)).toBe('alternative-text');
	expect(getAccname(c('<img title="title" />'), specs, version)).toBe('title');
	expect(getAccname(c('<div><label for="a">label</label><input id="a" /></div>').children[1]!, specs, version)).toBe(
		'label',
	);
});

/**
 * @see https://w3c.github.io/accname/#comp_tooltip
 * @see https://w3c.github.io/accname/#computation-steps — Recursive Name From Content comes before Tooltip
 */
test.each([
	// The content of a descendant comes before its tooltip
	['<a href="#"><abbr title="t">c</abbr></a>', 'c'],
	['<a href="#">x<span title="t">c</span>y</a>', 'x c y'],
	['<button><span title="t">c</span></button>', 'c'],
	['<h2><span title="t">c</span></h2>', 'c'],
	['<a href="#"><figure title="t">c</figure></a>', 'c'],
	['<a href="#"><output title="t">c</output></a>', 'c'],
	['<a href="#"><span role="link" title="t">c</span></a>', 'c'],
	// A tooltip is what is left when the content gives nothing
	['<a href="#"><abbr title="t"></abbr></a>', 't'],
	['<a href="#"><span title="t"> </span></a>', 't'],
	['<a href="#"><span title="t"><img src="a" alt=""></span></a>', 't'],
	['<a href="#"><img src="a" title="t"></a>', 't'],
	// The child nodes of these are not rendered where they are supported
	['<a href="#"><iframe title="t">c</iframe></a>', 't'],
	['<a href="#"><video title="t">c</video></a>', 't'],
	['<a href="#"><audio title="t">c</audio></a>', 't'],
	['<a href="#"><object title="t">c</object></a>', 'c'],
	['<a href="#"><meter title="t">c</meter></a>', 't'],
	['<a href="#"><progress title="t">c</progress></a>', 't'],
])('A tooltip of a descendant gives way to its content: %s', (html, name) => {
	expect(getAccname(c(html), specs, version)).toBe(name);
});

test('A tooltip of a descendant of a label gives way to its content', () => {
	const el = c('<div><label for="i"><abbr title="t">c</abbr> d</label><input id="i"></div>');
	expect(getAccname(el.children[1]!, specs, version)).toBe('c d');
});

/**
 * @see https://w3c.github.io/html-aam/#img-element-accessible-name-computation
 */
test.each([
	['<figure><img src="a"><figcaption>cap</figcaption></figure>', 'cap'],
	['<figure>\n  <img src="a">\n  <!-- c -->\n  <figcaption><em>a</em> b</figcaption>\n</figure>', 'a b'],
	['<figure><figcaption>cap</figcaption><img src="a"></figure>', 'cap'],
	// The attributes that are written come first, an empty `title` included
	['<figure><img src="a" alt=""><figcaption>cap</figcaption></figure>', ''],
	['<figure><img src="a" alt="b"><figcaption>cap</figcaption></figure>', 'b'],
	['<figure><img src="a" title=""><figcaption>cap</figcaption></figure>', ''],
	['<figure><img src="a" role="none"><figcaption>cap</figcaption></figure>', ''],
	// Other flow content descendants of the figure
	['<figure><img src="a"><img src="b" alt="b"><figcaption>cap</figcaption></figure>', ''],
	['<figure><img src="a">text<figcaption>cap</figcaption></figure>', ''],
	['<figure><a href="#"><img src="a"></a><figcaption>cap</figcaption></figure>', ''],
	['<figure><picture><img src="a"></picture><figcaption>cap</figcaption></figure>', ''],
	['<div><img src="a"><figcaption>cap</figcaption></div>', ''],
	['<figure><img src="a"></figure>', ''],
])('An image that only its `figcaption` describes: %s', (html, name) => {
	const root = c(html);
	const img = root.querySelector('img')!;
	expect(getAccname(img, specs, version)).toBe(name);
});

test('The `figcaption` is read once by a name that the `figure` is part of', () => {
	const figure = '<figure><img src="a"><figcaption>cap</figcaption></figure>';
	expect(getAccname(c(`<a href="#">${figure}</a>`), specs, version)).toBe('cap');
	const referring = c(
		`<div><button aria-labelledby="f"></button><figure id="f"><img src="a"><figcaption>cap</figcaption></figure></div>`,
	);
	expect(getAccname(referring.children[0]!, specs, version)).toBe('cap');
});

test('An image that `aria-labelledby` refers to is named by its `figcaption`', () => {
	const el = c(
		'<div><button aria-labelledby="i"></button><figure><img id="i" src="a"><figcaption>cap</figcaption></figure></div>',
	);
	expect(getAccname(el.children[0]!, specs, version)).toBe('cap');
});

test('Host language label of an element exposed as presentational', () => {
	expect(getAccname(c('<img src="s.svg" alt="Save" role="none">'), specs, version)).toBe('');
	expect(getAccname(c('<button><img src="s.svg" alt="Save" role="none">Click</button>'), specs, version)).toBe(
		'Click',
	);
	expect(
		getAccname(c('<button><svg role="presentation"><title>Save</title></svg>Click</button>'), specs, version),
	).toBe('Click');
	// Control: the same markup without the role
	expect(getAccname(c('<button><img src="s.svg" alt="Save">Click</button>'), specs, version)).toBe('Save Click');
	expect(getAccname(c('<button><svg><title>Save</title></svg>Click</button>'), specs, version)).toBe('Save Click');
});

/**
 * @see https://w3c.github.io/accname/#comp_hidden_not_referenced
 */
test('Hidden descendants of a node referenced by aria-labelledby', () => {
	// Example 1: the referenced node is hidden, so its hidden descendant is included
	const hiddenRoot = c(
		'<div><div id="el1" role="button" aria-labelledby="el2"></div><div id="el2" hidden><span id="el3" hidden>hello</span></div></div>',
	);
	expect(getAccname(hiddenRoot.children[0]!, specs, version)).toBe('hello');
	// Example 2: the referenced node is not hidden, so its hidden descendant is not
	const visibleRoot = c(
		'<div><div id="el1" role="button" aria-labelledby="el2"></div><div id="el2"><span id="el3" hidden>hello</span></div></div>',
	);
	expect(getAccname(visibleRoot.children[0]!, specs, version)).toBe('');
	const mixed = c(
		'<div><button aria-labelledby="l"></button><div id="l">Save<span aria-hidden="true">x</span></div></div>',
	);
	expect(getAccname(mixed.children[0]!, specs, version)).toBe('Save');
});

test('A hidden embedded control contributes nothing', () => {
	expect(
		getAccname(
			c('<label for="c"><input id="c" type="checkbox">Flash <input type="text" value="5" hidden> times</label>')
				.children[0]!,
			specs,
			version,
		),
	).toBe('Flash times');
});

test('aria-labelledby of an embedded control comes before its value, and aria-label does not', () => {
	const doc = c(
		'<div><div role="checkbox" aria-checked="false">Flash <input type="text" value="5" aria-labelledby="n"> times <input type="text" value="9" aria-label="nine"></div><span id="n">five</span></div>',
	);
	expect(getAccname(doc.children[0]!, specs, version)).toBe('Flash five times 9');
});

test.each([
	['<label for="i"><svg><desc>A floppy disk</desc></svg>Save</label>', 'Save'],
	['<label for="i"><svg role="none"><title>T</title></svg>Save</label>', 'Save'],
	['<label for="i"><span aria-hidden="true">x</span>Save</label>', 'Save'],
	['<label for="i">Flash <input type="text" value="5"> times</label>', 'Flash 5 times'],
])('Label text of %s', (label, name) => {
	const doc = c(`<div><input id="i" type="checkbox">${label}</div>`);
	expect(getAccname(doc.children[0]!, specs, version)).toBe(name);
});

test('SVG title and desc are not content', () => {
	expect(getAccname(c('<button><svg><desc>A floppy disk</desc></svg>Save</button>'), specs, version)).toBe('Save');
});

test('Invisible element', () => {
	expect(getAccname(c('<button>label</button>'), specs, version)).toBe('label');
	expect(getAccname(c('<button aria-disabled="true">label</button>'), specs, version)).toBe('label');
	expect(getAccname(c('<button aria-hidden="true">label</button>'), specs, version)).toBe('');
	expect(getAccname(c('<button hidden>label</button>'), specs, version)).toBe('');
	expect(getAccname(c('<button style="display: none">label</button>'), specs, version)).toBe('');
});

test('An error of getComputedStyle propagates to the caller', () => {
	const el = c('<button>label</button>');
	vi.stubGlobal('getComputedStyle', () => {
		throw new Error('getComputedStyle failed');
	});
	try {
		expect(() => getAccname(el, specs, version)).toThrow('getComputedStyle failed');
	} finally {
		vi.unstubAllGlobals();
	}
});

test('Invisible element by CSS visibility', () => {
	expect(getAccname(c('<button style="visibility: hidden">label</button>'), specs, version)).toBe('');
	expect(getAccname(c('<button style="visibility: visible">label</button>'), specs, version)).toBe('label');
});

test('Invisible element by CSS of an ancestor', () => {
	const html = '<div><p>before</p><div style="visibility: hidden"><button>label</button></div></div>';
	expect(getAccname(c(html, 'button'), specs, version)).toBe('');
});

test('Invisible element by CSS of a stylesheet', () => {
	const html = '<div><style>.x { display: none }</style><p>before</p><button class="x">label</button></div>';
	expect(getAccname(c(html, 'button'), specs, version)).toBe('');
});

/**
 * @see https://www.w3.org/TR/accname-1.2/#ex-1-example-1-element1-id-el1-aria-labelledby-el3-element2-id-el2-aria-labelledby-el1-element3-id-el3-hello-element3
 */
test('accname-1.2 Example 1', () => {
	const complex = c(`<div>
<input id="el1" aria-labelledby="el3" />
<input id="el2" aria-labelledby="el1" />
<h1 id="el3"> hello </h1>
</div>`);
	expect(getAccname(complex.children[0]!, specs, version)).toBe('hello');
	expect(getAccname(complex.children[1]!, specs, version)).toBe('');
	expect(getAccname(complex.children[2]!, specs, version)).toBe('hello');
});

/**
 * @see https://www.w3.org/TR/accname-1.2/#ex-2-example-2-h1-files-h1-ul-li-a-id-file_row1-href-files-documentation-pdf-documentation-pdf-a-span-role-button-tabindex-0-id-del_row1-aria-label-delete-aria-labelledby-del_row1-file_row1-span-li-li-a-id-file_row2-href-files-holidayletter-pdf-holidayletter-pdf-a-span-role-button-tabindex-0-id-del_row2-aria-label-delete-aria-labelledby-del_row2-file_row2-span-li-ul
 */
test('accname-1.2 Example 2', () => {
	const complex = c(`<ul>
	<li>
		<a id="file_row1" href="./files/Documentation.pdf">Documentation.pdf</a>
		<span role="button" tabindex="0" id="del_row1" aria-label="Delete" aria-labelledby="del_row1 file_row1"></span>
	</li>
	<li>
		<a id="file_row2" href="./files/HolidayLetter.pdf">HolidayLetter.pdf</a>
		<span role="button" tabindex="0" id="del_row2" aria-label="Delete" aria-labelledby="del_row2 file_row2"></span>
	</li>
</ul>`);
	const spans = complex.querySelectorAll('span');
	expect(getAccname(spans[0]!, specs, version)).toBe('Delete Documentation.pdf');
	expect(getAccname(spans[1]!, specs, version)).toBe('Delete HolidayLetter.pdf');
});

/**
 * @see https://www.w3.org/TR/accname-1.2/#ex-3-example-3-div-role-checkbox-aria-checked-false-flash-the-screen-span-role-textbox-aria-multiline-false-5-span-times-div
 */
test('accname-1.2 Example 3', () => {
	const complex = c(
		'<div role="checkbox" aria-checked="false">Flash the screen <span role="textbox" aria-multiline="false"> 5 </span> times</div>',
	);
	expect(getAccname(complex, specs, version)).toBe('Flash the screen 5 times');
});

test('with comment', () => {
	expect(getAccname(c('<button>label</button>'), specs, version)).toBe('label');
	expect(getAccname(c('<button>label<!-- comment --></button>'), specs, version)).toBe('label');
});

describe('Issues', () => {
	test('#1478', () => {
		expect(getAccname(c('<input placeholder=" placeholder text " />'), specs, version)).toBe('placeholder text');
	});
});

/**
 * @see https://html.spec.whatwg.org/multipage/forms.html#labeled-control
 */
describe('the labels of a control', () => {
	const nameOf = (html: string, id: string) => {
		const el = c(`<div>${html}</div>`).querySelector(`[id="${id}"]`);
		if (!el) {
			throw new Error(`No element has the id "${id}"`);
		}
		return getAccname(el, specs, version);
	};

	test.each([
		['the first labelable descendant', '<label>Name <input id="a"></label>', 'Name'],
		['a nested one', '<label>Name <span><input id="a"></span></label>', 'Name'],
		['not the second one', '<label>Name <input><input id="a"></label>', ''],
		['not one after a button', '<label>Name <span><button></button></span><input id="a"></label>', ''],
		['a hidden input is not labelable', '<label><input type="hidden"><input id="a"> Name</label>', 'Name'],
		['nor is it in another case', '<label><input type="HIDDEN"><input id="a"> Name</label>', 'Name'],
		['a `for` that refers to another', '<label for="b">Name <input id="a"></label><input id="b">', ''],
		['a `for` that refers to nothing', '<label for="x">Name <input id="a"></label>', ''],
		['an empty `for`', '<label for="">Name <input id="a"></label>', ''],
		['a `for` that refers to the descendant', '<label for="a">Name <input id="a"></label>', 'Name'],
		['a `for` that refers to the second one', '<label for="a">Name <input><input id="a"></label>', 'Name'],
		['in tree order', '<label>First <input id="a"></label><label for="a">Second</label>', 'First Second'],
		[
			'in tree order, the other way',
			'<label for="a">First</label><label>Second <input id="a"></label>',
			'First Second',
		],
		['an empty label before the ancestor', '<label for="a"></label><label>Name <input id="a"></label>', 'Name'],
	])('%s', (_, html, expected) => {
		expect(nameOf(html, 'a')).toBe(expected);
	});

	test('two controls, each in the label of the other', () => {
		const html =
			'<label for="a">A <button id="b"></button></label><label for="b">B <button id="a"></button></label>';
		expect(nameOf(html, 'a')).toBe('A B');
		expect(nameOf(html, 'b')).toBe('B A');
	});

	test('of two elements that have the ID, the first is the one that a `for` refers to', () => {
		const tree = c('<div><label for="a">Name</label><input id="a"><input id="a"></div>');
		expect([...tree.querySelectorAll('input')].map(el => getAccname(el, specs, version))).toStrictEqual([
			'Name',
			'',
		]);
	});

	test('a label in a cycle of three', () => {
		const html =
			'<label for="a">A <button id="b"></button></label>' +
			'<label for="b">B <button id="c"></button></label>' +
			'<label for="c">C <button id="a"></button></label>';
		expect(nameOf(html, 'a')).toBe('A B C');
	});
});

/**
 * @see https://html.spec.whatwg.org/multipage/input.html#input-type-attr-summary
 */
describe('`placeholder`', () => {
	const nameOf = (html: string) => getAccname(c(html), specs, version);

	test.each(['text', 'search', 'tel', 'url', 'email', 'password', 'number', 'TEXT', 'foo', ''])(
		'names an input of the type "%s"',
		type => {
			expect(nameOf(`<input type="${type}" placeholder="Name">`)).toBe('Name');
		},
	);

	test.each([
		'date',
		'month',
		'week',
		'time',
		'datetime-local',
		'color',
		'range',
		'checkbox',
		'radio',
		'file',
		'button',
	])('does not name an input of the type "%s"', type => {
		expect(nameOf(`<input type="${type}" placeholder="Name">`)).toBe('');
	});

	test('names an input without a type and a textarea', () => {
		expect(nameOf('<input placeholder="Name">')).toBe('Name');
		expect(nameOf('<textarea placeholder="Name"></textarea>')).toBe('Name');
	});

	test.each(['select', 'meter', 'progress', 'output'])('does not name %s', localName => {
		expect(nameOf(`<${localName} placeholder="Name"></${localName}>`)).toBe('');
	});
});

/**
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-optgroup-element
 */
describe('the `label` of an option and of a group of options', () => {
	const nameOf = (html: string, selector: string) => getAccname(c(html).querySelector(selector)!, specs, version);

	test.each([
		['<select><option label="Japan">JP</option></select>', 'Japan'],
		['<select><option label="">JP</option></select>', 'JP'],
		['<select><option>JP</option></select>', 'JP'],
		['<select><option label=" ">JP</option></select>', ''],
		['<select><option label=" " title="t">JP</option></select>', 't'],
		['<select><option label="Japan" aria-label="Nippon">JP</option></select>', 'Nippon'],
		['<datalist><option value="JP" label="Japan"></option></datalist>', 'Japan'],
	])('names the option of %s', (html, expected) => {
		expect(nameOf(`<div>${html}</div>`, 'option')).toBe(expected);
	});

	test.each([
		['<select><optgroup label="Asia"><option>JP</option></optgroup></select>', 'Asia'],
		// Outside a `select`, as the parser of these trees drops a `legend` in one
		['<optgroup><legend>East</legend><option>JP</option></optgroup>', 'East'],
		['<optgroup label="Asia"><legend>East</legend><option>JP</option></optgroup>', 'East'],
		['<optgroup label="Asia"><option>JP</option><legend>East</legend></optgroup>', 'Asia'],
		['<select><optgroup label="Asia" aria-label="Orient"><option>JP</option></optgroup></select>', 'Orient'],
		['<select><optgroup title="t"><option>JP</option></optgroup></select>', 't'],
	])('names the group of %s', (html, expected) => {
		expect(nameOf(`<div>${html}</div>`, 'optgroup')).toBe(expected);
	});

	test.each([
		['<option label="Japan">JP</option>', 'Japan'],
		['<option label="Japan" aria-label="Nippon">JP</option>', 'Nippon'],
		['<option label="">JP</option>', 'JP'],
	])('a select in a label says the chosen %s as it is shown', (option, expected) => {
		expect(nameOf(`<div><label><input type="checkbox">in <select>${option}</select></label></div>`, 'input')).toBe(
			`in ${expected}`,
		);
	});
});

/**
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-datalist-element
 */
test.each([
	['<button>x<datalist><option>y</option></datalist></button>', 'button', 'x'],
	['<div><label>x<input list="d"><datalist id="d"><option>y</option></datalist></label></div>', 'input', 'x'],
	// What refers to it reads it, as it reads any hidden element
	['<div><button aria-labelledby="d"></button><datalist id="d"><option>y</option></datalist></div>', 'button', 'y'],
	// An option of a datalist is a suggestion that the browser shows, and it has its name when it is asked for itself
	['<div><datalist><option>y</option></datalist></div>', 'option', 'y'],
])('a datalist is no part of the content of a name: %s', (html, selector, expected) => {
	const tree = c(`<main>${html}</main>`);
	expect(getAccname(tree.querySelector(selector)!, specs, version)).toBe(expected);
});

/**
 * @see https://w3c.github.io/accname/#computation-steps — step 2A
 */
test.each([
	'<span style="display:none">y</span>',
	'<span style="visibility: hidden">y</span>',
	'<noscript>y</noscript>',
])('what is not shown is no part of the content of a name: %s', inner => {
	expect(getAccname(c(`<button>x${inner}</button>`), specs, version)).toBe('x');
});

// `visibility` is inherited, and a descendant can set it back
test.each([
	'<span style="visibility: hidden"><b>y</b><i style="visibility: visible">x</i></span>',
	'<span style="backface-visibility: hidden">x</span>',
])('a name leaves out only what is not visible: %s', inner => {
	expect(getAccname(c(`<button>${inner}</button>`), specs, version)).toBe('x');
});

/**
 * The rows of this table and of the next are those of `accname.spec.ts` of `@markuplint/ml-core`, whose resolver has to agree.
 *
 * @see https://w3c.github.io/accname/#computation-steps — step 2A
 */
test.each([
	// SVG: `display` and `visibility` are presentation attributes, whose value is that of the CSS property
	['<button>x<svg><g display="none"><text>y</text></g></svg></button>', 'button', 'x'],
	['<button>x<svg display=" NONE "><text>y</text></svg></button>', 'button', 'x'],
	['<button>x<svg><g display="none"><foreignObject><p>y</p></foreignObject></g></svg></button>', 'button', 'x'],
	['<button>x<svg><text visibility="hidden">y</text></svg></button>', 'button', 'x'],
	['<button>x<svg><text visibility="collapse">y</text></svg></button>', 'button', 'x'],
	['<button><svg><g visibility="hidden"><text visibility="visible">x</text></g></svg></button>', 'button', 'x'],
	// `!important` makes the value of the attribute invalid, and a `style` wins over the attribute
	['<button><svg><text display="none !important">x</text></svg></button>', 'button', 'x'],
	['<button><svg><text display="none" style="display:inline">x</text></svg></button>', 'button', 'x'],
	['<button><svg><text visibility="hidden" style="visibility:visible">x</text></svg></button>', 'button', 'x'],
	// Only elements of SVG have them
	['<button><b display="none">x</b></button>', 'button', 'x'],
	['<button><b visibility="hidden">x</b></button>', 'button', 'x'],
	// What SVG never renders
	['<button>x<svg><defs><style>.y{}</style><text>y</text></defs></svg></button>', 'button', 'x'],
	['<button>x<svg><style>.y{}</style><symbol><text>y</text></symbol></svg></button>', 'button', 'x'],
	['<button>x<svg><metadata>y</metadata><clipPath><text>y</text></clipPath></svg></button>', 'button', 'x'],
	['<button><ruby>x<rp>(</rp><rt></rt><rp>)</rp></ruby></button>', 'button', 'x'],
	['<button>x<noembed>y</noembed><noframes>y</noframes></button>', 'button', 'x'],
	['<button>x<script>y</script></button>', 'button', 'x'],
	['<button>x<style>y</style></button>', 'button', 'x'],
	['<button><ruby>x<rp style="display:inline">(</rp></ruby></button>', 'button', 'x ('],
	...['linearGradient', 'marker', 'mask', 'pattern', 'radialGradient', 'script', 'filter'].map(name => [
		`<button>x<svg><${name} id="a"><title>y</title></${name}></svg></button>`,
		'button',
		'x',
	]),
	// What a `use` renders is text of the element that it is in
	['<button><svg><symbol id="s"><title>x</title></symbol><use href="#s"/></svg></button>', 'button', 'x'],
	['<button><svg><defs><text id="s">x</text></defs></svg><svg><use xlink:href="#s"/></svg></button>', 'button', 'x'],
	['<button>x<svg><symbol id="s"><title>y</title></symbol><use href="#t"/></svg></button>', 'button', 'x'],
	['<button>x<svg><g visibility="hidden"><text visibility="inherit">y</text></g></svg></button>', 'button', 'x'],
	['<button>x<svg><g visibility="hidden"><text visibility="foo">y</text></g></svg></button>', 'button', 'x'],
	['<button>x<b style="visibility:hidden;visibility:foo">y</b></button>', 'button', 'x'],
	['<button><b style="display:inline;display:none !foo">x</b></button>', 'button', 'x'],
	['<button><b hidden="until-found" style="content-visibility:visible">x</b></button>', 'button', 'x'],
	['<button><b hidden style="display:var(--a)">x</b></button>', 'button', 'x'],
	// The declaration that wins is read
	['<button>x<b style="visibility:collapse">y</b></button>', 'button', 'x'],
	['<button>x<b style="display:none !important;display:inline">y</b></button>', 'button', 'x'],
	['<button><b style="display:none;display:inline">x</b></button>', 'button', 'x'],
	// What is rolled back to the style of the user agent
	['<button>x<b hidden style="display:revert">y</b></button>', 'button', 'x'],
	['<button>x<b hidden style="display:revert-layer">y</b></button>', 'button', 'x'],
	['<button>x<b style="visibility:hidden"><i style="visibility:revert">y</i></b></button>', 'button', 'x'],
	['<button><b style="/* a; */ display : block; --a: display:none">x</b></button>', 'button', 'x'],
	['<button><b hidden style="display:inline">x</b></button>', 'button', 'x'],
	['<button>x<b hidden="until-found">y</b></button>', 'button', 'x'],
])('what CSS and SVG do not render is no part of a name: %s', (html, selector, expected) => {
	expect(getAccname(c(`<main>${html}</main>`).querySelector(selector)!, specs, version)).toBe(expected);
});

describe.each([
	['with the styles of the environment', globalThis.getComputedStyle],
	['without them', null],
])('%s', (_, getComputedStyle) => {
	test.each([
		// dialog
		['<button>x<dialog>y</dialog></button>', 'button', 'x'],
		['<button><dialog open>x</dialog></button>', 'button', 'x'],
		['<button><dialog style="display:block">x</dialog></button>', 'button', 'x'],
		// The element that is named is shown when it has a name, and so is what it is in
		['<div><dialog aria-label="x">y</dialog></div>', 'dialog', 'x'],
		['<div><dialog><button>x</button></dialog></div>', 'button', 'x'],
		['<div><label><dialog>x <input></dialog></label></div>', 'input', 'x'],
		// What refers to it from outside reads all of it, as it reads any hidden element
		['<div><button aria-labelledby="d"></button><dialog id="d">x<b hidden>y</b></dialog></div>', 'button', 'x y'],
		['<div><dialog id="d">x<b hidden>y</b><button aria-labelledby="d"></button></dialog></div>', 'button', 'x'],
		// popover
		['<button>x<b popover>y</b></button>', 'button', 'x'],
		['<button>x<b popover="manual">y</b></button>', 'button', 'x'],
		['<button><dialog popover open>x</dialog></button>', 'button', 'x'],
		['<button><b popover style="display:block">x</b></button>', 'button', 'x'],
		['<button><svg><text popover>x</text></svg></button>', 'button', 'x'],
		['<div><div popover><button>x</button></div></div>', 'button', 'x'],
		// details: what is in it but its summary
		['<button><details><summary>x</summary><p>y</p>y</details></button>', 'button', 'x'],
		['<button><details><summary>x</summary><p style="display:block">y</p></details></button>', 'button', 'x'],
		['<button><details open><summary>x</summary><p>z</p></details></button>', 'button', 'x z'],
		['<button>x<details>y</details></button>', 'button', 'x'],
		[
			'<div><button aria-labelledby="d"></button><details id="d"><summary>x</summary>y</details></div>',
			'button',
			'x',
		],
		[
			'<div><button aria-labelledby="t"></button><details><p id="t">x<b hidden>y</b></p></details></div>',
			'button',
			'x y',
		],
		[
			'<div><button aria-labelledby="d"></button><details id="d" hidden><summary>x</summary>y</details></div>',
			'button',
			'x y',
		],
		// The named element is in the slot that would be closed, and what is beside it is shown with it
		['<div><label><details><summary></summary><b>x</b> <input></details></label></div>', 'input', 'x'],
		[
			'<div><details><summary></summary><label for="q">x<b hidden>y</b></label><input id="q"></details></div>',
			'input',
			'x',
		],
		['<div><details><summary></summary><label>x<input></label></details></div>', 'input', 'x'],
		// Not in the summary, which is shown while the rest is closed
		['<div><label>x<details><summary><input></summary><b>y</b></details></label></div>', 'input', 'x'],
		['<div><label>x<details><summary></summary>y</details><input></label></div>', 'input', 'x'],
	])('what is closed is no part of a name, unless the named element is in it: %s', (html, selector, expected) => {
		const el = c(`<main>${html}</main>`).querySelector(selector)!;
		vi.stubGlobal('getComputedStyle', getComputedStyle);
		try {
			expect(getAccname(el, specs, version).replaceAll(/\s+/g, ' ').trim()).toBe(expected);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

test('a computed visibility of collapse hides', () => {
	const el = c('<button>x<b class="y">y</b></button>');
	vi.stubGlobal('getComputedStyle', (target: Element) => ({
		display: 'inline',
		visibility: target.localName === 'b' ? 'collapse' : 'visible',
	}));
	try {
		expect(getAccname(el, specs, version)).toBe('x');
	} finally {
		vi.unstubAllGlobals();
	}
});

test('a style sheet that hides an element in the details of the named element hides it', () => {
	const el = c(
		'<div><style>.h{display:none}</style><label><details><summary>S</summary><b class="h">y</b><input></details></label></div>',
	).querySelector('input')!;
	expect(getAccname(el, specs, version).trim()).toBe('S');
});

describe('What is not rendered in an element is no text of a name', () => {
	const unrendered = [
		'<video src="a">c</video>',
		'<audio src="a">c</audio>',
		'<iframe src="a">c</iframe>',
		'<meter value="1">c</meter>',
		'<progress value="1">c</progress>',
		'<object data="a">c</object>',
		'<video src="a"><img src="a" alt="c"></video>',
		'<video src="a"><button>c</button></video>',
	];

	test.each(unrendered)('%s', html => {
		expect(getAccname(c(`<button>${html}</button>`), specs, version)).toBe('');
		expect(getAccname(c(`<button>x<span>${html}</span></button>`), specs, version)).toBe('x');
		const label = c(`<div><label for="i">x ${html}</label><input id="i"></div>`);
		expect(getAccname(label.children[1]!, specs, version)).toBe('x');
		const referenced = c(`<div><button aria-labelledby="t"></button><p id="t">${html}</p></div>`);
		expect(getAccname(referenced.children[0]!, specs, version)).toBe('');
	});

	test('nor when a reference is to the element', () => {
		const el = c('<div><button aria-labelledby="t"></button><video id="t" src="a">c</video></div>');
		expect(getAccname(el.children[0]!, specs, version)).toBe('');
	});

	test.each([
		// The element has a name of its own
		['<video src="a" aria-label="l">c</video>', 'l'],
		['<video src="a" title="t">c</video>', 't'],
		['<object data="a" title="t">c</object>', 't'],
		// It stands for the element in the accessibility tree
		['<canvas>c</canvas>', 'c'],
		// Nothing is rendered in its place
		['<object>c</object>', 'c'],
		['<object data="">c</object>', 'c'],
		// Not the element of HTML
		['<svg><video>c</video></svg>', 'c'],
	])('%s has the name "%s"', (html, name) => {
		expect(getAccname(c(`<button>${html}</button>`), specs, version)).toBe(name);
	});
});

describe('an element whose matches() knows :aria()', () => {
	const HAS_NAME = /:aria\(has( no)? name\)/;

	/** Lets the elements evaluate the conditions of the ARIA spec, and tells the names that these read */
	function createElement(html: string) {
		const el = c(html);
		const namesRead: string[] = [];
		for (const target of [el, ...el.querySelectorAll('*')]) {
			const hasName = () =>
				hasNameOrAssumed(target, '1.3', () => {
					namesRead.push(target.localName);
					return getAccname(target, specs, '1.3') !== '';
				});
			const native = target.matches.bind(target);
			Object.assign(target, {
				matches: (selector: string) => {
					const [condition, no] = HAS_NAME.exec(selector) ?? [];
					return condition
						? native(selector.replace(condition, '') || '*') && hasName() === !no
						: native(selector);
				},
			});
		}
		return { el, namesRead };
	}

	test.each([
		['<button><section>a</section></button>', 'a'],
		['<button><img src="a" title="t"></button>', 't'],
		['<button><section title="t"></section></button>', 't'],
	])('%s: the names of what it holds are not read', (html, name) => {
		const { el, namesRead } = createElement(html);
		expect(getAccname(el, specs, '1.3')).toBe(name);
		expect(namesRead).toStrictEqual([]);
	});
});
