import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

const parse = (code: string) => nodeListToDebugMaps(parser.parse(code).nodeList);

describe('an `{#if}` that is written in an `{:else}`', () => {
	test('is a block of the `{:else}`, with what follows it', () => {
		expect(parse('{#if a}<b/>{:else}{#if b}<i/>{/if}<u/>{/if}z')).toStrictEqual([
			'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
			'[1:8]>[1:12](7,11)b: <b/>',
			'[1:12]>[1:19](11,18)#ps:else (if:else): {:else}',
			'[1:19]>[1:26](18,25)#ps:if (if): {#if␣b}',
			'[1:26]>[1:30](25,29)i: <i/>',
			'[1:30]>[1:35](29,34)#ps:/if (end): {/if}',
			'[1:35]>[1:39](34,38)u: <u/>',
			'[1:39]>[1:44](38,43)#ps:/if (end): {/if}',
			'[1:44]>[1:45](43,44)#text: z',
		]);
	});

	test('is a block of the `{:else}`, alone in it', () => {
		expect(parse('{#if a}<b/>{:else}{#if b}<i/>{/if}{/if}z')).toStrictEqual([
			'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
			'[1:8]>[1:12](7,11)b: <b/>',
			'[1:12]>[1:19](11,18)#ps:else (if:else): {:else}',
			'[1:19]>[1:26](18,25)#ps:if (if): {#if␣b}',
			'[1:26]>[1:30](25,29)i: <i/>',
			'[1:30]>[1:35](29,34)#ps:/if (end): {/if}',
			'[1:35]>[1:40](34,39)#ps:/if (end): {/if}',
			'[1:40]>[1:41](39,40)#text: z',
		]);
	});
});

describe('a branch that holds nothing', () => {
	test.each([
		[
			'{#if a}{/if}z',
			[
				'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
				'[1:8]>[1:13](7,12)#ps:/if (end): {/if}',
				'[1:13]>[1:14](12,13)#text: z',
			],
		],
		[
			'{#if a}{:else}n{/if}z',
			[
				'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
				'[1:8]>[1:15](7,14)#ps:else (if:else): {:else}',
				'[1:15]>[1:16](14,15)#text: n',
				'[1:16]>[1:21](15,20)#ps:/if (end): {/if}',
				'[1:21]>[1:22](20,21)#text: z',
			],
		],
		[
			'{#if a}x{:else}{/if}z',
			[
				'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
				'[1:8]>[1:9](7,8)#text: x',
				'[1:9]>[1:16](8,15)#ps:else (if:else): {:else}',
				'[1:16]>[1:21](15,20)#ps:/if (end): {/if}',
				'[1:21]>[1:22](20,21)#text: z',
			],
		],
		[
			'{#if (a)}{:else if b /* c */ }{:else}{/if}z',
			[
				'[1:1]>[1:10](0,9)#ps:if (if): {#if␣(a)}',
				'[1:10]>[1:31](9,30)#ps:elseif (if:elseif): {:else␣if␣b␣/*␣c␣*/␣}',
				'[1:31]>[1:38](30,37)#ps:else (if:else): {:else}',
				'[1:38]>[1:43](37,42)#ps:/if (end): {/if}',
				'[1:43]>[1:44](42,43)#text: z',
			],
		],
		[
			'{#if a /* } */}{/if}z',
			[
				'[1:1]>[1:16](0,15)#ps:if (if): {#if␣a␣/*␣}␣*/}',
				'[1:16]>[1:21](15,20)#ps:/if (end): {/if}',
				'[1:21]>[1:22](20,21)#text: z',
			],
		],
		[
			'{#if a.map(b => { return b })}{/if}z',
			[
				'[1:1]>[1:31](0,30)#ps:if (if): {#if␣a.map(b␣=>␣{␣return␣b␣})}',
				'[1:31]>[1:36](30,35)#ps:/if (end): {/if}',
				'[1:36]>[1:37](35,36)#text: z',
			],
		],
		[
			'{#each a as b}{:else}n{/each}z',
			[
				'[1:1]>[1:15](0,14)#ps:each (each): {#each␣a␣as␣b}',
				'[1:15]>[1:22](14,21)#ps:each:empty (each:empty): {:else}',
				'[1:22]>[1:23](21,22)#text: n',
				'[1:23]>[1:30](22,29)#ps:/each (end): {/each}',
				'[1:30]>[1:31](29,30)#text: z',
			],
		],
		[
			'{#each a as { b }, i (b)}{:else}{/each}z',
			[
				'[1:1]>[1:26](0,25)#ps:each (each): {#each␣a␣as␣{␣b␣},␣i␣(b)}',
				'[1:26]>[1:33](25,32)#ps:each:empty (each:empty): {:else}',
				'[1:33]>[1:40](32,39)#ps:/each (end): {/each}',
				'[1:40]>[1:41](39,40)#text: z',
			],
		],
		[
			'<i/>{#key a}{/key}z',
			[
				'[1:1]>[1:5](0,4)i: <i/>',
				'[1:5]>[1:13](4,12)#ps:key: {#key␣a}',
				'[1:13]>[1:19](12,18)#ps:/key: {/key}',
				'[1:19]>[1:20](18,19)#text: z',
			],
		],
		[
			'<i/>{#snippet a({ b } = {}, c)}{/snippet}z',
			[
				'[1:1]>[1:5](0,4)i: <i/>',
				'[1:5]>[1:32](4,31)#ps:snippet: {#snippet␣a({␣b␣}␣=␣{},␣c)}',
				'[1:32]>[1:42](31,41)#ps:/snippet: {/snippet}',
				'[1:42]>[1:43](41,42)#text: z',
			],
		],
		[
			'<script lang="ts"></script>{#snippet a<T extends { b: 1 }>()}{/snippet}z',
			[
				'[1:1]>[1:28](0,27)#ps:Script: <script␣lang="ts"></script>',
				'[1:28]>[1:62](27,61)#ps:snippet: {#snippet␣a<T␣extends␣{␣b:␣1␣}>()}',
				'[1:62]>[1:72](61,71)#ps:/snippet: {/snippet}',
				'[1:72]>[1:73](71,72)#text: z',
			],
		],
	])('is its tag alone: %s', (code, expected) => {
		expect(parse(code)).toStrictEqual(expected);
	});
});

describe('the branches of an `{#await}`', () => {
	test.each([
		[
			'{#await p then { data }}<b/>{/await}z',
			[
				'[1:1]>[1:25](0,24)#ps:await (await): {#await␣p␣then␣{␣data␣}}',
				'[1:25]>[1:29](24,28)b: <b/>',
				'[1:29]>[1:37](28,36)#ps:/await (end): {/await}',
				'[1:37]>[1:38](36,37)#text: z',
			],
		],
		[
			'{#await { a: 1 } then}{/await}z',
			[
				'[1:1]>[1:23](0,22)#ps:await (await): {#await␣{␣a:␣1␣}␣then}',
				'[1:23]>[1:31](22,30)#ps:/await (end): {/await}',
				'[1:31]>[1:32](30,31)#text: z',
			],
		],
		[
			'{#await p /* then */ catch { message }}{:then { data }}<b/>{/await}z',
			[
				'[1:1]>[1:40](0,39)#ps:await (await): {#await␣p␣/*␣then␣*/␣catch␣{␣message␣}}',
				'[1:40]>[1:56](39,55)#ps:await:then (await:then): {:then␣{␣data␣}}',
				'[1:56]>[1:60](55,59)b: <b/>',
				'[1:60]>[1:68](59,67)#ps:/await (end): {/await}',
				'[1:68]>[1:69](67,68)#text: z',
			],
		],
		[
			'{#await (p)}{:catch}c{:then}{/await}z',
			[
				'[1:1]>[1:13](0,12)#ps:await (await): {#await␣(p)}',
				'[1:13]>[1:21](12,20)#ps:await:catch (await:catch): {:catch}',
				'[1:21]>[1:22](20,21)#text: c',
				'[1:22]>[1:29](21,28)#ps:await:then (await:then): {:then}',
				'[1:29]>[1:37](28,36)#ps:/await (end): {/await}',
				'[1:37]>[1:38](36,37)#text: z',
			],
		],
	])('are read in the order of the source: %s', (code, expected) => {
		expect(parse(code)).toStrictEqual(expected);
	});
});
