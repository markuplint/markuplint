import { expect, test } from 'vitest';

import { selectorAttrNames } from './selector-attr-names.js';

test.each([
	["input[type='checkbox' i]", ['type']],
	['a:not([href])', ['href']],
	['[ type ]', ['type']],
	['[xlink|href]', ['href']],
	['[*|href]', ['href']],
	['[|foo]', ['foo']],
	['[lang|=en]', ['lang']],
	['meta[name="viewport"]', ['name']],
	['img[alt][src]', ['alt', 'src']],
	['img:ml-blank-attr(alt):not([title])', ['alt', 'title']],
	[':ML-BLANK-ATTR( alt )', ['alt']],
	[':ml-blank-attr(xlink|href)', ['href']],
	[':ml-blank-attr(*|href)', ['href']],
	[':ml-blank-attr(|alt)', ['alt']],
	[':ml-blank-attr(/**/alt)', ['alt']],
	['div', []],
])('the attributes that %s reads', (selector, expected) => {
	expect(selectorAttrNames(selector)).toStrictEqual(expected);
});
