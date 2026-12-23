import type { Document } from '@markuplint/ml-core';
import type { MLASTDocument, MLASTElement, MLASTHTMLAttr, MLParser } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import { literalToExpression, resolveAttrNames } from '@markuplint/ml-core';
import { resolveNamespace } from '@markuplint/ml-spec';
import { isComponentName as isComponentNameByDefault } from '@markuplint/parser-utils';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/** The options of a parser that are data, which go to the Rust engine as they are (`DocumentSettings`). */
const PARSER_SETTINGS = [
	'endTag',
	'booleanish',
	'tagNameCaseSensitive',
	'attrNameCaseSensitive',
	'attrNameRoute',
	'componentNameVariants',
	'slotElement',
	'templateContent',
	'integrationPoints',
	'attrValueDecoding',
	'componentAttrValueDecoding',
	'duplicateAttrPrecedence',
	'componentDuplicateAttrPrecedence',
] as const satisfies readonly (keyof MLParser)[];

/**
 * What the Rust engine needs besides the nodes to read a document the way the TS `Document`
 * reads it.
 */
type MLASTForRustOptions = {
	/** The spec the document is checked against, extended specs merged (`schemaToSpec`). */
	readonly spec: Pick<MLMLSpec | ExtendedSpec, 'directivePatterns' | 'acceptedAttrNames'>;
	/** The parser that produced the AST: what the TS `Document` takes from it besides the nodes. */
	readonly parser: Pick<
		MLParser,
		(typeof PARSER_SETTINGS)[number] | 'isComponentName' | 'isNativeTag' | 'isPassThroughComponent'
	>;
	/**
	 * What the framework renders each attribute as, by the `uuid` of its token ({@link renderAttrs}).
	 * Without it an attribute whose value is code is taken as one whose value is not known.
	 */
	readonly renderings?: ReadonlyMap<string, AttrRendering>;
};

/**
 * What `MLAttr` makes of the value of an attribute once the framework is taken into account
 * (`literal-values.ts` of `@markuplint/ml-core`): a literal written as code is rendered to a value
 * (`aria-busy={true}` is `"true"`), or not output at all (`disabled={false}`).
 */
export type AttrRendering = {
	/** `MLAttr#value`: the rendered value, or the value as written. */
	readonly value: string;
	/** `MLAttr#isDynamicValue`: the value is not known. */
	readonly isDynamicValue: boolean;
	/** `MLAttr#isExpressionValue`: the value is written as code. */
	readonly isExpressionValue: boolean;
	/** `MLAttr#isAbsent`: the framework does not output the attribute. */
	readonly isAbsent: boolean;
	/**
	 * Whether the value is a text written in the markup (`MLAttr#locateInValue`), not a literal (`aria-pressed` without a
	 * value is `true` in JSX). The Rust engine decodes its character references by the settings of the parser, as a
	 * violation reports the value as it is written.
	 */
	readonly isMarkupValue: boolean;
	/**
	 * The code of the value when it is nothing but a literal (`literalToExpression` of `MLAttr#literal`).
	 * What a component's attribute renders as is the string of the literal, which `"false"` and `false`
	 * share, so a pretender that forwards the attribute (`{ fromAttr }`) needs the code.
	 */
	readonly literalExpression?: string;
};

/**
 * Reads what each attribute of a TS `Document` renders as, by the `uuid` of its token, for
 * {@link mlastForRust}. The `Document` is built from the same AST and options as `MLCore`
 * builds it, so the Rust rules read the values the TS rules read.
 *
 * The attributes are those written on the element. One that stands for another element (which an `as` attribute alone
 * makes it do) has the attributes of that one otherwise, and the Rust engine makes them itself.
 *
 * @param document - The document built from the AST that is sent to Rust.
 */
export function renderAttrs<T extends RuleConfigValue, O extends PlainData>(
	document: Document<T, O>,
): Map<string, AttrRendering> {
	const renderings = new Map<string, AttrRendering>();
	for (const node of document.nodeList) {
		if (node.is(node.ELEMENT_NODE)) {
			const { pretenderContext } = node;
			node.pretenderContext = null;
			try {
				for (const attr of node.attributes) {
					renderings.set(attr.uuid, {
						value: attr.value,
						isDynamicValue: attr.isDynamicValue === true,
						isExpressionValue: attr.isExpressionValue === true,
						isAbsent: attr.isAbsent === true,
						isMarkupValue: attr.literal === null && attr.locateInValue(0, 0) !== null,
						...(attr.literal && {
							literalExpression: literalToExpression(attr.literal),
						}),
					});
				}
			} finally {
				node.pretenderContext = pretenderContext;
			}
		}
	}
	return renderings;
}

/**
 * Serializes the AST of a framework parser for the napi `lint()`, which builds the Rust DOM from
 * it (migration-period scaffolding: the framework parsers stay in TypeScript until they are
 * ported, and this goes with them).
 *
 * What the TS engine does after parsing is done here, so that the Rust rules, which read
 * `potentialName`, `potentialValue`, `isDynamicValue`, `isDirective`, `isSpread`, `candidate` and `valueDecoded` off
 * the attribute, see what the TS rules see:
 *
 * - The name an attribute goes by, and whether it is a directive, are resolved from the spec.
 *   This is `resolveAttrNames`, the function `MLAttr` is built with, so the two cannot disagree.
 * - A value that is written in the markup is sent as it is written, and the Rust engine decodes it
 *   (`isMarkupValue` of {@link AttrRendering}). Any other is what the framework renders (`renderings`): `valueDecoded`
 *   says that there is nothing to decode, and `potentialValue` is the rendered value when it is not the one written.
 *   The fields of the attribute mean what they mean on `MLAttr`: `isDynamicValue` that the value is not known, `isExpressionValue` that it is written
 *   as code (what the parser calls `isDynamicValue`), `isAbsent` that it is not output.
 * - The rules of the parser that are functions are asked here, as they cannot go over JSON: `isPassThroughComponent` and
 *   `isNativeTag` of the name of an element, and `isComponentName` of the value of an attribute, which may name an
 *   element (`as="Tabs.Root"`; which attribute does is for the pretenders to say).
 * - The options of the parser that are data ({@link PARSER_SETTINGS}) are sent next to the nodes, as `MLCore` hands
 *   them to `Document`.
 *
 * @param ast - What the parser returned; it is not modified.
 * @returns The JSON `lint()` takes as its first argument.
 */
export function mlastForRust(ast: MLASTDocument, { spec, parser, renderings }: MLASTForRustOptions): string {
	// Every node is in `nodeList` and again in its parent's `childNodes`, as the same object, so
	// an attribute is resolved once.
	const resolvedAttrs = new WeakMap<MLASTHTMLAttr, MLASTHTMLAttr>();

	// Whether a component has the name is asked of the name as the document folds a tag name (`MLElement#pretending`).
	// The form that most languages share is known to the Rust engine, so only another answer is sent.
	const namesComponent = (name: string) => {
		if (!parser.isComponentName) {
			return;
		}
		const lowerCaseName = parser.tagNameCaseSensitive ? name : name.toLowerCase();
		const names =
			(parser.attrNameRoute ?? 'html-parser') === 'html-parser' ? [lowerCaseName] : [name, lowerCaseName];
		const isComponentName = names.some(name => parser.isComponentName?.(name));
		return isComponentName === isComponentNameByDefault(names[0]!) ? undefined : { isComponentName };
	};

	const resolveAttr = (attr: MLASTHTMLAttr): MLASTHTMLAttr => {
		const cached = resolvedAttrs.get(attr);
		if (cached) {
			return cached;
		}
		// The fields of the AST only: `expressionLanguage` is for reading a literal, which `renderings` did
		const {
			potentialName,
			candidate,
			isDynamicValue,
			isDirective,
			isSpread,
			spreadOverridesWritten,
			isInnerHTML,
			isDuplicatable,
			valueType,
			matchedDirectivePattern,
			duplicateKey,
			duplicateKeyFolds,
		} = resolveAttrNames(attr, spec);
		const rendering = renderings?.get(attr.uuid);
		const written = attr.potentialValue ?? attr.value.raw;
		const value = rendering?.value ?? written;
		const result = {
			...attr,
			potentialName,
			candidate,
			isDynamicValue: rendering ? rendering.isDynamicValue || undefined : isDynamicValue,
			isExpressionValue: rendering ? rendering.isExpressionValue || undefined : isDynamicValue,
			isAbsent: rendering?.isAbsent || undefined,
			...(rendering &&
				!rendering.isMarkupValue && {
					// It has no character reference to decode
					valueDecoded: true,
					...(rendering.value !== written &&
						!rendering.isDynamicValue && { potentialValue: rendering.value }),
				}),
			literalExpression: rendering?.literalExpression,
			...namesComponent(value),
			isDirective,
			// `MLAttr#isSpread` of a directive that the spec says is a spread (`v-bind="obj"`): a spread of the
			// syntax tree is a node of its own, which `MLElement#hasSpreadAttr` and the rules read as one
			...(isSpread && { isSpread }),
			...(spreadOverridesWritten && { spreadOverridesWritten }),
			...(isInnerHTML && { isInnerHTML }),
			isDuplicatable,
			...(valueType && { valueType }),
			// What the matching pattern says of a repeat, which `MLAttr#duplicateKey` is built from
			...(matchedDirectivePattern && {
				directiveKey: {
					...(typeof duplicateKey === 'string' && { key: duplicateKey }),
					...(duplicateKey === null && { never: true }),
					...(duplicateKeyFolds && { folds: true }),
				},
			}),
		};
		resolvedAttrs.set(attr, result);
		return result;
	};

	// The same element is in `nodeList` and in its parent's `childNodes`, so it is asked once
	const resolvedElements = new WeakMap<MLASTElement, MLASTElement>();

	const resolveElement = (el: MLASTElement): MLASTElement => {
		const cached = resolvedElements.get(el);
		if (cached) {
			return cached;
		}
		const answer =
			el.elementType === 'html'
				? // `MLDocument#isNativeTag` asks it of `MLElement#localName`, which has no prefix
					parser.isNativeTag && {
						isNativeTag: parser.isNativeTag(
							el.namespace === HTML_NAMESPACE
								? parser.tagNameCaseSensitive
									? el.nodeName
									: el.nodeName.toLowerCase()
								: resolveNamespace(el.nodeName).localName,
						),
					}
				: parser.isPassThroughComponent?.(el.nodeName) && { isPassThroughComponent: true };
		const result = answer ? { ...el, ...answer } : el;
		resolvedElements.set(el, result);
		return result;
	};

	// The other side is a Rust string, which holds no lone surrogate. U+FFFD has the length of one, so the offsets stay.
	const isWellFormed = ast.raw.isWellFormed();

	// A list of child nodes may still hold what a node was before the parser replaced it in `nodeList`, which is what a
	// document is made of (`MLNode#pureChildren` looks a child up by its `uuid`). Such a leftover has the references that
	// `Parser#parse` removes from the nodes of `nodeList`.
	const nodes = new Map<string, unknown>(ast.nodeList.map(node => [node.uuid, node]));

	return JSON.stringify(
		{
			...ast,
			...Object.fromEntries(PARSER_SETTINGS.map(name => [name, parser[name]])),
		},
		(key, value: unknown) => {
			if (key === 'parentNode' || key === 'pairNode') {
				return;
			}
			if (key === 'childNodes' && Array.isArray(value)) {
				return (value as MLASTElement['childNodes'])
					.filter(child => child.type !== 'endtag' && child.type !== 'invalid')
					.map(child => nodes.get(child.uuid) ?? child);
			}
			if (!isWellFormed && typeof value === 'string') {
				return value.toWellFormed();
			}
			if (isHTMLAttr(value)) {
				return resolveAttr(value);
			}
			return isElement(value) ? resolveElement(value) : value;
		},
	);
}

function isHTMLAttr(value: unknown): value is MLASTHTMLAttr {
	return typeof value === 'object' && value !== null && 'type' in value && value.type === 'attr';
}

function isElement(value: unknown): value is MLASTElement {
	return typeof value === 'object' && value !== null && 'type' in value && value.type === 'starttag';
}
