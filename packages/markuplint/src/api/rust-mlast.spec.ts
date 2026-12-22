import type { MLASTElement, MLASTHTMLAttr } from '@markuplint/ml-ast';
import type { ExtendedSpec } from '@markuplint/ml-spec';

import { parser } from '@markuplint/html-parser';
import htmlSpec from '@markuplint/html-spec';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { Document, convertRuleset } from '@markuplint/ml-core';
import { describe, expect, test } from 'vitest';

import { mlastForRust, renderAttrs } from './rust-mlast.js';

const html = (code: string) => parser.parse(code);

/** The patterns of `@markuplint/vue-spec` that the cases below use, in its order. */
const vueSpec: ExtendedSpec = {
	directivePatterns: [
		{ pattern: '^(?:v-bind:|:)([^.]+)\\..+$', isDirective: true, isDynamicValue: true },
		{ pattern: '^(?:v-bind:|:|v-on:|@)\\[', isDirective: true, isDynamicValue: true },
		{
			pattern: '^(?:v-bind:|:)([^.]+)$',
			potentialName: '$1',
			isDynamicValue: true,
			isDuplicatable: ['class', 'style'],
		},
		{ pattern: '^(?:v-on:|@)([^.]+)(?:\\..+)?$', potentialName: 'on$1', isDirective: true, isDynamicValue: true },
		{ pattern: '^v-bind$', isDirective: true, isDynamicValue: true, isSpread: true },
		{ pattern: '^v-', isDirective: true, isDynamicValue: true },
	],
};

/** The `MLASTHTMLAttr`s of the first element of `json`, by the name as written. */
const attrsOf = (json: string) => {
	const { nodeList } = JSON.parse(json) as { nodeList: MLASTElement[] };
	const el = nodeList.find(node => node.type === 'starttag')!;
	return Object.fromEntries((el.attributes as MLASTHTMLAttr[]).map(attr => [attr.name.raw, attr]));
};

describe('mlastForRust', () => {
	test('[rust-mlast-surrogate-001] has no lone surrogate, and the offsets of the source', () => {
		const json = mlastForRust(html('<p title="\uD800">\uDC00😀</p><b></b>'), { spec: vueSpec, parser: {} });
		const ast = JSON.parse(json) as { raw: string; nodeList: { raw: string; offset: number }[] };

		expect(ast.raw).toBe('<p title="\uFFFD">\uFFFD😀</p><b></b>');
		expect(ast.nodeList.map(node => [node.raw, node.offset])).toStrictEqual([
			['<p title="\uFFFD">', 0],
			['\uFFFD😀', 13],
			['</p>', 16],
			['<b>', 20],
			['</b>', 23],
		]);
	});

	test('[rust-mlast-directive-001] resolves the directives of the spec as the TypeScript attribute does', () => {
		const attrs = attrsOf(
			mlastForRust(html('<a :href="url" v-if="show" @click="go" :[name]="x" class="a" :class="b"></a>'), {
				spec: vueSpec,
				parser: {},
			}),
		);

		expect(attrs[':href']).toMatchObject({ potentialName: 'href', isDynamicValue: true });
		expect(attrs['v-if']).toMatchObject({ potentialName: 'v-if', isDirective: true, isDynamicValue: true });
		expect(attrs['@click']).toMatchObject({ potentialName: 'onclick', isDirective: true, isDynamicValue: true });
		expect(attrs[':[name]']).toMatchObject({ isDirective: true, isDynamicValue: true });
		expect(attrs[':class']).toMatchObject({ potentialName: 'class', isDuplicatable: true });
		expect(attrs.class).toMatchObject({ potentialName: 'class' });
	});

	test('[rust-mlast-directive-002] gives an attribute no pattern matches the name it was written with', () => {
		const attrs = attrsOf(mlastForRust(html('<a HREF="x" data-Foo></a>'), { spec: vueSpec, parser: {} }));

		expect(attrs.HREF).toMatchObject({ potentialName: 'HREF' });
		expect(attrs['data-Foo']).toMatchObject({ potentialName: 'data-Foo' });
		expect(attrs.HREF).not.toHaveProperty('isDirective', true);
	});

	test('[rust-mlast-directive-003] keeps the name a parser resolved', () => {
		const ast = html('<a :href="url"></a>');
		const el = ast.nodeList.find(node => node.type === 'starttag')!;
		Object.assign(el.attributes[0]!, { potentialName: 'by-the-parser' });

		const attrs = attrsOf(mlastForRust(ast, { spec: vueSpec, parser: {} }));

		expect(attrs[':href']).toMatchObject({ potentialName: 'by-the-parser' });
		expect(attrs[':href']).not.toHaveProperty('isDynamicValue', true);
	});

	test('[rust-mlast-directive-004] resolves the attributes of nested elements', () => {
		const { nodeList } = JSON.parse(
			mlastForRust(html('<div><p><a :href="url"></a></p></div>'), { spec: vueSpec, parser: {} }),
		) as { nodeList: MLASTElement[] };
		const div = nodeList.find(node => node.type === 'starttag')!;
		const p = div.childNodes[0] as MLASTElement;
		const a = p.childNodes[0] as MLASTElement;

		expect(a.attributes[0]).toMatchObject({ potentialName: 'href', isDynamicValue: true });
	});

	test('[rust-mlast-directive-005] hands over a directive that the spec says is a spread', () => {
		const attrs = attrsOf(
			mlastForRust(html('<a v-bind="props" :href="url" v-show="shown"></a>'), { spec: vueSpec, parser: {} }),
		);

		// `v-bind="obj"` keeps its name, and only it is a spread: a binding with an argument is not
		expect(attrs['v-bind']).toMatchObject({ potentialName: 'v-bind', isDirective: true, isSpread: true });
		expect(attrs[':href']).not.toHaveProperty('isSpread');
		expect(attrs['v-show']).not.toHaveProperty('isSpread');
	});

	test('[rust-mlast-idl-001] maps the IDL name to the content attribute as the spec asks (`idl`: React)', () => {
		const spec: ExtendedSpec = { acceptedAttrNames: 'idl' };
		const attrs = attrsOf(
			mlastForRust(html('<div tabIndex="0" class="a" htmlfor="b"></div>'), { spec, parser: {} }),
		);

		expect(attrs.tabIndex).toMatchObject({ potentialName: 'tabindex' });
		// `class` is the content name; the IDL name `className` is what the spec accepts.
		expect(attrs.class).toMatchObject({ potentialName: 'class', candidate: 'className' });
	});

	test('[rust-mlast-idl-002] leaves the names alone without `acceptedAttrNames`', () => {
		const attrs = attrsOf(mlastForRust(html('<div tabIndex="0" class="a"></div>'), { spec: {}, parser: {} }));

		expect(attrs.tabIndex).toMatchObject({ potentialName: 'tabIndex' });
		expect(attrs.class).not.toHaveProperty('candidate');
	});

	test('[rust-mlast-settings-001] sends what the document takes from the parser next to the nodes', () => {
		const json = JSON.parse(
			mlastForRust(html('<div></div>'), {
				spec: {},
				parser: { endTag: 'xml', booleanish: true, tagNameCaseSensitive: true },
			}),
		) as Record<string, unknown>;

		expect(json).toMatchObject({ endTag: 'xml', booleanish: true, tagNameCaseSensitive: true });
	});

	test('[rust-mlast-settings-002] leaves out what the parser does not say', () => {
		const json = JSON.parse(mlastForRust(html('<div></div>'), { spec: {}, parser: {} })) as Record<string, unknown>;

		expect(json).not.toHaveProperty('endTag');
		expect(json).not.toHaveProperty('booleanish');
		expect(json).not.toHaveProperty('tagNameCaseSensitive');
	});

	test('[rust-mlast-settings-003] sends whether the parser takes attribute names as case-sensitive', () => {
		const json = JSON.parse(
			mlastForRust(html('<div></div>'), { spec: {}, parser: { attrNameCaseSensitive: true } }),
		) as Record<string, unknown>;

		expect(json).toMatchObject({ attrNameCaseSensitive: true });
	});

	test('[rust-mlast-settings-004] leaves out `attrNameCaseSensitive` when the parser does not say', () => {
		const json = JSON.parse(mlastForRust(html('<div></div>'), { spec: {}, parser: {} })) as Record<string, unknown>;

		expect(json).not.toHaveProperty('attrNameCaseSensitive');
	});

	test('[rust-mlast-render-001] sends what the framework renders an attribute as', () => {
		const ast = jsxParser.parse(
			'<button disabled={false} aria-busy={true} title={x} aria-hidden="" aria-pressed hidden />',
		);
		const document = new Document(
			ast,
			convertRuleset(),
			[htmlSpec],
			{},
			{
				booleanish: jsxParser.booleanish,
				attrExpressionLanguage: jsxParser.attrExpressionLanguage,
				literalValues: jsxParser.literalValues,
			},
		);
		const attrs = attrsOf(mlastForRust(ast, { spec: {}, parser: jsxParser, renderings: renderAttrs(document) }));
		const pick = (attr: MLASTHTMLAttr & { isExpressionValue?: true; isAbsent?: true }) => ({
			potentialValue: attr.potentialValue,
			isDynamicValue: attr.isDynamicValue,
			isExpressionValue: attr.isExpressionValue,
			isAbsent: attr.isAbsent,
		});

		// Not output, so its value is not known either
		expect(pick(attrs.disabled!)).toStrictEqual({
			potentialValue: undefined,
			isDynamicValue: true,
			isExpressionValue: true,
			isAbsent: true,
		});
		// A literal written as code is rendered to a value, which is the one written
		expect(pick(attrs['aria-busy']!)).toStrictEqual({
			potentialValue: undefined,
			isDynamicValue: undefined,
			isExpressionValue: true,
			isAbsent: undefined,
		});
		expect(pick(attrs.title!)).toStrictEqual({
			potentialValue: undefined,
			isDynamicValue: true,
			isExpressionValue: true,
			isAbsent: undefined,
		});
		expect(pick(attrs['aria-hidden']!)).toStrictEqual({
			potentialValue: undefined,
			isDynamicValue: undefined,
			isExpressionValue: undefined,
			isAbsent: undefined,
		});
		// The shorthand is `true`, which is not the empty value written
		expect(pick(attrs['aria-pressed']!)).toStrictEqual({
			potentialValue: 'true',
			isDynamicValue: undefined,
			isExpressionValue: undefined,
			isAbsent: undefined,
		});
		// A boolean attribute that is `true` is output with the empty value
		expect(pick(attrs.hidden!)).toStrictEqual({
			potentialValue: undefined,
			isDynamicValue: undefined,
			isExpressionValue: undefined,
			isAbsent: undefined,
		});
	});

	test('[rust-mlast-render-002] takes a value written as code as unknown without the renderings', () => {
		const attrs = attrsOf(
			mlastForRust(jsxParser.parse('<button aria-busy={true} />'), { spec: {}, parser: jsxParser }),
		);

		expect(attrs['aria-busy']).toMatchObject({ isDynamicValue: true, isExpressionValue: true });
		expect(attrs['aria-busy']).not.toHaveProperty('isAbsent', true);
	});

	test('[rust-mlast-render-003] marks an attribute that another of its name decides over', () => {
		const notDeciding = (code: string) => {
			const ast = jsxParser.parse(code);
			const document = new Document(
				ast,
				convertRuleset(),
				[htmlSpec],
				{},
				{
					booleanish: jsxParser.booleanish,
					attrExpressionLanguage: jsxParser.attrExpressionLanguage,
					literalValues: jsxParser.literalValues,
					attrNameRoute: jsxParser.attrNameRoute,
					duplicateAttrPrecedence: jsxParser.duplicateAttrPrecedence,
				},
			);
			const json = mlastForRust(ast, { spec: {}, parser: jsxParser, renderings: renderAttrs(document) });
			const { nodeList } = JSON.parse(json) as { nodeList: MLASTElement[] };
			const el = nodeList.find(node => node.type === 'starttag')!;
			return (el.attributes as (MLASTHTMLAttr & { notDeciding?: true })[]).map(attr => attr.notDeciding);
		};

		// The one that code sets last is the role in JSX
		expect(notDeciding('<div role="buton" role={x} />')).toStrictEqual([true, undefined]);
		expect(notDeciding('<div role={x} role="listitem" />')).toStrictEqual([true, undefined]);
		// The one that code sets last is not output, so the element has no role
		expect(notDeciding('<div role="button" role={undefined} />')).toStrictEqual([true, undefined]);
		expect(notDeciding('<div role="button" />')).toStrictEqual([undefined]);
	});
});
