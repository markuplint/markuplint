import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

const LANGUAGES = [
	['svelte', (code: string) => code],
	['vue', (code: string) => `<template>${code}</template>`],
	['astro', (code: string) => code],
] as const;

describe.each(LANGUAGES)('an element of SVG at the root of a component of %s', (language, write) => {
	async function lint(code: string) {
		const { violations } = await mlRuleTest(rule, write(code), {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		return violations.map(({ message, raw }) => [message, raw]);
	}

	test('[case-sensitive-attr-name-024] is written in the case of SVG', async () => {
		expect(await lint('<linearGradient gradientUnits="userSpaceOnUse"></linearGradient>')).toStrictEqual([]);
	});
});
