import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

describe('an element that has its name from a string', () => {
	const LANGUAGES = {
		svelte: { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } },
		vue: { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } },
		pug: { parser: { '.*': '@markuplint/pug-parser' } },
	};

	test.each([
		['svelte', '<ul><svelte:element this="p">a</svelte:element></ul>', 1, 5, '<svelte:element this="p">'],
		['svelte', '<ul><svelte:element this={"p"}>a</svelte:element></ul>', 1, 5, '<svelte:element this={"p"}>'],
		['vue', '<template><ul><component is="p">a</component></ul></template>', 1, 15, '<component is="p">'],
		['vue', `<template><ul><component :is="'p'">a</component></ul></template>`, 1, 15, `<component :is="'p'">`],
		['pug', 'ul\n  #{"p"} a', 2, 3, '#{"p"}'],
	] as const)('[permitted-contents-413] %s: %s has a p in the ul', async (language, code, line, col, raw) => {
		const { violations } = await mlRuleTest(rule, code, LANGUAGES[language]);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line,
				col,
				message: 'The "p" element is not allowed in the "ul" element in this context',
				raw,
			},
		]);
	});

	test.each([
		['svelte', '<ul><svelte:element this="li">a</svelte:element></ul>'],
		['svelte', '<ul><svelte:element this={tag}>a</svelte:element></ul>'],
		['vue', '<template><ul><component is="li">a</component></ul></template>'],
		['vue', '<template><ul><component is="Foo">a</component></ul></template>'],
		['vue', '<template><ul><component :is="tag">a</component></ul></template>'],
		['pug', 'ul\n  #{"li"} a'],
		['pug', 'ul\n  #{tag} a'],
	] as const)('[permitted-contents-414] %s: %s is valid', async (language, code) => {
		const { violations } = await mlRuleTest(rule, code, LANGUAGES[language]);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-415] a rule for the name of the string applies, and a rule for the tag does not', async () => {
		const code = '<svelte:element this="x-list"><i>a</i></svelte:element>';
		const contents = [{ require: 'x-item' }];
		const messages = async (tag: string) => {
			const { violations } = await mlRuleTest(rule, code, { ...LANGUAGES.svelte, rule: [{ tag, contents }] });
			return violations.map(({ message }) => message);
		};
		expect(await messages('x-list')).toStrictEqual(['Require an element. (Need "x-item")']);
		expect(await messages('svelte:element')).toStrictEqual([]);
	});

	test.each(['<Foo>a</Foo>', '<component is="Foo">a</component>'])(
		'[permitted-contents-416] %s is named as the component in the message of a rule for a component',
		async child => {
			const { violations } = await mlRuleTest(rule, `<template><Box>${child}</Box></template>`, {
				...LANGUAGES.vue,
				pretenders: [
					{ selector: 'Box', as: 'ul' },
					{ selector: 'Foo', as: 'p' },
				],
				rule: [{ tag: 'Box', contents: [{ zeroOrMore: 'li' }] }],
			});
			expect(violations.map(({ message }) => message)).toStrictEqual([
				'The "p" element is not allowed in the "ul" element in this context',
				'The "Foo" element is not allowed in the "Box" element in this context',
			]);
		},
	);
});
