import specs from '@markuplint/html-spec';
import { createJSDOMElement as c } from '@markuplint/test-tools';
import { test, expect, describe, vi } from 'vitest';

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
	['<a href="#"><object title="t">c</object></a>', 't'],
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
