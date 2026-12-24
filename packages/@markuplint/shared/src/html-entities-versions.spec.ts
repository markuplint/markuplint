import type * as HtmlEntities from 'html-entities';

import { beforeEach, describe, expect, test, vi } from 'vitest';

import { decodeAttrValue, decodeEntities } from './functions.js';

/**
 * The range of the dependency admits versions of `html-entities` that read these references differently, and the lock
 * file holds one of them. So the answers of both are given here: what `decodeEntities` and `decodeAttrValue` make of
 * the references does not depend on the version that a user has.
 */
const REFERENCES = /(&lang;|&rang;|&#x10FFFF;|&#xD800;)/;
const answers = vi.hoisted(() => ({ current: new Map<string, string>() }));

vi.mock('html-entities', async importOriginal => {
	const original = await importOriginal<typeof HtmlEntities>();
	const ofVersion = (reference: string, level: string | undefined) =>
		level === 'html5' ? answers.current.get(reference) : undefined;
	return {
		...original,
		decode: ((text, options) =>
			(text ?? '')
				.split(REFERENCES)
				.map(part => ofVersion(part, options?.level) ?? original.decode(part, options))
				.join('')) as typeof original.decode,
		decodeEntity: ((reference, options) =>
			ofVersion(reference ?? '', options?.level) ??
			original.decodeEntity(reference, options)) as typeof original.decodeEntity,
	};
});

describe.each([
	[
		'HTML 4',
		[
			['&lang;', '\u2329'],
			['&rang;', '\u232A'],
			['&#x10FFFF;', '\uFFFD'],
			['&#xD800;', '\uD800'],
		],
	],
	[
		'HTML',
		[
			['&lang;', '\u27E8'],
			['&rang;', '\u27E9'],
			['&#x10FFFF;', '\u{10FFFF}'],
			['&#xD800;', '\uFFFD'],
		],
	],
] as const)('with a version of `html-entities` that has the characters of %s', (_, ofVersion) => {
	beforeEach(() => {
		answers.current = new Map(ofVersion);
	});

	test('decodeEntities gives those of HTML', () => {
		expect(decodeEntities('&lang;a&rang;')).toBe('\u27E8a\u27E9');
		expect(decodeEntities('&#x10FFFF;')).toBe('\u{10FFFF}');
		expect(decodeEntities('&#xD800;')).toBe('\uFFFD');
	});

	test.each(['html', 'mdx'] as const)('decodeAttrValue gives those of HTML to %s', decoding => {
		expect(decodeAttrValue('&lang;a&rang;', decoding).value).toBe('\u27E8a\u27E9');
		expect(decodeAttrValue('&#x10FFFF;', decoding).value).toBe('\u{10FFFF}');
		expect(decodeAttrValue('&#xD800;', decoding).value).toBe('\uFFFD');
	});

	test('decodeAttrValue gives those of XHTML to JSX', () => {
		expect(decodeAttrValue('&lang;a&rang;', 'jsx').value).toBe('\u2329a\u232A');
		expect(decodeAttrValue('&#x10FFFF;', 'jsx').value).toBe('\u{10FFFF}');
		expect(decodeAttrValue('&#xD800;', 'jsx').value).toBe('\uD800');
	});
});
