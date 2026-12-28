/**
 * The table and the examples of "Directives and attributes of frameworks" in `website/docs/guides/selectors.md`:
 * a selector names an attribute as the DOM does, not as the template writes it.
 */
import { describe, test, expect } from 'vitest';

import { mlTest } from './testing-tool/index.js';

const VUE = { parser: '@markuplint/vue-parser', spec: '@markuplint/vue-spec' };
const ALPINE = { parser: '@markuplint/alpine-parser', spec: '@markuplint/alpine-spec' };
const HTMX = { parser: '@markuplint/html-parser', spec: '@markuplint/htmx-spec' };
const REACT = { parser: '@markuplint/jsx-parser', spec: '@markuplint/react-spec' };
const SVELTE = { parser: '@markuplint/svelte-parser', spec: '@markuplint/svelte-spec' };
const ASTRO = { parser: '@markuplint/astro-parser', spec: undefined };

interface Framework {
	readonly parser: string;
	readonly spec: string | undefined;
}

/** The probe is not `require-attr`, which reports nothing on an element with a spread attribute, matched or not. */
async function matches({ parser, spec }: Framework, source: string, selector: string) {
	const { violations } = await mlTest(source, {
		parser: { '.*': parser },
		...(spec && { specs: { '.*': spec } }),
		nodeRules: [{ selector, rules: { 'require-element': ['x-probe'] } }],
	});
	expect(violations.filter(({ ruleId }) => ruleId !== 'require-element')).toStrictEqual([]);
	return violations.length > 0;
}

describe('an attribute is selected by its name in the DOM', () => {
	test.each([
		['Vue', '<template><button @click="f">a</button></template>', '[onclick]', VUE],
		['Vue', '<template><button v-on:click="f">a</button></template>', '[onclick]', VUE],
		['Vue', '<template><button @click.prevent="f">a</button></template>', '[onclick]', VUE],
		['Vue', '<template><p :title="t">a</p></template>', '[title]', VUE],
		['Vue', '<template><p v-bind:title="t">a</p></template>', '[title]', VUE],
		['Alpine.js', '<button @click="f">a</button>', '[onclick]', ALPINE],
		['Alpine.js', '<button x-on:click="f">a</button>', '[onclick]', ALPINE],
		['Alpine.js', '<button @click.prevent="f">a</button>', '[onclick]', ALPINE],
		['Alpine.js', '<p :title="t">a</p>', '[title]', ALPINE],
		['Alpine.js', '<p x-bind:title="t">a</p>', '[title]', ALPINE],
		['htmx', '<button hx-on:click="f">a</button>', '[onclick]', HTMX],
		['htmx', '<button data-hx-on:click="f">a</button>', '[onclick]', HTMX],
		['htmx', '<button data-hx-on-click="f">a</button>', '[onclick]', HTMX],
		['React', '<p className="a">a</p>', '[class]', REACT],
		['React', '<p className="a">a</p>', '.a', REACT],
		['React', '<label htmlFor="a">a</label>', '[for]', REACT],
		['React', '<Foo className="a">a</Foo>', '[class]', REACT],
		['React', '<Foo tabIndex="1">a</Foo>', '[tabindex]', REACT],
		['Svelte', '<p class:a={b}>a</p>', '[class]', SVELTE],
		['Svelte', '<input bind:value={a}>', '[value]', SVELTE],
		['Astro', '<p class:list={["a"]}>a</p>', '[class]', ASTRO],
	])('%s: %s matches %s', async (_, source, selector, framework) => {
		expect(await matches(framework, source, selector)).toBe(true);
	});

	test.each([
		['Vue', '<template><button @click="f">a</button></template>', String.raw`[\@click]`, VUE],
		['Vue', '<template><p :title="t">a</p></template>', String.raw`[\:title]`, VUE],
		['Alpine.js', '<button @click="f">a</button>', String.raw`[\@click]`, ALPINE],
		['htmx', '<button hx-on:click="f">a</button>', String.raw`[hx-on\:click]`, HTMX],
		['htmx', '<button data-hx-on:click="f">a</button>', String.raw`[data-hx-on\:click]`, HTMX],
		['React', '<p className="a">a</p>', '[className]', REACT],
		['React', '<Foo tabIndex="1">a</Foo>', '[tabIndex]', REACT],
		['Svelte', '<input bind:value={a}>', String.raw`[bind\:value]`, SVELTE],
		['Astro', '<p class:list={["a"]}>a</p>', String.raw`[class\:list]`, ASTRO],
	])('%s: %s does not match %s, the name in the source', async (_, source, selector, framework) => {
		expect(await matches(framework, source, selector)).toBe(false);
	});
});

describe('a directive that is not an attribute in the DOM is selected by the name as written', () => {
	test.each([
		['Vue', '<template><p v-if="a">a</p></template>', '[v-if]', VUE],
		['Vue', '<template><input v-model="a"></template>', '[v-model]', VUE],
		['Vue', '<template><input v-model.trim="a"></template>', String.raw`[v-model\.trim]`, VUE],
		['Vue', '<template><p v-bind="a">a</p></template>', '[v-bind]', VUE],
		['Alpine.js', '<p x-show="a">a</p>', '[x-show]', ALPINE],
		['Alpine.js', '<p x-bind="a">a</p>', '[x-bind]', ALPINE],
		['Alpine.js', '<p x-show.important="a">a</p>', String.raw`[x-show\.important]`, ALPINE],
		['htmx', '<p hx-get="/a">a</p>', '[hx-get]', HTMX],
		['htmx', '<p hx-on::before-request="f">a</p>', String.raw`[hx-on\:htmx\:before-request]`, HTMX],
		['htmx', '<p data-hx-on::before-request="f">a</p>', String.raw`[hx-on\:htmx\:before-request]`, HTMX],
		['htmx', '<p data-hx-on:htmx:before-request="f">a</p>', String.raw`[hx-on\:htmx\:before-request]`, HTMX],
		['htmx', '<p data-hx-get="/a">a</p>', '[data-hx-get]', HTMX],
		['Svelte', '<button on:click={f}>a</button>', String.raw`[on\:click]`, SVELTE],
		['Svelte', '<button on:click|once={f}>a</button>', String.raw`[on\:click\|once]`, SVELTE],
	])('%s: %s matches %s', async (_, source, selector, framework) => {
		expect(await matches(framework, source, selector)).toBe(true);
	});
});

describe('a selector that does not match a directive with another written name', () => {
	test.each([
		['Vue', '<template><input v-model.trim="a"></template>', '[v-model]', VUE],
		['Alpine.js', '<p x-show.important="a">a</p>', '[x-show]', ALPINE],
		['htmx', '<p hx-on::before-request="f">a</p>', String.raw`[hx-on\:\:before-request]`, HTMX],
	])('%s: %s does not match %s', async (_, source, selector, framework) => {
		expect(await matches(framework, source, selector)).toBe(false);
	});
});

describe('a prop of a component that has no other name in HTML is compared as written', () => {
	test.each([
		['<Foo onClick={f}>a</Foo>', '[onClick]', true, REACT],
		['<Foo onClick={f}>a</Foo>', '[onclick]', false, REACT],
		['<template><Foo my-label="a">a</Foo></template>', '[my-label]', true, VUE],
		['<template><Foo my-label="a">a</Foo></template>', '[myLabel]', true, VUE],
	])('%s and %s: %s', async (source, selector, expected, framework) => {
		expect(await matches(framework, source, selector)).toBe(expected);
	});
});

describe('the value of a directive', () => {
	test.each([
		[`<template><p :title="'a'">a</p></template>`, '[title="a"]', true, VUE],
		[`<template><p :title="'a'">a</p></template>`, 'p:not([title="a"])', false, VUE],
		['<template><p :title="t">a</p></template>', '[title="a"]', false, VUE],
		['<template><p :title="t">a</p></template>', 'p:not([title="a"])', false, VUE],
		['<template><p v-bind="a">a</p></template>', '[title]', false, VUE],
		['<template><p v-bind="a">a</p></template>', 'p:not([title])', false, VUE],
		['<p class:list={"a"}>a</p>', '.a', false, ASTRO],
		['<p class:list={"a"}>a</p>', 'p:not(.a)', false, ASTRO],
		['<p class:a={true}>a</p>', '.a', false, SVELTE],
		['<p class:a={true}>a</p>', 'p:not(.a)', false, SVELTE],
		['<p hx-get="/a">a</p>', '[hx-get="/a"]', true, HTMX],
		['<p hx-get="/a">a</p>', 'p:not([hx-get="/b"])', true, HTMX],
		['<p x-show="a">a</p>', '[x-show="a"]', true, ALPINE],
	])('%s and %s: %s', async (source, selector, expected, framework) => {
		expect(await matches(framework, source, selector)).toBe(expected);
	});
});
