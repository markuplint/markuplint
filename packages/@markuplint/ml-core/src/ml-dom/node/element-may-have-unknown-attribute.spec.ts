import type { MLParser } from '@markuplint/ml-ast';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/**
 * Whether code may set or override an attribute of an element, so that what the markup tells of it is not what the
 * element has: a spread attribute after the attribute (or with none), a component that no pretender resolved, and
 * a custom element name that a language resolves to a component.
 */

async function jsxParser(): Promise<MLParser> {
	return (await import('@markuplint/jsx-parser')).parser;
}

async function vueParser(): Promise<MLParser> {
	return (await import('@markuplint/vue-parser')).parser;
}

async function jsx(code: string, pretenders?: NonNullable<Parameters<typeof createTestDocument>[1]>['pretenders']) {
	return createTestDocument(code, { parser: await jsxParser(), ...(pretenders ? { pretenders } : {}) });
}

function must<T>(value: T | null | undefined): T {
	expect(value).not.toBeNull();
	expect(value).not.toBeUndefined();
	return value as T;
}

describe('MLElement#mayHaveUnknownAttribute', () => {
	test.each([
		['<section headingoffset="1">a</section>', 'headingoffset', false],
		['<section {...p}>a</section>', 'headingoffset', true],
		['<section {...p}>a</section>', 'class', true],
		['<section headingoffset="1" {...p}>a</section>', 'headingoffset', true],
		['<section {...p} headingoffset="1">a</section>', 'headingoffset', false],
		['<section {...p} headingoffset="1">a</section>', 'HEADINGOFFSET', false],
		['<section {...p} headingoffset="1">a</section>', 'headingreset', true],
		['<section {...p} headingoffset="1" {...q}>a</section>', 'headingoffset', true],
	])('JSX %s asked about %s is %s', async (code, name, expected) => {
		const doc = await jsx(`const A = () => ${code};`);
		expect(must(doc.querySelector('section')).mayHaveUnknownAttribute(name)).toBe(expected);
	});

	// The name is keyed as the DOM keys it: the case of a name of SVG is kept, and `class` is what `className` sets
	test.each([
		['<svg {...p} viewBox="0 0 1 1" />', 'viewBox', false],
		['<svg viewBox="0 0 1 1" {...p} />', 'viewBox', true],
		['<svg {...p} viewBox="0 0 1 1" />', 'width', true],
	])('JSX %s asked about %s is %s', async (code, name, expected) => {
		const doc = await jsx(`const A = () => ${code};`);
		expect(must(doc.querySelector('svg')).mayHaveUnknownAttribute(name)).toBe(expected);
	});

	test('a component that no pretender resolved renders what the markup does not show', async () => {
		const doc = await jsx('const A = () => <Section>a</Section>;');
		expect(must(doc.querySelector('Section')).mayHaveUnknownAttribute('headingoffset')).toBe(true);
	});

	test('a component that a pretender resolves to an element of HTML is that element', async () => {
		const doc = await jsx('const A = () => <Section>a</Section>;', [{ selector: 'Section', as: 'section' }]);
		expect(must(doc.querySelector('Section')).mayHaveUnknownAttribute('headingoffset')).toBe(false);
	});

	test('a component whose pretender is a component that no pretender resolved is still not known', async () => {
		const doc = await jsx('const A = () => <Section>a</Section>;', [{ selector: 'Section', as: 'Layout' }]);
		expect(must(doc.querySelector('Section')).mayHaveUnknownAttribute('headingoffset')).toBe(true);
	});

	test('an element of HTML with no spread attribute is known', async () => {
		const doc = await jsx('const A = () => <div className={cls}>a</div>;');
		expect(must(doc.querySelector('div')).mayHaveUnknownAttribute('headingoffset')).toBe(false);
	});

	test.each([
		['<template><section><Transition><p>a</p></Transition></section></template>', 'Transition', false],
		[
			'<template><section><TransitionGroup><p>a</p></TransitionGroup></section></template>',
			'TransitionGroup',
			false,
		],
		['<template><section><Foo><p>a</p></Foo></section></template>', 'Foo', true],
		['<template><section><my-comp><p>a</p></my-comp></section></template>', 'my-comp', true],
	])('Vue %s: %s is asked as %s', async (code, selector, expected) => {
		const doc = createTestDocument(code, { parser: await vueParser() });
		expect(must(doc.querySelector(selector)).mayHaveUnknownAttribute('headingoffset')).toBe(expected);
	});

	test('v-bind of Vue with no argument is a spread attribute', async () => {
		const doc = createTestDocument('<template><section v-bind="o"><p>a</p></section></template>', {
			parser: await vueParser(),
			specs: schemaToSpec([
				htmlSpec as unknown as MLMLSpec,
				(await import('@markuplint/vue-spec')).default as ExtendedSpec,
			]),
		});
		expect(must(doc.querySelector('section')).mayHaveUnknownAttribute('headingoffset')).toBe(true);
	});

	test.each([
		['<section x-bind="o" headingoffset="1">a</section>', true],
		['<section headingoffset="1" x-bind="o">a</section>', true],
		['<section x-bind:title="t" headingoffset="1">a</section>', false],
	])(
		'the object of x-bind of Alpine.js overrides an attribute wherever it is written: %s',
		async (code, expected) => {
			const doc = createTestDocument(code, {
				parser: (await import('@markuplint/alpine-parser')).parser,
				specs: schemaToSpec([
					htmlSpec as unknown as MLMLSpec,
					(await import('@markuplint/alpine-spec')).default as ExtendedSpec,
				]),
			});
			expect(must(doc.querySelector('section')).mayHaveUnknownAttribute('headingoffset')).toBe(expected);
		},
	);
});
