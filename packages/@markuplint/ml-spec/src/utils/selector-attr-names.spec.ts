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
	['div', []],
])('the attributes that %s reads', (selector, expected) => {
	expect(selectorAttrNames(selector)).toStrictEqual(expected);
});
