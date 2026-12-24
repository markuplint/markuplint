import { describe, expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (source: string) => componentScanner.scanComponent(source);
const roots = (source: string) => scan(source)?.roots;
const contents = (source: string) => {
	const [root] = roots(`<p>${source}</p>`) ?? [];
	return root && 'element' in root ? root.contents : undefined;
};

describe('blocks', () => {
	test.each([
		['if', '{#if x}<a />{/if}', [{ branches: [[{ element: 'a' }], []] }]],
		[
			'if with else',
			'{#if x}<a />{:else if y}<b />{:else}<i />{/if}',
			[{ branches: [[{ element: 'a' }], [{ element: 'b' }], [{ element: 'i' }]] }],
		],
		[
			'each',
			'{#each xs as { x }, i (x.id)}<a />{/each}',
			[{ repeated: [{ scope: '{ x }, i (x.id)', contents: [{ element: 'a' }] }] }],
		],
		['each of nothing', '{#each xs as x}{/each}', [{ repeated: [] }]],
		[
			'each with else',
			'{#each xs as x}<a />{:else}<b />{/each}',
			[
				{
					branches: [[{ repeated: [{ scope: 'x', contents: [{ element: 'a' }] }] }], [{ element: 'b' }]],
				},
			],
		],
		[
			'await with all of its branches',
			'{#await p}<a />{:then v}<b />{:catch e}<i />{/await}',
			[
				{
					branches: [
						[{ element: 'a' }],
						[{ scope: 'v', contents: [{ element: 'b' }] }],
						[{ scope: 'e', contents: [{ element: 'i' }] }],
					],
				},
			],
		],
		[
			'await with one branch',
			'{#await p then v}<b />{/await}',
			[{ branches: [[{ scope: 'v', contents: [{ element: 'b' }] }], []] }],
		],
		['key', '{#key x}<a />{/key}', [{ element: 'a' }]],
		[
			'a constant',
			'{#if x}{@const y = x}<a />{/if}',
			[{ branches: [[{ scope: 'y ', contents: [{ element: 'a' }] }], []] }],
		],
		['HTML', '{@html x}', [{ dynamic: true }]],
		['an expression', '{x + 1}', [{ code: ['x + 1'], nodes: [] }]],
	])('%s', (_, source, expected) => {
		expect(contents(source)).toStrictEqual(expected);
	});
});

describe('slots and snippets', () => {
	test.each([
		['the default slot', '<slot />', [{ slot: 'default' }]],
		['a slot with a name', '<slot x={y} name="a">b</slot>', [{ slot: 'a', fallback: [{ text: 'b' }] }]],
		['a slot with a name in single quotes', "<slot name='a' />", [{ slot: 'a' }]],
		['a render tag', '{@render (a ?? b)?.(1)}', [{ render: '(a ?? b)?.(1)' }]],
		[
			'what is given to a component',
			'<Card><b slot="a" />{#snippet x(y)}<i />{/snippet}{#snippet children()}<u />{/snippet}</Card>',
			[
				{
					element: 'Card',
					isComponent: true,
					contents: [
						{ passedTo: 'a', contents: [{ element: 'b', attrs: [{ name: 'slot', value: 'a' }] }] },
						{ passedTo: 'x', contents: [{ scope: 'y', contents: [{ element: 'i' }] }] },
						{ element: 'u' },
					],
				},
			],
		],
		[
			'a component that code names',
			'<svelte:component this={x}><b /></svelte:component>',
			[
				{
					element: null,
					isComponent: true,
					attrs: [{ name: 'this', dynamic: true, expression: 'x' }],
					contents: [{ element: 'b' }],
				},
			],
		],
		[
			'an element that code names',
			'<svelte:element this={x} />',
			[{ element: null, attrs: [{ name: 'this', dynamic: true, expression: 'x' }] }],
		],
	])('%s', (_, source, expected) => {
		expect(contents(source)).toStrictEqual(expected);
	});

	test('a snippet of the file is what the render tag that calls it renders', () => {
		expect(roots('{#snippet row(x)}<li>{x}</li>{/snippet}<ul>{@render row(1)}{@render row(2)}</ul>')).toStrictEqual(
			[
				{
					element: 'ul',
					contents: Array.from({ length: 2 }, () => ({
						scope: 'x',
						contents: [{ element: 'li', contents: [{ code: ['x'], nodes: [] }] }],
					})),
				},
			],
		);
	});

	test('a snippet that renders itself is not read again', () => {
		expect(contents('{#snippet a()}<b>{@render a()}</b>{/snippet}{@render a()}')).toStrictEqual([
			{ element: 'b', contents: [{ dynamic: true }] },
		]);
	});

	test('a parameter of a snippet is not the snippet of the same name', () => {
		expect(
			contents('{#snippet a()}<b />{/snippet}{#snippet c(a)}{@render a()}{/snippet}{@render c(x)}'),
		).toStrictEqual([{ scope: 'a', contents: [{ dynamic: true }] }]);
	});

	test('the name of a snippet, and of a parameter, may have other letters than those of ASCII', () => {
		expect(contents('{#snippet 行()}<b />{/snippet}{@render 行()}')).toStrictEqual([{ element: 'b' }]);
		expect(
			contents('{#snippet é()}<b />{/snippet}{#snippet c(é)}{@render é()}{/snippet}{@render c(x)}'),
		).toStrictEqual([{ scope: 'é', contents: [{ dynamic: true }] }]);
	});

	test('snippets that render another one twice are read up to a number of them', () => {
		const chain = Array.from(
			{ length: 30 },
			(_, i) => `{#snippet a${i + 1}()}{@render a${i}()}{@render a${i}()}{/snippet}`,
		).join('');
		expect(JSON.stringify(contents(`{#snippet a0()}<b />{/snippet}${chain}{@render a30()}`)).length).toBeLessThan(
			100_000,
		);
	});

	test('two snippets of one name are not told apart', () => {
		expect(
			contents('{#if x}{#snippet a()}<b />{/snippet}{@render a()}{:else}{#snippet a()}<i />{/snippet}{/if}'),
		).toStrictEqual([{ branches: [[{ render: 'a()' }], []] }]);
	});
});

describe('texts', () => {
	test('the ends of what an element and a block hold are trimmed, and a run in it is a space', () => {
		expect(contents(' a\n b {#if x} c {/if} <b />\n')).toStrictEqual([
			{ text: 'a b ' },
			{ branches: [[{ text: 'c' }], []] },
			{ text: ' ' },
			{ element: 'b' },
		]);
	});

	test('the white space in an element that keeps it is as it is written', () => {
		expect(roots('<pre>\n a\n  &lt;b {#if x} c {/if}\n</pre> ')).toStrictEqual([
			{
				element: 'pre',
				contents: [{ text: ' a\n  <b ' }, { branches: [[{ text: ' c ' }], []] }, { text: '\n' }],
			},
		]);
	});

	test('bind:innerHTML replaces what the element holds', () => {
		expect(roots('<p contenteditable bind:innerHTML={x}>a</p>')).toMatchObject([
			{ element: 'p', contents: [{ dynamic: true }] },
		]);
	});
});

describe('the roots', () => {
	test('what renders nothing in place is none', () => {
		expect(
			roots(
				'<script>let a;</script>\n<svelte:options runes />\n<svelte:head><title>a</title></svelte:head>\n<svelte:window on:x={y} />\n<p />\n<style>p {}</style>',
			),
		).toStrictEqual([{ element: 'p' }]);
	});

	test('a root in a block has no name for a reader of the root element', () => {
		expect(scan('<script></script>\n{#if x}<a />{:else}<b />{/if}')).toMatchObject({
			rootElement: null,
			line: 2,
			col: 8,
			roots: [{ branches: [[{ element: 'a' }], [{ element: 'b' }]] }],
		});
	});

	test.each(['text', '<slot />', '{@render children()}', '{#if x}a{/if}', '<svelte:element this={x} />'])(
		'%s has none',
		source => {
			expect(scan(source)).toBeNull();
		},
	);
});
