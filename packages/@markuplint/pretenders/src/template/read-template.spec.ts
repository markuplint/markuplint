import type { Framework } from './analyze-script.js';

import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { templateScanner } from './index.js';

const cwd = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', 'template');

/**
 * What the scanner says of the component `X`, beside the other components of the same language that are given.
 */
async function scan(framework: Framework, source: string, others: Readonly<Record<string, string>> = {}) {
	const toFile = (name: string) => path.join(cwd, `${name}.${framework}`);
	const files = Object.entries({ X: source, ...others });
	const pretenders = await templateScanner(
		files.map(([name]) => toFile(name)),
		{ cwd, sources: new Map(files.map(([name, code]) => [normalizePath(toFile(name)), code])) },
	);
	return pretenders.find(({ selector }) => selector === 'X')?.as;
}

const vue = (template: string, script = '') =>
	`${script && `<script setup>${script}</script>`}<template>${template}</template>`;
const svelte = (template: string, script = '') => `${script && `<script>${script}</script>`}${template}`;
const astro = (template: string, script = '') => `---\n${script}\n---\n${template}`;

const slot = { slot: true };
const unknown = { dynamic: true };

describe('the root of the component', () => {
	test.each([
		['vue', vue('<ul v-if="a"><slot /></ul><ul v-else class="b"><slot /></ul>')],
		['svelte', svelte('{#if a}<ul><slot /></ul>{:else}<ul class="b"><slot /></ul>{/if}')],
		['astro', astro('{a ? <ul><slot /></ul> : <ul class="b"><slot /></ul>}')],
	] as const)(
		'[%s] an element that every branch has is the root, with what the branches agree on',
		async (ext, source) => {
			expect(await scan(ext, source)).toStrictEqual({
				element: 'ul',
				slots: true,
				...(ext === 'vue' ? { inheritAttrs: true } : {}),
				dynamicAttrs: true,
			});
		},
	);

	test.each([
		['vue', vue('<a v-if="a"><slot /></a><button v-else><slot /></button>')],
		['svelte', svelte('{#if a}<a href="/"><slot /></a>{:else}<button><slot /></button>{/if}')],
		['astro', astro('{a ? <a href="/"><slot /></a> : <button><slot /></button>}')],
	] as const)('[%s] a component with another root in each branch is not described', async (ext, source) => {
		expect(await scan(ext, source)).toBeUndefined();
	});

	test.each([
		['vue', vue('<ul v-if="a"><slot /></ul><slot v-else />')],
		['vue', vue('<component :is="a" v-if="a"><slot /></component><ul v-else><slot /></ul>')],
		['vue', vue('<ul v-if="a"><slot /></ul>')],
		['svelte', svelte('{#if a}<ul><slot /></ul>{:else}<slot />{/if}')],
		['svelte', svelte('{#if a}<ul><slot /></ul>{/if}')],
		['astro', astro('{a && <ul><slot /></ul>}')],
	] as const)(
		'[%s] a branch whose root is not known does not decide which element it is: %s',
		async (ext, source) => {
			expect(await scan(ext, source)).toMatchObject({ element: 'ul', slots: true });
		},
	);

	test.each([
		['vue', vue('<slot v-if="$slots.default" /><p v-else>a</p>')],
		['vue', vue('<p v-if="a">a</p><div v-else-if="b">b</div><slot v-else />')],
		['svelte', svelte('{#if children}{@render children()}{:else}<p>a</p>{/if}', 'let { children } = $props();')],
		['svelte', svelte('{#if a}<slot />{:else}<p>a</p>{/if}')],
		['astro', astro('{Astro.slots.has("default") ? <slot /> : <p>a</p>}')],
	] as const)(
		'[%s] what is given is in no element of the component when only the other branches have one: %s',
		async (ext, source) => {
			expect(await scan(ext, source)).toStrictEqual({
				element: '#fragment',
				slots: true,
				contents: [unknown, slot],
			});
		},
	);

	test.each([
		['vue', vue('<dt>a</dt><dd><slot /></dd>'), []],
		['svelte', svelte('<dt>a</dt> <dd><slot /></dd>'), [{ text: ' ' }]],
		['astro', astro('<dt>a</dt> <dd><slot /></dd>'), [{ text: ' ' }]],
	] as const)(
		'[%s] one with several roots is a fragment, which inherits no attributes',
		async (ext, source, between) => {
			expect(await scan(ext, source)).toStrictEqual({
				element: '#fragment',
				slots: [{ element: 'dd' }],
				contents: [
					{ element: 'dt', contents: [{ text: 'a' }] },
					...between,
					{ element: 'dd', contents: [slot] },
				],
			});
		},
	);

	test.each([
		['vue', vue('<li v-for="i in 3"><slot /></li>')],
		['svelte', svelte('{#each a as b}<li><slot /></li>{/each}')],
		['astro', astro('{a.map(b => <li><slot /></li>)}')],
		['astro', astro('{a.map(function (b) { return <li><slot /></li>; })}')],
		['astro', astro('{a.map(b => (() => <li><slot /></li>)())}')],
	] as const)('[%s] one that is a loop is a fragment of elements that may be absent: %s', async (ext, source) => {
		expect(await scan(ext, source)).toStrictEqual({
			element: '#fragment',
			slots: [{ element: 'li' }],
			contents: [{ element: 'li', optional: true, contents: [slot] }],
		});
	});

	test.each([
		['a function that is called where it is written', '{(() => <ul><slot /></ul>)()}'],
		['the other side of ||', '{a || <ul><slot /></ul>}'],
		['the other side of ??', '{a ?? <ul><slot /></ul>}'],
		['the last of a sequence', '{(a, <ul><slot /></ul>)}'],
	])('[astro] %s is the root itself', async (_, template) => {
		expect(await scan('astro', astro(template))).toStrictEqual({ element: 'ul', slots: true });
	});

	test('[astro] a comment beside the root is none', async () => {
		expect(await scan('astro', astro('{/* a */}\n<ul><slot /></ul>'))).toStrictEqual({
			element: 'ul',
			slots: true,
		});
	});

	test('[svelte] a value beside the root is one', async () => {
		expect(await scan('svelte', svelte('{a}<ul></ul>'))).toMatchObject({
			element: '#fragment',
			contents: [unknown, { element: 'ul' }],
		});
	});
});

describe('texts and code', () => {
	test.each([
		['vue', vue("<p>a {{ 'b' }}{{ `c` }}{{ null }} {{ 1 }}</p>"), [{ text: 'a bc 1' }]],
		['svelte', svelte("<p>a {'b'}{`c`}{null} {1}</p>"), [{ text: 'a bc 1' }]],
		['astro', astro("<p>a {'b'}{`c`}{null} {1}</p>"), [{ text: 'a bc 1' }]],
		['svelte', svelte("<p>{'a', 'b'}</p>"), [{ text: 'b' }]],
		['astro', astro("<p>{'a', 'b'}</p>"), [{ text: 'b' }]],
	] as const)('[%s] a literal is the text that it renders', async (ext, source, contents) => {
		expect(await scan(ext, source)).toMatchObject({ element: 'p', contents });
	});

	test.each([
		['vue', vue('<p>{{ a }}</p>')],
		['vue', vue("<p>{{ a ? 'b' : 'c' }}</p>")],
		['vue', vue('<p>{{ false }}</p>')],
		['vue', vue("<p>{{ 'a', 'b' }}</p>")],
		['vue', vue('<p v-html="a"></p>')],
		['svelte', svelte('<p>{a}</p>')],
		['svelte', svelte('<p>{true}</p>')],
		['svelte', svelte('<p>{@html a}</p>')],
		['astro', astro('<p>{a}</p>')],
		['astro', astro('<p set:html={a} />')],
	] as const)('[%s] what the template does not tell is unknown: %s', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({ element: 'p', contents: [unknown] });
	});

	test('[astro] a boolean renders nothing', async () => {
		expect(await scan('astro', astro('<p>{true}{false}<b>{undefined}</b></p>'))).toStrictEqual({
			element: 'p',
			slots: null,
			contents: [{ element: 'b', contents: [] }],
		});
	});

	test.each([
		['vue', vue('<ul><li v-if="a">b</li><li v-else class="c">b</li></ul>')],
		['svelte', svelte('<ul>{#if a}<li>b</li>{:else}<li class="c">b</li>{/if}</ul>')],
		['astro', astro('<ul>{a ? <li>b</li> : <li class="c">b</li>}</ul>')],
	] as const)('[%s] what the branches of a condition have in common is told', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({
			contents: [
				{
					element: 'li',
					attrs: [{ name: 'class', value: unknown }],
					contents: [{ text: 'b' }],
				},
			],
		});
	});

	test.each([
		['vue', vue('<ul><li v-for="a in b">c</li></ul>')],
		['svelte', svelte('<ul>{#each b as a}<li>c</li>{/each}</ul>')],
		['astro', astro('<ul>{b.map(a => <li>c</li>)}</ul>')],
	] as const)('[%s] what a loop renders may be absent', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({ contents: [unknown] });
	});
});

describe('the children and the named slots', () => {
	test.each([
		['vue', vue('<ul><li v-if="a"><slot /></li></ul>')],
		['svelte', svelte('<ul>{#if a}<li><slot /></li>{/if}</ul>')],
		['astro', astro('<ul>{a && <li><slot /></li>}</ul>')],
	] as const)('[%s] an element of a condition stays for the children that are in it', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({
			slots: [{ element: 'li' }],
			contents: [{ element: 'li', optional: true, contents: [slot] }],
		});
	});

	test.each([
		['vue', vue('<button><slot>a</slot></button>')],
		['svelte', svelte('<button><slot>a</slot></button>')],
		['astro', astro('<button><slot>a</slot></button>')],
	] as const)('[%s] what a slot holds is rendered when nothing is given to it', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({ slots: true, contents: [unknown, slot] });
	});

	test.each([
		['vue', vue('<ul><slot name="a" /></ul>')],
		['svelte', svelte('<ul><slot name="a" /></ul>')],
		['svelte', svelte('<ul>{@render a()}</ul>', 'let { a } = $props();')],
		['astro', astro('<ul><slot name="a" /></ul>')],
		['vue', vue('<ul><slot :name="a" /></ul>')],
		['astro', astro('<ul><slot name={a} /></ul>')],
	] as const)('[%s] a named slot is no place of the children: %s', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({ slots: null, contents: [unknown] });
	});

	test.each([
		['vue', vue('<ul><slot name="a"><slot /></slot></ul>')],
		['svelte', svelte('<ul><slot name="a"><slot /></slot></ul>')],
		['astro', astro('<ul><slot name="a"><slot /></slot></ul>')],
	] as const)('[%s] the children are in a named slot that nothing is given to', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({ slots: true, contents: [unknown, slot] });
	});

	test.each([
		'{@render children()}',
		'{@render children?.()}',
		'{@render (a ? children : children)?.()}',
		'{@render props.children()}',
		'{@render body()}',
	])('[svelte] %s is where the children are', async tag => {
		expect(
			await scan(
				'svelte',
				svelte(`<p>${tag}</p>`, 'const props = $props(); let { children, children: body } = $props();'),
			),
		).toMatchObject({ slots: true });
	});

	test.each([
		['a variable of the script', '{@render children()}', 'const children = a;'],
		['a parameter of a snippet', '{#snippet b(children)}{@render children()}{/snippet}{@render b(a)}', ''],
		[
			'a parameter with another letter than those of ASCII',
			'{#snippet b(é)}{@render é()}{/snippet}{@render b(a)}',
			'let { children: é } = $props();',
		],
		['an item of a loop', '{#each a as children}{@render children()}{/each}', ''],
		['a call of a call', '{@render children()()}', ''],
		['a member of the children', '{@render props.children.a()}', 'let props = $props();'],
		['an object that is not the props', '{@render a.children()}', ''],
	])('[svelte] %s is not the children', async (_, tag, script) => {
		expect(await scan('svelte', svelte(`<p>${tag}</p>`, script))).toMatchObject({
			slots: null,
			contents: [unknown],
		});
	});

	test('[svelte] the children with a default are rendered in place of it', async () => {
		expect(
			await scan('svelte', svelte('<p>{@render children()}</p>', 'let { children = a } = $props();')),
		).toMatchObject({ slots: true, contents: [unknown, slot] });
	});
});

describe('components in the template', () => {
	test('[vue] a component that nothing describes stays only for the children that it is given', async () => {
		expect(
			await scan('vue', vue('<ul><Row><slot /></Row><Row>a</Row><row-item><slot /></row-item></ul>')),
		).toMatchObject({
			slots: [{ element: 'Row' }, { element: 'RowItem' }],
			contents: [
				{ element: 'Row', contents: [unknown, slot] },
				unknown,
				{ element: 'RowItem', contents: [unknown, slot] },
			],
		});
	});

	const list = '<div><h2>a</h2><ul><slot name="items" /></ul></div>';
	const listOfSnippets = '<div><h2>a</h2><ul>{@render items()}</ul></div>';
	test.each([
		['vue', vue('<List><template #items><slot /></template></List>', "import List from './List.vue';"), vue(list)],
		[
			'vue',
			vue('<List><template #listItems.all><slot /></template></List>', "import List from './List.vue';"),
			vue(list.replace('items', 'listItems.all')),
		],
		[
			'svelte',
			svelte(
				'<List><svelte:fragment slot="items"><slot /></svelte:fragment></List>',
				"import List from './List.svelte';",
			),
			svelte(list),
		],
		[
			'svelte',
			svelte(
				'<List>{#snippet items()}{@render children()}{/snippet}</List>',
				"import List from './List.svelte'; let { children } = $props();",
			),
			svelte(listOfSnippets, 'let { items } = $props();'),
		],
		[
			'astro',
			astro('<List><Fragment slot="items"><slot /></Fragment></List>', "import List from './List.astro';"),
			astro(list),
		],
	] as const)(
		'[%s] what is passed to a named slot of the root is where that slot is: %s',
		async (ext, source, List) => {
			expect(await scan(ext, source, { List })).toStrictEqual({
				element: 'div',
				slots: [{ element: 'ul' }],
				contents: [
					{ element: 'h2', contents: [{ text: 'a' }] },
					{ element: 'ul', contents: [slot] },
				],
				...(ext === 'vue' ? { inheritAttrs: true } : {}),
			});
		},
	);

	const frame = '<div><slot name="head" /><ul><slot /></ul></div>';
	const h2 = { element: 'h2', contents: [{ text: 'a' }] };
	test.each([
		[
			'vue',
			vue(
				'<List><template v-if="a" #head><h2>a</h2></template><template v-else #head><h2>a</h2></template><li>b</li></List>',
				"import List from './List.vue';",
			),
			vue(frame),
			[h2],
		],
		[
			'vue',
			vue(
				'<List><template v-if="a" #head><h2>a</h2></template><li>b</li></List>',
				"import List from './List.vue';",
			),
			vue(frame),
			[unknown],
		],
		[
			'vue',
			vue(
				'<List><template v-for="a in b" #head><h2>a</h2></template><li>b</li></List>',
				"import List from './List.vue';",
			),
			vue(frame),
			[unknown],
		],
		[
			'vue',
			vue(
				'<List><template #head="{ label }"><h2 :title="label">a</h2></template><li>b</li></List>',
				"import List from './List.vue'; defineProps(['label']);",
			),
			vue(frame),
			[{ ...h2, attrs: [{ name: 'title', value: { expression: 'label' } }] }],
		],
		[
			'astro',
			astro('<List>{a && <h2 slot="head">a</h2>}<li>b</li></List>', "import List from './List.astro';"),
			astro(frame),
			[unknown],
		],
		[
			'astro',
			astro(
				'<List>{a ? <h2 slot="head">a</h2> : <h2 slot="head">a</h2>}<li>b</li></List>',
				"import List from './List.astro';",
			),
			astro(frame),
			[h2],
		],
	] as const)('[%s] what is passed to a slot stays in its condition: %s', async (ext, source, List, head) => {
		expect(await scan(ext, source, { List })).toMatchObject({
			contents: [...head, { element: 'ul', contents: [{ element: 'li', contents: [{ text: 'b' }] }] }],
		});
	});

	test('[astro] code that has no element for a slot is no content of it', async () => {
		const source = astro('<List><h2 slot="head">a</h2>{b(<li>b</li>)}</List>', "import List from './List.astro';");
		expect(await scan('astro', source, { List: astro(frame) })).toMatchObject({
			contents: [h2, { element: 'ul', contents: [unknown] }],
		});
	});

	test('[vue] what is passed to a named slot of a root that nothing describes is somewhere in it', async () => {
		expect(await scan('vue', vue('<List><template #items><li><slot /></li></template></List>'))).toStrictEqual({
			element: 'List',
			slots: [{ element: 'li' }],
			contents: [unknown, { element: 'li', contents: [slot] }],
			inheritAttrs: true,
		});
	});
});

describe('attributes', () => {
	test('[vue] the root takes the attributes that are not declared props, by either spelling of the name', async () => {
		expect(
			await scan('vue', vue('<input />', "defineProps(['myLabel', 'max-size']); defineModel();")),
		).toMatchObject({
			inheritAttrs: true,
			omitInheritedAttrs: ['myLabel', 'my-label', 'maxSize', 'max-size', 'modelValue', 'model-value'],
		});
	});

	test.each([
		['a type that is declared elsewhere', '<script setup lang="ts">defineProps<Props>();</script>'],
		['the Options API', "<script>export default { props: ['label'] };</script>"],
	])('[vue] props that the script does not tell (%s) leave the attributes unknown', async (_, script) => {
		const pretender = await scan('vue', `${script}<template><p><b v-bind="$attrs" /></p></template>`);
		expect(pretender).not.toHaveProperty('inheritAttrs');
		expect(pretender).toMatchObject({ contents: [{ element: 'b', dynamicAttrs: true }] });
	});

	test('[vue] inheritAttrs: false leaves them to the element that binds them', async () => {
		expect(
			await scan(
				'vue',
				vue('<label><input v-bind="$attrs" /></label>', 'defineOptions({ inheritAttrs: false });'),
			),
		).toStrictEqual({ element: 'label', slots: null, contents: [{ element: 'input', inheritAttrs: true }] });
	});

	test.each([
		['svelte', svelte('<p><b {...rest} /></p>', 'let { a, b: c, ...rest } = $props();')],
		['astro', astro('<p><b {...rest} /></p>', 'const { a, b: c, ...rest } = Astro.props;')],
	] as const)(
		'[%s] an element that the rest of the props is spread on does not get those that are taken',
		async (ext, source) => {
			expect(await scan(ext, source)).toMatchObject({
				contents: [{ element: 'b', inheritAttrs: true, omitInheritedAttrs: ['a', 'b'] }],
			});
		},
	);

	test.each([
		['svelte', svelte('<p>{#each a as rest}<b {...rest}><slot /></b>{/each}</p>', 'let { ...rest } = $props();')],
		['astro', astro('<p>{a.map(rest => <b {...rest}><slot /></b>)}</p>', 'const { ...rest } = Astro.props;')],
		['vue', vue('<p><b v-for="a in b" v-bind="a"><slot /></b></p>')],
	] as const)('[%s] any other object that is spread leaves them unknown', async (ext, source) => {
		const pretender = await scan(ext, source);
		expect(pretender).toMatchObject({ contents: [{ element: 'b', dynamicAttrs: true }] });
		expect(JSON.stringify(pretender)).not.toContain('"b","inheritAttrs"');
	});

	test.each([
		['vue', vue('<ul><li v-for="label in a" :title="label"><slot /></li></ul>', "defineProps(['label']);")],
		[
			'svelte',
			svelte('<ul>{#each a as label}<li title={label}><slot /></li>{/each}</ul>', 'let { label } = $props();'),
		],
		[
			'astro',
			astro('<ul>{a.map(label => <li title={label}><slot /></li>)}</ul>', 'const { label } = Astro.props;'),
		],
		[
			'astro',
			astro('<ul>{a.map(({ label }) => <li title={label}><slot /></li>)}</ul>', 'const { label } = Astro.props;'),
		],
		[
			'astro',
			astro(
				'<ul>{a.map(b => { const label = b; return <li title={label}><slot /></li>; })}</ul>',
				'const { label } = Astro.props;',
			),
		],
		['vue', vue('<List><li v-for="label in a" :title="label"><slot /></li></List>', "defineProps(['label']);")],
	] as const)('[%s] a name that the template declares is not the prop', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({
			contents: [{ element: 'li', attrs: [{ name: 'title', value: { expression: 'label' } }] }],
		});
	});

	test.each([
		['svelte', svelte('{#each a as label}<li title={label}><slot /></li>{/each}', 'let { label } = $props();')],
		['astro', astro('{a.map(label => <li title={label}><slot /></li>)}', 'const { label } = Astro.props;')],
	] as const)('[%s] a name that the template declares around the root is not the prop', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({
			contents: [{ element: 'li', attrs: [{ name: 'title', value: { expression: 'label' } }] }],
		});
	});

	test.each([
		['svelte', svelte('{#await a then label}<p title={label}><slot /></p>{/await}', 'let { label } = $props();')],
		['astro', astro('{(label => <p title={label}><slot /></p>)(a)}', 'const { label } = Astro.props;')],
	] as const)('[%s] nor one around a root that is rendered once', async (ext, source) => {
		expect(await scan(ext, source)).toMatchObject({
			element: 'p',
			attrs: [{ name: 'title', value: { expression: 'label' } }],
		});
	});

	test('[astro] a name that the code only refers to is the prop', async () => {
		expect(
			await scan('astro', astro('<p>{href && <a href={href}><slot /></a>}</p>', 'const { href } = Astro.props;')),
		).toMatchObject({
			contents: [{ element: 'a', attrs: [{ name: 'href', value: { fromAttr: 'href', omitIfMissing: true } }] }],
		});
	});

	test('[vue] a void element holds nothing, and nothing is told of it', async () => {
		expect(await scan('vue', vue('<p><img alt="a"></p>'))).toMatchObject({
			contents: [{ element: 'img', attrs: [{ name: 'alt', value: 'a' }] }],
		});
	});
});

describe('a component whose name the file declares', () => {
	const Icon = { vue: vue('<button><slot /></button>'), svelte: '<button></button>', astro: '<button></button>' };
	const elementOf = async (framework: Framework, source: string) => {
		const as = await scan(framework, source, { Icon: Icon[framework] });
		return typeof as === 'string' ? as : as?.element;
	};

	test.each([
		['vue', vue('<Icon />', 'const Icon = icons[kind]')],
		['vue', vue('<icon />', 'const { icon } = icons')],
		['vue', vue('<Icon />', 'const { Icon } = defineProps(["Icon"])')],
		['svelte', svelte('<Icon />', 'const Icon = icons[kind]')],
		['svelte', svelte('<Icon />', 'let { icon: Icon } = $props()')],
		['svelte', svelte('{#if a}{@const Icon = icons[kind]}<Icon />{/if}')],
		['svelte', svelte('{#await a then Icon}<Icon />{/await}', "import Icon from './Icon.svelte'")],
		['astro', astro('<Icon />', 'const Icon = icons[kind]')],
		['astro', astro('<Icon />', 'const { icon: Icon } = Astro.props')],
	] as const)('[%s] is not the one of another file: %s', async (framework, source) => {
		expect(await elementOf(framework, source)).toMatch(/^icon$/i);
	});

	test.each([
		['vue', vue('<Icon />')],
		['vue', vue('<Icon />', "import Icon from './Icon.vue'")],
		['vue', vue('<icon />', "import Icon from './Icon.vue'; defineProps(['icon'])")],
		['vue', vue('<Icon />', "const Icon = defineAsyncComponent(() => import('./Icon.vue'))")],
		['svelte', svelte('<Icon />', "import Icon from './Icon.svelte'")],
		['astro', astro('<Icon />', "import Icon from './Icon.astro'")],
	] as const)('[%s] is the one that is imported or registered: %s', async (framework, source) => {
		expect(await elementOf(framework, source)).toBe('button');
	});
});
