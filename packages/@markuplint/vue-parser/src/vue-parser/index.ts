import * as VueESLintParser from 'vue-eslint-parser';

export type VueTokens = VueESLintParser.AST.ESLintProgram;

/**
 * The `parser: false` option makes vue-eslint-parser skip parsing the
 * `<script>` block, because only the `<template>` block is relevant for
 * markuplint. vue-eslint-parser accepts both Vue 2 and Vue 3 template
 * syntax and produces the same node types for both, so the parser does not
 * need to distinguish Vue versions at the AST level.
 *
 * vue-eslint-parser takes a source for a component when the extension of its path is `.vue`, and otherwise only when it
 * starts with `<`; any other source is JavaScript to it. The compiler of Vue leaves out the text that is outside of the
 * blocks, so the source is always given as that of a component. The errors of a component are in the AST: none is
 * thrown.
 *
 * But it throws a `RangeError` for a source that ends in the name of an end tag (`<script>a</scr`), where it looks for the
 * end tag of a block or of another element whose content is text: `maybeValidCustomBlock` of its tokenizer takes
 * the end of the source for a character. It does not when a line break follows, so one is added, and is taken out of the
 * nodes again.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-sfc/src/parse.ts#parse
 */
export function vueParse(vueTemplate: string): VueTokens {
	const options = { parser: false, filePath: 'component.vue' };
	if (!END_TAG_NAME.test(vueTemplate.slice(vueTemplate.lastIndexOf('<')))) {
		return VueESLintParser.parse(vueTemplate, options);
	}
	const ast = VueESLintParser.parse(vueTemplate + LINE_BREAK, options);
	if (ast.templateBody) {
		const { line } = ast.templateBody.loc.end;
		const lastLineBreak = Math.max(vueTemplate.lastIndexOf('\n'), vueTemplate.lastIndexOf('\r'));
		cutAt(ast.templateBody, vueTemplate.length, {
			// The line break is all that is after the last line
			line: line - 1,
			column: vueTemplate.length - (lastLineBreak + 1),
		});
	}
	return ast;
}

const END_TAG_NAME = /^<\/[a-z][^\t\n\f\r />]*$/i;
const LINE_BREAK = '\n';

/**
 * Takes the line break that was added after the source out of the last nodes, which are the only ones that can have it.
 */
function cutAt(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: VueESLintParser.AST.VDocumentFragment | VElement | VText | VExpressionContainer | VueESLintParser.AST.VEndTag,
	offset: number,
	end: VueESLintParser.AST.Location,
) {
	if (node.range[1] <= offset) {
		return;
	}
	node.range[1] = offset;
	// Not a change of the object itself: a node and the last one in it have the same
	node.loc.end = { ...end };
	if (node.type === 'VText') {
		node.value = node.value.slice(0, -LINE_BREAK.length);
	}
	if (node.type === 'VElement' && node.endTag) {
		cutAt(node.endTag, offset, end);
	}
	const last = 'children' in node ? node.children.at(-1) : undefined;
	if (last) {
		cutAt(last, offset, end);
	}
}

export type VElement = VueESLintParser.AST.VElement;
export type VDirective = VueESLintParser.AST.VDirective;
export type VText = VueESLintParser.AST.VText;
export type VExpressionContainer = VueESLintParser.AST.VExpressionContainer;

export type ASTNode = VElement | VText | VExpressionContainer;

export type ASTComment = VueESLintParser.AST.Token & VueESLintParser.AST.HasLocation;
