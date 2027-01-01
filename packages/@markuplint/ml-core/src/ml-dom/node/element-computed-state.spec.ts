import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

type Framework = 'html' | 'jsx' | 'vue' | 'svelte' | 'alpine' | 'ejs';

async function languageOf(framework: Framework): Promise<{ parser?: MLParser; specs?: MLMLSpec }> {
	const specsWith = (extended: unknown) => schemaToSpec([htmlSpec as unknown as MLMLSpec, extended as ExtendedSpec]);
	switch (framework) {
		case 'html': {
			return {};
		}
		case 'ejs': {
			return { parser: (await import('@markuplint/ejs-parser')).parser };
		}
		case 'jsx': {
			return {
				parser: (await import('@markuplint/jsx-parser')).parser,
				specs: specsWith((await import('@markuplint/react-spec')).default),
			};
		}
		case 'vue': {
			return {
				parser: (await import('@markuplint/vue-parser')).parser,
				specs: specsWith((await import('@markuplint/vue-spec')).default),
			};
		}
		case 'svelte': {
			return {
				parser: (await import('@markuplint/svelte-parser')).parser,
				specs: specsWith((await import('@markuplint/svelte-spec')).default),
			};
		}
		case 'alpine': {
			return {
				parser: (await import('@markuplint/alpine-parser')).parser,
				specs: specsWith((await import('@markuplint/alpine-spec')).default),
			};
		}
	}
}

async function stateOf(framework: Framework, code: string, name: string, pretenders?: readonly Pretender[]) {
	const { parser, specs } = await languageOf(framework);
	const document = createTestDocument(code, { parser, specs, pretenders });
	const el = document.querySelector('input, Check, button, td, div')!;
	const accessibility = document.getAccessibilityProp(el, '1.2')!;
	const prop = accessibility.unknown ? undefined : accessibility.props?.[name];
	return prop && { value: prop.value, from: prop.from };
}

function checkedOf(framework: Framework, code: string, pretenders?: readonly Pretender[]) {
	return stateOf(framework, code, 'checked', pretenders);
}

const UNCHECKED = { value: 'false', from: 'html-attr' };
/** The value that is given when the markup does not tell the checkedness: the default of the property */
const NOT_TOLD = { value: 'undefined', from: 'default' };

describe('the computed aria-checked of a checkbox or radio button without `checked`', () => {
	test.each([
		['html', '<input type="checkbox">'],
		['html', '<input type="radio">'],
		['html', '<input type="CHECKBOX" role="switch">'],
		// HTML-AAM has a conflicting `aria-checked` ignored
		['html', '<input type="checkbox" aria-checked="true">'],
		['jsx', '<input type="checkbox" id={id} value={v} onChange={f} />'],
		['vue', '<template><input type="checkbox" :id="id" :value="v" @change="f"></template>'],
		['vue', '<template><input type="checkbox" :checked="false"></template>'],
		['svelte', '<input type="checkbox" id={id} on:change={f} />'],
		// Neither is a content attribute of HTML, so neither is a state of the element
		['html', '<input type="checkbox" indeterminate>'],
		['html', '<input type="checkbox" defaultchecked>'],
		['html', '<input type="radio" defaultChecked>'],
		['jsx', '<input type="checkbox" defaultChecked={false} />'],
		['vue', '<template><input type="checkbox" v-once></template>'],
		['vue', '<template><input type="checkbox" v-show="a" @click="f"></template>'],
	] as const)('is false: %s %s', async (framework, code) => {
		expect(await checkedOf(framework, code)).toStrictEqual(UNCHECKED);
	});

	test.each([
		['jsx', '<input type="checkbox" defaultChecked />'],
		['jsx', '<Input as="input" type="checkbox" />'],
		['vue', '<template><input type="checkbox" v-model="a"></template>'],
		['svelte', '<input type="checkbox" bind:group={a} />'],
		['svelte', '<input type="checkbox" indeterminate={a} />'],
		['svelte', '<input type="checkbox" bind:indeterminate={a} />'],
		['alpine', '<input type="checkbox" x-model="a">'],
		['vue', '<template><input type="checkbox" .checked="a"></template>'],
		['vue', '<template><input type="checkbox" :checked.prop="a"></template>'],
		// The namespaces of Solid: the property, the attribute and the boolean attribute
		['jsx', '<input type="checkbox" prop:checked={a} />'],
		['jsx', '<input type="checkbox" attr:checked={a} />'],
		['jsx', '<input type="checkbox" bool:checked={a} />'],
		['jsx', '<input type="checkbox" bool:defaultindeterminate={a} />'],
		['vue', '<template><input type="checkbox" :indeterminate="a"></template>'],
		['alpine', '<input type="checkbox" :indeterminate="a">'],
		// A spread attribute may give any of them
		['jsx', '<input {...props} type="checkbox" />'],
		['jsx', '<input type="checkbox" defaultindeterminate={a} />'],
		['svelte', '<input type="checkbox" defaultindeterminate switch={a} />'],
		// The element is handed to code, which may set its checkedness
		['jsx', '<input type="checkbox" ref={r} />'],
		['vue', '<template><input type="checkbox" ref="r"></template>'],
		['vue', '<template><input type="checkbox" :ref="r"></template>'],
		['vue', '<template><input type="checkbox" v-focus></template>'],
		['svelte', '<input type="checkbox" bind:this={el} />'],
		['svelte', '<input type="checkbox" use:act />'],
		['svelte', '<input {@attach f} type="checkbox" />'],
		['alpine', '<input type="checkbox" x-ref="r">'],
		['alpine', '<input type="checkbox" x-init="a">'],
		['alpine', '<input type="checkbox" x-effect="a">'],
	] as const)('is not told when code may decide it: %s %s', async (framework, code) => {
		expect(await checkedOf(framework, code)).toStrictEqual(NOT_TOLD);
	});

	test.each(['<Check />', '<Check v-model="a" />'])(
		'is not told of a component that a pretender maps to it: %s',
		async code => {
			const pretenders: Pretender[] = [
				{ selector: 'Check', as: { element: 'input', attrs: [{ name: 'type', value: 'checkbox' }] } },
			];
			expect(await checkedOf('vue', `<template>${code}</template>`, pretenders)).toStrictEqual(NOT_TOLD);
		},
	);
});

describe('the computed value of a state whose HTML attribute is known only at run time', () => {
	test.each([
		['jsx', '<input type="checkbox" checked={a} />', 'checked'],
		['vue', '<template><input type="checkbox" :checked="a"></template>', 'checked'],
		['vue', '<template><input type="checkbox" :disabled="a"></template>', 'disabled'],
		['jsx', '<input type="number" max={a} />', 'valuemax'],
		['ejs', '<input type="number" max="<%= a %>">', 'valuemax'],
		// A spread attribute may override what is written before it
		['jsx', '<button disabled {...props}>a</button>', 'disabled'],
		['jsx', '<table><tbody><tr><td colSpan="2" {...props}>a</td></tr></tbody></table>', 'colspan'],
	] as const)('is not told: %s %s', async (framework, code, name) => {
		expect(await stateOf(framework, code, name)).toStrictEqual({ value: null, from: 'html-attr' });
	});

	test.each([
		['jsx', '<input type="checkbox" checked={true} />', 'checked', 'true'],
		['jsx', '<input type="number" max={5} />', 'valuemax', '5'],
		// A template language replaces the code with its text, so a Boolean attribute is there
		['ejs', '<input type="checkbox" checked="<%= a %>">', 'checked', 'true'],
	] as const)('is told: %s %s', async (framework, code, name, value) => {
		expect(await stateOf(framework, code, name)).toStrictEqual({ value, from: 'html-attr' });
	});
});

describe('the computed value of a state whose ARIA attribute is known only at run time', () => {
	test.each([
		['jsx', '<input type="number" aria-valuemax={a} max="10" />', 'valuemax'],
		['jsx', '<input type="range" aria-valuetext={a} />', 'valuetext'],
		['vue', '<template><input type="range" :aria-valuetext="a"></template>', 'valuetext'],
		['jsx', '<div role="slider" aria-valuenow="5" {...props}></div>', 'valuenow'],
	] as const)('is not told: %s %s', async (framework, code, name) => {
		expect(await stateOf(framework, code, name)).toStrictEqual({ value: null, from: 'aria-attr' });
	});
});
