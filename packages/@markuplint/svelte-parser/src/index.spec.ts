// @ts-nocheck

import { attributesToDebugMaps, nodeListToDebugMaps, nodeTreeDebugView } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const parse = parser.parse.bind(parser);

describe('parser', () => {
	test('says that only a dynamic attribute name reaches the DOM through the DOM API', () => {
		// A static attribute is in the HTML string that the compiler hands to the browser's parser, and
		// a dynamic one is set by `set_attribute`, under the name as written.
		expect(parser.attrNameRoute).toBe('dom-api-when-dynamic');
		expect(parser.attrNameCaseSensitive).toBe(false);
	});

	test('syntax error', () => {
		expect(() => {
			parse('<div></div\nattr>');
		}).toThrowError(`Expected token >
https://svelte.dev/e/expected_token
1: <div></div
2: attr>
   ^`);
	});

	test('standard', () => {
		const r = parse('<div>text</div>');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:10](5,9)#text: text',
			'[1:10]>[1:16](9,15)div: </div>',
		]);
	});

	test('with script', () => {
		const r = parse(`<script>let i = 1;</script>

<div data-attr={i}>{i}</div>
	<span></span>`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:28](0,27)#ps:Script: <script>let␣i␣=␣1;</script>',
			'[1:28]>[3:1](27,29)#text: ⏎⏎',
			'[3:1]>[3:20](29,48)div: <div␣data-attr={i}>',
			'[3:20]>[3:23](48,51)#ps:ExpressionTag: {i}',
			'[3:23]>[3:29](51,57)div: </div>',
			'[3:29]>[4:2](57,59)#text: ⏎→',
			'[4:2]>[4:8](59,65)span: <span>',
			'[4:8]>[4:15](65,72)span: </span>',
		]);
	});

	test('with script (complex order)', () => {
		const r = parse(`
<div>1</div>
<script>let i = 1;</script>
<div>2</div>
<style>div { display: none; }</style>
<div>3</div>
`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[2:1](0,1)#text: ⏎',
			'[2:1]>[2:6](1,6)div: <div>',
			'[2:6]>[2:7](6,7)#text: 1',
			'[2:7]>[2:13](7,13)div: </div>',
			'[2:13]>[3:1](13,14)#text: ⏎',
			'[3:1]>[3:28](14,41)#ps:Script: <script>let␣i␣=␣1;</script>',
			'[3:28]>[4:1](41,42)#text: ⏎',
			'[4:1]>[4:6](42,47)div: <div>',
			'[4:6]>[4:7](47,48)#text: 2',
			'[4:7]>[4:13](48,54)div: </div>',
			'[4:13]>[5:1](54,55)#text: ⏎',
			'[5:1]>[5:38](55,92)#ps:Style: <style>div␣{␣display:␣none;␣}</style>',
			'[5:38]>[6:1](92,93)#text: ⏎',
			'[6:1]>[6:6](93,98)div: <div>',
			'[6:6]>[6:7](98,99)#text: 3',
			'[6:7]>[6:13](99,105)div: </div>',
			'[6:13]>[7:1](105,106)#text: ⏎',
		]);
	});

	test('variable', () => {
		const r = parse('<div>{variable}</div>');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:16](5,15)#ps:ExpressionTag: {variable}',
			'[1:16]>[1:22](15,21)div: </div>',
		]);
	});

	test('if statement', () => {
		const r = parse('<div>{#if bool}true{:else}false{/if}</div>');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:16](5,15)#ps:if (if): {#if␣bool}',
			'[1:16]>[1:20](15,19)#text: true',
			'[1:20]>[1:27](19,26)#ps:else (if:else): {:else}',
			'[1:27]>[1:32](26,31)#text: false',
			'[1:32]>[1:37](31,36)#ps:/if (end): {/if}',
			'[1:37]>[1:43](36,42)div: </div>',
		]);
	});

	test('else if statement', () => {
		const r = parse(`<div>
	{#if porridge.temperature > 100}
		<p>too hot!</p>
	{:else if 80 > porridge.temperature}
		<p>too cold!</p>
	{:else}
		<p>just right!</p>
	{/if}
</div>`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[2:2](5,7)#text: ⏎→',
			'[2:2]>[2:34](7,39)#ps:if (if): {#if␣porridge.temperature␣>␣100}',
			'[2:34]>[3:3](39,42)#text: ⏎→→',
			'[3:3]>[3:6](42,45)p: <p>',
			'[3:6]>[3:14](45,53)#text: too␣hot!',
			'[3:14]>[3:18](53,57)p: </p>',
			'[3:18]>[4:2](57,59)#text: ⏎→',
			'[4:2]>[4:38](59,95)#ps:elseif (if:elseif): {:else␣if␣80␣>␣porridge.temperature}',
			'[4:38]>[5:3](95,98)#text: ⏎→→',
			'[5:3]>[5:6](98,101)p: <p>',
			'[5:6]>[5:15](101,110)#text: too␣cold!',
			'[5:15]>[5:19](110,114)p: </p>',
			'[5:19]>[6:2](114,116)#text: ⏎→',
			'[6:2]>[6:9](116,123)#ps:else (if:else): {:else}',
			'[6:9]>[7:3](123,126)#text: ⏎→→',
			'[7:3]>[7:6](126,129)p: <p>',
			'[7:6]>[7:17](129,140)#text: just␣right!',
			'[7:17]>[7:21](140,144)p: </p>',
			'[7:21]>[8:2](144,146)#text: ⏎→',
			'[8:2]>[8:7](146,151)#ps:/if (end): {/if}',
			'[8:7]>[9:1](151,152)#text: ⏎',
			'[9:1]>[9:7](152,158)div: </div>',
		]);
	});

	test('each statement', () => {
		const r = parse('{#each expression as name}...{/each}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:27](0,26)#ps:each (each): {#each␣expression␣as␣name}',
			'[1:27]>[1:30](26,29)#text: ...',
			'[1:30]>[1:37](29,36)#ps:/each (end): {/each}',
		]);
	});

	test('each statement (empty)', () => {
		const r = parse('{#each expression as name}{/each}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:27](0,26)#ps:each (each): {#each␣expression␣as␣name}',
			'[1:27]>[1:34](26,33)#ps:/each (end): {/each}',
		]);
	});

	test('each else statement', () => {
		const r = parse('{#each expression as name}...{:else}...{/each}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:27](0,26)#ps:each (each): {#each␣expression␣as␣name}',
			'[1:27]>[1:30](26,29)#text: ...',
			'[1:30]>[1:37](29,36)#ps:each:empty (each:empty): {:else}',
			'[1:37]>[1:40](36,39)#text: ...',
			'[1:40]>[1:47](39,46)#ps:/each (end): {/each}',
		]);
	});

	test('each list', () => {
		const r = parse('<ul>{#each a as b}<li>item</li>{/each}</ul>');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:5](0,4)ul: <ul>',
			'[1:5]>[1:19](4,18)#ps:each (each): {#each␣a␣as␣b}',
			'[1:19]>[1:23](18,22)li: <li>',
			'[1:23]>[1:27](22,26)#text: item',
			'[1:27]>[1:32](26,31)li: </li>',
			'[1:32]>[1:39](31,38)#ps:/each (end): {/each}',
			'[1:39]>[1:44](38,43)ul: </ul>',
		]);
	});

	test('deep each statement', () => {
		const r = parse('<ul>{#each a as b}<li>{#each c as d}{/each}</li>{/each}</ul>');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:5](0,4)ul: <ul>',
			'[1:5]>[1:19](4,18)#ps:each (each): {#each␣a␣as␣b}',
			'[1:19]>[1:23](18,22)li: <li>',
			'[1:23]>[1:37](22,36)#ps:each (each): {#each␣c␣as␣d}',
			'[1:37]>[1:44](36,43)#ps:/each (end): {/each}',
			'[1:44]>[1:49](43,48)li: </li>',
			'[1:49]>[1:56](48,55)#ps:/each (end): {/each}',
			'[1:56]>[1:61](55,60)ul: </ul>',
		]);
	});

	test('await then catch statement', () => {
		const r = parse('{#await expression}...{:then name}...{:catch name}...{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:35](22,34)#ps:await:then (await:then): {:then␣name}',
			'[1:35]>[1:38](34,37)#text: ...',
			'[1:38]>[1:51](37,50)#ps:await:catch (await:catch): {:catch␣name}',
			'[1:51]>[1:54](50,53)#text: ...',
			'[1:54]>[1:62](53,61)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (2)', () => {
		const r = parse('{#await expression}...{:then}...{:catch}...{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:30](22,29)#ps:await:then (await:then): {:then}',
			'[1:30]>[1:33](29,32)#text: ...',
			'[1:33]>[1:41](32,40)#ps:await:catch (await:catch): {:catch}',
			'[1:41]>[1:44](40,43)#text: ...',
			'[1:44]>[1:52](43,51)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (3)', () => {
		const r = parse('{#await expression}{:then name}{:catch name}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:32](19,31)#ps:await:then (await:then): {:then␣name}',
			'[1:32]>[1:45](31,44)#ps:await:catch (await:catch): {:catch␣name}',
			'[1:45]>[1:53](44,52)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (4)', () => {
		const r = parse('{#await expression}{:then}{:catch}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:27](19,26)#ps:await:then (await:then): {:then}',
			'[1:27]>[1:35](26,34)#ps:await:catch (await:catch): {:catch}',
			'[1:35]>[1:43](34,42)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (5)', () => {
		const r = parse('{#await expression}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:28](19,27)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (6)', () => {
		const r = parse('{#await expression}...{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:31](22,30)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (7)', () => {
		const r = parse('{#await expression}...{:then}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:30](22,29)#ps:await:then (await:then): {:then}',
			'[1:30]>[1:38](29,37)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (8)', () => {
		const r = parse('{#await expression}...{:then}...{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:30](22,29)#ps:await:then (await:then): {:then}',
			'[1:30]>[1:33](29,32)#text: ...',
			'[1:33]>[1:41](32,40)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (9)', () => {
		const r = parse('{#await expression}...{:then}...{:catch}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:30](22,29)#ps:await:then (await:then): {:then}',
			'[1:30]>[1:33](29,32)#text: ...',
			'[1:33]>[1:41](32,40)#ps:await:catch (await:catch): {:catch}',
			'[1:41]>[1:49](40,48)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (10)', () => {
		const r = parse('{#await expression}...{:catch}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:23](19,22)#text: ...',
			'[1:23]>[1:31](22,30)#ps:await:catch (await:catch): {:catch}',
			'[1:31]>[1:39](30,38)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statement (11)', () => {
		const r = parse('{#await expression}{:catch}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:20](0,19)#ps:await (await): {#await␣expression}',
			'[1:20]>[1:28](19,27)#ps:await:catch (await:catch): {:catch}',
			'[1:28]>[1:36](27,35)#ps:/await (end): {/await}',
		]);
	});

	// The shorthand `{#await expression then name}` has the `then` in the head of the block, so the
	// content that follows it belongs to the block and no `{:then}` marks it.
	test('await then in the head (12)', () => {
		const r = parse('{#await p then x}<b>t</b>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:await (await): {#await␣p␣then␣x}',
			'[1:18]>[1:21](17,20)b: <b>',
			'[1:21]>[1:22](20,21)#text: t',
			'[1:22]>[1:26](21,25)b: </b>',
			'[1:26]>[1:34](25,33)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, without a name (13)', () => {
		const r = parse('{#await p then}<b>t</b>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:16](0,15)#ps:await (await): {#await␣p␣then}',
			'[1:16]>[1:19](15,18)b: <b>',
			'[1:19]>[1:20](18,19)#text: t',
			'[1:20]>[1:24](19,23)b: </b>',
			'[1:24]>[1:32](23,31)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, then catch (14)', () => {
		const r = parse('{#await p then x}<b>t</b>{:catch e}<i>f</i>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:await (await): {#await␣p␣then␣x}',
			'[1:18]>[1:21](17,20)b: <b>',
			'[1:21]>[1:22](20,21)#text: t',
			'[1:22]>[1:26](21,25)b: </b>',
			'[1:26]>[1:36](25,35)#ps:await:catch (await:catch): {:catch␣e}',
			'[1:36]>[1:39](35,38)i: <i>',
			'[1:39]>[1:40](38,39)#text: f',
			'[1:40]>[1:44](39,43)i: </i>',
			'[1:44]>[1:52](43,51)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, a block in the content, then catch (18)', () => {
		const r = parse('{#await p then x}{#if a}b{/if}{:catch f}<i>f</i>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:await (await): {#await␣p␣then␣x}',
			'[1:18]>[1:25](17,24)#ps:if (if): {#if␣a}',
			'[1:25]>[1:26](24,25)#text: b',
			'[1:26]>[1:31](25,30)#ps:/if (end): {/if}',
			'[1:31]>[1:41](30,40)#ps:await:catch (await:catch): {:catch␣f}',
			'[1:41]>[1:44](40,43)i: <i>',
			'[1:44]>[1:45](43,44)#text: f',
			'[1:45]>[1:49](44,48)i: </i>',
			'[1:49]>[1:57](48,56)#ps:/await (end): {/await}',
		]);
	});

	// The tokens of the clauses are cut at their own place when the block is not at the start of the file
	test('await then catch statement, after other content (19)', () => {
		const r = parse('<p>a</p>{#await q}w{:then x}t{:catch e}c{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:5](3,4)#text: a',
			'[1:5]>[1:9](4,8)p: </p>',
			'[1:9]>[1:19](8,18)#ps:await (await): {#await␣q}',
			'[1:19]>[1:20](18,19)#text: w',
			'[1:20]>[1:29](19,28)#ps:await:then (await:then): {:then␣x}',
			'[1:29]>[1:30](28,29)#text: t',
			'[1:30]>[1:40](29,39)#ps:await:catch (await:catch): {:catch␣e}',
			'[1:40]>[1:41](39,40)#text: c',
			'[1:41]>[1:49](40,48)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, then catch, after other content (20)', () => {
		const r = parse('<p>a</p>{#await q then x}<b>t</b>{:catch e}<i>f</i>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:5](3,4)#text: a',
			'[1:5]>[1:9](4,8)p: </p>',
			'[1:9]>[1:26](8,25)#ps:await (await): {#await␣q␣then␣x}',
			'[1:26]>[1:29](25,28)b: <b>',
			'[1:29]>[1:30](28,29)#text: t',
			'[1:30]>[1:34](29,33)b: </b>',
			'[1:34]>[1:44](33,43)#ps:await:catch (await:catch): {:catch␣e}',
			'[1:44]>[1:47](43,46)i: <i>',
			'[1:47]>[1:48](46,47)#text: f',
			'[1:48]>[1:52](47,51)i: </i>',
			'[1:52]>[1:60](51,59)#ps:/await (end): {/await}',
		]);
	});

	test('await then catch statements in a block and nested (21)', () => {
		const r = parse('{#if a}{#await q}{:then x}t{/await}{/if}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:8](0,7)#ps:if (if): {#if␣a}',
			'[1:8]>[1:18](7,17)#ps:await (await): {#await␣q}',
			'[1:18]>[1:27](17,26)#ps:await:then (await:then): {:then␣x}',
			'[1:27]>[1:28](26,27)#text: t',
			'[1:28]>[1:36](27,35)#ps:/await (end): {/await}',
			'[1:36]>[1:41](35,40)#ps:/if (end): {/if}',
		]);
	});

	test('await then catch statement, an await with its own catch in the then (22)', () => {
		const r = parse('{#await p}{:then x}{#await q}{:catch e}c{/await}{:catch f}<i>f</i>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:11](0,10)#ps:await (await): {#await␣p}',
			'[1:11]>[1:20](10,19)#ps:await:then (await:then): {:then␣x}',
			'[1:20]>[1:30](19,29)#ps:await (await): {#await␣q}',
			'[1:30]>[1:40](29,39)#ps:await:catch (await:catch): {:catch␣e}',
			'[1:40]>[1:41](39,40)#text: c',
			'[1:41]>[1:49](40,48)#ps:/await (end): {/await}',
			'[1:49]>[1:59](48,58)#ps:await:catch (await:catch): {:catch␣f}',
			'[1:59]>[1:62](58,61)i: <i>',
			'[1:62]>[1:63](61,62)#text: f',
			'[1:63]>[1:67](62,66)i: </i>',
			'[1:67]>[1:75](66,74)#ps:/await (end): {/await}',
		]);
	});

	test('await catch in the head (15)', () => {
		const r = parse('{#await p catch e}<i>f</i>{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:19](0,18)#ps:await (await): {#await␣p␣catch␣e}',
			'[1:19]>[1:22](18,21)i: <i>',
			'[1:22]>[1:23](21,22)#text: f',
			'[1:23]>[1:27](22,26)i: </i>',
			'[1:27]>[1:35](26,34)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, with no content (16)', () => {
		const r = parse('{#await p then x}{/await}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:await (await): {#await␣p␣then␣x}',
			'[1:18]>[1:26](17,25)#ps:/await (end): {/await}',
		]);
	});

	test('await then in the head, the element is a child of the block (17)', () => {
		const r = parse('{#await p then x}<b>t</b>{/await}');
		const block = r.nodeList.find(n => n.nodeName === '#ps:await');
		const b = r.nodeList.find(n => n.type === 'starttag' && n.nodeName === 'b');
		expect(b.depth).toBe(1);
		expect(b.parentNodeUuid).toBe(block.uuid);
		expect(block.childNodes.filter(n => n.type === 'starttag').map(n => n.nodeName)).toStrictEqual(['b']);
	});

	// https://svelte-5-preview.vercel.app/docs/snippets
	test('snippet', () => {
		const r = parse('{#snippet name(param)}<div />{/snippet}');
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:23](0,22)#ps:snippet: {#snippet␣name(param)}',
			'[1:23]>[1:30](22,29)div: <div␣/>',
			'[1:30]>[1:40](29,39)#ps:/snippet: {/snippet}',
		]);
	});

	test('Snippets API', () => {
		const r = parse(`{#snippet figure(image)}
	<figure>
		<img
			src={image.src}
			alt={image.caption}
			width={image.width}
			height={image.height}
		/>
		<figcaption>{image.caption}</figcaption>
	</figure>
{/snippet}

{#each images as image}
	{#if image.href}
		<a href={image.href}>
			{@render figure(image)}
		</a>
	{:else}
		{@render figure(image)}
	{/if}
{/each}`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:25](0,24)#ps:snippet: {#snippet␣figure(image)}',
			'[1:25]>[2:2](24,26)#text: ⏎→',
			'[2:2]>[2:10](26,34)figure: <figure>',
			'[2:10]>[3:3](34,37)#text: ⏎→→',
			'[3:3]>[8:5](37,136)img: <img⏎→→→src={image.src}⏎→→→alt={image.caption}⏎→→→width={image.width}⏎→→→height={image.height}⏎→→/>',
			'[8:5]>[9:3](136,139)#text: ⏎→→',
			'[9:3]>[9:15](139,151)figcaption: <figcaption>',
			'[9:15]>[9:30](151,166)#ps:ExpressionTag: {image.caption}',
			'[9:30]>[9:43](166,179)figcaption: </figcaption>',
			'[9:43]>[10:2](179,181)#text: ⏎→',
			'[10:2]>[10:11](181,190)figure: </figure>',
			'[10:11]>[11:1](190,191)#text: ⏎',
			'[11:1]>[11:11](191,201)#ps:/snippet: {/snippet}',
			'[11:11]>[13:1](201,203)#text: ⏎⏎',
			'[13:1]>[13:24](203,226)#ps:each (each): {#each␣images␣as␣image}',
			'[13:24]>[14:2](226,228)#text: ⏎→',
			'[14:2]>[14:18](228,244)#ps:if (if): {#if␣image.href}',
			'[14:18]>[15:3](244,247)#text: ⏎→→',
			'[15:3]>[15:24](247,268)a: <a␣href={image.href}>',
			'[15:24]>[16:4](268,272)#text: ⏎→→→',
			'[16:4]>[16:27](272,295)#ps:RenderTag: {@render␣figure(image)}',
			'[16:27]>[17:3](295,298)#text: ⏎→→',
			'[17:3]>[17:7](298,302)a: </a>',
			'[17:7]>[18:2](302,304)#text: ⏎→',
			'[18:2]>[18:9](304,311)#ps:else (if:else): {:else}',
			'[18:9]>[19:3](311,314)#text: ⏎→→',
			'[19:3]>[19:26](314,337)#ps:RenderTag: {@render␣figure(image)}',
			'[19:26]>[20:2](337,339)#text: ⏎→',
			'[20:2]>[20:7](339,344)#ps:/if (end): {/if}',
			'[20:7]>[21:1](344,345)#text: ⏎',
			'[21:1]>[21:8](345,352)#ps:/each (end): {/each}',
		]);
	});

	test('attribute', () => {
		const r = parse('<el attr-name="value" />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:22](4,21)attr-name: attr-name="value"',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:14](4,13)name: attr-name',
				'  [1:14]>[1:14](13,13)bE: ',
				'  [1:14]>[1:15](13,14)equal: =',
				'  [1:15]>[1:15](14,14)aE: ',
				'  [1:15]>[1:16](14,15)sQ: "',
				'  [1:16]>[1:21](15,20)value: value',
				'  [1:21]>[1:22](20,21)eQ: "',
				'  isDirective: false',
				'  isDynamicValue: false',
			],
		]);
	});

	test('event directive', () => {
		const r = parse('<el on:eventname={ `abc${def}ghi` } />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:36](4,35)on:eventname: on:eventname={␣`abc${def}ghi`␣}',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:17](4,16)name: on:eventname',
				'  [1:17]>[1:17](16,16)bE: ',
				'  [1:17]>[1:18](16,17)equal: =',
				'  [1:18]>[1:18](17,17)aE: ',
				'  [1:18]>[1:19](17,18)sQ: {',
				'  [1:19]>[1:35](18,34)value: ␣`abc${def}ghi`␣',
				'  [1:35]>[1:36](34,35)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
			],
		]);
	});

	test('event directive 2', () => {
		const r = parse('<el on:eventname|modifiers = {handler} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:39](4,38)on:eventname|modifiers: on:eventname|modifiers␣=␣{handler}',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:27](4,26)name: on:eventname|modifiers',
				'  [1:27]>[1:28](26,27)bE: ␣',
				'  [1:28]>[1:29](27,28)equal: =',
				'  [1:29]>[1:30](28,29)aE: ␣',
				'  [1:30]>[1:31](29,30)sQ: {',
				'  [1:31]>[1:38](30,37)value: handler',
				'  [1:38]>[1:39](37,38)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
			],
		]);
	});

	test('event directive 3', () => {
		const r = parse('<el on:eventname />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:17](4,16)on:eventname: on:eventname',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:17](4,16)name: on:eventname',
				'  [1:17]>[1:17](16,16)bE: ',
				'  [1:17]>[1:17](16,16)equal: ',
				'  [1:17]>[1:17](16,16)aE: ',
				'  [1:17]>[1:17](16,16)sQ: ',
				'  [1:17]>[1:17](16,16)value: ',
				'  [1:17]>[1:17](16,16)eQ: ',
				'  isDirective: false',
				'  isDynamicValue: false',
			],
		]);
	});

	test('bind directive', () => {
		const r = parse('<el bind:property={variable} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:29](4,28)bind:property: bind:property={variable}',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:18](4,17)name: bind:property',
				'  [1:18]>[1:18](17,17)bE: ',
				'  [1:18]>[1:19](17,18)equal: =',
				'  [1:19]>[1:19](18,18)aE: ',
				'  [1:19]>[1:20](18,19)sQ: {',
				'  [1:20]>[1:28](19,27)value: variable',
				'  [1:28]>[1:29](27,28)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
			],
		]);
	});

	test('bind directive 2', () => {
		const r = parse('<el bind:property />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:18](4,17)bind:property: bind:property',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:18](4,17)name: bind:property',
				'  [1:18]>[1:18](17,17)bE: ',
				'  [1:18]>[1:18](17,17)equal: ',
				'  [1:18]>[1:18](17,17)aE: ',
				'  [1:18]>[1:18](17,17)sQ: ',
				'  [1:18]>[1:18](17,17)value: ',
				'  [1:18]>[1:18](17,17)eQ: ',
				'  isDirective: false',
				'  isDynamicValue: false',
			],
		]);
	});

	test('other directives', () => {
		const r = parse(`<el
	class:name={value}
	use:action={parameters}
	transition:fn
	transition:fn2={params}
	transition:fn3|local
	transition:fn4|local={params}
	transition:fade="{{ duration: 2000 }}"
	in:whoosh
	in:fn
	in:fn2={params}
	in:fn3|local
	in:fn4|local={params}
	out:fn
	out:fn2={params}
	out:fn3|local
	out:fn4|local={params}
	animate:name
	animate:name2={params}
/>`);
		const attrs = r.nodeList[0].attributes;
		expect(attrs.every(attr => (attr.type === 'attr' ? attr.isDirective : false))).toBe(false);
	});

	test('multiple class directives', () => {
		const r = parse('<el class:selected="{isSelected}" class:focused="{isFocused}" />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:34](4,33)class:selected: class:selected="{isSelected}"',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:19](4,18)name: class:selected',
				'  [1:19]>[1:19](18,18)bE: ',
				'  [1:19]>[1:20](18,19)equal: =',
				'  [1:20]>[1:20](19,19)aE: ',
				'  [1:20]>[1:21](19,20)sQ: "',
				'  [1:21]>[1:33](20,32)value: {isSelected}',
				'  [1:33]>[1:34](32,33)eQ: "',
				'  isDirective: false',
				'  isDynamicValue: true',
				'  potentialValue: isSelected',
			],
			[
				'[1:35]>[1:62](34,61)class:focused: class:focused="{isFocused}"',
				'  [1:34]>[1:35](33,34)bN: ␣',
				'  [1:35]>[1:48](34,47)name: class:focused',
				'  [1:48]>[1:48](47,47)bE: ',
				'  [1:48]>[1:49](47,48)equal: =',
				'  [1:49]>[1:49](48,48)aE: ',
				'  [1:49]>[1:50](48,49)sQ: "',
				'  [1:50]>[1:61](49,60)value: {isFocused}',
				'  [1:61]>[1:62](60,61)eQ: "',
				'  isDirective: false',
				'  isDynamicValue: true',
				'  potentialValue: isFocused',
			],
		]);
	});

	test('style directive', () => {
		const r = parse('<el style:color="red" style:background-color={bg} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:22](4,21)style:color: style:color="red"',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:16](4,15)name: style:color',
				'  [1:16]>[1:16](15,15)bE: ',
				'  [1:16]>[1:17](15,16)equal: =',
				'  [1:17]>[1:17](16,16)aE: ',
				'  [1:17]>[1:18](16,17)sQ: "',
				'  [1:18]>[1:21](17,20)value: red',
				'  [1:21]>[1:22](20,21)eQ: "',
				'  isDirective: false',
				'  isDynamicValue: false',
			],
			[
				'[1:23]>[1:50](22,49)style:background-color: style:background-color={bg}',
				'  [1:22]>[1:23](21,22)bN: ␣',
				'  [1:23]>[1:45](22,44)name: style:background-color',
				'  [1:45]>[1:45](44,44)bE: ',
				'  [1:45]>[1:46](44,45)equal: =',
				'  [1:46]>[1:46](45,45)aE: ',
				'  [1:46]>[1:47](45,46)sQ: {',
				'  [1:47]>[1:49](46,48)value: bg',
				'  [1:49]>[1:50](48,49)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
			],
		]);
	});

	test('let directive', () => {
		const r = parse('<el let:item let:index={i} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:13](4,12)let:item: let:item',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:13](4,12)name: let:item',
				'  [1:13]>[1:13](12,12)bE: ',
				'  [1:13]>[1:13](12,12)equal: ',
				'  [1:13]>[1:13](12,12)aE: ',
				'  [1:13]>[1:13](12,12)sQ: ',
				'  [1:13]>[1:13](12,12)value: ',
				'  [1:13]>[1:13](12,12)eQ: ',
				'  isDirective: false',
				'  isDynamicValue: false',
			],
			[
				'[1:14]>[1:27](13,26)let:index: let:index={i}',
				'  [1:13]>[1:14](12,13)bN: ␣',
				'  [1:14]>[1:23](13,22)name: let:index',
				'  [1:23]>[1:23](22,22)bE: ',
				'  [1:23]>[1:24](22,23)equal: =',
				'  [1:24]>[1:24](23,23)aE: ',
				'  [1:24]>[1:25](23,24)sQ: {',
				'  [1:25]>[1:26](24,25)value: i',
				'  [1:26]>[1:27](25,26)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
			],
		]);
	});

	test('shorthand', () => {
		const r = parse('<el {items} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				'[1:5]>[1:12](4,11)items: {items}',
				'  [1:4]>[1:5](3,4)bN: ␣',
				'  [1:5]>[1:5](4,4)name: ',
				'  [1:5]>[1:5](4,4)bE: ',
				'  [1:5]>[1:5](4,4)equal: ',
				'  [1:5]>[1:5](4,4)aE: ',
				'  [1:5]>[1:6](4,5)sQ: {',
				'  [1:6]>[1:11](5,10)value: items',
				'  [1:11]>[1:12](10,11)eQ: }',
				'  isDirective: false',
				'  isDynamicValue: true',
				'  potentialName: items',
			],
		]);
	});

	test('spread attributes', () => {
		const r = parse('<el { ... attrs} />');
		const attr = attributesToDebugMaps(r.nodeList[0].attributes);
		expect(attr).toStrictEqual([
			[
				//
				'[1:5]>[1:17](4,16)#spread: {␣...␣attrs}',
				'  #spread: {␣...␣attrs}',
			],
		]);
	});

	test('namespace', () => {
		const doc = parse('<div><svg><text /></svg></div>');
		expect(doc.nodeList[0].nodeName).toBe('div');
		expect(doc.nodeList[0].namespace).toBe('http://www.w3.org/1999/xhtml');
		expect(doc.nodeList[1].nodeName).toBe('svg');
		expect(doc.nodeList[1].namespace).toBe('http://www.w3.org/2000/svg');
		expect(doc.nodeList[2].nodeName).toBe('text');
		expect(doc.nodeList[2].namespace).toBe('http://www.w3.org/2000/svg');
	});

	test('namespace of a component named like svg or math', () => {
		const doc = parse('<div><Svg><g /></Svg></div>');
		expect(doc.nodeList[1].nodeName).toBe('Svg');
		expect(doc.nodeList[1].namespace).toBe('http://www.w3.org/1999/xhtml');
		expect(doc.nodeList[2].nodeName).toBe('g');
		expect(doc.nodeList[2].namespace).toBe('http://www.w3.org/1999/xhtml');
	});

	test.each([
		['single root <g>', '<g foo="1" fill="nope"></g>', [['g', 'svg']]],
		[
			'multiple SVG-only roots',
			'<g><path d="M0 0" /></g><circle cx="1" cy="1" r="1" />',
			[
				['g', 'svg'],
				['path', 'svg'],
				['circle', 'svg'],
			],
		],
		[
			'foreignObject switches back to HTML',
			'<g><foreignObject><div></div></foreignObject></g>',
			[
				['g', 'svg'],
				['foreignObject', 'svg'],
				['div', 'xhtml'],
			],
		],
		[
			'ignores top-level script, style, and svelte:head',
			'<script>let x = 1;</script><svelte:head><meta name="description" content="d" /></svelte:head><g foo="1"></g><style>g {}</style>',
			[
				['meta', 'xhtml'],
				['g', 'svg'],
			],
		],
		[
			'control flow blocks with SVG-only roots',
			'{#if show}<g />{:else}<path />{/if}',
			[
				['g', 'svg'],
				['path', 'svg'],
			],
		],
		[
			'mixed SVG and HTML roots stay HTML',
			'<g /><div />',
			[
				['g', 'xhtml'],
				['div', 'xhtml'],
			],
		],
		['shared element <a> stays HTML', '<a href="/"></a>', [['a', 'xhtml']]],
		[
			'SVG-only root with shared <title> stays HTML',
			'<g /><title></title>',
			[
				['g', 'xhtml'],
				['title', 'xhtml'],
			],
		],
		[
			'svelte:options namespace="svg"',
			'<svelte:options namespace="svg" /><a href="/"></a><g><foreignObject><div></div></foreignObject></g>',
			[
				['a', 'svg'],
				['g', 'svg'],
				['foreignObject', 'svg'],
				['div', 'xhtml'],
			],
		],
		['svelte:options namespace={"svg"}', '<svelte:options namespace={"svg"} /><title></title>', [['title', 'svg']]],
		[
			'svelte:options namespace="svg" with SCSS style block',
			'<svelte:options namespace="svg" /><g /><style lang="scss">$c: red;</style>',
			[['g', 'svg']],
		],
		[
			'svelte:options namespace="html" overrides SVG-only inference',
			'<svelte:options namespace="html" /><g />',
			[['g', 'xhtml']],
		],
		['svelte:options namespace="mathml"', '<svelte:options namespace="mathml" /><mi>x</mi>', [['mi', 'MathML']]],
	])('root namespace: %s', (_, code, expected) => {
		const tags = parse(code)
			.nodeList.filter(node => node.type === 'starttag')
			.map(node => [node.nodeName, node.namespace.split('/').at(-1)]);
		expect(tags).toStrictEqual(expected);
	});

	test('CRLF', () => {
		const r = parse(
			`<div
>{
#if
bool
}true{/if}</div
>`.replaceAll('\n', '\r\n'),
		);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[2:2](0,7)div: <div␣⏎>',
			'[2:2]>[5:2](7,22)#ps:if (if): {␣⏎#if␣⏎bool␣⏎}',
			'[5:2]>[5:6](22,26)#text: true',
			'[5:6]>[5:11](26,31)#ps:/if (end): {/if}',
			'[5:11]>[6:2](31,39)div: </div␣⏎>',
		]);
	});
});

describe('Issues', () => {
	test('#444', () => {
		parse(`<script lang="ts">
  let count= 0
  const increment = () => {
    count += 1
  }
</script>

<button on:click={increment}>
  Clicks: {count}
</button>`);
		// No Error is success
	});

	test('#503', () => {
		const r = parse(`<nav>
	<ul>
		<li>
			<p>test</p>
			<ul>
				<li>
					<p>test</p>
					<ul>
						<li>test</li>
					</ul>
				</li>
				<li>test</li>
			</ul>
		</li>
	</ul>
</nav>`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)nav: <nav>',
			'[1:6]>[2:2](5,7)#text: ⏎→',
			'[2:2]>[2:6](7,11)ul: <ul>',
			'[2:6]>[3:3](11,14)#text: ⏎→→',
			'[3:3]>[3:7](14,18)li: <li>',
			'[3:7]>[4:4](18,22)#text: ⏎→→→',
			'[4:4]>[4:7](22,25)p: <p>',
			'[4:7]>[4:11](25,29)#text: test',
			'[4:11]>[4:15](29,33)p: </p>',
			'[4:15]>[5:4](33,37)#text: ⏎→→→',
			'[5:4]>[5:8](37,41)ul: <ul>',
			'[5:8]>[6:5](41,46)#text: ⏎→→→→',
			'[6:5]>[6:9](46,50)li: <li>',
			'[6:9]>[7:6](50,56)#text: ⏎→→→→→',
			'[7:6]>[7:9](56,59)p: <p>',
			'[7:9]>[7:13](59,63)#text: test',
			'[7:13]>[7:17](63,67)p: </p>',
			'[7:17]>[8:6](67,73)#text: ⏎→→→→→',
			'[8:6]>[8:10](73,77)ul: <ul>',
			'[8:10]>[9:7](77,84)#text: ⏎→→→→→→',
			'[9:7]>[9:11](84,88)li: <li>',
			'[9:11]>[9:15](88,92)#text: test',
			'[9:15]>[9:20](92,97)li: </li>',
			'[9:20]>[10:6](97,103)#text: ⏎→→→→→',
			'[10:6]>[10:11](103,108)ul: </ul>',
			'[10:11]>[11:5](108,113)#text: ⏎→→→→',
			'[11:5]>[11:10](113,118)li: </li>',
			'[11:10]>[12:5](118,123)#text: ⏎→→→→',
			'[12:5]>[12:9](123,127)li: <li>',
			'[12:9]>[12:13](127,131)#text: test',
			'[12:13]>[12:18](131,136)li: </li>',
			'[12:18]>[13:4](136,140)#text: ⏎→→→',
			'[13:4]>[13:9](140,145)ul: </ul>',
			'[13:9]>[14:3](145,148)#text: ⏎→→',
			'[14:3]>[14:8](148,153)li: </li>',
			'[14:8]>[15:2](153,155)#text: ⏎→',
			'[15:2]>[15:7](155,160)ul: </ul>',
			'[15:7]>[16:1](160,161)#text: ⏎',
			'[16:1]>[16:7](161,167)nav: </nav>',
		]);
	});

	test('#698', () => {
		const r = parse(`<ul>
	{#if cond === valueA}
		<li>A</li>
	{:else if cond === valueB}
		<li>B</li>
	{/if}
</ul>`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:5](0,4)ul: <ul>',
			'[1:5]>[2:2](4,6)#text: ⏎→',
			'[2:2]>[2:23](6,27)#ps:if (if): {#if␣cond␣===␣valueA}',
			'[2:23]>[3:3](27,30)#text: ⏎→→',
			'[3:3]>[3:7](30,34)li: <li>',
			'[3:7]>[3:8](34,35)#text: A',
			'[3:8]>[3:13](35,40)li: </li>',
			'[3:13]>[4:2](40,42)#text: ⏎→',
			'[4:2]>[4:28](42,68)#ps:elseif (if:elseif): {:else␣if␣cond␣===␣valueB}',
			'[4:28]>[5:3](68,71)#text: ⏎→→',
			'[5:3]>[5:7](71,75)li: <li>',
			'[5:7]>[5:8](75,76)#text: B',
			'[5:8]>[5:13](76,81)li: </li>',
			'[5:13]>[6:2](81,83)#text: ⏎→',
			'[6:2]>[6:7](83,88)#ps:/if (end): {/if}',
			'[6:7]>[7:1](88,89)#text: ⏎',
			'[7:1]>[7:6](89,94)ul: </ul>',
		]);

		expect(r.nodeList[0].childNodes[3].raw).toBe('{/if}');
		expect(r.nodeList[14].raw).toBe('{/if}');
		expect(r.nodeList[0].childNodes[3].raw).toBe(r.nodeList[14].raw);
		expect(r.nodeList[0].childNodes[3].uuid).toBe(r.nodeList[14].uuid);
	});

	test('#991', () => {
		const r = parse(`<CustomElement>
	<div>Evaluation doesn't work</div>
</CustomElement>`);
		const map = nodeListToDebugMaps(r.nodeList);
		expect(map).toStrictEqual([
			'[1:1]>[1:16](0,15)CustomElement: <CustomElement>',
			'[1:16]>[2:2](15,17)#text: ⏎→',
			'[2:2]>[2:7](17,22)div: <div>',
			"[2:7]>[2:30](22,45)#text: Evaluation␣doesn't␣work",
			'[2:30]>[2:36](45,51)div: </div>',
			'[2:36]>[3:1](51,52)#text: ⏎',
			'[3:1]>[3:17](52,68)CustomElement: </CustomElement>',
		]);
	});

	test('#991-2', () => {
		const r = parse('<div id={uid()}></div>');
		const map = nodeListToDebugMaps(r.nodeList, true);
		expect(map).toStrictEqual([
			'[1:1]>[1:17](0,16)div: <div␣id={uid()}>',
			'[1:6]>[1:16](5,15)id: id={uid()}',
			'  [1:5]>[1:6](4,5)bN: ␣',
			'  [1:6]>[1:8](5,7)name: id',
			'  [1:8]>[1:8](7,7)bE: ',
			'  [1:8]>[1:9](7,8)equal: =',
			'  [1:9]>[1:9](8,8)aE: ',
			'  [1:9]>[1:10](8,9)sQ: {',
			'  [1:10]>[1:15](9,14)value: uid()',
			'  [1:15]>[1:16](14,15)eQ: }',
			'  isDirective: false',
			'  isDynamicValue: true',
			'[1:17]>[1:23](16,22)div: </div>',
		]);
	});

	test('#991-3', () => {
		const r = parse('<div>\n<!-- It is a comment node -->\n</div>');
		const map = nodeListToDebugMaps(r.nodeList, true);
		expect(map).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[2:1](5,6)#text: ⏎',
			'[2:1]>[2:30](6,35)#comment: <!--␣It␣is␣a␣comment␣node␣-->',
			'[2:30]>[3:1](35,36)#text: ⏎',
			'[3:1]>[3:7](36,42)div: </div>',
		]);
	});

	describe('#1321 whitespaces and line breaks in block token', () => {
		test('if else', () => {
			const r = parse('{\n\t#if cond\n}...{\n\t:else\n}...{\n\t/if\n}');
			const map = nodeListToDebugMaps(r.nodeList, true);
			expect(map).toStrictEqual([
				'[1:1]>[3:2](0,13)#ps:if (if): {⏎→#if␣cond⏎}',
				'[3:2]>[3:5](13,16)#text: ...',
				'[3:5]>[5:2](16,26)#ps:else (if:else): {⏎→:else⏎}',
				'[5:2]>[5:5](26,29)#text: ...',
				'[5:5]>[7:2](29,37)#ps:/if (end): {⏎→/if⏎}',
			]);
		});
		test('each', () => {
			const r = parse('{\n\t#each expression as name\n}...{\n\t/each\n}');
			const map = nodeListToDebugMaps(r.nodeList, true);
			expect(map).toStrictEqual([
				'[1:1]>[3:2](0,29)#ps:each (each): {⏎→#each␣expression␣as␣name⏎}',
				'[3:2]>[3:5](29,32)#text: ...',
				'[3:5]>[5:2](32,42)#ps:/each (end): {⏎→/each⏎}',
			]);
		});
		test('await', () => {
			const r = parse('{\n\t#await expression\n}...{\n\t:then name\n}...{\n\t:catch name\n}...{\n\t/await\n}');
			const map = nodeListToDebugMaps(r.nodeList, true);
			expect(map).toStrictEqual([
				'[1:1]>[3:2](0,22)#ps:await (await): {⏎→#await␣expression⏎}',
				'[3:2]>[3:5](22,25)#text: ...',
				'[3:5]>[5:2](25,40)#ps:await:then (await:then): {⏎→:then␣name⏎}',
				'[5:2]>[5:5](40,43)#text: ...',
				'[5:5]>[7:2](43,59)#ps:await:catch (await:catch): {⏎→:catch␣name⏎}',
				'[7:2]>[7:5](59,62)#text: ...',
				'[7:5]>[9:2](62,73)#ps:/await (end): {⏎→/await⏎}',
			]);
		});
		test('key', () => {
			const r = parse('{\n\t#key expression\n}...{\n\t/key\n}');
			const map = nodeListToDebugMaps(r.nodeList, true);
			expect(map).toStrictEqual([
				'[1:1]>[3:2](0,20)#ps:key: {⏎→#key␣expression⏎}',
				'[3:2]>[3:5](20,23)#text: ...',
				'[3:5]>[5:2](23,32)#ps:/key: {⏎→/key⏎}',
			]);
		});
	});

	test('#1286', () => {
		const ast = parse(`{#each list as item, i (\`\${i}-\${i}\`)}
	<div>{item}</div>
{/each}`);
		const map = nodeListToDebugMaps(ast.nodeList, true);
		expect(map).toEqual([
			'[1:1]>[1:38](0,37)#ps:each (each): {#each␣list␣as␣item,␣i␣(`${i}-${i}`)}',
			'[1:38]>[2:2](37,39)#text: ⏎→',
			'[2:2]>[2:7](39,44)div: <div>',
			'[2:7]>[2:13](44,50)#ps:ExpressionTag: {item}',
			'[2:13]>[2:19](50,56)div: </div>',
			'[2:19]>[3:1](56,57)#text: ⏎',
			'[3:1]>[3:8](57,64)#ps:/each (end): {/each}',
		]);
	});

	test('#1364', () => {
		const ast = parse('<a href={`https://${host}`}></a>');
		const map = nodeListToDebugMaps(ast.nodeList, true);
		expect(map).toEqual([
			'[1:1]>[1:29](0,28)a: <a␣href={`https://${host}`}>',
			'[1:4]>[1:28](3,27)href: href={`https://${host}`}',
			'  [1:3]>[1:4](2,3)bN: ␣',
			'  [1:4]>[1:8](3,7)name: href',
			'  [1:8]>[1:8](7,7)bE: ',
			'  [1:8]>[1:9](7,8)equal: =',
			'  [1:9]>[1:9](8,8)aE: ',
			'  [1:9]>[1:10](8,9)sQ: {',
			'  [1:10]>[1:27](9,26)value: `https://${host}`',
			'  [1:27]>[1:28](26,27)eQ: }',
			'  isDirective: false',
			'  isDynamicValue: true',
			'[1:29]>[1:33](28,32)a: </a>',
		]);
	});

	test('#1432', () => {
		expect(nodeListToDebugMaps(parse('<div style={{ a: b }}></div>').nodeList, true)).toStrictEqual([
			'[1:1]>[1:23](0,22)div: <div␣style={{␣a:␣b␣}}>',
			'[1:6]>[1:22](5,21)style: style={{␣a:␣b␣}}',
			'  [1:5]>[1:6](4,5)bN: ␣',
			'  [1:6]>[1:11](5,10)name: style',
			'  [1:11]>[1:11](10,10)bE: ',
			'  [1:11]>[1:12](10,11)equal: =',
			'  [1:12]>[1:12](11,11)aE: ',
			'  [1:12]>[1:13](11,12)sQ: {',
			'  [1:13]>[1:21](12,20)value: {␣a:␣b␣}',
			'  [1:21]>[1:22](20,21)eQ: }',
			'  isDirective: false',
			'  isDynamicValue: true',
			'[1:23]>[1:29](22,28)div: </div>',
		]);
	});

	test('#1442', () => {
		const ast = parse(`<script>
	const type = 'c';
</script>

{#if type === 'a'}
	<a>a</a>
{:else if type === 'b'}
	<b>b</b>
{:else if type === 'c'}
	<c>
		{#if type === 'a'}
			<a>a</a>
		{:else if type === 'b'}
			<b>b</b>
		{:else}
			<e>e</e>
		{/if}
	</c>
{:else if type === 'd'}
	<d>d</d>
{:else}
	<e>e</e>
{/if}`);

		const map = nodeListToDebugMaps(ast.nodeList, true);
		expect(map).toEqual([
			"[1:1]>[3:10](0,37)#ps:Script: <script>⏎→const␣type␣=␣'c';⏎</script>",
			'[3:10]>[5:1](37,39)#text: ⏎⏎',
			"[5:1]>[5:19](39,57)#ps:if (if): {#if␣type␣===␣'a'}",
			'[5:19]>[6:2](57,59)#text: ⏎→',
			'[6:2]>[6:5](59,62)a: <a>',
			'[6:5]>[6:6](62,63)#text: a',
			'[6:6]>[6:10](63,67)a: </a>',
			'[6:10]>[7:1](67,68)#text: ⏎',
			"[7:1]>[7:24](68,91)#ps:elseif (if:elseif): {:else␣if␣type␣===␣'b'}",
			'[7:24]>[8:2](91,93)#text: ⏎→',
			'[8:2]>[8:5](93,96)b: <b>',
			'[8:5]>[8:6](96,97)#text: b',
			'[8:6]>[8:10](97,101)b: </b>',
			'[8:10]>[9:1](101,102)#text: ⏎',
			"[9:1]>[9:24](102,125)#ps:elseif (if:elseif): {:else␣if␣type␣===␣'c'}",
			'[9:24]>[10:2](125,127)#text: ⏎→',
			'[10:2]>[10:5](127,130)c: <c>',
			'[10:5]>[11:3](130,133)#text: ⏎→→',
			"[11:3]>[11:21](133,151)#ps:if (if): {#if␣type␣===␣'a'}",
			'[11:21]>[12:4](151,155)#text: ⏎→→→',
			'[12:4]>[12:7](155,158)a: <a>',
			'[12:7]>[12:8](158,159)#text: a',
			'[12:8]>[12:12](159,163)a: </a>',
			'[12:12]>[13:3](163,166)#text: ⏎→→',
			"[13:3]>[13:26](166,189)#ps:elseif (if:elseif): {:else␣if␣type␣===␣'b'}",
			'[13:26]>[14:4](189,193)#text: ⏎→→→',
			'[14:4]>[14:7](193,196)b: <b>',
			'[14:7]>[14:8](196,197)#text: b',
			'[14:8]>[14:12](197,201)b: </b>',
			'[14:12]>[15:3](201,204)#text: ⏎→→',
			'[15:3]>[15:10](204,211)#ps:else (if:else): {:else}',
			'[15:10]>[16:4](211,215)#text: ⏎→→→',
			'[16:4]>[16:7](215,218)e: <e>',
			'[16:7]>[16:8](218,219)#text: e',
			'[16:8]>[16:12](219,223)e: </e>',
			'[16:12]>[17:3](223,226)#text: ⏎→→',
			'[17:3]>[17:8](226,231)#ps:/if (end): {/if}',
			'[17:8]>[18:2](231,233)#text: ⏎→',
			'[18:2]>[18:6](233,237)c: </c>',
			'[18:6]>[19:1](237,238)#text: ⏎',
			"[19:1]>[19:24](238,261)#ps:elseif (if:elseif): {:else␣if␣type␣===␣'d'}",
			'[19:24]>[20:2](261,263)#text: ⏎→',
			'[20:2]>[20:5](263,266)d: <d>',
			'[20:5]>[20:6](266,267)#text: d',
			'[20:6]>[20:10](267,271)d: </d>',
			'[20:10]>[21:1](271,272)#text: ⏎',
			'[21:1]>[21:8](272,279)#ps:else (if:else): {:else}',
			'[21:8]>[22:2](279,281)#text: ⏎→',
			'[22:2]>[22:5](281,284)e: <e>',
			'[22:5]>[22:6](284,285)#text: e',
			'[22:6]>[22:10](285,289)e: </e>',
			'[22:10]>[23:1](289,290)#text: ⏎',
			'[23:1]>[23:6](290,295)#ps:/if (end): {/if}',
		]);
		const tree = nodeTreeDebugView(ast.nodeList);
		expect(tree.map(n => n?.replaceAll(/[\da-z]{8}/g, '▓'.repeat(8)))).toEqual([
			'000: [▓▓▓▓▓▓▓▓] #ps:Script(▓▓▓▓▓▓▓▓)',
			'001: [▓▓▓▓▓▓▓▓] #text(▓▓▓▓▓▓▓▓)',
			'002: [▓▓▓▓▓▓▓▓] #ps:if(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                  ┗━ a(▓▓▓▓▓▓▓▓)',
			'                  ┗━ /a(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'003: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'004: [▓▓▓▓▓▓▓▓]   a(▓▓▓▓▓▓▓▓) => /a(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'005: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'006: [▓▓▓▓▓▓▓▓]   /a(▓▓▓▓▓▓▓▓)',
			'007: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'008: [▓▓▓▓▓▓▓▓] #ps:elseif(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                  ┗━ b(▓▓▓▓▓▓▓▓)',
			'                  ┗━ /b(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'009: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'010: [▓▓▓▓▓▓▓▓]   b(▓▓▓▓▓▓▓▓) => /b(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'011: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'012: [▓▓▓▓▓▓▓▓]   /b(▓▓▓▓▓▓▓▓)',
			'013: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'014: [▓▓▓▓▓▓▓▓] #ps:elseif(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                  ┗━ c(▓▓▓▓▓▓▓▓)',
			'                  ┗━ /c(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'015: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'016: [▓▓▓▓▓▓▓▓]   c(▓▓▓▓▓▓▓▓) => /c(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #ps:if(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #ps:elseif(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #ps:else(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #ps:/if(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'017: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'018: [▓▓▓▓▓▓▓▓]     #ps:if(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                      ┗━ a(▓▓▓▓▓▓▓▓)',
			'                      ┗━ /a(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'019: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'020: [▓▓▓▓▓▓▓▓]       a(▓▓▓▓▓▓▓▓) => /a(▓▓▓▓▓▓▓▓)',
			'                        ┗━ #text(▓▓▓▓▓▓▓▓)',
			'021: [▓▓▓▓▓▓▓▓]         #text(▓▓▓▓▓▓▓▓)',
			'022: [▓▓▓▓▓▓▓▓]       /a(▓▓▓▓▓▓▓▓)',
			'023: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'024: [▓▓▓▓▓▓▓▓]     #ps:elseif(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                      ┗━ b(▓▓▓▓▓▓▓▓)',
			'                      ┗━ /b(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'025: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'026: [▓▓▓▓▓▓▓▓]       b(▓▓▓▓▓▓▓▓) => /b(▓▓▓▓▓▓▓▓)',
			'                        ┗━ #text(▓▓▓▓▓▓▓▓)',
			'027: [▓▓▓▓▓▓▓▓]         #text(▓▓▓▓▓▓▓▓)',
			'028: [▓▓▓▓▓▓▓▓]       /b(▓▓▓▓▓▓▓▓)',
			'029: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'030: [▓▓▓▓▓▓▓▓]     #ps:else(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                      ┗━ e(▓▓▓▓▓▓▓▓)',
			'                      ┗━ /e(▓▓▓▓▓▓▓▓)',
			'                      ┗━ #text(▓▓▓▓▓▓▓▓)',
			'031: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'032: [▓▓▓▓▓▓▓▓]       e(▓▓▓▓▓▓▓▓) => /e(▓▓▓▓▓▓▓▓)',
			'                        ┗━ #text(▓▓▓▓▓▓▓▓)',
			'033: [▓▓▓▓▓▓▓▓]         #text(▓▓▓▓▓▓▓▓)',
			'034: [▓▓▓▓▓▓▓▓]       /e(▓▓▓▓▓▓▓▓)',
			'035: [▓▓▓▓▓▓▓▓]       #text(▓▓▓▓▓▓▓▓)',
			'036: [▓▓▓▓▓▓▓▓]     #ps:/if(▓▓▓▓▓▓▓▓)',
			'037: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'038: [▓▓▓▓▓▓▓▓]   /c(▓▓▓▓▓▓▓▓)',
			'039: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'040: [▓▓▓▓▓▓▓▓] #ps:elseif(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                  ┗━ d(▓▓▓▓▓▓▓▓)',
			'                  ┗━ /d(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'041: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'042: [▓▓▓▓▓▓▓▓]   d(▓▓▓▓▓▓▓▓) => /d(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'043: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'044: [▓▓▓▓▓▓▓▓]   /d(▓▓▓▓▓▓▓▓)',
			'045: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'046: [▓▓▓▓▓▓▓▓] #ps:else(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'                  ┗━ e(▓▓▓▓▓▓▓▓)',
			'                  ┗━ /e(▓▓▓▓▓▓▓▓)',
			'                  ┗━ #text(▓▓▓▓▓▓▓▓)',
			'047: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'048: [▓▓▓▓▓▓▓▓]   e(▓▓▓▓▓▓▓▓) => /e(▓▓▓▓▓▓▓▓)',
			'                    ┗━ #text(▓▓▓▓▓▓▓▓)',
			'049: [▓▓▓▓▓▓▓▓]     #text(▓▓▓▓▓▓▓▓)',
			'050: [▓▓▓▓▓▓▓▓]   /e(▓▓▓▓▓▓▓▓)',
			'051: [▓▓▓▓▓▓▓▓]   #text(▓▓▓▓▓▓▓▓)',
			'052: [▓▓▓▓▓▓▓▓] #ps:/if(▓▓▓▓▓▓▓▓)',
		]);
	});

	test('#1451', () => {
		expect(parse('<div></div>').nodeList[0].elementType).toBe('html');
		expect(parse('<x-div></x-div>').nodeList[0].elementType).toBe('web-component');
		expect(parse('<Div></Div>').nodeList[0].elementType).toBe('authored');
	});

	test('#2505', () => {
		const ast = parse(`<script lang="ts">
  export let list: string[];
</script>

{#snippet func(items: string[])}
  {#each items as item}
    <div></div>
  {/each}
{/snippet}

{@render func(list)}
`);

		const map = nodeListToDebugMaps(ast.nodeList, true);
		expect(map).toEqual([
			'[1:1]>[3:10](0,57)#ps:Script: <script␣lang="ts">⏎␣␣export␣let␣list:␣string[];⏎</script>',
			'[3:10]>[5:1](57,59)#text: ⏎⏎',
			'[5:1]>[5:33](59,91)#ps:snippet: {#snippet␣func(items:␣string[])}',
			'[5:33]>[6:3](91,94)#text: ⏎␣␣',
			'[6:3]>[6:24](94,115)#ps:each (each): {#each␣items␣as␣item}',
			'[6:24]>[7:5](115,120)#text: ⏎␣␣␣␣',
			'[7:5]>[7:10](120,125)div: <div>',
			'[7:10]>[7:16](125,131)div: </div>',
			'[7:16]>[8:3](131,134)#text: ⏎␣␣',
			'[8:3]>[8:10](134,141)#ps:/each (end): {/each}',
			'[8:10]>[9:1](141,142)#text: ⏎',
			'[9:1]>[9:11](142,152)#ps:/snippet: {/snippet}',
			'[9:11]>[11:1](152,154)#text: ⏎⏎',
			'[11:1]>[11:21](154,174)#ps:RenderTag: {@render␣func(list)}',
			'[11:21]>[12:1](174,175)#text: ⏎',
		]);
	});
});

describe('<svelte:options>', () => {
	test.each([
		['before a script', '<svelte:options runes />\n<script>let a;</script>\n<p></p>', '<svelte:options runes />'],
		[
			'after a script',
			'<script>let a;</script>\n<svelte:options runes={true} />\n<p></p>',
			'<svelte:options runes={true} />',
		],
		['with an end tag', '<p></p><svelte:options></svelte:options>', '<svelte:options></svelte:options>'],
	])('%s is a block that renders nothing', (_, code, raw) => {
		const { nodeList } = parse(code);
		expect(nodeList.filter(node => node.nodeName === '#ps:SvelteOptions')).toStrictEqual([
			expect.objectContaining({ raw, renderedText: [] }),
		]);
		expect(nodeList.filter(node => node.type === 'text').every(node => node.raw.trim() === '')).toBe(true);
	});
});

// The top-level `<style>` is the CSS of the component: Svelte compiles it, so it is not markup.
// "There can only be one top-level <style> tag per component. However, it is possible to have a <style> tag
// nested inside other elements or logic blocks. In that case, the <style> tag will be inserted as-is into the
// DOM; no scoping or processing will be done on the <style> tag."
// https://svelte.dev/docs/svelte/nested-style-elements
describe('a <style> in the component', () => {
	const names = (code: string) => parse(code).nodeList.map(node => node.nodeName);

	test('the top-level one is a code block, whatever language the CSS is written in', () => {
		const code = '<style lang="scss">// c\n$c: red;</style>\n<div></div>';
		const { nodeList } = parse(code);
		expect(nodeList.map(node => node.nodeName)).toStrictEqual(['#ps:Style', '#text', 'div', 'div']);
		expect(nodeList[0].raw).toBe('<style lang="scss">// c\n$c: red;</style>');
	});

	test('the top-level one renders nothing, as a top-level <script> does not', () => {
		const { nodeList } = parse('<script>let a = 1;</script><style>p{}</style>');
		expect(nodeList).toStrictEqual([
			expect.objectContaining({ nodeName: '#ps:Script', renderedText: [] }),
			expect.objectContaining({ nodeName: '#ps:Style', renderedText: [] }),
		]);
	});

	test('the top-level one after an element is a code block too', () => {
		expect(names('<div></div>\n<style>p{}</style>')).toStrictEqual(['div', 'div', '#text', '#ps:Style']);
	});

	// The body of a raw text element (`style`, `script`) is CSS or JavaScript, so it gets no text node
	test('one nested in an element is an element, and the braces in its CSS are not a Svelte expression', () => {
		const { nodeList } = parse('<div><style>p { color: red; }</style></div>');
		expect(nodeList.map(node => node.nodeName)).toStrictEqual(['div', 'style', 'style', 'div']);
		expect(nodeList[1].raw).toBe('<style>');
		expect(nodeList[2].raw).toBe('</style>');
	});

	test('one nested in a block is an element', () => {
		expect(names('{#if x}<style>p{}</style>{/if}')).toStrictEqual(['#ps:if', 'style', 'style', '#ps:/if']);
	});

	test('the top-level one is a code block and the nested one is an element in the same component', () => {
		expect(names('<style>a{}</style>\n<div><style>b{}</style></div>')).toStrictEqual([
			'#ps:Style',
			'#text',
			'div',
			'style',
			'style',
			'div',
		]);
	});

	test('the top-level one keeps its place when a nested one precedes it', () => {
		const { nodeList } = parse('<div><style>b{}</style></div>\n<style>a{}</style>');
		expect(nodeList.map(node => node.nodeName)).toStrictEqual([
			'div',
			'style',
			'style',
			'div',
			'#text',
			'#ps:Style',
		]);
		expect(nodeList.at(-1).raw).toBe('<style>a{}</style>');
	});

	test('a custom element whose name starts with "style" is not a style element', () => {
		expect(names('<div><style-guide></style-guide></div>\n<style>a{}</style>')).toStrictEqual([
			'div',
			'style-guide',
			'style-guide',
			'div',
			'#text',
			'#ps:Style',
		]);
	});

	test('the top-level one with CRLF line breaks is a code block', () => {
		const { nodeList } = parse('<style>\r\na{}\r\n</style>\r\n<div></div>');
		expect(nodeList.map(node => node.nodeName)).toStrictEqual(['#ps:Style', '#text', 'div', 'div']);
		expect(nodeList[0].raw).toBe('<style>\r\na{}\r\n</style>');
	});

	test('one in <svelte:head> is nested, so it is an element', () => {
		expect(names('<svelte:head><style>a{}</style></svelte:head>').slice(1, 3)).toStrictEqual(['style', 'style']);
	});

	test('a `<style` in a comment is not a style element', () => {
		expect(names('<!-- <style -->\n<div></div>')).toStrictEqual(['#comment', '#text', 'div', 'div']);
		expect(names('<!-- <style>a{}</style> -->\n<style>b{}</style>')).toStrictEqual([
			'#comment',
			'#text',
			'#ps:Style',
		]);
	});

	test('a `<style` in a script is not a style element', () => {
		expect(names(`<script>const s = '<style>';</script>\n<div></div>`)).toStrictEqual([
			'#ps:Script',
			'#text',
			'div',
			'div',
		]);
	});

	test('a `<style` in an attribute value is text, not a style block', () => {
		const code = '<div title="<style>"></div>\n<style>a{}</style>';
		expect(() => parse(code)).not.toThrow();
		expect(names(code)).toStrictEqual(['div', 'div', '#text', '#ps:Style']);
	});

	test('a `<style` in an attribute value with top-level scss still parses', () => {
		const code = '<div title="<style>"></div>\n<style lang="scss">$c: red;</style>';
		expect(() => parse(code)).not.toThrow();
		expect(names(code)).toStrictEqual(['div', 'div', '#text', '#ps:Style']);
	});

	test('a `<style` in an expression is text, not a style block', () => {
		const code = '<div>{"<style>"}</div>\n<style>a{}</style>';
		expect(() => parse(code)).not.toThrow();
		expect(names(code)).toStrictEqual(['div', '#ps:ExpressionTag', 'div', '#text', '#ps:Style']);
	});

	test('a `<style` in an expression with top-level scss still parses', () => {
		const code = '<div>{"<style>"}</div>\n<style lang="scss">$c: red;</style>';
		expect(() => parse(code)).not.toThrow();
		expect(names(code)).toStrictEqual(['div', '#ps:ExpressionTag', 'div', '#text', '#ps:Style']);
	});

	test('a `<script` in a comment is not a script, so the style after it is still found', () => {
		expect(names('<!-- <script> -->\n<style>a{}</style>\n<div><style>b{}</style></div>')).toStrictEqual([
			'#comment',
			'#text',
			'#ps:Style',
			'#text',
			'div',
			'style',
			'style',
			'div',
		]);
	});

	test('a `<style` that the source cuts off is a syntax error of the source, not of a mask', () => {
		expect(() => parse('<div></div>\n<style')).toThrowError(
			'Unexpected end of input\nhttps://svelte.dev/e/unexpected_eof\n1: <div></div>\n2: <style',
		);
	});

	test('parsing again does not carry the top-level one of the previous source', () => {
		parse('<style>a{}</style>\n<div></div>');
		expect(names('<div><style>b{}</style></div>')).toStrictEqual(['div', 'style', 'style', 'div']);
	});
});

describe('a leading BOM', () => {
	test('the BOM is skipped and the offsets count it as one character', () => {
		const doc = parse('\uFEFF<div><p>x</p></div>');

		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:2](0,1)#text: ␣',
			'[1:2]>[1:7](1,6)div: <div>',
			'[1:7]>[1:10](6,9)p: <p>',
			'[1:10]>[1:11](9,10)#text: x',
			'[1:11]>[1:15](10,14)p: </p>',
			'[1:15]>[1:21](14,20)div: </div>',
		]);
	});

	test('a syntax error on the first line is reported at the column that counts the BOM', () => {
		expect(() => parse('<div>{#if}</div>')).toThrow(expect.objectContaining({ line: 1, col: 10 }));
		expect(() => parse('\uFEFF<div>{#if}</div>')).toThrow(expect.objectContaining({ line: 1, col: 11 }));
	});
});

test('follows the integration points of the HTML parser, which reads the HTML string of the template', () => {
	expect(parser.integrationPoints).toBe('html');
});

describe('a special element', () => {
	const rawsOf = (code: string) => parse(code).nodeList.map(node => node.raw);

	// The raw of the block is the whole element, so its end tag is no text
	test.each([
		['<script>x</script>', ['<script>', '</script>']],
		['<style>a{}</style>', ['<style>', '</style>']],
		['<meta>', ['<meta>']],
		['\n<meta>\n', ['\n', '<meta>', '\n']],
		['', []],
	])('has no end tag in the texts in it and after it: `title` before %j', (after, raws) => {
		const code = `<svelte:head><title>a</title>${after}</svelte:head>`;
		expect(rawsOf(code)).toStrictEqual([code, '<title>a</title>', 'a', ...raws]);
	});

	test.each([
		[
			'<svelte:element this="b">a {b}</svelte:element>',
			['<svelte:element this="b">', 'a ', '{b}', '</svelte:element>'],
		],
		[
			'<svelte:element this="b"><i>a</i></svelte:element>',
			['<svelte:element this="b">', '<i>', 'a', '</i>', '</svelte:element>'],
		],
		['<svelte:fragment>a</svelte:fragment>', ['<svelte:fragment>a</svelte:fragment>', 'a']],
	])('has only its children in it: %s', (code, raws) => {
		expect(rawsOf(`${code}\n<p>x</p>`)).toStrictEqual([...raws, '\n', '<p>', 'x', '</p>']);
	});
});
