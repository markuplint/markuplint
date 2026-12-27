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

test('a text that is not told does for an entry that takes a text alone', () => {
	const nodesFit = (contents: Parameters<typeof fits>[0], unknown: Parameters<typeof fits>[5]) => {
		const el = createTestElement('<p><i></i></p>', { specs: htmlSpecs });
		return fits(contents, [...el.childNodes], htmlSpecs, 'pretended', false, unknown);
	};
	expect(nodesFit([{ require: 'i' }, { require: 'u' }], 'any')).toBe(true);
	expect(nodesFit([{ require: 'i' }, { require: 'u' }], 'text')).toBe(false);
	expect(nodesFit([{ require: 'i' }, { require: 'u' }], 'none')).toBe(false);
	expect(nodesFit([{ require: 'i' }, { require: '#text' }], 'text')).toBe(true);
	expect(nodesFit([{ require: 'i' }, { require: '#text' }], 'none')).toBe(false);
	expect(nodesFit([{ require: 'i' }, { require: [{ require: 'u' }] }], 'text')).toBe(false);
	expect(nodesFit([{ oneOrMore: 'i' }, { optional: 'u' }], 'none')).toBe(true);
	expect(nodesFit([{ require: 'i', min: 2 }], 'text')).toBe(false);
	expect(nodesFit([{ require: 'i', min: 2 }], 'any')).toBe(true);
});

test('a transparent entry takes any number of the nodes, but not for an entry before it that takes none', () => {
	const nodesFit = (contents: Parameters<typeof fits>[0], html: string) => {
		const el = createTestElement(`<p>${html}</p>`, { specs: htmlSpecs });
		return fits(contents, [...el.childNodes], htmlSpecs, 'pretended', false, 'none');
	};
	const transparent = { transparent: '*' };
	expect(nodesFit([transparent, { require: 'i' }], '<u></u><b></b><i></i>')).toBe(true);
	expect(nodesFit([transparent, { require: 'i' }], '<i></i>')).toBe(true);
	expect(nodesFit([transparent, { require: 'i' }], '<u></u>')).toBe(false);
	expect(nodesFit([{ require: 'i' }, transparent], '<i></i><u></u>')).toBe(true);
	expect(nodesFit([{ require: 'i' }, transparent], '<u></u>')).toBe(false);
});

// Reading each node again for each repetition of an entry took the square of their number
test('the number of reads grows as the number of nodes does', () => {
	const countReads = (length: number) => {
		const el = createTestElement(`<ul>${'<li></li>'.repeat(length)}</ul>`, { specs: htmlSpecs });
		const contents = getContentModel(el, specs);
		if (!Array.isArray(contents)) {
			throw new TypeError('ul has no patterns');
		}
		let reads = 0;
		const nodes = new Proxy([...el.childNodes], {
			get(target, key, receiver) {
				reads += typeof key === 'string' && /^\d+$/.test(key) ? 1 : 0;
				return Reflect.get(target, key, receiver);
			},
		});
		expect(fits(contents, nodes, htmlSpecs, 'pretended')).toBe(true);
		return reads;
	};
	expect(countReads(200)).toBeLessThan(countReads(100) * 2.5);
});
