import htmlSpecs, { specs } from '@markuplint/html-spec';
import { createTestElement } from '@markuplint/ml-core';
import { getContentModel } from '@markuplint/ml-spec';
import { expect, test } from 'vitest';

import { fits } from './fits.js';

function childrenFit(html: string) {
	const el = createTestElement(html, { specs: htmlSpecs });
	const contents = getContentModel(el, specs);
	if (!Array.isArray(contents)) {
		throw new TypeError(`${html} has no patterns`);
	}
	return fits(contents, [...el.childNodes], htmlSpecs, 'pretended');
}

test.each([
	['<figure></figure>'],
	['<figure><figcaption></figcaption></figure>'],
	['<figure><p></p><figcaption></figcaption></figure>'],
	['<figure><figcaption></figcaption><p></p>a<p></p></figure>'],
	['<details>a</details>'],
	['<details><summary></summary>a<p></p></details>'],
	['<dl><dd></dd></dl>'],
	['<dl><dt></dt><dt></dt><dd></dd><dt></dt></dl>'],
	['<dl><dd></dd><dt></dt></dl>'],
	['<dl><div></div><template></template><div></div></dl>'],
	['<table><tbody></tbody><tfoot></tfoot></table>'],
])('something that is not told may complete the content: %s', html => {
	expect(childrenFit(html)).toBe(true);
});

test.each([
	['<figure><figcaption></figcaption><figcaption></figcaption></figure>'],
	['<figure><p></p><figcaption></figcaption><p></p></figure>'],
	['<figure><li></li></figure>'],
	['<details>a<summary></summary></details>'],
	['<dl><dt></dt><div></div></dl>'],
	['<dl><dt></dt><p></p></dl>'],
	['<table><tbody></tbody><thead></thead></table>'],
	['<ul>a</ul>'],
])('nothing makes the content one that the model takes: %s', html => {
	expect(childrenFit(html)).toBe(false);
});
