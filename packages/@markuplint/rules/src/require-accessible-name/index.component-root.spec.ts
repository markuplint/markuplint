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

	test('[require-accessible-name-195] an a that has only a path is one of SVG, as in an svg', async () => {
		const code = '<a href="/"><path d="M0 0" /></a>';
		expect(await lint(code)).toStrictEqual([]);
		expect(await lint(`<svg>${code}</svg>`)).toStrictEqual([]);
	});

	test('[require-accessible-name-196] an a of HTML is reported', async () => {
		expect(await lint('<a href="/"></a>')).toHaveLength(1);
	});
});

test.each([
	[
		'svelte',
		'<svelte:element this="a" xmlns="http://www.w3.org/2000/svg" href="/"><path d="M0 0" /></svelte:element>',
	],
	['vue', '<template><component is="a" href="/"><path d="M0 0" /></component></template>'],
])('[require-accessible-name-197] %s: an a of SVG that has its name from a string', async (language, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
	expect(violations).toStrictEqual([]);
});
