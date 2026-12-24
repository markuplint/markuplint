import { expect, test } from 'vitest';

import { hasNoCharacterReference } from './has-no-character-reference.js';

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';

test.each(['script', 'style', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext'])(
	'the content of `%s` has no character reference',
	localName => {
		expect(hasNoCharacterReference({ localName, namespaceURI: HTML })).toBe(true);
	},
);

test.each([
	['title', HTML],
	['textarea', HTML],
	['noscript', HTML],
	['p', HTML],
	['style', SVG],
	['script', SVG],
	['style', null],
])('the content of `%s` in %s has them', (localName, namespaceURI) => {
	expect(hasNoCharacterReference({ localName, namespaceURI })).toBe(false);
});
