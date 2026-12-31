import type { MLElement } from './element.js';
import type { AttributeNodeType } from './types.js';
import type { LiteralRenderingContext } from '../helper/literal-values.js';
import type { ExpressionLanguage, MLASTAttr, MLASTExpressionRange, MLASTTextPiece } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';
import type { AttrValueDecoding, DecodedAttrValue } from '@markuplint/shared';
import type { LiteralExpression } from '@markuplint/parser-utils';

import { compileDirectivePatterns, resolveDirective } from '@markuplint/ml-spec';
import { parseLiteralExpression, searchIDLAttribute, suggestIDLAttribute } from '@markuplint/parser-utils';

import { getFlatBranchesIn } from '../helper/flat-branches.js';
import { adjustForeignAttrName, getForeignAttrNamespace } from '../helper/foreign-attr-names.js';
import { getBooleanAttrNames, literalToString, renderLiteral } from '../helper/literal-values.js';
import { isPretendedAttr } from '../helper/pretended-attrs.js';
import { MLToken } from '../token/token.js';

import { MLDomTokenList } from './dom-token-list.js';
import { MLNode } from './node.js';
import { UnexpectedCallError, asciiLowerCase, decodeAttrValue, getPosition, vuePropKey } from '@markuplint/shared';

/**
 * Represents a DOM Attr (attribute) node wrapper in the markuplint DOM tree.
 * Wraps an AST attribute token and provides access to the attribute's name, value,
 * tokens (name, equal sign, quotes, value), and metadata such as whether
 * the attribute is a directive or has a dynamic value.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class MLAttr<T extends RuleConfigValue, O extends PlainData = undefined>
	extends MLNode<T, O, MLASTAttr>
	implements Attr
{
	/**
	 * A candidate attribute name suggested by the parser, if available.
	 */
	readonly candidate?: string;

	/**
	 * The end quote token of the attribute value, or null if the attribute has no value or quotes.
	 */
	readonly endQuote: MLToken | null = null;

	/**
	 * The equal sign token between the attribute name and value, or null if absent.
	 */
	readonly equal: MLToken | null = null;

	/**
	 * Whether this attribute is a directive (e.g., framework-specific attributes like `v-if` or `@click`).
	 */
	readonly isDirective?: true;

	/**
	 * Whether the value is the name of the element, as a string of the code (`is` of `<component is="p">`). It is a
	 * directive too ({@link isDirective}), but one whose value is a string and not code, unless
	 * {@link isExpressionValue} says so.
	 */
	readonly namesElement: boolean = false;

	/**
	 * Whether this attribute gives the element attributes that the markup does not show: a spread of the
	 * syntax tree (`{...props}`), or a directive that the spec says is one (`v-bind="obj"`,
	 * `DirectivePattern#isSpread`). `MLElement#hasSpreadAttr` is whether an element has one.
	 */
	readonly isSpread?: true;

	/**
	 * Whether this spread overrides an attribute of the same name wherever that one is written
	 * (`DirectivePattern#spreadOverridesWritten`: `x-bind="obj"` of Alpine.js), not only the ones before it.
	 */
	readonly spreadOverridesWritten?: true;

	/**
	 * Whether some render of the element does not have this attribute, as it is written in a branch of a statement of a
	 * template language that is in the tag (`MLASTDocument#flatStatements`):
	 * `<input <% if (a) { %> type="checkbox" <% } else { %> type="radio" <% } %>>`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	get isConditional(): boolean {
		this.#isConditional ??= this.#readOwner(el => getFlatBranchesIn(this, el).length > 0);
		return this.#isConditional;
	}

	#isConditional: boolean | undefined;

	/**
	 * Whether this attribute replaces the children of the element with markup that the template does not
	 * show (`v-html`, `x-html`, `dangerouslySetInnerHTML`: `DirectivePattern#isInnerHTML`; `set:html` of Astro:
	 * `MLASTHTMLAttr#isInnerHTML`, as the parser declares it). The elements
	 * that the markup holds are not all that the element has.
	 *
	 * It is absent for one that the children written in the element win over ({@link MLAttr.isOverriddenByChildren}).
	 */
	get isInnerHTML(): true | undefined {
		return this.isOverriddenByChildren ? undefined : this.#isInnerHTML;
	}

	#isInnerHTML: true | undefined;

	/**
	 * Whether the attribute has no effect, as children are written in the element (`children` of React:
	 * `DirectivePattern#yieldsToChildren`).
	 *
	 * The children are asked when this is read: the attributes are made before them.
	 */
	get isOverriddenByChildren(): boolean {
		return (
			this.#yieldsToChildren &&
			[...this.ownerElement.getPureChildNodes()].some(
				child =>
					!child.is(child.COMMENT_NODE) &&
					// JSX has no text of white space that has a line break
					!(child.is(child.TEXT_NODE) && child.raw.includes('\n') && child.raw.trim() === '') &&
					!(
						child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) &&
						child.textContent === '' &&
						// A child all the same, though it is rendered in another place
						!child.rendersElsewhere
					),
			)
		);
	}

	#yieldsToChildren = false;

	/**
	 * Whether this attribute replaces the children of the element with a text that the template does not show
	 * (`v-text`, `x-text`: `DirectivePattern#isTextContent`; `set:text` of Astro: `MLASTHTMLAttr#isTextContent`, as
	 * the parser declares it). What the markup holds in the element is not what the element has, but no element of
	 * an unknown `id` can be among it.
	 */
	readonly isTextContent?: true;

	/**
	 * Whether this attribute shows and hides the element with a style, by its value (`v-show`, `x-show`:
	 * `DirectivePattern#togglesDisplay`). The element is in the document either way.
	 */
	readonly togglesDisplay?: true;

	/**
	 * Whether this attribute makes the framework render the content of a `<template>` that has it (`x-if`:
	 * `DirectivePattern#rendersTemplateContent`). It says nothing of the attribute on another element.
	 */
	readonly rendersTemplateContent?: true;

	/**
	 * Whether this attribute makes the framework render the content of a `<template>` that has it in another place
	 * (`x-teleport`: `DirectivePattern#rendersTemplateContentElsewhere`). It says nothing of the attribute on another
	 * element; `MLElement#rendersContentElsewhere` does.
	 */
	readonly rendersTemplateContentElsewhere?: true;

	/**
	 * Whether this attribute is not a repeat of an attribute of the same name on the same element (`:class`
	 * beside `class`, which Vue merges): it is not compared by {@link MLAttr.nameKey}. Whether the same one
	 * written twice is a repeat is told by {@link MLAttr.duplicateKey}.
	 */
	readonly isDuplicatable: boolean;

	/**
	 * Whether the value of this attribute is written as code (`{x}` of JSX, `:x="…"` of Vue, a value of
	 * `=` in Pug, a masked block of a template language), whatever the code is: a literal (`{true}`) or not
	 * (`{cond}`). It is a matter of syntax, which a rule that checks how the value is written reads
	 * (`attr-value-quotes`, `no-unescaped-char`), while {@link MLAttr.isDynamicValue} is a matter of the
	 * value that results.
	 */
	readonly isExpressionValue?: true;

	/**
	 * Where the expressions are in a value that is a text with expressions in it (`a-{b}` of Svelte), as offsets in the
	 * `raw` of {@link MLAttr.valueNode}. Such a value is not {@link MLAttr.isExpressionValue}, as its quotes and its text are
	 * those of a string, but what is in these ranges is code: a rule that judges how the text is written passes over them.
	 */
	readonly expressionRanges?: readonly MLASTExpressionRange[];

	/**
	 * The token representing the attribute name, or null for spread attributes.
	 */
	readonly nameNode: MLToken | null = null;
	/**
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-node-previoussibling%E2%91%A0
	 */
	readonly ownerElement: MLElement<T, O>;
	readonly #potentialName: string;
	readonly #potentialValue: string;
	readonly #literal: LiteralExpression | null = null;
	readonly #isPretended: boolean = false;
	/**
	 * The key that the directive pattern of the spec declares (`DirectivePattern#duplicateKey`), `null` for a
	 * pattern that never counts a repeat, and `undefined` when it says nothing of it.
	 */
	readonly #declaredDuplicateKey: string | null | undefined;
	/**
	 * Whether the declared key is the name of an attribute, which the element folds (`DirectiveResolution#duplicateKeyFolds`).
	 */
	readonly #declaredDuplicateKeyFolds: boolean = false;
	/**
	 * Whether a directive pattern of the spec resolved the name of this attribute.
	 */
	readonly #matchedDirectivePattern: boolean = false;
	readonly #valueType: 'string' | 'number' | 'boolean' | 'code' = 'string';
	/** Whether a template language writes the value, so that the attribute itself is a text of the source */
	readonly #isValueOfTemplate: boolean = false;
	#rendering?: Rendering;

	/**
	 * The value written in the markup with its character references decoded, or null for a value that is not (code,
	 * a value that the parser gives, a directive, a spread).
	 */
	#decoded: DecodedAttrValue | null | undefined;
	/**
	 * The whitespace token after the equal sign, or null if absent.
	 */
	readonly spacesAfterEqual: MLToken | null = null;

	/**
	 * The whitespace token before the equal sign, or null if absent.
	 */
	readonly spacesBeforeEqual: MLToken | null = null;

	/**
	 * The whitespace token before the attribute name, or null if absent.
	 */
	readonly spacesBeforeName: MLToken | null = null;

	/**
	 * The start quote token of the attribute value, or null if the attribute has no value or quotes.
	 */
	readonly startQuote: MLToken | null = null;

	/**
	 * The token representing the attribute value, or null if the attribute has no value.
	 */
	readonly valueNode: MLToken | null = null;

	/**
	 * Creates a new MLAttr instance from an AST attribute token.
	 *
	 * @param astToken - The AST attribute token to wrap
	 * @param ownElement - The element that owns this attribute
	 */
	constructor(
		astToken: MLASTAttr,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		ownElement: MLElement<T, O>,
	) {
		super(astToken, ownElement.ownerMLDocument);

		this.ownerElement = ownElement;

		if (this._astToken.type === 'spread') {
			this.#valueType = 'code';
			this.#potentialName = '#spread';
			this.#potentialValue = this._astToken.raw;
			this.isDirective = true;
			this.isSpread = true;
			this.isExpressionValue = true;
			this.isDuplicatable = true;
			return;
		}

		this.spacesBeforeName = new MLToken(this._astToken.spacesBeforeName);
		this.nameNode = new MLToken(this._astToken.name);
		this.namesElement = this._astToken.namesElement === true;
		this.spacesBeforeEqual = new MLToken(this._astToken.spacesBeforeEqual);
		this.equal = new MLToken(this._astToken.equal);
		this.spacesAfterEqual = new MLToken(this._astToken.spacesAfterEqual);
		this.startQuote = new MLToken(this._astToken.startQuote);
		this.valueNode = new MLToken(this._astToken.value);
		this.endQuote = new MLToken(this._astToken.endQuote);
		this.candidate = this._astToken.candidate;
		this.#potentialValue = this._astToken.potentialValue ?? this.valueNode?.raw ?? '';
		this.expressionRanges = this._astToken.expressionRanges;
		this.#isPretended = isPretendedAttr(this._astToken);

		// The language that the value is written in, when the value is code of a language that can be read as a literal
		let language: ExpressionLanguage | undefined;

		const { acceptedAttrNames } = ownElement.ownerMLDocument.specs;

		if (this._astToken.potentialName == null) {
			// Try declarative directive pattern resolution from spec
			const patterns = ownElement.ownerMLDocument.specs.directivePatterns ?? [];
			const resolution =
				patterns.length > 0
					? resolveDirective(this.nameNode?.raw ?? '', compileDirectivePatterns(patterns))
					: null;

			if (resolution) {
				this.#matchedDirectivePattern = true;
				this.#declaredDuplicateKey = resolution.duplicateKey;
				this.#declaredDuplicateKeyFolds = resolution.duplicateKeyFolds === true;
				this.#potentialName = resolution.potentialName ?? this.nameNode?.raw ?? '';
				this.isExpressionValue = resolution.isDynamicValue;
				this.isDirective = resolution.isDirective || this._astToken.namesElement;
				this.isSpread = resolution.isSpread;
				this.spreadOverridesWritten = resolution.spreadOverridesWritten;
				this.#isInnerHTML = resolution.isInnerHTML;
				this.#yieldsToChildren = resolution.yieldsToChildren === true;
				this.isTextContent = resolution.isTextContent;
				this.togglesDisplay = resolution.togglesDisplay;
				this.rendersTemplateContent = resolution.rendersTemplateContent;
				this.rendersTemplateContentElsewhere = resolution.rendersTemplateContentElsewhere;
				this.isDuplicatable = resolution.isDuplicatable ?? this._astToken.isDuplicatable;
				if (resolution.valueType) {
					this.#valueType = resolution.valueType;
				}
				language = resolution.expressionLanguage;
			} else {
				this.#potentialName = this.nameNode?.raw ?? '';
				this.isExpressionValue = this._astToken.isDynamicValue;
				this.isDirective = this._astToken.isDirective || this._astToken.namesElement;
				this.isDuplicatable = this._astToken.isDuplicatable;
				this.#isInnerHTML = this._astToken.isInnerHTML;
				this.isTextContent = this._astToken.isTextContent;
				language = ownElement.ownerMLDocument.attrExpressionLanguage;
				// `${a}` is of a tagged template literal, which a library may take for a prop (`htm`)
				this.#isValueOfTemplate = !language && !this.valueNode.raw.startsWith('${');
			}

			// IDL attribute resolution (after directivePatterns)
			if (!this.isDirective) {
				const { name, candidate } = resolveIDLAttribute(
					this.#potentialName,
					this.nameNode?.raw ?? '',
					acceptedAttrNames,
				);
				this.#potentialName = name;
				if (!resolution) {
					this.candidate = candidate ?? this.candidate;
				}
			}
		} else {
			// Parser-set potentialName takes precedence. Its value is not the value of the attribute
			// (a condition of `class:list`, a variable of a shorthand), so it is not read as a literal, unless the
			// parser says that it is (a name that the language writes in another way, `'data-value'="x"` of Pug).
			this.#potentialName = this._astToken.potentialName;
			this.isExpressionValue = this._astToken.isDynamicValue;
			this.isDirective = this._astToken.isDirective || this._astToken.namesElement;
			this.isDuplicatable = this._astToken.isDuplicatable;
			this.#isInnerHTML = this._astToken.isInnerHTML;
			this.isTextContent = this._astToken.isTextContent;
			if (this._astToken.isValueOfPotentialName) {
				language = ownElement.ownerMLDocument.attrExpressionLanguage;
				// The name is the attribute's own, only written in another way (`xlink : href` of JSX), so it is resolved as
				// a name written plainly
				const { name, candidate } = resolveIDLAttribute(
					this.#potentialName,
					this.#potentialName,
					acceptedAttrNames,
				);
				this.#potentialName = name;
				this.candidate = candidate ?? this.candidate;
			}
		}

		this.#literal = this.#readLiteral(language);
	}

	/**
	 * Whether the framework does not output this attribute, which is known from its value being a literal
	 * that the framework drops (`disabled={false}`, `title={null}`). It is still in the list of the
	 * attributes of the element (`MLElement#attributes`), as a name that is misspelled is so whatever its
	 * value is, and a lookup by name (`getAttribute`, `hasAttribute`) does not find it, as the DOM does not.
	 * An absent attribute is {@link MLAttr.isDynamicValue} as well, so that a rule that reads the value skips it.
	 *
	 * Which rules skip it: a rule that judges the value or the presence of an attribute (the value of
	 * `aria-*`, a required attribute, a conflict between two attributes) reads what the framework outputs,
	 * and an attribute that is not output is not there to judge. A rule that judges the name (a misspelling,
	 * a deprecated or obsolete attribute, the order) judges what the author wrote, so it still reports an
	 * absent attribute.
	 */
	get isAbsent(): true | undefined {
		return this.#render().absent ? true : undefined;
	}

	/**
	 * Whether the value of this attribute is not known: the code is not a literal (`{cond}`), the text has an
	 * expression in it (`a-{b}`, of which {@link MLAttr.knownTexts} tells what is known), the framework renders a
	 * literal in a way that is not known (`disabled={""}`), or the attribute is not output ({@link MLAttr.isAbsent}),
	 * where there is no value to read.
	 *
	 * It is not whether the value is written as code (that is {@link MLAttr.isExpressionValue}): a
	 * literal that is written as code (`aria-busy={true}`) is rendered by the framework to a value
	 * (`"true"`), which is known.
	 *
	 * A rule that reads it to skip a value that it cannot know reads this; a rule that asks how the
	 * value is written (its quotes, its escapes) reads {@link MLAttr.isExpressionValue} instead.
	 *
	 * On a component (`elementType: "authored"`) an attribute is a prop, which is rendered where it is
	 * forwarded to, not here: a literal in it is not dynamic, and its `value` is the string form of the
	 * literal ({@link MLAttr.literal}). What the component renders is not known, and that is told by
	 * `MLElement#hasMutableChildren`, not by the attributes of the component.
	 */
	get isDynamicValue(): true | undefined {
		return this.#render().dynamic ? true : undefined;
	}

	/**
	 * Whether the component that this attribute is a prop of may take it for itself and not pass it on to
	 * the element: it is an attribute of the element that a component stands for by its `as` attribute
	 * (`PretenderContextPretender#fromAsAttribute`), where it is taken from the props that are written
	 * on the component. What the component renders of them is not known (Chakra UI consumes its style
	 * props, such as `align`, and styled-components passes on a prop that is not transient or filtered
	 * by `shouldForwardProp`), so a rule that judges the name or the value of an attribute against the
	 * element does not judge it.
	 *
	 * > By default, the chakra factory only filters chakra related style props from getting to the DOM.
	 *
	 * @see https://chakra-ui.com/docs/styling/chakra-factory
	 *
	 * > If you want to prevent props meant to be consumed by styled components from being passed to the underlying React node or rendered to the DOM element, you can prefix the prop name with a dollar sign ($), turning it into a transient prop.
	 *
	 * @see https://styled-components.com/docs/api#transient-props
	 *
	 * It is not whether the attribute is output ({@link MLAttr.isAbsent}), and the element's role and its
	 * content model read the attribute as it is written (a selector reads a value that is known only when it is rendered
	 * as not decided, {@link MLAttr.dynamicValue}). A rule that judges how the
	 * attribute is written in the source, whatever the element is (`attr-value-quotes`, `attr-order`,
	 * `no-duplicate-attr`, `no-unescaped-char`), does not ask either.
	 *
	 * A pretender that is given by a configuration says what the component passes on
	 * (`inheritAttrs`, `omitInheritedAttrs`), so its attributes are not asked here.
	 */
	get mayBeConsumed(): boolean {
		const context = this.ownerElement.pretenderContext;
		return context?.type === 'origin' && context.fromAsAttribute === true && !this.#isPretended;
	}

	/**
	 * Whether this attribute is made by a pretender (`pretenders` of a configuration): it is not in the
	 * source, so the position of its tokens is that of the element, and a fix of a violation on it
	 * would rewrite the tag.
	 *
	 * An attribute that a pretender takes over from the source (`inheritAttrs`) is not.
	 *
	 * A fix of a violation that is reported on a pretended attribute is dropped (`MLRule`), and a rule
	 * that fixes by the range of the attributes of an element (`attr-order`) leaves them out.
	 */
	get isPretended(): boolean {
		return this.#isPretended;
	}

	/**
	 * The literal that the value of this attribute is written as, when it is nothing but a literal in a
	 * language that can be read as one: `{true}`, `{"x"}`, `:x="0"`, or no value at all in the
	 * shorthand of JSX (`<div aria-hidden>` is `true`). `null` otherwise.
	 *
	 * What a literal is rendered as depends on the framework, the element and the attribute name
	 * ({@link MLAttr.value}, {@link MLAttr.isAbsent}); this is what is written.
	 */
	get literal(): LiteralExpression | null {
		return this.#literal;
	}

	/**
	 * Returns the "string" if HTML syntax. Otherwise, returns a type in its syntax. An attribute whose value
	 * is a literal that is resolved is "string", whichever language it is written in.
	 *
	 * @default "string"
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	get valueType(): 'string' | 'number' | 'boolean' | 'code' {
		return this.#render().resolved ? 'string' : this.#valueType;
	}

	/**
	 * Returns the local name of the attribute: the name without its prefix when the attribute is in a namespace
	 * ({@link MLAttr.namespaceURI}), and the whole name otherwise (`xlink:href` of an HTML element, `foo:bar`).
	 * That of a spread attribute of the syntax (`{...props}`) is `#spread`.
	 *
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-attr-localname
	 */
	get localName(): string {
		if (this._astToken.type === 'spread') {
			return '#spread';
		}
		const name = this.#potentialName;
		// The HTML parser lower-cases a name. Only one with a colon is lower-cased here, as no rule or selector reads the
		// others by this name: `domName` and `nameKey` are the names that are folded
		return (
			this.#foreignNamespace?.localName ??
			(name.includes(':') && !this.isSetThroughDOMAPI ? asciiLowerCase(name) : name)
		);
	}

	/**
	 * Returns the qualified attribute name (the potential name resolved by the parser).
	 *
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#dom-attr-name
	 */
	get name(): string {
		return this.#potentialName;
	}

	/**
	 * The name that the DOM gives this attribute, which two spellings of a name share when they are
	 * one attribute (`ID` and `id` on a `<div>`, `VIEWBOX` and `viewbox` on an `<svg>` that the
	 * HTML parser reads). `name` keeps the spelling of the source for a message, and for
	 * `case-sensitive-attr-name`.
	 *
	 * It depends on how the name gets into the DOM (`MLDocument#attrNameRoute`) and on the element:
	 * the HTML parser lower-cases a name, and restores the case of the names of SVG and MathML;
	 * `setAttribute` lower-cases a name only on an element of the HTML namespace, so `ROLE` on an
	 * `<svg>` that code sets is `ROLE`, which is not `role`. The attribute of a component is a prop,
	 * which keeps its spelling, except in Vue where `my-label` and `myLabel` are one prop.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-element-setattribute
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state
	 */
	get nameKey(): string {
		return this.keyOf(this.#potentialName);
	}

	/**
	 * The key under which two attributes of one element are a repeat, or `null` when any number of this one
	 * is fine. For an attribute of the DOM it is {@link MLAttr.nameKey}, the name that the DOM gives it. For a
	 * directive (`@keydown.enter`, `on:click`, `hx-on:click`) and an attribute that may repeat the name of
	 * another (`:class`, which Vue merges with `class`) it is what the framework keeps of the name, as follows.
	 *
	 * A directive is not an attribute of the DOM, so what its name resolves to (`onkeydown` for every
	 * `@keydown.*`) says nothing of whether it is written twice: the framework decides it, by what it keeps of
	 * the name as it is written.
	 *
	 * - Vue reports an attribute whose name is written the same, modifiers included, and not the same
	 *   listener (`@keydown.enter` and `@keydown.space` are the handlers of one array, and so are `@click` and
	 *   `v-on:click`). It keeps the case of the name of a listener of an element (`@KEYDOWN` is `on:KEYDOWN`), and
	 *   it silently drops the later one of two `v-bind` that make the same key (`:id.prop` and `.id`, `.camel`
	 *   and the camelCase name, a modifier that it does not know). A spec declares that key
	 *   (`DirectivePattern#duplicateKey`).
	 * - Svelte takes any number of `on:`, `use:` and `bind:this`, in the case that they are written (a spec
	 *   says so by `DirectivePattern#isDuplicatable`). Its compiler errors on the repeat of `class:`,
	 *   `style:` and the bound attributes of the same name, which the parser reports as it is.
	 * - Alpine and htmx read the attributes that the HTML parser of the browser makes, so the case of the name
	 *   is folded as for any attribute ({@link MLAttr.keyOf}), but a spelling that differs
	 *   (`@click` and `x-on:click`, `hx-on:click` and `hx-on-click`) is another attribute.
	 *
	 * Whether a name is folded is told by the route that the name takes into the DOM
	 * ({@link MLDocument.attrNameRoute}): only the HTML parser folds it. A key that a spec declares is
	 * the spelling of the framework's own key, and is not folded, except one that is the name of an attribute
	 * (`DirectivePattern#duplicateKeyModifiers`): it is a repeat of that attribute written as such, so it is
	 * folded as the attribute is (`:view-box.camel` and `:viewBox` on a `<div>`).
	 *
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/parser.ts#tokenizer
	 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/transformElement.ts#dedupeProperties
	 * @see https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/compiler/phases/1-parse/state/element.js#element
	 * @see https://github.com/alpinejs/alpine/blob/main/packages/alpinejs/src/directives.js#directives
	 * @see https://github.com/bigskysoftware/htmx/blob/master/src/htmx.js#htmx
	 */
	get duplicateKey(): string | null {
		if (this.nameNode === null) {
			return null;
		}
		if (this.#declaredDuplicateKey !== undefined) {
			return this.#declaredDuplicateKey !== null && this.#declaredDuplicateKeyFolds
				? this.keyOf(this.#declaredDuplicateKey)
				: this.#declaredDuplicateKey;
		}
		// What no spec pattern resolved is what the parser made of the name (`class:list` and `client:load` of
		// Astro, the classes of Pug): an attribute of the DOM, compared by `nameKey` unless it may repeat.
		if (!this.#matchedDirectivePattern) {
			return this.isDuplicatable ? null : this.nameKey;
		}
		// A pattern that says nothing of the key. A directive, and an attribute that may repeat the name of
		// another (`:class` of Vue, whose `isDuplicatable` lists names), are keyed by the name as written; any
		// other (`:id` of Vue) is the attribute of that name.
		if (!this.isDirective && !this.isDuplicatable) {
			return this.nameKey;
		}
		return this.#foldDirectiveName(this.nameNode.raw);
	}

	/**
	 * The key of `name`, a name of a spec, of an option or of a lookup, as this attribute is keyed:
	 * `name` is this attribute when its key is {@link MLAttr.nameKey}. Only the ASCII letters fold,
	 * as the HTML syntax says (`toLowerCase` also turns U+212A KELVIN SIGN into `k`).
	 *
	 * It is computed when asked, not stored by the constructor: it reads the owner element (its
	 * type and namespace) and the document, which are complete only after the attribute is built.
	 *
	 * @param name - A name as written
	 * @returns The key that two spellings of one attribute share
	 */
	keyOf(name: string): string {
		const el = this.ownerElement;
		if (el.elementType === 'authored') {
			return el.ownerMLDocument.componentNameVariants ? vuePropKey(name) : name;
		}
		if (!el.isForeignElement) {
			return asciiLowerCase(name);
		}
		if (this.isSetThroughDOMAPI) {
			return name;
		}
		return adjustForeignAttrName(asciiLowerCase(name), el.namespaceURI);
	}

	/**
	 * Whether `name` is the name of this attribute: the spelling it is written in, or another that
	 * the DOM makes the same attribute ({@link MLAttr.keyOf}). A spec, an option and the lookups of
	 * the element ask this, so the case of a name is decided here and not in each of them.
	 *
	 * A name with a capital letter that code sets on an element of the HTML namespace is a prop of
	 * the framework (`defaultValue` of React), not an attribute of the DOM: only its exact spelling
	 * is it, and `defaultvalue` is not (see {@link MLAttr.isPrefixedBy} for a prefix).
	 *
	 * The name that a directive is written with (`:title`, `hx-on:click`) is one of its names, beside the one that it
	 * resolves to (`title`, `onclick`): it is what the user sees in the source and writes in an option. A selector does
	 * not find it by that name ({@link MLAttr.domName}).
	 *
	 * @param name - A name of a spec, an option or a lookup
	 * @returns `true` if `name` is this attribute
	 */
	isNamedBy(name: string): boolean {
		if (name === this.#potentialName || this.isWrittenAs(name)) {
			return true;
		}
		if (this.#isFrameworkPropName(name)) {
			return false;
		}
		return this.keyOf(name) === this.nameKey;
	}

	/**
	 * Whether the name of this attribute starts with `prefix`, a prefix of an option
	 * (`ignoreAttrNamePrefix`): as it is written, or as the DOM gives the name ({@link MLAttr.keyOf}).
	 * A prefix with a capital letter that code sets on an element of the HTML namespace is the prefix
	 * of a name of the framework, and only its exact spelling is it, as for {@link MLAttr.isNamedBy}.
	 * The name that a directive is written with counts as well, as there.
	 *
	 * @param prefix - A prefix of an option
	 * @returns `true` if the name of this attribute starts with `prefix`
	 */
	isPrefixedBy(prefix: string): boolean {
		if (this.#potentialName.startsWith(prefix)) {
			return true;
		}
		const written = this.#directiveName;
		if (written !== null && this.#foldDirectiveName(written).startsWith(this.#foldDirectiveName(prefix))) {
			return true;
		}
		if (this.#isFrameworkPropName(prefix)) {
			return false;
		}
		return this.nameKey.startsWith(this.keyOf(prefix));
	}

	/**
	 * Whether `name` is the name that this directive is written with (`:title`, `@click`, `hx-on:click`). Its case is
	 * folded where the HTML parser reads the name, as that of any attribute, and is kept where a compiler does, as Vue
	 * keeps `@KEYDOWN`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 * @param name - A name of an option
	 * @returns `true` if it is, `false` for an attribute that is no directive
	 */
	isWrittenAs(name: string): boolean {
		const written = this.#directiveName;
		return written !== null && this.#foldDirectiveName(name) === this.#foldDirectiveName(written);
	}

	/**
	 * The name as written of a directive: an attribute that a pattern of a spec matches (`DirectivePattern`), or that the
	 * parser says is one or gives another name (`set:html` and `class:list` of Astro). Otherwise `null`.
	 */
	get #directiveName(): string | null {
		const written = this.nameNode?.raw;
		return written && (this.#matchedDirectivePattern || this.isDirective || written !== this.#parsedName)
			? written
			: null;
	}

	/** The name that the parser gives, before a pattern or the spec resolves it */
	get #parsedName(): string | undefined {
		return (this._astToken.type === 'attr' ? this._astToken.potentialName : undefined) ?? this.nameNode?.raw;
	}

	#foldDirectiveName(name: string): string {
		return this.ownerElement.ownerMLDocument.attrNameRoute === 'html-parser' ? this.keyOf(name) : name;
	}

	/**
	 * A name with a capital letter that code sets on an element of the HTML namespace is a prop of the
	 * framework (`defaultValue` of React), not an attribute of the DOM: the DOM folds what `setAttribute`
	 * is given, and a prop is read as it is written.
	 */
	#isFrameworkPropName(name: string): boolean {
		const el = this.ownerElement;
		return el.elementType !== 'authored' && !el.isForeignElement && this.isSetThroughDOMAPI && /[A-Z]/.test(name);
	}

	/**
	 * Whether the name of this attribute reaches the DOM through the DOM API (`setAttribute`) and
	 * not through the HTML parser of the browser: what the parser says of its language
	 * (`MLDocument#attrNameRoute`), and for a parser that says it of a dynamic attribute only
	 * (Svelte), whether this one is written as code, or has an expression in it: how its name is set is a matter of how
	 * it is written, not of the value that results.
	 */
	get isSetThroughDOMAPI(): boolean {
		const route = this.ownerElement.ownerMLDocument.attrNameRoute;
		return (
			route === 'dom-api' ||
			(route === 'dom-api-when-dynamic' &&
				(this.isExpressionValue === true || this.expressionRanges !== undefined))
		);
	}

	/**
	 * Whether a selector matches the name of this attribute without regard to ASCII case: the DOM
	 * does so for an element of the HTML namespace and not for one of SVG or MathML, nor for a prop.
	 *
	 * @implements `SelectorAttr#nameCaseInsensitive` of `@markuplint/selector`
	 */
	get nameCaseInsensitive(): boolean {
		const el = this.ownerElement;
		return el.elementType !== 'authored' && !el.isForeignElement;
	}

	/**
	 * Whether the value is known only when it is rendered ({@link MLAttr.isDynamicValue}): a selector must not compare
	 * its code as a value. It is a boolean because `SelectorAttr#dynamicValue` of `@markuplint/selector` is the one that
	 * a selector reads.
	 *
	 * @implements `SelectorAttr#dynamicValue` of `@markuplint/selector`
	 */
	get dynamicValue(): boolean {
		return this.isDynamicValue === true;
	}

	/**
	 * The texts before, between and after the expressions of a value that is a text with expressions in it
	 * ({@link MLAttr.expressionRanges}), as the DOM has them: `a-{b}` has `a-` and an empty one. Absent means that the
	 * value is known, or that nothing of it is. A directive has none, as its value is only a part of what the attribute
	 * has (`style:width="{w}px"`).
	 *
	 * @implements `SelectorAttr#knownTexts` of `@markuplint/selector`
	 */
	get knownTexts(): readonly string[] | undefined {
		if (!this.expressionRanges || this.isExpressionValue || this.isDirective) {
			return undefined;
		}
		const raw = this.valueNode?.raw ?? '';
		const decoding = this.#decoding();
		const starts = [0, ...this.expressionRanges.map(range => range.end)];
		const ends = [...this.expressionRanges.map(range => range.start), raw.length];
		return starts.map((start, i) => {
			const text = raw.slice(start, ends[i]);
			return decoding ? decodeAttrValue(text, decoding).value : text;
		});
	}

	/**
	 * Whether the output has this attribute whatever the code in its value gives. A template language replaces the code with
	 * its text (`hidden="{{ a }}"`), where a framework leaves out an attribute whose value is `false` (`hidden={a}`). One
	 * whose value is a text for certain (`a-{b}`, a template literal with a text in it) is there too.
	 *
	 * `hidesSubtreeByMarkup` of `@markuplint/ml-spec` reads it, as any `hidden` that is there hides the element.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	get isAlwaysOutput(): boolean {
		if (this.isAbsent || this.isDirective || this.isConditional) {
			return false;
		}
		return (
			!this.isDynamicValue ||
			this.#isValueOfTemplate ||
			!!this.knownTexts?.some(Boolean) ||
			isCodeOfText(this.valueNode?.raw ?? '')
		);
	}

	/**
	 * Whether the framework does not output this attribute, so that no selector matches it
	 * ({@link MLAttr.isAbsent}). It is a boolean because `SelectorAttr#absent` of `@markuplint/selector`
	 * is the one that a selector reads.
	 *
	 * @implements `SelectorAttr#absent` of `@markuplint/selector`
	 */
	get absent(): boolean {
		return this.isAbsent === true;
	}

	/**
	 * Whether another attribute of the same name is the one that the element has
	 * (`MLElement#getAttributeNode`, which reads the one that the language keeps), so that no selector matches this
	 * one. A directive, a spread, and an attribute that the framework merges with another of its name (`:class`) are
	 * not overridden, and do not override the attribute they are merged with.
	 *
	 * @implements `SelectorAttr#overridden` of `@markuplint/selector`
	 */
	get overridden(): boolean {
		if (this.#overridden !== undefined) {
			return this.#overridden;
		}
		if (this.isDirective || this.isSpread || this.isDuplicatable) {
			return false;
		}
		const deciding = this.#readOwner(el => el.getAttributeNode(this.name));
		// One that the framework merges with this one (`:class`, `class:list`) adds to it, and overrides nothing
		const overridden = deciding !== null && deciding !== this && !deciding.isDuplicatable && !deciding.isDirective;
		// Read once the element is complete: which attribute decides depends on its type (`MLElement#elementType`)
		if (this.ownerElement.elementType !== undefined) {
			this.#overridden = overridden;
		}
		return overridden;
	}

	#overridden: boolean | undefined;

	/**
	 * Asks the element that has this attribute about itself as it is written: what a component renders has attributes of
	 * its own.
	 */
	#readOwner<R>(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		read: (el: MLElement<T, O>) => R,
	): R {
		const el = this.ownerElement;
		return el.readAsWritten(() => read(el));
	}

	/**
	 * The name that a selector is matched with.
	 *
	 * @implements `SelectorAttr#domName` of `@markuplint/selector`
	 */
	get domName(): string {
		return this.nameKey;
	}

	/**
	 * Whether a name of a selector is this prop once it is camelized: the props of a Vue component.
	 *
	 * @implements `SelectorAttr#nameIsCamelized` of `@markuplint/selector`
	 */
	get nameIsCamelized(): boolean {
		const el = this.ownerElement;
		return el.elementType === 'authored' && el.ownerMLDocument.componentNameVariants;
	}

	/**
	 * Returns the namespace URI of this attribute: the one that the HTML parser gives a few names (`xlink:href`,
	 * `xml:lang`, `xmlns`) on an element of SVG or MathML, otherwise `null`. An attribute does not inherit the
	 * namespace of its element.
	 *
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-attr-namespaceuri
	 */
	get namespaceURI(): string | null {
		return this.#foreignNamespace?.namespaceURI ?? null;
	}

	/**
	 * It is computed when asked, not by the constructor: `MLElement` builds its attributes before it has a namespace, and
	 * a pretender, or the place that a component renders its children in, gives it another one later.
	 *
	 * The HTML parser lower-cases a name before it adjusts it, so `XLINK:HREF` is `xlink:href`. A name that code sets
	 * keeps its case, and is not.
	 */
	get #foreignNamespace() {
		if (this.isSpread) {
			return null;
		}
		const name = this.#potentialName;
		return getForeignAttrNamespace(
			this.isSetThroughDOMAPI ? name : asciiLowerCase(name),
			this.ownerElement.namespaceURI,
		);
	}

	/**
	 * Returns a string appropriate for the type of node as `Attr`
	 *
	 * @see https://dom.spec.whatwg.org/#ref-for-attr%E2%91%A4
	 */
	get nodeName(): string {
		return this.name;
	}

	/**
	 * Returns a number appropriate for the type of `Attr`
	 */
	get nodeType(): AttributeNodeType {
		return this.ATTRIBUTE_NODE;
	}

	/**
	 * Returns the attribute value, equivalent to the `value` property.
	 *
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#dom-node-nodevalue
	 */
	get nodeValue() {
		return this.value;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-attr-prefix
	 */
	get prefix(): string | null {
		throw new UnexpectedCallError('Not supported "prefix" property');
	}

	/**
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	get rule() {
		return this.ownerElement.rule;
	}

	/**
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	override get selectedRule() {
		return this.ownerElement.selectedRule;
	}

	/**
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#dom-attr-specified
	 */
	get specified(): true {
		return true;
	}

	/**
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#dom-node-textcontent
	 */
	get textContent(): string {
		return this.value;
	}

	/**
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 */
	get tokenList(): MLDomTokenList | null {
		return this.isDynamicValue && !this.knownTexts ? null : new MLDomTokenList(this.value, [this]);
	}

	/**
	 * @implements DOM API: `Attr`
	 * @see https://dom.spec.whatwg.org/#dom-attr-value
	 */
	get value(): string {
		return this.#render().value;
	}

	/**
	 * Reads the literal that the value is written as, which is decided by the language of the
	 * code: what the parser says for the attribute it reads, what the directive pattern says for the
	 * one that a spec resolves, and always JavaScript for the one that a pretender makes.
	 *
	 * An attribute that has no value (`:disabled`, which Vue reads as `:disabled="disabled"`) is not the
	 * empty string, and a value that is not an attribute value (the condition of a directive, a
	 * `{name}` shorthand, which have a `potentialName`) is not read, unless the parser says that the value is the one
	 * of the attribute that `potentialName` names (`MLASTAttr#isValueOfPotentialName`).
	 *
	 * @param language - The language that the parser or the pattern says, or the language of the expressions of the
	 *   document for a value that the parser says is the one of `potentialName`
	 */
	#readLiteral(language: ExpressionLanguage | undefined): LiteralExpression | null {
		if (this.isDirective || !this.valueNode) {
			return null;
		}

		if (this.isExpressionValue) {
			const isJavaScript = this.#isPretended || language === 'javascript';
			// A value that is not written has no equal sign. A pretender's expression has none either.
			const isWritten = this.#isPretended || this.equal?.raw !== '';
			// `potentialValue` is the expression itself when the value of the token has more than it
			// (Svelte's `disabled="{false}"` is the expression `false` in quotes)
			return isJavaScript && isWritten ? parseLiteralExpression(this.#potentialValue) : null;
		}

		// The shorthand of JSX: an attribute without a value is `true`. An attribute that a pretender made has no
		// tokens of a value either, and is not written in JSX.
		const document = this.ownerElement.ownerMLDocument;
		if (
			document.booleanish &&
			!this.#isPretended &&
			this._astToken.type === 'attr' &&
			(this._astToken.potentialName == null || this._astToken.isValueOfPotentialName) &&
			this.equal?.raw === '' &&
			this.valueNode.raw === ''
		) {
			return { type: 'boolean', value: true, key: 'true' };
		}

		return null;
	}

	/**
	 * What the attribute is: the value, whether it is known, and whether it is output at all.
	 * A literal is rendered as the framework renders it (see `renderLiteral`), which depends on the
	 * owner element, so it is done on first use and not by the constructor: `MLElement` makes its
	 * attributes before it knows its own type.
	 */
	#render(): Rendering {
		if (this.#rendering) {
			return this.#rendering;
		}

		const literal = this.#literal;
		let rendering: Rendering;
		if (!literal) {
			rendering = {
				value: this.#decode()?.value ?? this.#potentialValue,
				dynamic: this.isExpressionValue === true || this.expressionRanges !== undefined,
				absent: false,
				resolved: false,
			};
		} else if (this.ownerElement.elementType === 'authored') {
			// A component receives the literal as a prop. It is rendered by the element that the
			// prop is forwarded to, which is not known here.
			rendering = { value: literalToString(literal), dynamic: false, absent: false, resolved: true };
		} else {
			const rendered = renderLiteral(literal, this.#renderingContext());
			switch (rendered.kind) {
				case 'value': {
					const value = this.#readUnescaped(literal, rendered.value);
					rendering =
						value === null
							? { value: '', dynamic: true, absent: false, resolved: false }
							: { value, dynamic: false, absent: false, resolved: true };
					break;
				}
				case 'absent': {
					rendering = { value: '', dynamic: true, absent: true, resolved: true };
					break;
				}
				default: {
					rendering = { value: '', dynamic: true, absent: false, resolved: false };
				}
			}
		}

		// Before the owner element is complete, what depends on it is not final
		if (this.ownerElement.elementType !== undefined) {
			this.#rendering = rendering;
		}
		return rendering;
	}

	/**
	 * A string that the language outputs as it is (`isUnescapedValue`) is read as the markup does: the character
	 * references in it are decoded. One that holds a `"` ends the value in the output, so what the attribute has is
	 * not known. The character references are decoded as the tokenizer of HTML does for the value of an attribute.
	 *
	 * @see https://github.com/pugjs/pug/blob/master/packages/pug-runtime/index.js#pug_attr
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#character-reference-state
	 * @param literal - The literal that the value is written as
	 * @param rendered - What the language renders it as
	 * @returns The value, or null when it is not known
	 */
	#readUnescaped(literal: LiteralExpression, rendered: string): string | null {
		if (this._astToken.type !== 'attr' || !this._astToken.isUnescapedValue || literal.type !== 'string') {
			return rendered;
		}
		if (rendered.includes('"')) {
			return null;
		}
		return decodeAttrValue(rendered, this.ownerElement.ownerMLDocument.attrValueDecoding).value;
	}

	/**
	 * The value written in the markup is what the language makes of it: the tokenizer of HTML (and the templates of
	 * Vue, Svelte and Astro) decodes its character references, as JSX and MDX do by their own rules
	 * (`MLDocument#attrValueDecoding`), and Astro passes the value of a component as written
	 * (`MLDocument#componentAttrValueDecoding`). A value that is code, that the parser gives (`potentialValue`), or
	 * that is not the value of the attribute (a directive, a name the parser sets without saying that it is the name of
	 * the attribute, `MLASTHTMLAttr#isValueOfPotentialName`) is not decoded.
	 *
	 * @see https://html.spec.whatwg.org/multipage/parsing.html#attribute-value-(double-quoted)-state
	 * @returns The decoded value with the offsets of its characters in `valueNode`, or null when it is not decoded
	 */
	#decode(): DecodedAttrValue | null {
		if (this.#decoded !== undefined) {
			return this.#decoded;
		}
		const decoding = this.#decoding();
		const decoded = decoding ? decodeAttrValue(this.valueNode?.raw ?? '', decoding) : null;
		// Before the owner element is complete, its type (which decides the decoding) is not final
		if (this.ownerElement.elementType !== undefined) {
			this.#decoded = decoded;
		}
		return decoded;
	}

	/**
	 * @returns How the language decodes the character references of the value, or null when it does not decode it
	 */
	#decoding(): AttrValueDecoding | null {
		const token = this._astToken;
		// The value of an attribute that a pretender makes is a string already: the value of the attribute of the usage
		// (`fromAttr`), which is decoded, or a string of the configuration, which is no markup
		const decodable =
			!this.#isPretended &&
			token.type === 'attr' &&
			token.potentialValue == null &&
			(token.potentialName == null || token.isValueOfPotentialName === true) &&
			!this.isExpressionValue &&
			!this.isDirective &&
			this.valueNode != null;
		if (!decodable) {
			return null;
		}
		const el = this.ownerElement;
		const document = el.ownerMLDocument;
		const isComponent = el.elementType === 'authored' || el.elementType === 'web-component';
		return isComponent ? document.componentAttrValueDecoding : document.attrValueDecoding;
	}

	/**
	 * What the value renders, piece by piece, each with the part of `valueNode.raw` that gives it, so that a character
	 * of the value can be found again in the source, as `MLText#renderedText` tells for a text. A run of characters
	 * that are written as they are is one piece. A character reference, or a literal that is written as code
	 * (`{"x"}`), gives its characters as a whole.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 * @returns The pieces, which are the characters of {@link value}, or `null` when the value is not written in the
	 *   markup: it is not known, a pretender made it, or it has no value node
	 */
	get renderedValue(): readonly MLASTTextPiece[] | null {
		const { valueNode } = this;
		if (!valueNode || this.#isPretended || this.isDynamicValue) {
			return null;
		}
		const { value } = this;
		if (value === '') {
			return [];
		}
		const decoded = this.#decode();
		return decoded?.value === value
			? piecesOf(decoded, valueNode.raw)
			: [{ text: value, start: 0, end: valueNode.raw.length }];
	}

	/**
	 * Where a part of the value is in the source. The value is what the language makes of the source (its character
	 * references decoded), so an offset in it is not an offset in `valueNode`.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 * @param start - The offset in `value` where the part starts
	 * @param end - The offset in `value` where the part ends
	 * @returns The part as written and where it starts, or null when the value is not a text written in the markup
	 */
	locateInValue(
		start: number,
		end: number,
	): {
		readonly raw: string;
		readonly startOffset: number;
		readonly startLine: number;
		readonly startCol: number;
	} | null {
		const decoded = this.#decode();
		const valueNode = this.valueNode;
		if (!decoded || !valueNode) {
			return null;
		}
		const rawStart = decoded.offsets[start];
		const rawEnd = decoded.offsets[end];
		if (rawStart === undefined || rawEnd === undefined) {
			return null;
		}
		const position = getPosition(valueNode.raw, rawStart);
		return {
			raw: valueNode.raw.slice(rawStart, rawEnd),
			startOffset: valueNode.startOffset + rawStart,
			startLine: valueNode.startLine + position.line - 1,
			// The value starts after the quote on its first line only
			startCol: position.line > 1 ? position.column : valueNode.startCol + position.column - 1,
		};
	}

	#renderingContext(): LiteralRenderingContext {
		const el = this.ownerElement;
		const document = el.ownerMLDocument;
		const specs = document.specs;
		const name = asciiLowerCase(this.#potentialName);
		return {
			name,
			isBoolean: getBooleanAttrNames(specs).has(name),
			// A target of a pretender is made as an element of HTML even when its name is a custom element's
			isCustomElement:
				el.elementType === 'web-component' ||
				(el.elementType === 'html' &&
					!el.isForeignElement &&
					this.#readOwner(({ localName }) => localName.includes('-'))),
			specLiteralValues: specs.literalValues,
			parserLiteralValues: document.literalValues,
		};
	}

	/**
	 * Returns a normalized string representation of the attribute,
	 * stripping extraneous whitespace around the name, equal sign, and value tokens.
	 * Falls back to the raw string if any token is missing.
	 *
	 * @implements `@markuplint/ml-core` API: `MLAttr`
	 * @returns The normalized attribute string
	 */
	toNormalizeString() {
		if (this.nameNode && this.equal && this.startQuote && this.valueNode && this.endQuote) {
			return this.nameNode.raw + this.equal.raw + this.startQuote.raw + this.valueNode.raw + this.endQuote.raw;
		}
		return this.raw;
	}

	/**
	 * Returns the raw string representation of the attribute.
	 *
	 * @implements DOM API: `Attr`
	 * @returns The string representation of the attribute.
	 */
	toString() {
		return this.raw;
	}
}

/**
 * What an attribute is once its value is read.
 */
type Rendering = {
	/** The attribute value. For code that is not a literal, the text of the code. */
	readonly value: string;
	/** `MLAttr#isDynamicValue` */
	readonly dynamic: boolean;
	/** `MLAttr#isAbsent` */
	readonly absent: boolean;
	/** Whether the value is that of a literal that is read: the attribute is a "string" then. */
	readonly resolved: boolean;
};

/**
 * Resolves the name of an IDL attribute to the content attribute, and finds the name to suggest for one that is spelled
 * otherwise (e.g., tabindex → tabIndex in JSX).
 *
 * It is done in the core, not in each parser: any spec opting in via `acceptedAttrNames` shares the same
 * IDL-to-content-attribute mapping.
 *
 * @param name - The name of the attribute
 * @param writtenName - The name that the suggestion is compared with
 * @param acceptedAttrNames - See `MLMLSpec.acceptedAttrNames`
 * @returns The name of the content attribute, and the suggestion
 */
function resolveIDLAttribute(
	name: string,
	writtenName: string,
	acceptedAttrNames: MLMLSpec['acceptedAttrNames'],
): { readonly name: string; readonly candidate?: string } {
	if (!acceptedAttrNames) {
		return { name };
	}
	const { contentAttrName, idlPropName } = searchIDLAttribute(name);
	const resolved = contentAttrName || name;
	// Only in 'idl' mode (React). In 'both' mode (Svelte), both content and IDL names are accepted.
	if (acceptedAttrNames !== 'idl') {
		return { name: resolved };
	}
	// The property of a spelling that is not its own (`TABINDEX`) is suggested as well
	const suggested = idlPropName ?? suggestIDLAttribute(resolved);
	return suggested && writtenName !== suggested ? { name: resolved, candidate: suggested } : { name: resolved };
}

/**
 * The pieces of a decoded value (`decodeAttrValue` of `@markuplint/shared`): what one reference gives shares the
 * offset where it starts.
 */
function piecesOf({ value, offsets }: DecodedAttrValue, raw: string): MLASTTextPiece[] {
	const pieces: MLASTTextPiece[] = [];
	let isLastAsWritten = false;
	let index = 0;
	while (index < value.length) {
		const start = offsets[index] ?? 0;
		let next = index + 1;
		while (next < value.length && offsets[next] === start) {
			next++;
		}
		const end = offsets[next] ?? raw.length;
		const text = value.slice(index, next);
		const isAsWritten = raw.slice(start, end) === text;
		const last = pieces.at(-1);
		// A character that is written as it is joins the one before it that is written so as well
		if (isAsWritten && isLastAsWritten && last) {
			pieces[pieces.length - 1] = { text: last.text + text, start: last.start, end };
		} else {
			pieces.push({ text, start, end });
		}
		isLastAsWritten = isAsWritten;
		index = next;
	}
	return pieces;
}

/**
 * Whether code in JavaScript gives a string that is not empty: a template literal with a text in it (`` `a-${b}` ``), or a
 * string that something is added to (`"a" + b`). Other code that does is not read.
 */
function isCodeOfText(code: string): boolean {
	return /^`(?:\$\{[^`{}]*\})*(?!\$\{)[^`\\]+`$/.test(code) || /^(["'])[^"'\\]+\1\s*\+[^?&|,<>=]*$/.test(code);
}
