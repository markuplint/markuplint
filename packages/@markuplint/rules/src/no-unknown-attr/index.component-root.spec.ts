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

	test('[no-unknown-attr-113] is checked as in an svg', async () => {
		const inSVG = await lint('<svg><g foo="1" fill="red"></g></svg>');
		expect(inSVG.map(([, raw]) => raw)).toStrictEqual(['foo']);
		expect(await lint('<g foo="1" fill="red"></g>')).toStrictEqual(inSVG);
	});

	test('[no-unknown-attr-114] is not checked in an element of HTML', async () => {
		expect(await lint('<div><g foo="1"></g></div>')).toStrictEqual([]);
	});
});
