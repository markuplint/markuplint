import type { Config } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { MLRule } from '../../ml-rule/ml-rule.js';

import { createTestDocument } from '../../test/index.js';

/**
 * The value that a rule is set to for each element, by the name of the element.
 */
function ruleOf(html: string, config: Config) {
	const document = createTestDocument(html, { config });
	return Object.fromEntries(
		document.nodeList
			.filter(node => node.is(node.ELEMENT_NODE))
			.map(el => [el.nodeName.toLowerCase(), el.rules['rule-a']]),
	);
}

describe('what code may render around what it is given', () => {
	/** The value of the rule for each element that a rule walks, by the name of the element */
	async function walk(code: string, config: Config) {
		const { parser } = await import('@markuplint/jsx-parser');
		const document = createTestDocument(code, { config, parser });
		const values: [string, unknown][] = [];
		await document.walkOn(
			'Element',
			el => {
				values.push([el.rawName, el.rules['rule-a']]);
			},
			false,
		);
		return values;
	}

	const code = '<ul>{wrap(<li><b /></li>)}</ul>';

	test('is no element that a rule meets', async () => {
		expect(await walk(code, { rules: { 'rule-a': 'global' } })).toStrictEqual([
			['ul', 'global'],
			['li', 'global'],
			['b', 'global'],
		]);
	});

	test('takes no setting for itself, and `childNodeRules` go through it', async () => {
		expect(await walk(code, { childNodeRules: [{ selector: 'ul', rules: { 'rule-a': 'child' } }] })).toStrictEqual([
			['ul', undefined],
			['li', 'child'],
			['b', undefined],
		]);
		expect(await walk(code, { nodeRules: [{ selector: 'ul', rules: { 'rule-a': 'node' } }] })).toStrictEqual([
			['ul', 'node'],
			['li', undefined],
			['b', undefined],
		]);
	});
});

describe('RuleMapper: which setting an element takes', () => {
	const html = '<div><p><b></b></p></div>';

	// `*` and `:where()` have the specificity (0,0,0), the same as `rules` is given
	test.each(['*', ':where(div)', 'div'])('`childNodeRules` of `%s` win over `rules`', selector => {
		expect(
			ruleOf(html, {
				rules: { 'rule-a': 'global' },
				childNodeRules: [{ selector, rules: { 'rule-a': 'child' } }],
			}),
		).toStrictEqual({ div: 'global', p: 'child', b: selector === '*' ? 'child' : 'global' });
	});

	test('`childNodeRules` with `inheritance` win over `rules`', () => {
		expect(
			ruleOf(html, {
				rules: { 'rule-a': 'global' },
				childNodeRules: [{ selector: ':where(div)', inheritance: true, rules: { 'rule-a': 'child' } }],
			}),
		).toStrictEqual({ div: 'global', p: 'child', b: 'child' });
	});

	test('`childNodeRules` turn a rule off', () => {
		expect(
			ruleOf(html, {
				rules: { 'rule-a': true },
				childNodeRules: [{ selector: '*', rules: { 'rule-a': false } }],
			}),
		).toStrictEqual({ div: true, p: false, b: false });
	});

	test('`nodeRules` of `*` win over `rules`', () => {
		expect(
			ruleOf(html, {
				rules: { 'rule-a': 'global' },
				nodeRules: [{ selector: '*', rules: { 'rule-a': 'node' } }],
			}),
		).toStrictEqual({ div: 'node', p: 'node', b: 'node' });
	});

	test('the specificity decides between `nodeRules` and `childNodeRules`', () => {
		expect(
			ruleOf(html, {
				rules: { 'rule-a': 'global' },
				nodeRules: [{ selector: '*', rules: { 'rule-a': 'node' } }],
				childNodeRules: [{ selector: 'div', rules: { 'rule-a': 'child' } }],
			}),
		).toStrictEqual({ div: 'node', p: 'child', b: 'node' });
	});

	test('of two `nodeRules` with the same specificity, the later one wins', () => {
		expect(
			ruleOf(html, {
				nodeRules: [
					{ selector: 'p', rules: { 'rule-a': 'first' } },
					{ selector: 'p', rules: { 'rule-a': 'second' } },
				],
			}),
		).toStrictEqual({ div: undefined, p: 'second', b: undefined });
	});
});

/**
 * The value that a rule is set to for each text, by the text.
 */
async function ruleOfText(code: string, config: Config, parser?: 'jsx' | 'svelte' | 'vue') {
	const document = createTestDocument(code, {
		config,
		...(parser ? { parser: await import(`@markuplint/${parser}-parser`) } : {}),
	});
	return Object.fromEntries(
		document.nodeList
			.filter(node => node.is(node.TEXT_NODE) && node.raw.trim() !== '')
			.map(node => [node.raw.trim(), node.rules['rule-a']]),
	);
}

// No selector selects a text, a comment or a block
describe('RuleMapper: the setting of what a selector cannot select is the one of the element that has it', () => {
	const rules = { 'rule-a': 'global' };

	test('`nodeRules` of the parent', async () => {
		expect(
			await ruleOfText('<div>a<p>b<b>c</b></p></div>d', {
				rules,
				nodeRules: [{ selector: 'p', rules: { 'rule-a': 'p' } }],
			}),
		).toStrictEqual({ a: 'global', b: 'p', c: 'global', d: 'global' });
	});

	test('with no setting in `rules`', async () => {
		expect(
			await ruleOfText('<div>a<p>b</p></div>', { nodeRules: [{ selector: 'p', rules: { 'rule-a': 'p' } }] }),
		).toStrictEqual({ a: undefined, b: 'p' });
	});

	test('`childNodeRules` of the parent are for its children, over the setting of the parent itself', async () => {
		expect(
			await ruleOfText('<div>a<p id="i">b</p></div>', {
				rules,
				nodeRules: [{ selector: '#i', rules: { 'rule-a': 'p' } }],
				childNodeRules: [{ selector: 'p', rules: { 'rule-a': 'child of p' } }],
			}),
		).toStrictEqual({ a: 'global', b: 'child of p' });
	});

	test('`childNodeRules` of an outer element reach a text through its parent', async () => {
		const childNodeRules = [{ selector: 'div', inheritance: true, rules: { 'rule-a': 'in div' } }];
		expect(
			await ruleOfText('<div>a<p>b</p><b id="i">c</b></div>', {
				rules,
				nodeRules: [{ selector: '#i', rules: { 'rule-a': 'b' } }],
				childNodeRules,
			}),
		).toStrictEqual({ a: 'in div', b: 'in div', c: 'b' });
	});

	test('`childNodeRules` without `inheritance` do not reach the text of a child that has a setting', async () => {
		expect(
			await ruleOfText('<div>a<p>b</p></div>', {
				rules,
				childNodeRules: [{ selector: 'div', rules: { 'rule-a': 'child of div' } }],
			}),
		).toStrictEqual({ a: 'child of div', b: 'child of div' });
	});

	test('a comment and a block', async () => {
		const document = createTestDocument('<p><!--a-->{#if a}b{/if}</p>', {
			config: { rules, nodeRules: [{ selector: 'p', rules: { 'rule-a': 'p' } }] },
			parser: await import('@markuplint/svelte-parser'),
		});
		expect(document.nodeList.map(node => node.rules['rule-a'])).toStrictEqual(document.nodeList.map(() => 'p'));
	});

	test('a text in a block, in a fragment and in an element that is rendered away', async () => {
		const config: Config = { rules, nodeRules: [{ selector: 'p', rules: { 'rule-a': 'p' } }] };
		expect(await ruleOfText('<p>{#if a}b{:else}c{/if}</p>', config, 'svelte')).toStrictEqual({ b: 'p', c: 'p' });
		expect(await ruleOfText('<p><>b</></p>', config, 'jsx')).toStrictEqual({ b: 'p' });
		expect(await ruleOfText('<p>{a && <>b</>}</p>', config, 'jsx')).toStrictEqual({ b: 'p' });
		expect(
			await ruleOfText('<template><p><template v-if="a">b</template></p></template>', config, 'vue'),
		).toStrictEqual({ b: 'p' });
	});

	test('`childNodeRules` of the parent reach a text in a fragment and in a block', async () => {
		const config: Config = { rules, childNodeRules: [{ selector: 'p', rules: { 'rule-a': 'child of p' } }] };
		expect(await ruleOfText('<p>{a && <>b<b>c</b></>}</p>', config, 'jsx')).toStrictEqual({
			b: 'child of p',
			c: 'child of p',
		});
		expect(await ruleOfText('<p>{#each a as b}c{/each}</p>', config, 'svelte')).toStrictEqual({ c: 'child of p' });
	});

	test.each([
		['jsx', '<main><><b>a</b></></main>'],
		['vue', '<template><main><template v-if="a">b</template></main></template>'],
		['vue', '<template><main><template v-for="a in b"><b>c</b></template></main></template>'],
		['vue', '<template><main><slot>b</slot></main></template>'],
	])(
		'a fragment and an element that is rendered away do not have the setting of their parent: %s %s',
		async (parser, code) => {
			const document = createTestDocument(code, {
				config: { nodeRules: [{ selector: 'main', rules: { 'rule-a': 'main' } }] },
				parser: await import(`@markuplint/${parser}-parser`),
			});
			const names = document.nodeList
				.filter(node => node.is(node.ELEMENT_NODE) && node.rules['rule-a'] === 'main')
				.map(node => node.nodeName.toLowerCase());
			expect(names).toStrictEqual(['main']);
		},
	);

	test('an element that is rendered away can be selected itself', async () => {
		expect(
			await ruleOfText(
				'<template><p><template v-if="a">b</template></p></template>',
				{
					rules,
					nodeRules: [
						{ selector: 'p', rules: { 'rule-a': 'p' } },
						{ selector: 'template[v-if]', rules: { 'rule-a': 'template' } },
					],
				},
				'vue',
			),
		).toStrictEqual({ b: 'template' });
	});
});

describe('MLNode#selectedRule', () => {
	const ruleA = new MLRule<string>({ name: 'rule-a', defaultValue: 'default', verify() {} });

	function selected(html: string, config: Config) {
		const document = createTestDocument(html, { config });
		document.setRule(ruleA as never);
		return [document, ...document.nodeList].map(node => {
			const rule = node.selectedRule;
			return `${node.nodeName.toLowerCase()}: ${rule && (rule.disabled ? 'off' : rule.value)}`;
		});
	}

	test('is the setting that a selector gives, and not one of `rules`', () => {
		expect(
			selected('<div><p>a</p><b></b></div>', {
				rules: { 'rule-a': 'global' },
				nodeRules: [{ selector: 'p', rules: { 'rule-a': 'p' } }],
				childNodeRules: [{ selector: 'div', rules: { 'rule-a': false } }],
			}),
		).toStrictEqual(['#document: null', 'div: null', 'p: p', '#text: p', 'b: off']);
		expect(selected('<div></div>', { rules: { 'rule-a': false } })).toStrictEqual(['#document: null', 'div: null']);
	});

	test('of an element that stands for a component is the one of the component', () => {
		const document = createTestDocument('<x-a></x-a>', {
			config: { nodeRules: [{ selector: 'x-a', rules: { 'rule-a': 'a' } }] },
			pretenders: [{ selector: 'x-a', as: 'div' }],
		});
		document.setRule(ruleA as never);
		const context = document.querySelector('x-a')?.pretenderContext;
		expect(context?.type === 'pretender' && context.as.selectedRule?.value).toBe('a');
	});
});

describe('`{ value: false }` turns off what `false` does', () => {
	const off = { value: false } as const;

	test('the rules of a namespace, for the children', () => {
		const document = createTestDocument('<div><p></p></div>', {
			config: { rules: { 'a/x': 'global' }, childNodeRules: [{ selector: 'div', rules: { 'a/*': off } }] },
		});
		expect(document.nodeList.map(node => node.rules['a/x'])).toStrictEqual(['global', false]);
	});

	test('the rules of a namespace', () => {
		const config = (value: typeof off | false): Config => ({
			rules: { 'a/x': 'global' },
			nodeRules: [{ selector: 'p', rules: { 'a/*': value } }],
		});
		for (const value of [false, off] as const) {
			const document = createTestDocument('<p></p>', { config: config(value) });
			expect(document.nodeList[0]?.rules['a/x']).toBe(false);
		}
	});
});

describe('the rules of a namespace are turned off where only a selector sets them', () => {
	const sets = [{ selector: 'p', name: 'a/x', rules: { 'a/x': 'node' } }];
	const turnsOff = [{ selector: '#i', rules: { 'a/*': false } }];

	test.each([
		['nodeRules', { nodeRules: [...sets, ...turnsOff] }, '<p id="i"></p>'],
		['childNodeRules', { nodeRules: sets, childNodeRules: turnsOff }, '<div id="i"><p></p></div>'],
	])('%s', (_, config, html) => {
		const document = createTestDocument(html, { config: config as Config });
		expect(document.nodeList.at(-1)?.rules['a/x']).toBe(false);
		const without = createTestDocument(html.replace('id="i"', ''), { config: config as Config });
		expect(without.nodeList.at(-1)?.rules['a/x']).toBe('node');
	});
});

describe('`childNodeRules` reach an element that a block or a fragment has', () => {
	test.each([
		['svelte', '<div>{#if a}<p><b></b></p>{:else}<i></i>{/if}</div>', ['p', 'i']],
		['svelte', '<div>{#await a}<p></p>{:then b}<i></i>{/await}</div>', ['p', 'i']],
		['svelte', '<div>{#if a}{#if b}<p></p>{/if}{/if}</div>', ['p']],
		['jsx', '<div>{a && <p><b></b></p>}<><i></i></></div>', ['p', 'i']],
		['vue', '<template><div><template v-if="a"><p><b></b></p></template></div></template>', ['template', 'p']],
	])('%s: %s', async (parser, code, expected) => {
		const document = createTestDocument(code, {
			config: { childNodeRules: [{ selector: 'div', rules: { 'rule-a': 'child' } }] },
			parser: await import(`@markuplint/${parser}-parser`),
		});
		const names = document.nodeList
			.filter(node => node.is(node.ELEMENT_NODE) && node.localName !== '')
			.filter(el => el.rules['rule-a'] === 'child')
			.map(el => el.nodeName.toLowerCase());
		expect(names).toStrictEqual(expected);
	});
});

test.each([
	['written in the element', 'const g = () => <p>{<>a</>}</p>'],
	['of a variable before the element', 'const g = () => { const w = <>a</>; return <p>{w}</p> }'],
	['of a function after the element', 'const g = () => <p>{f()}</p>; function f() { return <>a</> }'],
])('the text of a fragment has the setting of the element that it is rendered in: %s', async (_, code) => {
	const document = createTestDocument(code, {
		config: { rules: { 'rule-a': 'global' }, nodeRules: [{ selector: 'p', rules: { 'rule-a': 'node' } }] },
		parser: await import('@markuplint/jsx-parser'),
	});
	const text = document.nodeList.find(node => node.is(node.TEXT_NODE) && node.raw === 'a');
	expect(text?.rules['rule-a']).toBe('node');
});
