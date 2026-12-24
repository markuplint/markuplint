import { expect, test } from 'vitest';

import { getSpecName } from './get-spec-name.js';

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';

test.each([
	['a', HTML, 'a'],
	['a', null, 'a'],
	['a', SVG, 'svg:a'],
	['mi', MATHML, 'mml:mi'],
	// The prefix is a part of the name
	['foo:div', HTML, 'foo:div'],
	['html:font', HTML, 'html:font'],
	['foo:rect', SVG, 'svg:foo:rect'],
	['svg:rect', SVG, 'svg:svg:rect'],
	// Not the element of SVG or MathML that the data has under this name
	['svg:rect', HTML, null],
	['svg:rect', null, null],
	['mml:mi', HTML, null],
])('%s in %s is %s', (localName, namespaceURI, expected) => {
	expect(getSpecName(localName, namespaceURI)).toBe(expected);
});
