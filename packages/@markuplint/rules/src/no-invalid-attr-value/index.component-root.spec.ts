import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

const LANGUAGES = [
	['svelte', (code: string) => code],
	['vue', (code: string) => `<template>${code}</template>`],
	['astro', (code: string) => code],
	['jsx', (code: string) => `export const A = () => ${code};`],
] as const;

describe.each(LANGUAGES)('an element of SVG at the root of a component of %s', (language, write) => {
	async function lint(code: string) {
		const { violations } = await mlRuleTest(rule, write(code), {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		return violations.map(({ message, raw }) => [message, raw]);
	}

	test('[no-invalid-attr-value-402] is checked as in an svg', async () => {
		const inSVG = await lint('<svg><g fill="nope"></g></svg>');
		expect(inSVG).toHaveLength(1);
		expect(await lint('<g fill="nope"></g>')).toStrictEqual(inSVG);
		expect(await lint('<g fill="red"></g>')).toStrictEqual([]);
	});

	test('[no-invalid-attr-value-403] is checked for a component that a pretender makes one', async () => {
		const as = (fill: string) => ({ element: 'path', attrs: [{ name: 'fill', value: fill }] });
		const count = async (fill: string) => {
			const { violations } = await mlRuleTest(rule, write('<Foo />'), {
				parser: { '.*': `@markuplint/${language}-parser` },
				pretenders: [{ selector: 'Foo', as: as(fill) }],
			});
			return violations.length;
		};
		expect(await count('nope')).toBe(1);
		expect(await count('red')).toBe(0);
	});
});
