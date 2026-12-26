import type { ASTNode, ASTComment, VDirective, VElement } from './vue-parser/index.js';
import type {
	NamespaceURI,
	MLASTBlockBehavior,
	MLASTBlockBehaviorType,
	MLASTParentNode,
	MLASTNodeTreeItem,
	MLASTParseError,
} from '@markuplint/ml-ast';

import type { RenderedValues, ValueName } from '@markuplint/parser-utils';
import {
	Parser,
	inferFragmentNamespace,
	isPotentialCustomElementName,
	isSVGElement,
	parseLiteralExpression,
	readRenderedText,
} from '@markuplint/parser-utils';
import { decodeEntities } from '@markuplint/shared';
import { isHTMLTag, isMathMLTag, isSVGTag, isVoidTag } from '@vue/shared';

import { vueParse } from './vue-parser/index.js';

type State = {
	/** The comments of the source, in and out of the root `<template>`, in its order */
	comments: readonly ASTComment[];
	/** The offsets where the root `<template>` starts and ends */
	templateRange: readonly [number, number];
};

/**
 * What `toDisplayString` of Vue shows: a boolean as a word, nothing for `null` and `undefined`, and a list as JSON,
 * which is not what its items are. The compiler decodes the character references before it reads the code.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/shared/src/toDisplayString.ts
 */
const RENDERED_VALUES: RenderedValues = {
	shownBooleans: [true, false],
	rendersItems: false,
	decodesReferences: true,
};

/**
 * The elements whose content vue-eslint-parser reads as raw text (`value` keeps the character references) and the
 * compiler of Vue decodes: the tokenizer of the compiler reads only `script` and `style` as raw text, and `title`
 * and `textarea` as RCDATA, which it decodes.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/tokenizer.ts#Tokenizer
 */
const VUE_DECODED_RAW_TEXT_ELEMENTS: ReadonlySet<string> = new Set([
	'iframe',
	'noscript',
	'noembed',
	'noframes',
	'xmp',
]);

/**
 * The directives of an element that Vue renders or leaves out, and the behavior the element carries
 * for each (`MLASTElement#blockBehavior`). The directive does not wrap the element in a block: it
 * has to stay an element for its attributes to be validated. The behavior says that the element may be
 * left out; it does not link `v-else-if` and `v-else` to the `v-if` before them, so the branches of a chain
 * are not known to be exclusive. `v-if` wins over `v-for` on one element, as Vue 3 evaluates `v-if` first.
 *
 * @see https://vuejs.org/guide/essentials/conditional.html
 * @see https://vuejs.org/guide/essentials/list.html
 */
const CONDITIONAL_DIRECTIVES: ReadonlyMap<string, MLASTBlockBehaviorType> = new Map([
	['if', 'if'],
	['else-if', 'if:elseif'],
	['else', 'if:else'],
	['for', 'each'],
]);

/**
 * The directives of a `<template>` that Vue's compiler renders away, whose children are rendered in
 * its place. `v-if`, `v-else-if`, `v-else` and `v-for` of the `<template>` are what `transformIf` and
 * `transformFor` handle; `v-slot` is what `buildSlots` takes: the children are passed to the component.
 * Any other directive (`v-show`, `:id`) leaves a `template` element in the tree, as does none.
 *
 * The list is the one that `templateContent` of `@markuplint/vue-spec` names for the `template` that is a
 * fragment: change both together.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vIf.ts#transformIf
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vFor.ts#transformFor
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/vSlot.ts#buildSlots
 */
const RENDERED_AWAY_DIRECTIVES: ReadonlySet<string> = new Set([...CONDITIONAL_DIRECTIVES.keys(), 'slot']);

/**
 * What the parser says of whether Vue renders a `<template>` away (`MLASTElement#renderedAway`). An element that is
 * not a `<template>` says nothing. `rawName` is what tells a `<template>` from a component named
 * `<Template>` (see {@link isIgnoredSideEffectTag}).
 *
 * @param element - The element of the template
 * @returns The properties to overwrite on the element
 */
function detectRenderedAway(element: VElement): { renderedAway?: boolean } {
	if (element.name !== 'template') {
		return {};
	}
	// The parser lower-cases `name`: a component that is written `<Template>` is no `template`, and Vue renders it
	return {
		renderedAway:
			element.rawName === 'template' &&
			element.startTag.attributes.some(
				attr => attr.directive && RENDERED_AWAY_DIRECTIVES.has(attr.key.name.name),
			),
	};
}

/**
 * The slot that the children of an element are passed to by its `v-slot`: a slot of the component around a
 * `<template>` (`MLASTElement#slotTarget`), and of the component itself for any other element
 * (`MLASTElement#childrenSlotTarget`).
 *
 * @param element - The element of the template
 * @returns The properties to overwrite on the element
 */
function detectSlotTarget(element: VElement): { slotTarget?: string | null; childrenSlotTarget?: string | null } {
	const directive = element.startTag.attributes.find(
		(attr): attr is VDirective => attr.directive && attr.key.name.name === 'slot',
	);
	if (!directive) {
		return {};
	}
	const target = getSlotName(directive);
	return element.rawName === 'template' ? { slotTarget: target } : { childrenSlotTarget: target };
}

/**
 * The slot that a `v-slot` names: the default one without an argument, and `null` for a dynamic argument (`#[name]`).
 *
 * The compiler of Vue compares the name as it is written, and takes what comes after a dot for a part of it
 * (`#item.name`), as a slot has no modifiers. `VIdentifier#name` is in lower case, and the parser gives the rest as
 * modifiers.
 *
 * @param directive - The `v-slot`
 * @returns The name of the slot
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#tokenizer
 */
function getSlotName({ key: { argument, modifiers } }: VDirective): string | null {
	if (argument === null) {
		return 'default';
	}
	return argument.type === 'VIdentifier' ? [argument, ...modifiers].map(({ rawName }) => rawName).join('.') : null;
}

/**
 * The built-in components, as written or in kebab-case: `isBuiltInType(tag, name)` of Vue is
 * `tag === name || tag === hyphenate(name)`.
 *
 * @see https://vuejs.org/api/built-in-components.html#built-in-components
 */
const BUILT_IN_COMPONENTS: readonly string[] = [
	'Transition',
	'transition',
	'TransitionGroup',
	'transition-group',
	'KeepAlive',
	'keep-alive',
	'Teleport',
	'teleport',
	'Suspense',
	'suspense',
];

/**
 * Whether the element is a `<style>` or a `<script>` that Vue's compiler removes from a client template.
 *
 * > Tags with side effect (<script> and <style>) are ignored in client component templates.
 *
 * `ignoreSideEffectTags` of `@vue/compiler-dom` removes the element whose `tag` is `script` or `style`
 * and whose `tagType` is `ELEMENT`: a name with a capital letter (`<Style>`) is a component
 * (`isComponent` of `@vue/compiler-core`). The parser of `vue-eslint-parser` lower-cases `name` and
 * keeps `rawName`, so `rawName` is what tells them apart.
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-dom/src/transforms/ignoreSideEffectTags.ts#ignoreSideEffectTags
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-dom/src/errors.ts#DOMErrorMessages
 * @param element - The element of the template
 * @returns `true` if the compiler removes the element
 */
function isIgnoredSideEffectTag(element: VElement): boolean {
	return element.rawName === 'style' || element.rawName === 'script';
}

/**
 * Collects the non-fatal parse errors for the elements that the compiler removes, in the order of the source.
 * It does not look inside one: the compiler removes it with its content.
 *
 * @param nodes - The nodes of a level of the template
 * @param rawCode - The source that the ranges of `nodes` are positions in
 * @returns The parse errors, whose positions cover the whole element
 */
function collectIgnoredSideEffectTags(nodes: readonly ASTNode[], rawCode: string): readonly MLASTParseError[] {
	const errors: MLASTParseError[] = [];
	for (const node of nodes) {
		if (node.type !== 'VElement') {
			continue;
		}
		if (isIgnoredSideEffectTag(node)) {
			errors.push({
				code: 'vue-ignored-side-effect-tag',
				startOffset: node.range[0],
				startLine: node.loc.start.line,
				startCol: node.loc.start.column + 1,
				endOffset: node.range[1],
				endLine: node.loc.end.line,
				endCol: node.loc.end.column + 1,
				raw: rawCode.slice(node.range[0], node.range[1]),
			});
			continue;
		}
		errors.push(...collectIgnoredSideEffectTags(node.children, rawCode));
	}
	return errors;
}

/**
 * @param node - A node of the template
 * @returns The element that what is written directly after the node is in, or `null` at the top of the template
 */
function getOpenElementAfter(node: MLASTNodeTreeItem): MLASTParentNode | null {
	if (node.type === 'starttag' && !node.tagCloseChar.startsWith('/') && !isVoidTag(node.nodeName)) {
		return node;
	}
	return ('parentNode' in node && node.parentNode) || null;
}

/**
 * Directive resolution is intentionally not performed by this parser:
 * `directivePatterns` declared in `@markuplint/vue-spec` are applied later by
 * `ml-core`'s `MLAttr` constructor. Consequently, parser-level output (and
 * `index.spec.ts`) shows unresolved attribute metadata, while the final
 * `potentialName`/`isDirective`/`isDynamicValue` values only appear at the
 * core level.
 *
 * `v-if`, `v-else-if`, `v-else` and `v-for` do not wrap the element in a block: they attach to arbitrary
 * elements that must remain valid HTML elements for attribute validation, so the element carries
 * the behavior (`MLASTElement#blockBehavior`, see `CONDITIONAL_DIRECTIVES`) and is read as an element.
 * It is not a `PSBlock`, and `v-else` and `v-else-if` are not linked to the `v-if` before them in the
 * syntax tree: what enumerates the branches of a chain is `MLNode#conditionalChildNodes()` and
 * `alternativeChildNodes()` of `@markuplint/ml-core`, which read the siblings that carry the behavior. What
 * asks if a node may be left out reads the behavior of the element (`mayBeLeftOut` of `@markuplint/ml-core`),
 * such as the accessible name.
 *
 * A `<template>` says whether Vue renders it away (`MLASTElement#renderedAway`, see `detectRenderedAway`),
 * which holds without `@markuplint/vue-spec`: `v-show` and `:id` leave a `template` element in the tree.
 */
class VueParser extends Parser<ASTNode, State> {
	constructor() {
		super(
			{
				// Vue SFC is a compiled format that uses explicit XML-style
				// closing tags (including `/>`), not HTML void-element rules.
				endTagType: 'xml',
				// Vue resolves `<FooBar>`, `<fooBar>` and `<foo-bar>` to the same component.
				componentNameVariants: true,
				// The compiler of Vue makes an element by `setAttribute` unless it can put the whole static tree into
				// an HTML string, which it does only for a name it knows by its exact spelling.
				attrNameRoute: 'dom-api',
				// The compiler keeps the first of two static keys, as the HTML parser does
				// @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/transformElement.ts#dedupeProperties
				duplicateAttrPrecedence: 'first',
				// `<slot>` is replaced with what is passed to it, not the HTML `slot` element of a shadow tree
				// @see https://vuejs.org/guide/components/slots.html
				slotElement: 'framework',
				// A `template` element without a directive is created in the tree, as `@markuplint/vue-spec` says
				templateContent: 'in-place',
				textReading: 'vue',
			},
			{
				comments: [],
				templateRange: [0, 0],
			},
		);
	}

	tokenize(): {
		readonly ast: ASTNode[];
		readonly isFragment: boolean;
		readonly parseErrors?: readonly MLASTParseError[];
	} {
		const ast = vueParse(this.rawCode);
		if (ast.templateBody) {
			this.state.comments = ast.templateBody.comments;
			this.state.templateRange = ast.templateBody.range;
		}
		const children = ast.templateBody?.children ?? [];
		const parseErrors = collectIgnoredSideEffectTags(children, this.rawCode);
		return {
			ast: children,
			isFragment: true,
			...(parseErrors.length > 0 ? { parseErrors } : {}),
		};
	}

	nodeize(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		originNode: ASTNode,
		parentNode: MLASTParentNode | null,
		depth: number,
	) {
		const token = this.sliceFragment(originNode.range[0], originNode.range[1]);

		// The compiler removes it, so neither its content nor where it is written reaches the DOM:
		// it is a block of code that no rule reads, and `tokenize` reports it as a parse error.
		if (originNode.type === 'VElement' && isIgnoredSideEffectTag(originNode)) {
			return this.visitPsBlock({
				...token,
				depth,
				parentNode,
				nodeName: originNode.rawName,
				isFragment: false,
			});
		}

		switch (originNode.type) {
			case 'VText': {
				// The text as the compiler of Vue reads it: `value` (the character references decoded), except in an
				// element that vue-eslint-parser reads as raw text and the compiler does not, whose text it decodes
				// (`VUE_DECODED_RAW_TEXT_ELEMENTS`)
				const parentName = originNode.parent.type === 'VElement' ? originNode.parent.rawName.toLowerCase() : '';
				const data = VUE_DECODED_RAW_TEXT_ELEMENTS.has(parentName)
					? decodeEntities(token.raw)
					: originNode.value;
				return this.visitText({
					...token,
					depth,
					parentNode,
				}).map(node => (node.type === 'text' ? Object.assign(node, { data }) : node));
			}
			/**
			 * It renders a text and never an element.
			 *
			 * @see https://vuejs.org/guide/essentials/template-syntax.html#raw-html
			 * > The double mustaches interpret the data as plain text, not HTML.
			 */
			case 'VExpressionContainer': {
				// Template expressions (`{{ ... }}`) are treated as opaque
				// pseudo-blocks: of their code only the strings that are the result are read.
				const { expression } = originNode;
				const renderedText = expression
					? readRenderedText(expression, this.rawCode, originNode.range[0], RENDERED_VALUES)
					: undefined;
				return this.visitPsBlock({
					...token,
					depth,
					parentNode,
					nodeName: 'vue-expression-container',
					isFragment: false,
					rendersUnknownElement: false,
					...(renderedText ? { renderedText } : {}),
				});
			}
			default: {
				const token = this.sliceFragment(originNode.startTag.range[0], originNode.startTag.range[1]);

				return this.visitElement(
					{
						...token,
						depth,
						parentNode,
						nodeName: originNode.name,
					},
					originNode.children,
					{
						// `<slot>` is replaced with what is passed to it: Vue renders no element for it
						// @see https://vuejs.org/guide/components/slots.html
						overwriteProps: {
							...(originNode.name === 'slot' ? { isFragment: true } : {}),
							...detectRenderedAway(originNode),
							...detectSlotTarget(originNode),
							blockBehavior: this.#detectBlockBehavior(originNode),
						},
						valueName: this.#getValueName(originNode),
						createEndTagToken: () => {
							if (!originNode.endTag) {
								return null;
							}
							const token = this.sliceFragment(originNode.endTag.range[0], originNode.endTag.range[1]);
							// The tokenizer of HTML drops a tag that the source ends in
							// @see https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag
							if (!token.raw.endsWith('>')) {
								return null;
							}
							return {
								...token,
								depth,
								parentNode,
							};
						},
					},
				);
			}
		}
	}

	/**
	 * Vue makes the roots of a component in the namespace of the element that the component is rendered in.
	 *
	 * @see https://github.com/vuejs/core/blob/main/packages/runtime-core/src/renderer.ts
	 */
	detectFragmentNamespace(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
	): NamespaceURI | null {
		return inferFragmentNamespace(this.#getElementNames(nodes));
	}

	/** The names of the elements that are rendered side by side, without the components */
	*#getElementNames(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodes: readonly ASTNode[],
	): Generator<string, void> {
		for (const node of nodes) {
			if (node.type !== 'VElement' || isIgnoredSideEffectTag(node)) {
				continue;
			}
			const { name, elementType } = this.#getValueName(node) ?? {
				name: node.rawName,
				elementType: this.detectElementType(node.rawName),
			};
			// An `a` is of HTML or of SVG as what is in it is
			if (node.name === 'slot' || name === 'a' || detectRenderedAway(node).renderedAway) {
				yield* this.#getElementNames(node.children);
				continue;
			}
			if (elementType !== 'authored') {
				yield name;
			}
		}
	}

	/**
	 * The name that a `<component>` gets from a string.
	 *
	 * > When `is` is a string, it could be either an HTML tag name or a component's registered name.
	 *
	 * @see https://vuejs.org/api/built-in-special-elements.html#component
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/transformElement.ts#resolveComponentType
	 */
	#getValueName(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		element: VElement,
	): ValueName | undefined {
		if (!/^[Cc]omponent$/.test(element.rawName)) {
			return;
		}
		// Vue takes the first one, whether it is bound or not
		const attr = element.startTag.attributes.find(attr => {
			const { name } = attr.key;
			return attr.directive
				? attr.key.name.name === 'bind' &&
						attr.key.argument?.type === 'VIdentifier' &&
						attr.key.argument.name === 'is'
				: name === 'is';
		});
		if (!attr?.value) {
			return;
		}
		const name =
			attr.value.type === 'VLiteral'
				? attr.value.value
				: parseLiteralExpression(
						decodeEntities(
							this.sliceFragment(attr.value.range[0], attr.value.range[1]).raw.replace(
								/^(["'])(.*)\1$/s,
								'$2',
							),
						),
					)?.value;
		if (typeof name !== 'string' || !/^[a-z][^\s/>]*$/i.test(name)) {
			return;
		}
		return {
			name,
			// `slot` is one of Vue as a tag alone
			elementType: name === 'slot' || this.isNativeTag(name) ? 'html' : this.detectElementType(name),
			attrName: /^(?:(?:v-bind:|:)?is|\.is)(?:\.|$)/,
		};
	}

	/**
	 * The behavior of an element that has `v-if`, `v-else-if`, `v-else` or `v-for`, whose expression is
	 * what is written as the value (none for `v-else`). An element that has `v-for` and a conditional
	 * directive carries the conditional one, whichever is written first: Vue 3 evaluates `v-if` first.
	 *
	 * @see https://vuejs.org/guide/essentials/list.html#v-for-with-v-if
	 */
	#detectBlockBehavior(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: VElement,
	): MLASTBlockBehavior | null {
		let behavior: MLASTBlockBehavior | null = null;
		for (const attr of node.startTag.attributes) {
			if (!attr.directive) {
				continue;
			}
			const type = CONDITIONAL_DIRECTIVES.get(attr.key.name.name);
			if (!type || (behavior && type === 'each')) {
				continue;
			}
			const expression = attr.value ? this.sliceFragment(attr.value.range[0], attr.value.range[1]).raw : '';
			behavior = { type, expression: expression.replace(/^(["'])(.*)\1$/s, '$2') };
			if (type !== 'each') {
				return behavior;
			}
		}
		return behavior;
	}

	/**
	 * This second pass that interleaves comments is required because
	 * vue-eslint-parser provides comments separately (`templateBody.comments`)
	 * from the main node tree, so they cannot be emitted during `nodeize()`.
	 *
	 * The parent of a comment is the element that is open after the node before it. The ranges of vue-eslint-parser do
	 * not tell it: that of an element without an end tag ends with its last child, so the comment in `<li>a<!--b--><li>`
	 * is out of it.
	 */
	flattenNodes(nodeTree: readonly MLASTNodeTreeItem[]) {
		const nodeList = super.flattenNodes(nodeTree);
		const newNodeList: MLASTNodeTreeItem[] = [];
		const [templateStart, templateEnd] = this.state.templateRange;

		let index = 0;
		for (const { range, type } of this.state.comments) {
			while (index < nodeList.length && nodeList[index]!.offset < range[0]) {
				newNodeList.push(nodeList[index]!);
				index++;
			}

			const prevNode = newNodeList.at(-1);
			if (prevNode && range[1] <= prevNode.offset + prevNode.raw.length) {
				// The content of an element that the compiler removes is no node
				continue;
			}

			const isInTemplate = templateStart <= range[0] && range[1] <= templateEnd;
			const parentNode = isInTemplate && prevNode ? getOpenElementAfter(prevNode) : null;

			const comments = this.visitComment(
				{
					...this.sliceFragment(range[0], range[1]),
					depth: parentNode ? parentNode.depth + 1 : 0,
					parentNode,
				},
				{
					isBogus: type === 'HTMLBogusComment',
				},
			);
			for (const comment of comments) {
				if (comment.type === 'comment') {
					newNodeList.push(comment);
					this.appendChild(parentNode, comment);
				}
			}
		}

		return [...newNodeList, ...nodeList.slice(index)];
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		// All base post-processing is disabled because Vue's template parser
		// handles whitespace and node validity differently from raw HTML parsing.
		return super.afterFlattenNodes(nodeList, {
			exposeInvalidNode: false,
			exposeWhiteSpace: false,
			concatText: false,
		});
	}

	/**
	 * > In SFCs, it's recommended to use `PascalCase` tag names
	 * > for child components to differentiate from native HTML elements.
	 * > Although native HTML tag names are case-insensitive,
	 * > Vue SFC is a compiled format so we are able to use case-sensitive tag names in it.
	 * > We are also able to use `/>` to close a tag.
	 *
	 * A tag that is not a native one is a component to Vue, however it is written: Vue resolves
	 * the tag `T` to a component registered as `T`, `camelize(T)` or `capitalize(camelize(T))`,
	 * so `<fooBar>` and `<foo-bar>` are the component `FooBar`, and `<foobar>` is not. Here
	 * a name is a component, `authored`, when it
	 *
	 * - is a built-in component, as written (`Transition`) or in kebab-case (`transition-group`),
	 * - is a special element that renders what it is given (`component`, `slot`), which is `authored`
	 *   but is no component's name for {@link isComponentName} (a `<component>` whose `is` is a string has the type of the
	 *   name in the string),
	 * - has a capital initial (`FooBar`), a capital letter after a lowercase letter or a digit
	 *   (`fooBar`), or a `.` (`ui.Item`, a member of a namespace import of `<script setup>`).
	 *
	 * `foo-bar` is a `web-component`: the name of a custom element is also the kebab-case of a component,
	 * and markuplint does not know `compilerOptions.isCustomElement` of the project. Like the others it is
	 * matched by `FooBar` (see `MLParser.componentNameVariants`).
	 *
	 * A camelCase name of SVG (`clipPath`, `foreignObject`) is an element: Vue's `isNativeTag` takes
	 * it, and `isSVGElement` is case-sensitive.
	 *
	 * The user's `authoredElementName` replaces all of this, as it replaces any default of a parser.
	 *
	 * @see https://vuejs.org/guide/essentials/component-basics#using-a-component
	 * @see https://vuejs.org/api/built-in-components.html#built-in-components
	 * @see https://vuejs.org/api/built-in-special-elements.html#built-in-special-elements
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#isComponent
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, [
			// Built-in components
			...BUILT_IN_COMPONENTS,
			// Special elements
			'component',
			'slot',
			// Backward compatibility
			/^[A-Z]/,
			// A member of a namespace import
			/\./,
			// camelCase
			name => /[a-z\d][A-Z]/.test(name) && !isSVGElement(name),
		]);
	}

	/**
	 * Whether Vue takes a tag name for a native element: the lists of the HTML, SVG and MathML elements
	 * of `@vue/shared` that `isNativeTag` of `@vue/compiler-dom` is made of. Vue resolves any other tag to a
	 * component (`<card>` is the component `Card`), unless `compilerOptions.isCustomElement` of the project
	 * says it is a custom element, which markuplint does not know.
	 *
	 * The lists are Vue's own and the names are case-sensitive, as Vue's: an obsolete element that they
	 * do not hold (`marquee`) is no native tag to Vue, though markuplint has a specification for it.
	 *
	 * It is `MLParser#isNativeTag`, so what Vue resolves is what the document takes for native. The type
	 * selector (`Marquee` stands for `<marquee>`) reads it, and so does the guard that keeps a pretender off
	 * a native element, as `@markuplint/pretenders` does. The rules keyed on the specification still see
	 * `<marquee>`.
	 *
	 * It is not the rule of {@link isComponentName}, which tells by the form of a name alone whether it is
	 * a component's, for the target of a pretender and the root a scanner reads: `as: 'marquee'` is meant
	 * as the element there.
	 *
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a native tag
	 */
	isNativeTag(name: string): boolean {
		return isHTMLTag(name) || isSVGTag(name) || isMathMLTag(name);
	}

	/**
	 * Whether the name is a built-in component of Vue, as written or in kebab-case. They render the slot
	 * content that they are given (a wrapper that adds no element, as `Transition` and `KeepAlive`, or one
	 * that has no `id`, as `TransitionGroup`'s), so what the template shows of them is what they hold:
	 * `Teleport` moves the content in the document, and `Suspense` renders the default slot or the fallback.
	 *
	 * @see https://vuejs.org/api/built-in-components.html#built-in-components
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a built-in component
	 */
	isPassThroughComponent(name: string): boolean {
		return BUILT_IN_COMPONENTS.includes(name);
	}

	/**
	 * A name that Vue takes for a component (see {@link detectElementType}) and that names no special
	 * element: a built-in component as written or in kebab-case (`Transition`, `transition-group`), a capital
	 * initial (`FooBar`), a capital letter after a lowercase letter or a digit (`fooBar`), or a `.`
	 * (`ui.Item`). `foo-bar` is not one, as it may be a custom element, nor are `component` and `slot`, which render
	 * what they are given: they have no element to pretend to be.
	 *
	 * @param name - A tag name as written, case kept
	 * @returns Whether the name is a component's
	 */
	isComponentName(name: string): boolean {
		// `<transition>` is `<Transition>`, and a tag with a `.` is resolved by the name before it (`my-widget.v2` by
		// `my-widget`): a component by Vue, whatever a custom element name would say of it
		if (BUILT_IN_COMPONENTS.includes(name) || name.includes('.')) {
			return true;
		}
		if (isPotentialCustomElementName(name)) {
			return false;
		}
		return /^[A-Z]/.test(name) || (/[a-z\d][A-Z]/.test(name) && !isSVGElement(name));
	}
}

export const parser = new VueParser();
