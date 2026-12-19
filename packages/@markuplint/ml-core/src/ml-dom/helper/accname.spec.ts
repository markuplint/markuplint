import { parser } from '@markuplint/html-parser';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from '../../index.js';
import { createTestDocument, dummySchemas } from '../../test/index.js';
import { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';

import { getAccname, getAccnameVisits, getHostLanguageLabelSource } from './accname.js';
import { createNode } from './create-node.js';

function c(sourceCode: string) {
	const ast = parser.parse(sourceCode);
	const astNode = ast.nodeList[0]!;
	const ruleset = convertRuleset({});
	const document = new MLDocument(ast, ruleset, dummySchemas(), { ariaVersion: ARIA_RECOMMENDED_VERSION });
	const node = createNode(astNode, document) as MLElement<any, any>;
	if (node.is(node.ELEMENT_NODE)) {
		return node;
	}
	throw new Error();
}

test('Get accessible name', () => {
	expect(getAccname(c('<button>label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<div>text</div>'), '1.2')).toBe('');
	expect(getAccname(c('<div aria-label="label">text</div>'), '1.2')).toBe('label');
	expect(getAccname(c('<span aria-label="label">text</span>'), '1.2')).toBe('label');
	expect(getAccname(c('<img alt="alternative-text" />'), '1.2')).toBe('alternative-text');
	expect(getAccname(c('<img title="title" />'), '1.2')).toBe('title');
	expect(getAccname(c('<div><label for="a">label</label><input id="a" /></div>').childElements[1]!, '1.2')).toBe(
		'label',
	);
});

test('Invisible element', () => {
	expect(getAccname(c('<button>label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<button aria-disabled="true">label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<button aria-hidden="true">label</button>'), '1.2')).toBe('');
	expect(getAccname(c('<button hidden>label</button>'), '1.2')).toBe('');
	expect(getAccname(c('<button style="display: none">label</button>'), '1.2')).toBe('label'); // Do not support the style attribute yet.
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
	expect(getAccname(complex.childElements[0]!, '1.2')).toBe('hello');
	expect(getAccname(complex.childElements[1]!, '1.2')).toBe('');
	expect(getAccname(complex.childElements[2]!, '1.2')).toBe('hello');
});

/**
 * https://www.w3.org/TR/accname-1.2/#ex-2-example-2-h1-files-h1-ul-li-a-id-file_row1-href-files-documentation-pdf-documentation-pdf-a-span-role-button-tabindex-0-id-del_row1-aria-label-delete-aria-labelledby-del_row1-file_row1-span-li-li-a-id-file_row2-href-files-holidayletter-pdf-holidayletter-pdf-a-span-role-button-tabindex-0-id-del_row2-aria-label-delete-aria-labelledby-del_row2-file_row2-span-li-ul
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
	expect(getAccname(spans[0]!, '1.2')).toBe('Delete Documentation.pdf');
	expect(getAccname(spans[1]!, '1.2')).toBe('Delete HolidayLetter.pdf');
});

/**
 * https://www.w3.org/TR/accname-1.2/#ex-3-example-3-div-role-checkbox-aria-checked-false-flash-the-screen-span-role-textbox-aria-multiline-false-5-span-times-div
 */
test('accname-1.2 Example 3', () => {
	const complex = c(
		'<div role="checkbox" aria-checked="false">Flash the screen <span role="textbox" aria-multiline="false"> 5 </span> times</div>',
	);
	expect(getAccname(complex, '1.2')).toBe('Flash the screen 5 times');
});

test('with comment', () => {
	expect(getAccname(c('<button>label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<button>label<!-- comment --></button>'), '1.2')).toBe('label');
});

test.each([
	['<img src="s.svg" alt="Save" role="none">', ''],
	['<button><img src="s.svg" alt="Save" role="none">Click</button>', 'Click'],
	['<button><svg role="presentation"><title>Save</title></svg>Click</button>', 'Click'],
	// The same markup without the role
	['<button><img src="s.svg" alt="Save">Click</button>', 'Save Click'],
	['<button><svg><title>Save</title></svg>Click</button>', 'Save Click'],
])('the name of %s, where a presentational role drops a host language label', (html, name) => {
	expect(getAccname(c(html), '1.2')).toBe(name);
});

test.each([
	['<img src="s.svg" alt="Save" role="none">', 'alt'],
	['<svg role="none"><title>Save</title></svg>', 'svg-title'],
	['<img src="s.svg" alt="">', null],
	['<fieldset title="t"></fieldset>', null],
	['<install role="none"></install>', 'default'],
	['<install>Get</install>', 'default'],
])('the host language label source of %s', (html, source) => {
	expect(getHostLanguageLabelSource(c(html), '1.2')).toBe(source);
});

test('the name that the user agent gives install stays under a presentational role, which a focusable element ignores', () => {
	expect(getAccname(c('<install role="none">Get</install>'), '1.2')).toBe('Install');
});

test('SVG title and desc are not content', () => {
	expect(getAccname(c('<button><svg><desc>A floppy disk</desc></svg>Save</button>'), '1.2')).toBe('Save');
});

function visited(el: MLElement<any, any>, asReferenced = false) {
	return [...getAccnameVisits(el, '1.2', asReferenced)].map(([target, visits]) => [
		target.localName,
		visits.map(v => [v.hidden, v.embeddedControl, v.inLabelledbyTraversal]),
	]);
}

test('the elements the computation of a name reaches', () => {
	expect(
		visited(c('<button><span aria-hidden="true"><b>x</b></span><i aria-label="y"><u>z</u></i></button>')),
	).toStrictEqual([
		['button', [[false, false, false]]],
		['span', [[true, false, false]]],
		['i', [[false, false, false]]],
	]);
});

test('the computation of a name not from content reaches only the element', () => {
	expect(visited(c('<div role="img"><span>x</span></div>'))).toStrictEqual([['div', [[false, false, false]]]]);
});

test('the computation as a referenced node reaches the content', () => {
	expect(visited(c('<div role="img"><span>x</span></div>'), true)).toStrictEqual([
		['div', [[false, false, true]]],
		['span', [[false, false, true]]],
	]);
});

test('an embedded control is reached as one', () => {
	expect(
		visited(c('<div role="checkbox">a <input type="text" value="v"> <input type="text" aria-hidden="true"></div>')),
	).toStrictEqual([
		['div', [[false, false, false]]],
		['input', [[false, true, false]]],
		['input', [[true, true, false]]],
	]);
});

test('MLElement memoizes the visits and the host language label source', () => {
	const button = c('<button><svg role="none"><title>Save</title></svg>Click</button>');
	// Compared by identity: the maps hold MLElements, which the matchers cannot compare
	const visits = button.getAccessibleNameVisits('1.2');
	expect([
		visits === button.getAccessibleNameVisits('1.2'),
		visits === button.getAccessibleNameVisits('1.2', true),
	]).toStrictEqual([true, false]);
	const svg = button.childElements[0]!;
	expect(svg.getHostLanguageLabelSource('1.2')).toBe('svg-title');
	expect(svg.getHostLanguageLabelSource('1.2')).toBe(svg.getHostLanguageLabelSource('1.2'));
});

/** The accessible name of the first `div` of the markup. */
function nameOf(code: string) {
	const doc = createTestDocument(code);
	const el = doc.querySelector('div');
	if (!el) {
		throw new Error('The host is missing');
	}
	return el.getAccessibleName(ARIA_RECOMMENDED_VERSION).trim();
}

/**
 * A slot renders the nodes assigned to it, or its own children when none is.
 *
 * > Otherwise, if the current node is a slot with assigned nodes, set the rendered child nodes to be the assigned nodes of the current node.
 *
 * @see https://w3c.github.io/accname/#comp_name_from_content
 */
test('the name of a shadow host is the nodes assigned to its slot', () => {
	expect(nameOf('<div role="button"><template shadowrootmode="open"><slot></slot></template>Save</div>')).toBe(
		'Save',
	);
});

test('a slot that has no assigned node renders its own children', () => {
	expect(nameOf('<div role="button"><template shadowrootmode="open"><slot>Fallback</slot></template></div>')).toBe(
		'Fallback',
	);
});

test('a slot does not render the fallback children when a node is assigned', () => {
	expect(
		nameOf('<div role="button"><template shadowrootmode="open"><slot>Fallback</slot></template>Save</div>'),
	).toBe('Save');
});

test('a named slot renders the nodes that name it and the others are not rendered', () => {
	expect(
		nameOf(
			'<div role="button"><template shadowrootmode="open"><slot name="a"></slot></template><span slot="a">A</span><span>B</span></div>',
		),
	).toBe('A');
});

test('a light child that no slot takes is not rendered', () => {
	expect(
		nameOf('<div role="button"><template shadowrootmode="open"><slot name="a"></slot></template>Save</div>'),
	).toBe('');
});

test('a slot whose assignment is not known renders its own children', () => {
	expect(
		nameOf(
			'<div role="button"><template shadowrootmode="open" shadowrootslotassignment="manual"><slot></slot></template>Save</div>',
		),
	).toBe('');
});

test('a hidden node that a slot takes is not the name, as a hidden child is not', () => {
	expect(
		nameOf(
			'<div role="button"><template shadowrootmode="open"><slot></slot></template><span hidden>X</span>Save</div>',
		),
	).toBe('Save');
});

test('a template that a slot takes contributes nothing to the name', () => {
	expect(
		nameOf(
			'<div role="button"><template shadowrootmode="open"><slot></slot></template><template>X</template>Save</div>',
		),
	).toBe('Save');
});

test('Host language label of an element exposed as presentational', () => {
	expect(getAccname(c('<img src="s.svg" alt="Save" role="none">'), '1.2')).toBe('');
	expect(getAccname(c('<button><img src="s.svg" alt="Save" role="none">Click</button>'), '1.2')).toBe('Click');
	expect(getAccname(c('<button><svg role="presentation"><title>Save</title></svg>Click</button>'), '1.2')).toBe(
		'Click',
	);
	// Control: the same markup without the role
	expect(getAccname(c('<button><img src="s.svg" alt="Save">Click</button>'), '1.2')).toBe('Save Click');
	expect(getAccname(c('<button><svg><title>Save</title></svg>Click</button>'), '1.2')).toBe('Save Click');
});

/**
 * @see https://w3c.github.io/accname/#comp_hidden_not_referenced
 */
test('Hidden descendants of a node referenced by aria-labelledby', () => {
	// Example 1: the referenced node is hidden, so its hidden descendant is included
	const hiddenRoot = c(
		'<div><div id="el1" role="button" aria-labelledby="el2"></div><div id="el2" hidden><span id="el3" hidden>hello</span></div></div>',
	);
	expect(getAccname(hiddenRoot.childElements[0]!, '1.2')).toBe('hello');
	// Example 2: the referenced node is not hidden, so its hidden descendant is not
	const visibleRoot = c(
		'<div><div id="el1" role="button" aria-labelledby="el2"></div><div id="el2"><span id="el3" hidden>hello</span></div></div>',
	);
	expect(getAccname(visibleRoot.childElements[0]!, '1.2')).toBe('');
	const mixed = c(
		'<div><button aria-labelledby="l"></button><div id="l">Save<span aria-hidden="true">x</span></div></div>',
	);
	expect(getAccname(mixed.childElements[0]!, '1.2')).toBe('Save');
});

test('A hidden embedded control contributes nothing', () => {
	expect(
		getAccname(
			c('<label for="c"><input id="c" type="checkbox">Flash <input type="text" value="5" hidden> times</label>')
				.childElements[0]!,
			'1.2',
		),
	).toBe('Flash times');
});

test('aria-labelledby of an embedded control comes before its value, and aria-label does not', () => {
	const doc = c(
		'<div><div role="checkbox" aria-checked="false">Flash <input type="text" value="5" aria-labelledby="n"> times <input type="text" value="9" aria-label="nine"></div><span id="n">five</span></div>',
	);
	expect(getAccname(doc.childElements[0]!, '1.2')).toBe('Flash five times 9');
});

test.each([
	['<label for="i"><svg><desc>A floppy disk</desc></svg>Save</label>', 'Save'],
	['<label for="i"><svg role="none"><title>T</title></svg>Save</label>', 'Save'],
	['<label for="i"><span aria-hidden="true">x</span>Save</label>', 'Save'],
	['<label for="i">Flash <input type="text" value="5"> times</label>', 'Flash 5 times'],
])('Label text of %s', (label, name) => {
	const doc = c(`<div><input id="i" type="checkbox">${label}</div>`);
	expect(getAccname(doc.childElements[0]!, '1.2')).toBe(name);
});

describe('Issues', () => {
	test('#1478', () => {
		expect(getAccname(c('<input placeholder=" placeholder text " />'), '1.2')).toBe('placeholder text');
	});
});
