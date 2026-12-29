import type { Pretender } from '@markuplint/ml-config';

import path from 'node:path';

import { beforeAll, describe, expect, test } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { jsxScanner } from './index.js';

const fixture = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures', '014-component-props.tsx');

describe('the props that a component takes for itself', () => {
	let asOf: (selector: string) => Pretender['as'] | undefined;

	beforeAll(async () => {
		const pretenders = await jsxScanner([fixture]);
		asOf = (selector: string) => pretenders.find(p => p.selector === selector)?.as;
	});

	test('the rest binding does not hold the props that the pattern takes', () => {
		expect(asOf('TakesAlign')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
		});
	});

	test('`children` is the content of the element, not an attribute', () => {
		expect(asOf('TakesChildrenAndTitle')).toStrictEqual({
			element: 'section',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['title'],
		});
	});

	test('the props as they are, spread, pass every prop on', () => {
		expect(asOf('SpreadsAll')).toStrictEqual({ element: 'p', slots: true, inheritAttrs: true });
	});

	test('a pattern that the body gives the props to is read as the pattern of the parameter is', () => {
		expect(asOf('LateRest')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
		});
	});

	test('the `render` of a class component reads `this.props`', () => {
		expect(asOf('ClassTakesAlign')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
		});
	});

	test('a name that the body declares again is what that declares, and not the rest binding', () => {
		expect(asOf('Shadowed')).toStrictEqual({
			element: 'p',
			slots: null,
		});
	});

	test('a spread of anything but the rest binding may have attributes and children of its own', () => {
		expect(asOf('Mixed')).toStrictEqual({
			element: 'p',
			slots: true,
			contents: [{ dynamic: true }, { slot: true }],
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
			dynamicAttrs: true,
		});
	});

	test('the spread of the rest binding twice leaves out the same props', () => {
		expect(asOf('TwoRests')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
		});
	});

	test('a prop that an attribute forwards is not passed on by the spread', () => {
		expect(asOf('ForwardsProp')).toStrictEqual({
			element: 'button',
			attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } }],
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['label'],
		});
	});
});

describe('the prop that tells the element a component renders', () => {
	let asOf: (selector: string) => Pretender['as'] | undefined;

	beforeAll(async () => {
		const pretenders = await jsxScanner([fixture]);
		asOf = (selector: string) => pretenders.find(p => p.selector === selector)?.as;
	});

	test('the default of the prop is the element, and the prop is not passed on', () => {
		expect(asOf('Polymorphic')).toStrictEqual({
			element: 'p',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['as', 'align'],
		});
	});

	test('the prop has any name', () => {
		expect(asOf('PolymorphicAlias')).toStrictEqual({
			element: 'section',
			slots: true,
			elementFromAttr: 'component',
			inheritAttrs: true,
			omitInheritedAttrs: ['component'],
		});
	});

	test('a prop with no default renders no element until the usage site writes one', () => {
		expect(asOf('NoDefault')).toStrictEqual({
			element: 'Tag',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		});
	});

	test('a default that is an empty string is no element', async () => {
		const file = path.resolve(import.meta.dirname, 'x.tsx');
		const source = "export const X = ({ as: Tag = '' }) => <Tag />;";
		const pretenders = await jsxScanner([file], { sources: new Map([[normalizePath(file), source]]) });
		expect(pretenders.map(({ as }) => as)).toStrictEqual([{ element: 'Tag', slots: null, elementFromAttr: 'as' }]);
	});

	test('a default that is not a string is not the element', () => {
		expect(asOf('ComputedDefault')).toStrictEqual({
			element: 'Tag',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		});
	});

	test('a name that the body declares again is what that declares, and not the prop', () => {
		expect(asOf('Redeclared')).toStrictEqual({
			element: 'span',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		});
	});

	test('a name that a nested block declares again is not trusted to be the prop either', () => {
		expect(asOf('RedeclaredInBlock')).toBeUndefined();
	});

	test('branches that render the element in different ways are not one element', () => {
		expect(asOf('Branches')).toBeUndefined();
	});

	test('a tag that begins with a lower-case letter is an intrinsic element, not the prop of the same name', () => {
		expect(asOf('IntrinsicTagBesideProp')).toStrictEqual({
			element: 'label',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['label'],
		});
	});

	test('the key of the prop is a string literal, and the default is a template literal without substitutions', () => {
		const expected = {
			element: 'p',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		};
		expect(asOf('StringKey')).toStrictEqual(expected);
		expect(asOf('TemplateDefault')).toStrictEqual(expected);
	});

	test('the tag prop is read from a pattern that the body gives the props to', () => {
		expect(asOf('LateTag')).toStrictEqual({
			element: 'p',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		});
	});

	test('`children` beside the tag prop is the content, and the tag prop is not passed on', () => {
		expect(asOf('ChildrenAndTag')).toStrictEqual({
			element: 'div',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['as'],
		});
	});

	test('a prop that is read as a member (`props.as`) is the tag prop as well', () => {
		expect(asOf('PropsDotAs')).toStrictEqual({
			element: 'Tag',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
		});
	});
});

describe('the patterns that a component takes its props in', () => {
	let asOf: (selector: string) => Pretender['as'] | undefined;

	beforeAll(async () => {
		const pretenders = await jsxScanner([fixture]);
		asOf = (selector: string) => pretenders.find(p => p.selector === selector)?.as;
	});

	test('a prop whose name is computed is not known, and so is what the rest is without', () => {
		expect(asOf('ComputedKey')).toStrictEqual({
			element: 'p',
			slots: true,
			contents: [{ dynamic: true }, { slot: true }],
			dynamicAttrs: true,
		});
	});

	test('a nested pattern takes the prop that it destructures', () => {
		expect(asOf('NestedPattern')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['style'],
		});
	});

	test('a `this` parameter is not the props', () => {
		expect(asOf('ThisParameter')).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['align'],
		});
	});

	test.each(['Wrapped', 'Memoized'])(
		'%s: a function that `forwardRef` or `memo` wraps is read as it is',
		selector => {
			expect(asOf(selector)).toMatchObject({ element: 'p', inheritAttrs: true, omitInheritedAttrs: ['align'] });
		},
	);
});
