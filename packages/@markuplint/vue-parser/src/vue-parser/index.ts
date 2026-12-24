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
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-sfc/src/parse.ts#parse
 */
export function vueParse(vueTemplate: string): VueTokens {
	const ast = VueESLintParser.parse(vueTemplate, { parser: false, filePath: 'component.vue' });
	return ast;
}

export type VElement = VueESLintParser.AST.VElement;
export type VDirective = VueESLintParser.AST.VDirective;
export type VText = VueESLintParser.AST.VText;
export type VExpressionContainer = VueESLintParser.AST.VExpressionContainer;

export type ASTNode = VElement | VText | VExpressionContainer;

export type ASTComment = VueESLintParser.AST.Token & VueESLintParser.AST.HasLocation;
