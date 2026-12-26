import { parser as astroParser } from '@markuplint/astro-parser';
import { parser as ejsParser } from '@markuplint/ejs-parser';
import { parser } from '@markuplint/html-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { ARIA_RECOMMENDED_VERSION, getComputedRole } from '@markuplint/ml-spec';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { parser as vueParser } from '@markuplint/vue-parser';
import { test, expect } from 'vitest';

import { convertRuleset } from '../../index.js';
import { createTestDocument, dummySchemas } from '../../test/index.js';
import { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';

import { getAccname, getAccnameOfEveryBranch, getAccnameVisits, getHostLanguageLabelSource } from './accname.js';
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
	expect(getAccname(c('<div><label for="a">label</label><input id="a" /></div>').children[1]!, '1.2')).toBe('label');
});

// The role of these elements depends on their names (`:aria(has name)` of the spec), and the name on the role
test.each([
	['<img src="a" alt="b">', 'b'],
	['<img src="a" alt="">', ''],
	['<img src="a">', ''],
	['<section aria-label="a"></section>', 'a'],
	['<section>a</section>', ''],
	['<form aria-label="a"></form>', 'a'],
])('the computation of %s ends', (code, name) => {
	const doc = createTestDocument(code);
	const el = doc.nodeList[0] as MLElement<any, any>;
	// The name first, and the role first
	expect(el.getAccessibleName('1.2')).toBe(name);
	expect(el.matches(':aria(has name)')).toBe(name !== '');
	const other = createTestDocument(code).nodeList[0] as MLElement<any, any>;
	const role = getComputedRole(doc.specs, other, '1.2').role?.name;
	expect(getComputedRole(doc.specs, el, '1.2').role?.name).toBe(role);
	expect(other.getAccessibleName('1.2')).toBe(name);
});

test('Invisible element', () => {
	expect(getAccname(c('<button>label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<button aria-disabled="true">label</button>'), '1.2')).toBe('label');
	expect(getAccname(c('<button aria-hidden="true">label</button>'), '1.2')).toBe('');
	expect(getAccname(c('<button hidden>label</button>'), '1.2')).toBe('');
	expect(getAccname(c('<button style="display: none">label</button>'), '1.2')).toBe(''); // The style attribute hides it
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
	expect(getAccname(complex.children[0]!, '1.2')).toBe('hello');
	expect(getAccname(complex.children[1]!, '1.2')).toBe('');
	expect(getAccname(complex.children[2]!, '1.2')).toBe('hello');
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

test('the host language label source in the branches of a condition is read when it is asked for', async () => {
	const doc = createTestDocument('<label for="x">{#if a}Name{/if}</label><input id="x">', {
		parser: await import('@markuplint/svelte-parser'),
	});
	const input = doc.querySelector('input')!;
	expect(input.getHostLanguageLabelSource('1.2')).toBe(null);
	expect(input.getHostLanguageLabelSource('1.2', true)).toBe('label');
	expect(input.getHostLanguageLabelSource('1.2')).toBe(null);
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
	const svg = button.children[0]!;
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

test('an id in a shadow tree is resolved there, also for the name of the host', () => {
	const inner = '<b id="n">Inner</b><button aria-labelledby="n"></button>';
	expect(
		nameOf(`<i id="n">Outer</i><div role="button"><template shadowrootmode="open">${inner}</template></div>`),
	).toBe('Inner Inner');
	const outer = '<button aria-labelledby="n"></button>';
	expect(
		nameOf(`<i id="n">Outer</i><div role="button"><template shadowrootmode="open">${outer}</template></div>`),
	).toBe('');
});

test('a template that a slot takes contributes nothing to the name', () => {
	expect(
		nameOf(
			'<div role="button"><template shadowrootmode="open"><slot></slot></template><template>X</template>Save</div>',
		),
	).toBe('Save');
});

test.each([
	['<a href="#">c</a>', 'content'],
	['<a href="#" aria-label="l">c</a>', 'aria-label'],
	['<img alt="a">', 'alt'],
	['<div>t</div>', null],
])('The source of the accessible name: %s', (source, nameSource) => {
	expect(c(source).getAccessibleNameSource(ARIA_RECOMMENDED_VERSION)).toBe(nameSource);
});

test('The `figcaption` that names an image', () => {
	const document = createTestDocument('<figure><img src="a"><figcaption>cap</figcaption></figure>');
	const img = document.querySelector('img')!;
	expect(img.getNamingFigcaption()?.raw).toBe('<figcaption>');
	expect(img.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe('cap');
	expect(img.getAccessibleNameSource(ARIA_RECOMMENDED_VERSION)).toBe('figcaption');
});

test('A `figcaption` that is in a branch of a condition may name an image', () => {
	const document = createTestDocument('<figure><img src="a" />{ok && <figcaption>cap</figcaption>}</figure>', {
		parser: jsxParser,
	});
	const img = document.querySelector('img')!;
	expect(img.getNamingFigcaption()?.raw).toBe('<figcaption>');
});

test('An image that has `alt` is not named by a `figcaption`', () => {
	const document = createTestDocument('<figure><img src="a" alt=""><figcaption>cap</figcaption></figure>');
	expect(document.querySelector('img')!.getNamingFigcaption()).toBeNull();
});

test.each([
	['<button>x<datalist><option>y</option></datalist></button>', 'button', 'x'],
	['<div><label>x<input list="d"><datalist id="d"><option>y</option></datalist></label></div>', 'input', 'x'],
	// What refers to it reads it, as it reads any hidden element
	['<div><button aria-labelledby="d"></button><datalist id="d"><option>y</option></datalist></div>', 'button', 'y'],
	// An option of a datalist is a suggestion that the browser shows, and it has its name when it is asked for itself
	['<datalist><option>y</option></datalist>', 'option', 'y'],
])('a datalist is no part of the content of a name: %s', (html, selector, expected) => {
	const el = createTestDocument(html).querySelector(selector)!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe(expected);
});

/**
 * @see https://w3c.github.io/accname/#computation-steps — step 2A
 */
test.each([
	['<button>x<span style="display:none">y</span></button>', 'button', 'x'],
	['<button>x<span style="visibility: hidden">y</span></button>', 'button', 'x'],
	['<button>x<noscript>y</noscript></button>', 'button', 'x'],
	['<button style="display:none">x</button>', 'button', ''],
	// What names an element by a reference, or natively, is read though it is hidden
	['<div><button aria-labelledby="t"></button><p id="t" style="display:none">y</p></div>', 'button', 'y'],
	[
		'<div><button aria-labelledby="t"></button><p id="t">x<span style="display:none">y</span></p></div>',
		'button',
		'x',
	],
	['<div><label for="a" style="display:none">y</label><input id="a"></div>', 'input', 'y'],
])('what is not shown is no part of the content of a name: %s', (html, selector, expected) => {
	const el = createTestDocument(html).querySelector(selector)!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe(expected);
});

// `visibility` is inherited, and a descendant can set it back
test.each([
	[
		'<button><span style="visibility:hidden"><span style="visibility:visible">x</span></span></button>',
		'button',
		'x',
	],
	[
		'<button><span style="visibility:hidden"><b>a</b><i style="visibility:visible">x</i></span></button>',
		'button',
		'x',
	],
	[
		'<button><span style="visibility:hidden"><img alt="a"><i style="visibility:visible">x</i></span></button>',
		'button',
		'x',
	],
	['<button><span style="backface-visibility:hidden">x</span></button>', 'button', 'x'],
	['<div><label for="a" style="visibility:hidden"><span>y</span></label><input id="a"></div>', 'input', 'y'],
	['<fieldset><legend style="visibility:hidden"><span>y</span></legend></fieldset>', 'fieldset', 'y'],
	['<div><button aria-labelledby="a"></button><p id="a" style="visibility:hidden"><b>y</b></p></div>', 'button', 'y'],
])('a name leaves out only what is not visible: %s', (html, selector, expected) => {
	const el = createTestDocument(html).querySelector(selector)!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe(expected);
});

// What the code in braces writes is text of the page, which a browser puts together with the text beside it
test.each([
	['<button>{"a"}</button>', 'button', 'a'],
	['<button>b{"a"}</button>', 'button', 'ba'],
	['<button>{"a"}{"b"}c</button>', 'button', 'abc'],
	['<button>a{/* c */}b</button>', 'button', 'ab'],
	['<button>a{" "}b</button>', 'button', 'a b'],
	['<button>{null}</button>', 'button', ''],
	['<a href="/"><b>{"a"}</b></a>', 'a', 'a'],
	['<svg><title>{"a"}</title></svg>', 'svg', 'a'],
	['<p><button aria-labelledby="t"></button><span id="t">b{"a"}</span></p>', 'button', 'ba'],
	['<div><label for="i">{"a"}</label><input id="i"/></div>', 'input', 'a'],
	// What the code does not tell is no part of the name
	['<button>{x}</button>', 'button', ''],
	['<button>b{ok && "a"}</button>', 'button', 'b'],
])('a name has the strings of the code in braces: %s', (code, selector, expected) => {
	const el = createTestDocument(`const x = ${code};`, { parser: jsxParser }).querySelector(selector)!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe(expected);
});

test('a name has the strings of the code in braces of a component that a pretender tells', () => {
	const document = createTestDocument('const x = <Button>O{"K"}</Button>;', {
		parser: jsxParser,
		pretenders: [{ selector: 'Button', as: 'button' }],
	});
	expect(document.querySelector('button')!.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe('OK');
});

test.each([
	['svelte', svelteParser, '<button>b{"a"}</button>'],
	['astro', astroParser, '<button>b{"a"}</button>'],
	['vue', vueParser, '<template><button>b{{ "a" }}</button></template>'],
])('a name has the strings of the expressions of %s', (_, componentParser, code) => {
	const el = createTestDocument(code, { parser: componentParser }).querySelector('button')!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe('ba');
});

// The tags of a statement of a template language are where its branches end, so what is on both sides is not one text
test.each([
	['<button><% if (a) { %>Yes<% } else { %>No<% } %></button>', 'Yes No'],
	['<button>a<% if (x) { %>b<% } %>c</button>', 'a b c'],
	['<button>O<%# c %>K</button>', 'OK'],
])('a name of a template language does not join the text of different branches: %s', (code, expected) => {
	const el = createTestDocument(code, { parser: ejsParser }).querySelector('button')!;
	expect(el.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe(expected);
});

test.each(['O{"K"}', '{"OK"}'])('a component that renders what it is given is named by the strings: %s', inner => {
	const document = createTestDocument(`const x = <Button>${inner}</Button>;`, {
		parser: jsxParser,
		pretenders: [{ selector: 'Button', as: { element: 'button', slots: true, contents: [{ slot: true }] } }],
	});
	expect(document.querySelector('button')!.getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe('OK');
});

test('the name that every branch gives has the strings of the expressions', () => {
	const document = createTestDocument('<button>{list.filter(x => <>{"a"}</>)}</button>', { parser: astroParser });
	expect(getAccnameOfEveryBranch(document.querySelector('button')!, ARIA_RECOMMENDED_VERSION)).toBe('a');
});

test('an element of SVG with a title of a string in braces is one that is named', () => {
	const document = createTestDocument('const x = <svg><g><title>{"a"}</title></g></svg>;', { parser: jsxParser });
	const g = document.querySelector('g')!;
	expect(getComputedRole(document.specs, g, ARIA_RECOMMENDED_VERSION).role?.name).toBe('group');
});

test.each(['OK', 'O{"K"}', '{"OK"}'])('a button with a slot is named by the text given to it: %s', inner => {
	const code = `const x = <div><template shadowrootmode="open"><button><slot>x</slot></button></template>${inner}</div>;`;
	const document = createTestDocument(code, { parser: jsxParser });
	const button = document.querySelector('div')!.declarativeShadowRoot!.querySelector('button')!;
	expect((button as MLElement<any, any>).getAccessibleName(ARIA_RECOMMENDED_VERSION)).toBe('OK');
});
