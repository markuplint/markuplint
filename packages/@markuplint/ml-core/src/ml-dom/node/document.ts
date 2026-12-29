import type { MLAttr } from './attr.js';
import type { MLComment } from './comment.js';
import type { MLDocumentType } from './document-type.js';
import type { MLElement } from './element.js';
import type { MLNode } from './node.js';
import type { MLText } from './text.js';
import type { AccessibilityProperties, DocumentNodeType } from './types.js';
import type { MLRule } from '../../ml-rule/index.js';
import type { MLSchema } from '../../types.js';
import type { PretenderFinder } from '../helper/pretender-finder.js';
import type { Walker } from '../helper/walkers.js';
import type { MLToken } from '../token/token.js';
import type {
	AttrNameRoute,
	DuplicateAttrPrecedence,
	AttrValueDecoding,
	IntegrationPoints,
	EndTagType,
	ExpressionLanguage,
	LiteralValueDeclaration,
	MLASTDocument,
	MLASTElementCloseTag,
	MLASTNodeTreeItem,
	MLASTParseError,
	TextReading,
} from '@markuplint/ml-ast';
import type { AnyRule, PlainData, Pretender, RuleCommonSettings, RuleConfigValue } from '@markuplint/ml-config';
import type { ARIAVersion, MLMLSpec } from '@markuplint/ml-spec';

import { exchangeValueOnRule, mergeRule } from '@markuplint/ml-config';
import {
	schemaToSpec,
	getComputedRole,
	mayBeFocusable,
	getComputedAriaProps,
	isExposed,
	isShadowRoot,
	getSpecByTagName,
	ARIA_RECOMMENDED_VERSION,
} from '@markuplint/ml-spec';

import { ConfigParserError, isComponentName } from '@markuplint/parser-utils';
import { InvalidSelectorError } from '@markuplint/selector';

import { log as coreLog } from '../../debug.js';
import { Ruleset } from '../../ruleset/index.js';
import { searchNodeAtLocation } from '../../utils/search-node-at-location.js';
import { keepIfSettled } from '../helper/as-written.js';
import { createNode } from '../helper/create-node.js';
import { mayBeLeftOut } from '../helper/conditional-block.js';
import { FlatBranchIndex } from '../helper/flat-branches.js';
import { nodeListToDebugMaps } from '../helper/debug.js';
import { getPretenderDeclaredElements } from '../helper/declared-elements.js';
import { createPretenderFinder } from '../helper/pretender-finder.js';
import { isUnknownWrapper } from '../helper/slot-content.js';
import { toTreeOrder } from '../helper/tree-order.js';
import { sequentialWalker, syncWalk } from '../helper/walkers.js';

import { nodeListToHTMLCollection, toHTMLCollection } from './node-list.js';
import { MLParentNode } from './parent-node.js';
import { RuleMapper } from './rule-mapper.js';
import { splitOnAsciiWhitespace, trimAsciiWhitespace, UnexpectedCallError } from '@markuplint/shared';

const log = coreLog.extend('ml-dom');
const docLog = log.extend('document');
const ruleLog = docLog.extend('rule');

/**
 * Represents a DOM Document node wrapper in the markuplint DOM tree.
 * Serves as the root node of the parsed document, managing the node list,
 * rule mappings, pretender initialization, accessibility computation,
 * and document-level configuration (end tag handling, booleanish values, etc.).
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export class MLDocument<T extends RuleConfigValue, O extends PlainData = undefined>
	extends MLParentNode<T, O>
	implements Document
{
	/**
	 * Detect value as a true if its attribute is booleanish value and omitted.
	 *
	 * Ex:
	 * ```jsx
	 * <Component aria-hidden />
	 * ```
	 *
	 * In the above, the `aria-hidden` is `true`.
	 *
	 * @default false
	 */
	readonly booleanish: boolean;

	/**
	 * The language of the code that an attribute value is written in when it is written as code
	 * (`MLParser#attrExpressionLanguage`). Absent when the parser does not say; then no attribute
	 * value of the document is read as a literal (a pretender's attribute is, whatever it says).
	 */
	readonly attrExpressionLanguage?: ExpressionLanguage;

	/**
	 * How the framework of the parser renders a literal in an attribute value, where it differs from
	 * the default (`MLParser#literalValues`). What the spec says (`MLMLSpec#literalValues`) wins over
	 * this.
	 */
	readonly literalValues?: LiteralValueDeclaration;

	/**
	 * Where the framework of the parser holds the children of a `template` element written without a
	 * directive (`MLParser#templateContent`). What the spec says (`MLMLSpec#templateContent`) wins over
	 * this; the default is `'separate-tree'`.
	 */
	readonly templateContent?: 'separate-tree' | 'in-place';

	/**
	 * What the `slot` element is in the language of the document (`MLParser#slotElement`): the HTML
	 * element, or the placeholder of a framework's component, whose slot assignment is not computed.
	 */
	readonly slotElement: 'html' | 'framework';

	/**
	 * Whether an attribute or a spread can give a component its children (`MLParser#hasChildrenProp`).
	 */
	readonly hasChildrenProp: boolean;

	/**
	 * The rule currently being evaluated during a lint pass.
	 * Set by the linting engine before rule evaluation begins and used by nodes
	 * to retrieve their rule configuration. Null when no rule is being evaluated.
	 */
	currentRule: Readonly<MLRule<T, O>> | null = null;

	/**
	 * This is defined by the parser.
	 *
	 * @default "omittable"
	 */
	readonly endTag: EndTagType;

	#astCloseTags: Map<string, MLASTElementCloseTag[]> | undefined;
	readonly #astNodeMap: ReadonlyMap<string, MLASTNodeTreeItem>;

	readonly #filename?: string;

	readonly #isNativeTagRule?: (name: string) => boolean;
	readonly #isPassThroughComponentRule?: (name: string) => boolean;

	/**
	 * Whether this document represents a fragment rather than a complete document.
	 * Fragment documents may lack root-level elements like `<html>`, `<head>`, or `<body>`.
	 */
	readonly isFragment: boolean;

	/**
	 * A flat array of all markuplint DOM nodes in the document, in the order of the source, used for sequential
	 * traversal and token-level operations. {@link nodesInTreeOrder} has them in the order of the tree.
	 */
	readonly nodeList: ReadonlyArray<MLNode<T, O>>;

	/**
	 * The branches of the statements that the syntax tree does not nest, by their place in the source, or `null` when the
	 * document has none. A rule asks `mayBeRenderedTogether` and `mayBeAbsentWith`.
	 *
	 * @internal
	 */
	readonly flatBranches: FlatBranchIndex | null;

	#hasConditionalNode: boolean | undefined;
	#nodesInTreeOrder: MLDocument<T, O>['nodeList'] | undefined;
	#ruleset: Ruleset | undefined;
	#undecidedRuleSelector = false;
	#hasPretended = false;

	/**
	 * The nodes of {@link nodeList}, the bogus ones included, in the order of the tree. The two differ where the HTML
	 * parser moves a node (see {@link getPureChildNodes}), and where an element is rendered in another place than the one it
	 * is written in (`const a = <b />; return <p>{a}</p>` of JSX). It is for what asks which of two nodes comes first in
	 * the page; what reads the source around a node asks {@link nodeList}.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 */
	get nodesInTreeOrder(): MLDocument<T, O>['nodeList'] {
		this.#nodesInTreeOrder ??= this.#readNodesInTreeOrder();
		return this.#nodesInTreeOrder;
	}

	#readNodesInTreeOrder(): MLDocument<T, O>['nodeList'] {
		if (this.#isNodeListInTreeOrder()) {
			return this.nodeList;
		}
		const childrenOf = new Map<string | null, MLNode<T, O>[]>();
		for (const node of this.nodeList) {
			const parent = node.syntacticalParentNode;
			const uuid = !parent || parent.is(parent.DOCUMENT_NODE) ? null : parent.uuid;
			const children = childrenOf.get(uuid);
			if (children) {
				children.push(node);
			} else {
				childrenOf.set(uuid, [node]);
			}
		}
		const getChildren = (uuid: string | null) => toTreeOrder(childrenOf.get(uuid) ?? []).toReversed();
		const nodes: MLNode<T, O>[] = [];
		const rest = getChildren(null);
		for (let node = rest.pop(); node; node = rest.pop()) {
			nodes.push(node);
			for (const child of getChildren(node.uuid)) {
				rest.push(child);
			}
		}
		return Object.freeze(nodes);
	}

	/** Whether each node comes after its parent, with nothing between the two that is not in the parent */
	#isNodeListInTreeOrder(): boolean {
		/** The node before, with what holds it, the outermost one first */
		const path: string[] = [];
		return this.nodeList.every(node => {
			const parent = node.syntacticalParentNode;
			const parentUuid = !parent || parent.is(parent.DOCUMENT_NODE) ? undefined : parent.uuid;
			while (path.length > 0 && path.at(-1) !== parentUuid) {
				path.pop();
			}
			const isAfterParent = path.at(-1) === parentUuid;
			path.push(node.uuid);
			return isAfterParent && node.movedBeforeUuid === undefined;
		});
	}

	/**
	 * Whether the document has a node that a conditional render may leave out ({@link mayBeLeftOut}): a
	 * conditional block, a loop, or an element that carries such a behavior (Vue's `v-if`), or what is between the tags of
	 * a conditional (`<% if (a) { %>`). Without one, every
	 * node is rendered, and what depends on reading every branch (`MLElement#mayHaveAccessibleName`, apart
	 * from its answer for an `aria-labelledby` that may refer to an element of unknown id) is what the
	 * markup as written says. An element that a component renders by itself on a condition is such a node. The document
	 * does not change after it is built.
	 */
	get hasConditionalNode(): boolean {
		return keepIfSettled(
			this,
			this.#hasConditionalNode,
			() => this.#findConditionalNode(),
			hasNode => (this.#hasConditionalNode = hasNode),
		);
	}

	#findConditionalNode(): boolean {
		return (
			this.flatBranches !== null ||
			this.nodeList.some(node => {
				const declared = node.is(node.ELEMENT_NODE) ? getPretenderDeclaredElements(node) : null;
				return [node, ...(declared?.before ?? []), ...(declared?.after ?? [])].some(mayBeLeftOut);
			})
		);
	}

	readonly ontouchcancel?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchend?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchmove?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	readonly ontouchstart?:
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TouchEvent,
		  ) => any)
		| null
		| undefined;

	/**
	 * The ML specification data used for element/attribute lookups, ARIA role resolution,
	 * and other spec-driven computations.
	 */
	readonly specs: MLMLSpec;

	/**
	 * Whether tag name comparisons should be case-sensitive.
	 * When false (default for HTML), tag names are compared case-insensitively.
	 */
	readonly tagNameCaseSensitive: boolean;

	/**
	 * Whether a component is referred to by any spelling of its name: `<FooBar>`, `<fooBar>` and
	 * `<foo-bar>` are one component (Vue). A type selector reads it through
	 * {@link MLElement.tagNameKind}.
	 */
	readonly componentNameVariants: boolean;

	/**
	 * Whether a name is a reference to a component, not the name of an element, judged by its form
	 * alone in the language of the parser (`Tabs.Root` is, `div` is not). The target of a pretender
	 * is typed by it. It is the rule of the parser (`MLParser#isComponentName`, a method of the parser's
	 * class, not of this one); the form that most languages share (`isComponentName` of
	 * `@markuplint/parser-utils`) when the parser has none.
	 */
	readonly isComponentName: (name: string) => boolean;

	/**
	 * Whether a tag is a native element: the rule of the parser (`MLParser#isNativeTag`) when it has one, which
	 * takes the name as written and knows no namespace, else the specification (`getSpecByTagName`) of the
	 * name in its namespace. {@link MLElement.tagNameKind} and the guard of {@link MLElement.pretending}
	 * read it, so that a type selector and a pretender agree on what a tag is.
	 *
	 * Rules keyed on the specification (deprecated / obsolete elements) do not read it. Nor does the
	 * element that a pretender stands for (`as`): the name is the element itself there, not a tag to resolve,
	 * so it is judged by the specification and never passes through this method.
	 *
	 * @param localName - The name of the tag as the author wrote it, never the `as` of a pretender
	 * @param namespaceURI - The namespace of the element; not read when the parser has a rule, as Vue's is the same for every namespace
	 * @returns Whether the document takes the tag for a native element
	 */
	isNativeTag(localName: string, namespaceURI: string): boolean {
		if (this.#isNativeTagRule) {
			return this.#isNativeTagRule(localName);
		}
		return getSpecByTagName(this.specs.specs, localName, namespaceURI) != null;
	}

	/**
	 * Whether a component renders what it is given as it is written (`MLParser#isPassThroughComponent`),
	 * so that the elements that it holds are the ones that the markup shows. `false` for a parser that
	 * does not say.
	 *
	 * @param localName - The name of the tag as the author wrote it
	 * @returns Whether the component brings nothing into the tree of its own
	 */
	isPassThroughComponent(localName: string): boolean {
		return this.#isPassThroughComponentRule?.(localName) ?? false;
	}

	/**
	 * Whether attribute names are JavaScript identifiers in the source language (JSX props such as
	 * `onClick`), which the `case-sensitive-attr-name` rule does not ask to be lower case.
	 *
	 * It says nothing about whether two spellings of a name are one attribute: that is up to how the
	 * name gets into the DOM ({@link MLDocument.attrNameRoute}) and to the element, and is decided by
	 * {@link MLAttr.nameKey}. Svelte and Astro tell the case of a tag name apart but not of an
	 * attribute name, and Vue sets its attributes through the DOM API though a template is still
	 * checked for the case of a name.
	 */
	readonly attrNameCaseSensitive: boolean;

	/**
	 * How the name of an attribute gets into the DOM of the browser (`MLParser#attrNameRoute`, see
	 * `AttrNameRoute`). It decides whether `VIEWBOX` and `viewBox` are one attribute, which is a matter of the
	 * DOM and so of the element and the attribute as well; this is what the parser says about its language.
	 * `"html-parser"` when the parser does not say.
	 */
	readonly attrNameRoute: AttrNameRoute;

	/**
	 * Which of two attributes written under one name the language keeps (`MLParser#duplicateAttrPrecedence`, see
	 * `DuplicateAttrPrecedence`). `"first"` when the parser does not say.
	 */
	readonly duplicateAttrPrecedence: DuplicateAttrPrecedence;

	/**
	 * Which of two attributes written under one name a component or a custom element gets
	 * (`MLParser#componentDuplicateAttrPrecedence`). What {@link MLDocument.duplicateAttrPrecedence} says when the
	 * parser does not say.
	 */
	readonly componentDuplicateAttrPrecedence: DuplicateAttrPrecedence;

	/**
	 * How the character references of an attribute value written in the markup are decoded
	 * (`MLParser#attrValueDecoding`, see `AttrValueDecoding`). `"html"` when the parser does not say.
	 */
	readonly attrValueDecoding: AttrValueDecoding;

	/**
	 * How the character references of an attribute value of a component or a custom element are decoded
	 * (`MLParser#componentAttrValueDecoding`). What {@link MLDocument.attrValueDecoding} says when the parser does not
	 * say.
	 */
	readonly componentAttrValueDecoding: AttrValueDecoding;

	/**
	 * How the text between the tags is read (`MLParser#textReading`, see `TextReading`). `"html"` when the parser does
	 * not say.
	 */
	readonly textReading: TextReading;

	/**
	 * Which integration points of SVG and MathML the language follows (`MLParser#integrationPoints`, see
	 * `IntegrationPoints`). `"html"` when the parser does not say.
	 */
	readonly integrationPoints: IntegrationPoints;

	/**
	 * Whether the document is code that holds its markup in pieces (`MLParser#markupInCode`). `getMarkupPiece` gives the
	 * piece of a node.
	 */
	readonly markupInCode: boolean;

	/**
	 * Common settings applied globally to all rules, such as the ARIA version.
	 * Rules use this as a fallback when their own options do not specify a value.
	 */
	readonly ruleCommonSettings: RuleCommonSettings;

	/**
	 * @param ast node list of markuplint AST
	 * @param ruleset ruleset object
	 * @param schemas base HTML/ARIA spec with optional framework-specific extensions
	 * @param ruleCommonSettings common settings applied globally to all rules
	 * @param options optional configuration for document behavior
	 */
	constructor(
		ast: MLASTDocument,
		ruleset: Ruleset,
		schemas: MLSchema,
		ruleCommonSettings: RuleCommonSettings,
		options?: {
			readonly filename?: string;
			readonly endTag?: 'xml' | 'omittable' | 'never';
			readonly booleanish?: boolean;
			readonly attrExpressionLanguage?: ExpressionLanguage;
			readonly literalValues?: LiteralValueDeclaration;
			readonly templateContent?: 'separate-tree' | 'in-place';
			readonly slotElement?: 'html' | 'framework';
			readonly hasChildrenProp?: boolean;
			readonly tagNameCaseSensitive?: boolean;
			readonly componentNameVariants?: boolean;
			readonly isComponentName?: (name: string) => boolean;
			readonly isNativeTag?: (name: string) => boolean;
			readonly isPassThroughComponent?: (name: string) => boolean;
			readonly attrNameCaseSensitive?: boolean;
			readonly attrNameRoute?: AttrNameRoute;
			readonly duplicateAttrPrecedence?: DuplicateAttrPrecedence;
			readonly componentDuplicateAttrPrecedence?: DuplicateAttrPrecedence;
			readonly attrValueDecoding?: AttrValueDecoding;
			readonly componentAttrValueDecoding?: AttrValueDecoding;
			readonly textReading?: TextReading;
			readonly integrationPoints?: IntegrationPoints;
			readonly markupInCode?: boolean;
			readonly pretenders?: readonly Pretender[] | PretenderFinder;
		},
	) {
		// @ts-ignore
		super(ast, null);

		this.isFragment = ast.isFragment;
		this.flatBranches = ast.flatStatements?.length ? new FlatBranchIndex(ast.flatStatements) : null;
		this.specs = schemaToSpec(schemas);
		this.booleanish = options?.booleanish ?? false;
		this.attrExpressionLanguage = options?.attrExpressionLanguage;
		this.literalValues = options?.literalValues;
		this.templateContent = options?.templateContent;
		this.slotElement = options?.slotElement ?? 'html';
		this.hasChildrenProp = options?.hasChildrenProp ?? false;
		this.endTag = options?.endTag ?? 'omittable';
		this.#filename = options?.filename;
		this.tagNameCaseSensitive = options?.tagNameCaseSensitive ?? false;
		this.componentNameVariants = options?.componentNameVariants ?? false;
		this.isComponentName = options?.isComponentName ?? isComponentName;
		this.#isNativeTagRule = options?.isNativeTag;
		this.#isPassThroughComponentRule = options?.isPassThroughComponent;
		this.attrNameCaseSensitive = options?.attrNameCaseSensitive ?? false;
		this.attrNameRoute = options?.attrNameRoute ?? 'html-parser';
		this.duplicateAttrPrecedence = options?.duplicateAttrPrecedence ?? 'first';
		this.componentDuplicateAttrPrecedence =
			options?.componentDuplicateAttrPrecedence ?? this.duplicateAttrPrecedence;
		this.attrValueDecoding = options?.attrValueDecoding ?? 'html';
		this.componentAttrValueDecoding = options?.componentAttrValueDecoding ?? this.attrValueDecoding;
		this.textReading = options?.textReading ?? 'html';
		this.integrationPoints = options?.integrationPoints ?? 'html';
		this.markupInCode = options?.markupInCode ?? false;
		this.ruleCommonSettings = ruleCommonSettings;

		// Build UUID → AST node map for cross-reference lookups (e.g., pairNodeUuid)
		this.#astNodeMap = new Map(ast.nodeList.map(n => [n.uuid, n]));

		// console.log(ast.nodeList.map((n, i) => `${i}: ${n.uuid} "${n.raw.trim()}"(${n.type})`));
		this.nodeList = Object.freeze(
			ast.nodeList
				.map(astNode => {
					if (astNode.type === 'endtag') {
						return;
					}
					return createNode<MLASTNodeTreeItem, T, O>(astNode, this);
				})
				.filter((n): n is MLNode<T, O> => !!n),
		);

		// A selector of the configuration is matched here, by a pretender and by a rule, so an
		// invalid one is the fault of the configuration in both.
		try {
			const pretenders = options?.pretenders ?? [];
			if (docLog.enabled) {
				docLog('Pretending: %O', pretenders);
			}
			this.#pretending(
				typeof pretenders === 'function'
					? pretenders
					: createPretenderFinder(pretenders, find => {
							new MLDocument(ast, new Ruleset({}), schemas, ruleCommonSettings, {
								...options,
								pretenders: find,
							});
						}),
			);
			this.#hasPretended = true;
			this.#ruleset = ruleset;
			this.#ruleMapping(ruleset, false);
		} catch (error: unknown) {
			if (error instanceof InvalidSelectorError) {
				throw new ConfigParserError(error.message, {
					filePath: 'the configuration',
				});
			}
			throw error;
		}
	}

	/**
	 * Looks up an AST node by its UUID from the parsed document's node list.
	 *
	 * @param uuid - The UUID of the AST node to find
	 * @returns The AST node, or `undefined` if not found
	 */
	getAstNodeByUuid(uuid: string): MLASTNodeTreeItem | undefined {
		return this.#astNodeMap.get(uuid);
	}

	/**
	 * Looks up the end tags of an element. There is more than one when branches whose tags are beside their content each have
	 * one (`<% if (a) { %></div><% } else { %></div><% } %>`).
	 *
	 * @internal
	 * @param uuid - The UUID of the AST node of the element
	 * @returns The AST nodes, in the order of the source
	 */
	getAstCloseTags(uuid: string): readonly MLASTElementCloseTag[] {
		if (!this.flatBranches) {
			return [];
		}
		if (!this.#astCloseTags) {
			this.#astCloseTags = new Map();
			for (const node of this.#astNodeMap.values()) {
				if (node.type === 'endtag' && node.pairNodeUuid) {
					const tags = this.#astCloseTags.get(node.pairNodeUuid);
					if (tags) {
						tags.push(node);
					} else {
						this.#astCloseTags.set(node.pairNodeUuid, [node]);
					}
				}
			}
		}
		return this.#astCloseTags.get(uuid) ?? [];
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get URL(): string {
		throw new UnexpectedCallError('Not supported "URL" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get activeElement(): Element | null {
		throw new UnexpectedCallError('Not supported "activeElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get activeViewTransition(): ViewTransition | null {
		throw new UnexpectedCallError('Not supported "activeViewTransition" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get adoptedStyleSheets(): CSSStyleSheet[] {
		throw new UnexpectedCallError('Not supported "adoptedStyleSheets" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get alinkColor(): string {
		throw new UnexpectedCallError('Not supported "alinkColor" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get all(): HTMLAllCollection {
		throw new UnexpectedCallError('Not supported "all" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get anchors(): HTMLCollectionOf<HTMLAnchorElement> {
		throw new UnexpectedCallError('Not supported "anchors" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get applets(): HTMLCollection {
		throw new UnexpectedCallError('Not supported "applets" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get bgColor(): string {
		throw new UnexpectedCallError('Not supported "bgColor" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get body(): HTMLElement {
		throw new UnexpectedCallError('Not supported "body" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get characterSet(): string {
		throw new UnexpectedCallError('Not supported "characterSet" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get charset(): string {
		throw new UnexpectedCallError('Not supported "charset" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get compatMode(): string {
		throw new UnexpectedCallError('Not supported "compatMode" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get contentType(): string {
		throw new UnexpectedCallError('Not supported "contentType" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get cookie(): string {
		throw new UnexpectedCallError('Not supported "cookie" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get currentScript(): HTMLOrSVGScriptElement | null {
		throw new UnexpectedCallError('Not supported "currentScript" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get customElementRegistry(): CustomElementRegistry | null {
		throw new UnexpectedCallError('Not supported "customElementRegistry" property');
	}

	/**
	 * Window object for calling the `getComputedStyle` and the `getPropertyValue` that
	 * are needed by **Accessible Name and Description Computation**.
	 * But it always returns the empty object.
	 * (It may improve to possible to compute the name from the `style` attribute in the future.)
	 *
	 * @implements DOM API: `Document`
	 */
	get defaultView(): any {
		return {
			getComputedStyle(
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				_el: MLElement<T, O>,
			) {
				return {
					getPropertyValue(_propName: string) {
						return {};
					},
				};
			},
		};
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get designMode(): string {
		throw new UnexpectedCallError('Not supported "designMode" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get dir(): string {
		throw new UnexpectedCallError('Not supported "dir" property');
	}

	/**
	 * Non-fatal parser conformance errors collected during tokenisation by
	 * the underlying parser (currently `@markuplint/html-parser` and the
	 * template-engine parsers that delegate to it). Empty array when the
	 * parser does not produce events or the source had none.
	 *
	 * Rules that have claimed responsibility for parse5 events via
	 * `meta.mirrorsParseErrorCodes` typically read this array to surface
	 * the corresponding violations themselves. `character-reference` is the
	 * canonical example: its self-detection covers unescaped `<`, `>`, `&`,
	 * `"` (the "missed escape" direction), and reading `parseErrors` adds
	 * coverage for parse5's malformed-reference codes (`&xyz;`, etc.) under
	 * the same rule id.
	 *
	 * ml-core's built-in parse-error channel suppresses the mirrored codes
	 * unconditionally — so the rule that reads them here is the only place
	 * the user sees the violation.
	 */
	get parseErrors(): readonly MLASTParseError[] {
		return (this._astToken as unknown as MLASTDocument).parseErrors ?? [];
	}

	/**
	 * @implements DOM API: `Document`
	 */
	get doctype(): MLDocumentType<T, O> | null {
		for (const node of this.nodeList) {
			if (node.is(node.DOCUMENT_TYPE_NODE)) {
				return node;
			}
		}
		return null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get documentElement(): HTMLElement {
		throw new UnexpectedCallError('Not supported "documentElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get documentURI(): string {
		throw new UnexpectedCallError('Not supported "documentURI" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get domain(): string {
		throw new UnexpectedCallError('Not supported "domain" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get embeds(): HTMLCollectionOf<HTMLEmbedElement> {
		throw new UnexpectedCallError('Not supported "embeds" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fgColor(): string {
		throw new UnexpectedCallError('Not supported "fgColor" property');
	}

	/**
	 * It could be used in rule, make sure it is immutable
	 *
	 * @implements `@markuplint/ml-core` API: `MLDOMDocument`
	 */
	get filename() {
		return this.#filename;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fonts(): FontFaceSet {
		throw new UnexpectedCallError('Not supported "fonts" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get forms(): HTMLCollectionOf<HTMLFormElement> {
		throw new UnexpectedCallError('Not supported "forms" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fragmentDirective(): FragmentDirective {
		throw new UnexpectedCallError('Not supported "fragmentDirective" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fullscreen(): boolean {
		throw new UnexpectedCallError('Not supported "fullscreen" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fullscreenElement(): Element | null {
		throw new UnexpectedCallError('Not supported "fullscreenElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get fullscreenEnabled(): boolean {
		throw new UnexpectedCallError('Not supported "FullscreenEnabledURL" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get head(): HTMLHeadElement {
		throw new UnexpectedCallError('Not supported "head" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get hidden(): boolean {
		throw new UnexpectedCallError('Not supported "hidden" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get images(): HTMLCollectionOf<HTMLImageElement> {
		throw new UnexpectedCallError('Not supported "images" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get implementation(): DOMImplementation {
		throw new UnexpectedCallError('Not supported "implementation" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get inputEncoding(): string {
		throw new UnexpectedCallError('Not supported "inputEncoding" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get lastModified(): string {
		throw new UnexpectedCallError('Not supported "lastModified" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get linkColor(): string {
		throw new UnexpectedCallError('Not supported "linkColor" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get links(): HTMLCollectionOf<HTMLAnchorElement | HTMLAreaElement> {
		throw new UnexpectedCallError('Not supported "links" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get location(): Location {
		throw new UnexpectedCallError('Not supported "location" property');
	}

	/**
	 * Returns a string appropriate for the type of node as `Document`
	 *
	 * @see https://dom.spec.whatwg.org/#ref-for-document%E2%91%A8
	 */
	get nodeName() {
		return '#document' as const;
	}

	/**
	 * Returns a number appropriate for the type of `Document`
	 */
	get nodeType(): DocumentNodeType {
		return this.DOCUMENT_NODE;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onabort():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: UIEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onabort" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onanimationcancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationcancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onanimationend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onanimationiteration():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationiteration" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onanimationstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: AnimationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onanimationstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onauxclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onauxclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onbeforematch():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforematch" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onbeforeinput():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: InputEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforeinput" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onbeforetoggle():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onbeforetoggle" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onblur():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FocusEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onblur" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncanplay():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncanplaythrough():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncanplaythrough" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onclose():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onclose" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncommand():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncommand" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncontextlost():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextlost" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncontextmenu():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextmenu" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Element`
	 */
	get oncontextrestored():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncontextlost" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncopy():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncopy" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncuechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncuechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oncut():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oncut" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondblclick():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondblclick" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondrag():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondrag" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondragend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondragenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondragleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondragover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondragstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondragstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondrop():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: DragEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondrop" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ondurationchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ondurationchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onemptied():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onemptied" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onended():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onended" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onerror(): OnErrorEventHandler {
		throw new UnexpectedCallError('Not supported "onerror" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onfocus():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FocusEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfocus" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onformdata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: FormDataEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onformdata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onfullscreenchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfullscreenchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onfullscreenerror():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onfullscreenerror" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ongotpointercapture():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ongotpointercapture" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oninput():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oninput" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get oninvalid():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "oninvalid" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onkeydown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeydown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onkeypress():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeypress" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onkeyup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: KeyboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onkeyup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onload():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onload" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onloadeddata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadeddata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onloadedmetadata():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadedmetadata" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onloadstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onloadstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onlostpointercapture():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onlostpointercapture" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmousedown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmousedown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmouseenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmouseleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmousemove():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmousemove" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmouseout():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseout" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmouseover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onmouseup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: MouseEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onmouseup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpaste():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ClipboardEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpaste" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpause():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpause" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onplay():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onplay" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onplaying():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onplaying" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointercancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointercancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerdown():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerdown" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerenter():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerenter" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerleave():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerleave" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerlockchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerlockchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerlockerror():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerlockerror" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointermove():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointermove" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerout():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerout" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerover():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerover" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerrawupdate():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerrawupdate" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onpointerup():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: PointerEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onpointerup" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onprogress():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: ProgressEvent<EventTarget>,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onprogress" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onratechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onratechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onreadystatechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onreadystatechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onreset():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onreset" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onresize():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: UIEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onresize" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onscroll():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onscroll" property');
	}

	get onscrollend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onscrollend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onsecuritypolicyviolation():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: SecurityPolicyViolationEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsecuritypolicyviolation" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onseeked():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onseeked" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onseeking():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onseeking" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onselect():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselect" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onselectionchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselectionchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onselectstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onselectstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onslotchange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onslotchange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onstalled():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onstalled" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onsubmit():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: SubmitEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsubmit" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onsuspend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onsuspend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontimeupdate():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontimeupdate" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontoggle():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontoggle" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontransitioncancel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitioncancel" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontransitionend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontransitionrun():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionrun" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get ontransitionstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: TransitionEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "ontransitionstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onvisibilitychange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: Document,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onvisibilitychange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onvolumechange():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onvolumechange" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwaiting():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwaiting" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwebkitanimationend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwebkitanimationiteration():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationiteration" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwebkitanimationstart():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkitanimationstart" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwebkittransitionend():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: Event,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwebkittransitionend" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get onwheel():
		| ((
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				this: GlobalEventHandlers,
				// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
				ev: WheelEvent,
		  ) => any)
		| null {
		throw new UnexpectedCallError('Not supported "onwheel" property');
	}

	get ownerDocument(): null {
		return null;
	}

	get ownerMLDocument(): MLDocument<T, O> {
		return this;
	}

	/**
	 * @implements DOM API: `Document`
	 * @see https://dom.spec.whatwg.org/#ref-for-dom-node-parentnode%E2%91%A0
	 */
	get parentNode() {
		return null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get pictureInPictureElement(): Element | null {
		throw new UnexpectedCallError('Not supported "pictureInPictureElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get pictureInPictureEnabled(): boolean {
		throw new UnexpectedCallError('Not supported "pictureInPictureEnabled" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get plugins(): HTMLCollectionOf<HTMLEmbedElement> {
		throw new UnexpectedCallError('Not supported "plugins" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get pointerLockElement(): Element | null {
		throw new UnexpectedCallError('Not supported "pointerLockElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get readyState(): DocumentReadyState {
		throw new UnexpectedCallError('Not supported "readyState" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get referrer(): string {
		throw new UnexpectedCallError('Not supported "referrer" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get rootElement(): SVGSVGElement | null {
		throw new UnexpectedCallError('Not supported "rootElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get scripts(): HTMLCollectionOf<HTMLScriptElement> {
		throw new UnexpectedCallError('Not supported "scripts" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get scrollingElement(): Element | null {
		throw new UnexpectedCallError('Not supported "scrollingElement" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get styleSheets(): StyleSheetList {
		throw new UnexpectedCallError('Not supported "styleSheets" property');
	}

	/**
	 * @implements DOM API: `Document`
	 * @see https://dom.spec.whatwg.org/#dom-node-textcontent
	 */
	get textContent(): null {
		return null;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get timeline(): DocumentTimeline {
		throw new UnexpectedCallError('Not supported "timeline" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get title(): string {
		throw new UnexpectedCallError('Not supported "title" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get visibilityState(): DocumentVisibilityState {
		throw new UnexpectedCallError('Not supported "visibilityState" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	get vlinkColor(): string {
		throw new UnexpectedCallError('Not supported "vlinkColor" property');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	adoptNode<T extends Node>(node: T): T {
		throw new UnexpectedCallError('Not supported "adoptNode" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	captureEvents(): void {
		throw new UnexpectedCallError('Not supported "captureEvents" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	caretPositionFromPoint(
		x: number,
		y: number,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		options?: CaretPositionFromPointOptions,
	): CaretPosition | null {
		throw new UnexpectedCallError('Not supported "caretPositionFromPoint" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	caretRangeFromPoint(x: number, y: number): Range | null {
		throw new UnexpectedCallError('Not supported "caretRangeFromPoint" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	clear(): void {
		throw new UnexpectedCallError('Not supported "clear" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	close(): void {
		throw new UnexpectedCallError('Not supported "close" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createAttribute(localName: string): Attr {
		throw new UnexpectedCallError('Not supported "createAttribute" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createAttributeNS(namespace: string | null, qualifiedName: string): Attr {
		throw new UnexpectedCallError('Not supported "createAttributeNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createCDATASection(data: string): CDATASection {
		throw new UnexpectedCallError('Not supported "createCDATASection" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createComment(data: string): Comment {
		throw new UnexpectedCallError('Not supported "createComment" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createDocumentFragment(): DocumentFragment {
		throw new UnexpectedCallError('Not supported "createDocumentFragment" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createElement(tagName: any, options?: any): any {
		throw new UnexpectedCallError('Not supported "createElement" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createElementNS(namespace: any, qualifiedName: any, options?: any): any {
		throw new UnexpectedCallError('Not supported "createElementNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createEvent(eventInterface: any): any {
		throw new UnexpectedCallError('Not supported "createEvent" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createExpression(
		expression: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		resolver?: XPathNSResolver | null,
	): XPathExpression {
		throw new UnexpectedCallError('Not supported "createExpression" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createNSResolver(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		nodeResolver: Node,
	): Node {
		throw new UnexpectedCallError('Not supported "createNSResolver" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createNodeIterator(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		root: Node,
		whatToShow?: number,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		filter?: NodeFilter | null,
	): NodeIterator {
		throw new UnexpectedCallError('Not supported "createNodeIterator" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createProcessingInstruction(target: string, data: string): ProcessingInstruction {
		throw new UnexpectedCallError('Not supported "createProcessingInstruction" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createRange(): Range {
		throw new UnexpectedCallError('Not supported "createRange" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createTextNode(data: string): Text {
		throw new UnexpectedCallError('Not supported "createTextNode" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	createTreeWalker(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		root: Node,
		whatToShow?: number,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		filter?: NodeFilter | null,
	): TreeWalker {
		throw new UnexpectedCallError('Not supported "createTreeWalker" method');
	}

	/**
	 * Returns a debug-friendly string array representing the structure of the document's
	 * node list, useful for debugging and test assertions.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @returns An array of strings describing each node in the document
	 */
	debugMap(): string[] {
		return nodeListToDebugMaps(this.nodeList, true);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	elementFromPoint(x: number, y: number): Element | null {
		throw new UnexpectedCallError('Not supported "elementFromPoint" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	elementsFromPoint(x: number, y: number): Element[] {
		throw new UnexpectedCallError('Not supported "elementsFromPoint" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	evaluate(
		expression: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		contextNode: Node,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		resolver?: XPathNSResolver | null,
		type?: number,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		result?: XPathResult | null,
	): XPathResult {
		throw new UnexpectedCallError('Not supported "evaluate" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	execCommand(commandId: string, showUI?: boolean, value?: string): boolean {
		throw new UnexpectedCallError('Not supported "execCommand" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	exitFullscreen(): Promise<void> {
		throw new UnexpectedCallError('Not supported "exitFullscreen" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	exitPictureInPicture(): Promise<void> {
		throw new UnexpectedCallError('Not supported "exitPictureInPicture" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	exitPointerLock(): void {
		throw new UnexpectedCallError('Not supported "exitPointerLock" method');
	}

	/**
	 * Computes the accessibility properties for the given node, including its
	 * ARIA role, accessible name, focusability, and ARIA property values.
	 * Returns null for non-element nodes.
	 *
	 * The accessible name is obtained via `node.getAccessibleName()` so that
	 * the per-element memoization cache is shared with other consumers
	 * (rules, selectors). See {@link MLElement.getAccessibleName}. A name that is empty as written
	 * but may be in a branch of a conditional block, or in an element that an `aria-labelledby` refers to and
	 * the markup does not tell ({@link MLElement.mayHaveAccessibleName}) is `{ unknown: true }`, as the name
	 * of a slot of unknown assignment is.
	 *
	 * `props` lists a property that the role requires of this element (`getComputedAriaProps` resolves a
	 * `requiredCondition` against it) or whose valid value the element gives through an `aria-*` or a native
	 * attribute; a property that is neither, whose value is its default, is left out.
	 *
	 * @param node - The node to compute accessibility properties for
	 * @param ariaVersion - The ARIA specification version to use for computation
	 * @returns The computed accessibility properties, or null for non-element nodes
	 */
	getAccessibilityProp(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLNode<T, O>,
		ariaVersion: ARIAVersion = ARIA_RECOMMENDED_VERSION,
	): AccessibilityProperties | null {
		if (!node.is(node.ELEMENT_NODE)) {
			return null;
		}

		if (['slot'].includes(node.localName)) {
			return {
				unknown: true,
			};
		}

		const exposed = isExposed(node, node.ownerMLDocument.specs, ariaVersion);

		if (!exposed) {
			return {
				unknown: false,
				exposedToTree: false,
			};
		}

		const aria: AccessibilityProperties = {
			unknown: false,
			exposedToTree: true,
		};

		const role = getComputedRole(node.ownerMLDocument.specs, node, ariaVersion);
		const name = trimAsciiWhitespace(node.getAccessibleName(ariaVersion));
		const focusable = mayBeFocusable(node, node.ownerMLDocument.specs);

		const nameRequired = role.role?.accessibleNameRequired ?? false;
		const nameProhibited = role.role?.accessibleNameProhibited ?? false;

		// A slot whose assignment is known is read by `getAccessibleName` above. The slot of a shadow root is in
		// a tree of its own, so every tree is searched, except the content of an ordinary `template` element,
		// which is not rendered where it is written.
		const hasSlot = node.deepQuerySelectorAll('slot').some(slot => {
			if (slot.getAssignedNodes() !== null) {
				return false;
			}
			const root = slot.getRootNode();
			return isShadowRoot(root) || !root.is(root.DOCUMENT_FRAGMENT_NODE);
		});

		aria.role = role.role?.name;
		aria.nameRequired = nameRequired;
		aria.nameProhibited = nameProhibited;
		// The name of a branch of a conditional block is not known to be rendered, as a slot is not
		aria.name =
			name ||
			(hasSlot || node.mayHaveAccessibleName(ariaVersion)
				? {
						unknown: true,
					}
				: '');
		aria.focusable = focusable;

		for (const prop of Object.values(getComputedAriaProps(node.ownerMLDocument.specs, node, ariaVersion))) {
			if (!prop.required && prop.from === 'default') {
				continue;
			}
			aria.props = aria.props || {};

			const propName = prop.name.replace('aria-', '');

			aria.props[propName] = {
				value: prop.value ?? null,
				required: prop.required,
				...(prop.satisfiedByElement && { satisfiedByElement: prop.satisfiedByElement }),
				from: prop.from,
			};
		}

		return aria;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	getAnimations(): Animation[] {
		throw new UnexpectedCallError('Not supported "getAnimations" method');
	}

	/**
	 * The first element of the tree of the document whose id is `elementId`, with the character
	 * references in the markup resolved: not in the content of an HTML `template` element, which is a
	 * tree of its own.
	 *
	 * @implements DOM API: `Document`
	 * @see https://dom.spec.whatwg.org/#dom-nonelementparentnode-getelementbyid
	 */
	getElementById(elementId: string) {
		return this._getElementById(elementId);
	}

	/**
	 * @implements DOM API: `Document`
	 * @see https://dom.spec.whatwg.org/#concept-getelementsbyclassname
	 */
	getElementsByClassName(classNames: string): HTMLCollectionOf<MLElement<T, O>> {
		const names = splitOnAsciiWhitespace(classNames);
		return toHTMLCollection(
			names.length === 0
				? []
				: this._descendantsToArray<MLElement<T, O>>(node => {
						if (node.is(node.ELEMENT_NODE) && names.every(name => node.classList.contains(name))) {
							return node;
						}
					}),
		);
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	getElementsByName(elementName: string): NodeListOf<HTMLElement> {
		throw new UnexpectedCallError('Not supported "getElementsByName" method');
	}

	/**
	 * The elements of the tree of the document that a type selector of that name matches, so that a
	 * name is compared as a selector compares it in the language of the document (the case, and a
	 * component that has a pretender), not as the DOM compares a tag name.
	 *
	 * @implements DOM API: `Document`
	 * @see https://dom.spec.whatwg.org/#concept-getelementsbytagname
	 */
	getElementsByTagName(qualifiedName: string): HTMLCollectionOf<MLElement<T, O>> {
		return nodeListToHTMLCollection(this.querySelectorAll(qualifiedName));
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	getElementsByTagNameNS(namespace: any, localName: any): any {
		throw new UnexpectedCallError('Not supported "getElementsByTagNameNS" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	getSelection(): Selection | null {
		throw new UnexpectedCallError('Not supported "getSelection" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	hasFocus(): boolean {
		throw new UnexpectedCallError('Not supported "hasFocus" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	hasStorageAccess(): Promise<boolean> {
		throw new UnexpectedCallError('Not supported "hasStorageAccess" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	importNode<T extends Node>(node: T, deep?: boolean): T {
		throw new UnexpectedCallError('Not supported "importNode" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	open(url?: any, name?: any, features?: any): any {
		throw new UnexpectedCallError('Not supported "open" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	queryCommandEnabled(commandId: string): boolean {
		throw new UnexpectedCallError('Not supported "queryCommandEnabled" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	queryCommandIndeterm(commandId: string): boolean {
		throw new UnexpectedCallError('Not supported "queryCommandIndeterm" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	queryCommandState(commandId: string): boolean {
		throw new UnexpectedCallError('Not supported "queryCommandState" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	queryCommandSupported(commandId: string): boolean {
		throw new UnexpectedCallError('Not supported "queryCommandSupported" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	queryCommandValue(commandId: string): string {
		throw new UnexpectedCallError('Not supported "queryCommandValue" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @deprecated
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	releaseEvents(): void {
		throw new UnexpectedCallError('Not supported "releaseEvents" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	requestStorageAccess(): Promise<void> {
		throw new UnexpectedCallError('Not supported "requestStorageAccess" method');
	}

	/**
	 * Searches for a node at the given source location (line and column).
	 *
	 * The node is the innermost one whose source range, from its start, included,
	 * to its end, excluded, holds the position; a position in an end tag is its
	 * element. The rule is `searchNodeAtLocation`'s.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @param line - The 1-based line number to search at
	 * @param col - The 1-based column number to search at
	 * @returns The node at the given location, or null if not found
	 */
	searchNodeByLocation(line: number, col: number): MLNode<T, O> | null {
		return searchNodeAtLocation(this.nodeList, line, col);
	}

	/**
	 * Sets the currently active rule for this document. Called by the linting engine
	 * before each rule evaluation pass.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @param rule - The rule to set as current, or null to clear
	 */
	setRule(rule: Readonly<MLRule<T, O>> | null) {
		this.currentRule = rule;
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	startViewTransition(callbackOptions?: ViewTransitionUpdateCallback): ViewTransition {
		throw new UnexpectedCallError('Not supported "startViewTransition" method');
	}

	/**
	 * Returns the raw string representation of the document.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @returns The string content of the document
	 */
	toString() {
		return this.raw;
	}

	/**
	 * Walks the nodes of the specified type in the order of the source, which is that of {@link nodeList}, and invokes
	 * the walker callback for each one: the reports of a rule come in the order that a reader meets them.
	 * Supports walking Element, Text, Comment, Attr, and ElementCloseTag node types.
	 *
	 * An element that stands for those that code renders around what it is given (`isUnknownWrapper`) is not met: a rule
	 * has nothing to say of it.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @param type - The node type to walk over
	 * @param walker - The callback to invoke for each matching node
	 * @param skipWhenRuleIsDisabled - When true, skips nodes where the current rule is disabled
	 * @returns A promise that resolves when all matching nodes have been visited
	 */
	walkOn(type: 'Element', walker: Walker<T, O, MLElement<T, O>>, skipWhenRuleIsDisabled?: boolean): Promise<void>;
	walkOn(type: 'Text', walker: Walker<T, O, MLText<T, O>>, skipWhenRuleIsDisabled?: boolean): Promise<void>;
	walkOn(type: 'Comment', walker: Walker<T, O, MLComment<T, O>>, skipWhenRuleIsDisabled?: boolean): Promise<void>;
	walkOn(type: 'Attr', walker: Walker<T, O, MLAttr<T, O>>, skipWhenRuleIsDisabled?: boolean): Promise<void>;
	walkOn(type: 'ElementCloseTag', walker: Walker<T, O, MLToken>, skipWhenRuleIsDisabled?: boolean): Promise<void>;
	walkOn(
		type: 'Element' | 'Text' | 'Comment' | 'Attr' | 'ElementCloseTag',
		walker: Walker<T, O, any>,
		skipWhenRuleIsDisabled: boolean = true,
	): Promise<void> {
		return sequentialWalker(this.nodeList, node => {
			if ((skipWhenRuleIsDisabled && node.rule.disabled) || isUnknownWrapper(node)) {
				return;
			}
			if (type === 'Element' && node.is(node.ELEMENT_NODE)) {
				return walker(node);
			}
			if (type === 'Text' && node.is(node.TEXT_NODE)) {
				return walker(node);
			}
			if (type === 'Comment' && node.is(node.COMMENT_NODE)) {
				return walker(node);
			}
			if (type === 'Attr' && node.is(node.ELEMENT_NODE)) {
				return sequentialWalker([...node.attributes], attr => walker(attr));
			}
			if (type === 'ElementCloseTag' && node.is(node.ELEMENT_NODE) && node.closeTag) {
				return sequentialWalker([...node.otherCloseTags, node.closeTag], tag => walker(tag));
			}
		});
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	write(...text: readonly string[]): void {
		throw new UnexpectedCallError('Not supported "write" method');
	}

	/**
	 * **IT THROWS AN ERROR WHEN CALLING THIS.**
	 *
	 * @unsupported
	 * @implements DOM API: `Document`
	 */
	writeln(...text: readonly string[]): void {
		throw new UnexpectedCallError('Not supported "writeln" method');
	}

	/**
	 * Whether every element is what it pretends to be: `false` while the elements begin to pretend one after another, when
	 * the selectors of the pretenders are matched.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 */
	get hasPretended(): boolean {
		return this.#hasPretended;
	}

	/**
	 * Must run before `#ruleMapping`: rule selectors (e.g. a `nodeRules`
	 * entry targeting `button`) are matched against the pretender identity,
	 * so the pretender link has to exist when rules are mapped.
	 */
	#pretending(findPretender: PretenderFinder) {
		// A selector can ask for the element that a component around it stands for (`ul > Item`), so that one is first
		for (const node of this.nodesInTreeOrder) {
			if (node.is(node.ELEMENT_NODE)) {
				node.pretending(findPretender);
			}
		}
	}

	/**
	 * Whether a selector of `nodeRules` or `childNodeRules` is not decided by the markup for an element: a condition on
	 * a value known only when it is rendered, or on an attribute that a spread attribute may set. The rules are mapped
	 * as if it were not met; {@link MLDocument.applyUndecidedRuleSelectors} maps them as if it were.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 */
	get hasUndecidedRuleSelector(): boolean {
		return this.#undecidedRuleSelector;
	}

	/**
	 * Maps the rules as if every selector of `nodeRules` and `childNodeRules` that the markup does not decide were met
	 * (the mapping of the document reads it as not met). A caller that must not report what depends on it runs the rules
	 * in both mappings and keeps what both report.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocument`
	 * @returns A function that restores the mapping that the document had (the rules of each node, and nothing else of it)
	 */
	applyUndecidedRuleSelectors(): () => void {
		const ruleset = this.#ruleset;
		if (!ruleset) {
			return () => {};
		}
		const saved = new Map<MLNode<T, O>, Pick<MLNode<T, O>, 'rules' | 'selectedRuleNames'>>();
		for (const node of [this, ...this.nodeList]) {
			saved.set(node, { rules: { ...node.rules }, selectedRuleNames: node.selectedRuleNames });
		}
		this.#ruleMapping(ruleset, true);
		return () => {
			for (const [node, { rules, selectedRuleNames }] of saved) {
				for (const key of Object.keys(node.rules)) {
					delete node.rules[key];
				}
				Object.assign(node.rules, rules);
				node.selectedRuleNames = selectedRuleNames;
			}
		};
	}

	/**
	 * Reads whether an element matches a selector of `nodeRules` or `childNodeRules`.
	 *
	 * @param target - The element
	 * @param selector - The selector
	 * @param readUnknownAsMatched - Whether a selector that the markup does not decide counts as met; it does in the second
	 * mapping ({@link MLDocument.applyUndecidedRuleSelectors}), and the first one records that there is one
	 * @returns The match, or `null` if the selector is not met
	 */
	#readRuleSelector(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		target: MLElement<T, O>,
		selector: Parameters<MLElement<T, O>['matchMLSelector']>[0],
		readUnknownAsMatched: boolean,
	) {
		const matches = target.matchMLSelector(selector);
		if (matches.matched) {
			return matches;
		}
		if (!matches.unknown) {
			return null;
		}
		if (!readUnknownAsMatched) {
			this.#undecidedRuleSelector = true;
			return null;
		}
		return {
			matched: true as const,
			selector: '',
			specificity: matches.specificity ?? ([0, 0, 0] as const),
			data: undefined,
		};
	}

	#ruleMapping(ruleset: Ruleset, readUnknownAsMatched: boolean) {
		if (!readUnknownAsMatched) {
			this.#undecidedRuleSelector = false;
		}
		// The mapping errors are those of the configuration, found by the first mapping
		const pushMappingError = (error: Error) => {
			if (!readUnknownAsMatched) {
				ruleset.mappingErrors.push(error);
			}
		};
		// Read once: the per-node loop below would otherwise hit the `enabled` getter for every node.
		const docEnabled = docLog.enabled;
		const ruleEnabled = ruleLog.enabled;
		if (docEnabled) {
			docLog('Rule Mapping: %O', Object.keys(ruleset.rules));
		}

		const ruleMapper = new RuleMapper(this);
		const ruleNames = getRuleNames(ruleset);

		// global rules to #document
		for (const ruleName of Object.keys(ruleset.rules)) {
			const rule = ruleset.rules[ruleName];
			if (rule == null) {
				continue;
			}

			ruleMapper.set(this, ruleName, {
				from: 'rules',
				specificity: [0, 0, 0],
				rule,
			});
		}

		// add rules to node
		for (const node of this.nodeList) {
			if (docEnabled) {
				docLog('Add rules to node <%s>', node.nodeName);
			}

			// global rules to each element
			for (const ruleName of Object.keys(ruleset.rules)) {
				const rule = ruleset.rules[ruleName];
				if (rule == null) {
					continue;
				}

				ruleMapper.set(node, ruleName, {
					from: 'rules',
					specificity: [0, 0, 0],
					rule,
				});
			}

			if (!node.is(node.ELEMENT_NODE) && !node.is(node.TEXT_NODE)) {
				continue;
			}

			const selectorTarget = node.is(node.ELEMENT_NODE) && !isUnknownWrapper(node) ? node : null;

			// node specs and special rules for node by selector
			for (const nodeRule of ruleset.nodeRules) {
				if (!nodeRule.rules) {
					continue;
				}

				if (!selectorTarget) {
					continue;
				}

				const selector = nodeRule.selector ?? nodeRule.regexSelector;

				const matches = this.#readRuleSelector(selectorTarget, selector, readUnknownAsMatched);

				if (!matches) {
					continue;
				}

				if (docEnabled) {
					docLog('Matched nodeRule: <%s>(%s)', node.nodeName, matches.selector || '*');
				}

				const ruleList = Object.keys(nodeRule.rules);

				for (const ruleName of ruleList) {
					const rule = nodeRule.rules[ruleName];
					if (rule == null) {
						continue;
					}

					// Namespace wildcard (e.g., "a11y/*": false)
					if (ruleName.endsWith('/*')) {
						if (!turnsOff(rule)) {
							pushMappingError(
								new Error(
									`Namespace wildcard "${ruleName}" only accepts false; use a specific rule name for options`,
								),
							);
							continue;
						}
						const nsPrefix = ruleName.slice(0, -1); // "a11y/*" → "a11y/"
						for (const key of ruleNames) {
							if (key.startsWith(nsPrefix)) {
								ruleMapper.set(node, key, {
									from: 'nodeRules',
									specificity: matches.specificity,
									rule: false,
								});
							}
						}
						continue;
					}

					const convertedRule = exchangeValueOnRule(rule, matches.data ?? {});
					if (convertedRule === undefined) {
						continue;
					}
					const globalRule = ruleset.rules[ruleName];
					const mergedRule = globalRule == null ? convertedRule : mergeRule(globalRule, convertedRule);

					if (ruleEnabled) {
						ruleLog('↑ nodeRule (%s): %O', ruleName, mergedRule);
					}

					ruleMapper.set(node, ruleName, {
						from: 'nodeRules',
						specificity: matches.specificity,
						rule: mergedRule,
					});

					// Propagate to top-level-group virtual rules that wrap this base rule. These
					// wrappers have no selector scope of their own (they mirror the base rule
					// globally), so any matched value is safe to forward.
					const virtualNames = ruleset.baseRuleToVirtualNames.get(ruleName);
					if (virtualNames) {
						for (const vName of virtualNames) {
							const vGlobalRule = ruleset.rules[vName];
							const vMergedRule =
								vGlobalRule == null ? convertedRule : mergeRule(vGlobalRule, convertedRule);
							ruleMapper.set(node, vName, {
								from: 'nodeRules',
								specificity: matches.specificity,
								rule: vMergedRule,
							});
						}
					}

					// Propagate a disable to selector-scoped (nodeRules/childNodeRules-named) virtual
					// rules that wrap this base rule. Limited to `false`: unlike the top-level-group
					// case above, these wrappers DO have their own selector scope, so forwarding a
					// non-false value would apply their semantics (e.g. a required attribute name) to
					// every node this (unrelated) nodeRule matches, even where the virtual rule's own
					// selector never matched — see issue #4023's fix history for the regression this caused.
					if (turnsOff(convertedRule)) {
						const scopedVirtualNames = ruleset.baseRuleToScopedVirtualNames.get(ruleName);
						if (scopedVirtualNames) {
							for (const vName of scopedVirtualNames) {
								// No merge needed: mergeRule(_, false) always returns false, so the
								// disable is unconditional regardless of any global config for vName.
								ruleMapper.set(node, vName, {
									from: 'nodeRules',
									specificity: matches.specificity,
									rule: false,
								});
							}
						}
					}
				}
			}

			// overwrite rule to child node
			if (selectorTarget && ruleset.childNodeRules.length > 0) {
				const descendants: MLNode<T, O>[] = [];
				const children = getRenderedChildren(selectorTarget.childNodes);
				syncWalk([...selectorTarget.childNodes], childNode => {
					descendants.push(childNode);
				});

				for (const nodeRule of ruleset.childNodeRules) {
					if (!nodeRule.rules) {
						continue;
					}
					const nodeRuleRules = nodeRule.rules;

					const selector = nodeRule.selector ?? nodeRule.regexSelector;

					if (selector == null) {
						continue;
					}

					const matches = this.#readRuleSelector(selectorTarget, selector, readUnknownAsMatched);
					if (!matches) {
						continue;
					}

					if (docEnabled) {
						docLog(
							'Matched childNodeRule: <%s>(%s), inheritance: %o',
							selectorTarget.nodeName,
							matches.selector || '*',
							!!nodeRule.inheritance,
						);
					}

					const targetDescendants = nodeRule.inheritance ? descendants : children;

					for (const ruleName of Object.keys(nodeRuleRules)) {
						const rule = nodeRuleRules[ruleName];
						if (rule == null) {
							continue;
						}

						// Namespace wildcard (e.g., "a11y/*": false)
						if (ruleName.endsWith('/*')) {
							if (!turnsOff(rule)) {
								pushMappingError(
									new Error(
										`Namespace wildcard "${ruleName}" only accepts false; use a specific rule name for options`,
									),
								);
								continue;
							}
							const nsPrefix = ruleName.slice(0, -1); // "a11y/*" → "a11y/"
							for (const key of ruleNames) {
								if (key.startsWith(nsPrefix)) {
									for (const descendant of targetDescendants) {
										ruleMapper.set(descendant, key, {
											from: 'childNodeRules',
											parent: selectorTarget,
											specificity: matches.specificity,
											rule: false,
										});
									}
								}
							}
							continue;
						}

						const convertedRule = exchangeValueOnRule(rule, matches.data ?? {});
						if (convertedRule === undefined) {
							continue;
						}
						const globalRule = ruleset.rules[ruleName];
						const mergedRule = globalRule == null ? convertedRule : mergeRule(globalRule, convertedRule);

						if (ruleEnabled) {
							ruleLog('↑ childNodeRule (%s): %O', ruleName, mergedRule);
						}

						for (const descendant of targetDescendants) {
							ruleMapper.set(descendant, ruleName, {
								from: 'childNodeRules',
								parent: selectorTarget,
								specificity: matches.specificity,
								rule: mergedRule,
							});
						}

						// Propagate to top-level-group virtual rules — see the matching nodeRules
						// propagation above for why any value is safe to forward here.
						const virtualNames = ruleset.baseRuleToVirtualNames.get(ruleName);
						if (virtualNames) {
							for (const vName of virtualNames) {
								const vGlobalRule = ruleset.rules[vName];
								const vMergedRule =
									vGlobalRule == null ? convertedRule : mergeRule(vGlobalRule, convertedRule);
								for (const descendant of targetDescendants) {
									ruleMapper.set(descendant, vName, {
										from: 'childNodeRules',
										parent: selectorTarget,
										specificity: matches.specificity,
										rule: vMergedRule,
									});
								}
							}
						}

						// Propagate a disable to selector-scoped virtual rules. Limited to `false` —
						// see the matching nodeRules propagation above for why a non-false value must
						// not be forwarded to a virtual rule whose own selector didn't match.
						if (turnsOff(convertedRule)) {
							const scopedVirtualNames = ruleset.baseRuleToScopedVirtualNames.get(ruleName);
							if (scopedVirtualNames) {
								for (const vName of scopedVirtualNames) {
									// No merge needed: mergeRule(_, false) always returns false, so the
									// disable is unconditional regardless of any global config for vName.
									for (const descendant of targetDescendants) {
										ruleMapper.set(descendant, vName, {
											from: 'childNodeRules',
											parent: selectorTarget,
											specificity: matches.specificity,
											rule: false,
										});
									}
								}
							}
						}
					}
				}
			}
		}

		ruleMapper.apply();
	}
}

/**
 * Whether a setting turns the rule off: `false`, and `{ value: false }`, which is `false` with a severity or a reason that
 * says nothing then (`MLRule#optimizeOption` reads both so).
 */
function turnsOff(rule: AnyRule): boolean {
	return rule === false || (typeof rule === 'object' && rule !== null && 'value' in rule && rule.value === false);
}

/**
 * The names of all rules that a ruleset sets anywhere: those that `nodeRules` and `childNodeRules` alone have, the named
 * ones of a selector (`{ selector, name, rules }`) among them, are not in `rules`.
 */
function getRuleNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	ruleset: Ruleset,
): ReadonlySet<string> {
	return new Set(
		[
			...Object.keys(ruleset.rules),
			...[...ruleset.nodeRules, ...ruleset.childNodeRules].flatMap(({ rules }) => Object.keys(rules ?? {})),
			...[...ruleset.baseRuleToScopedVirtualNames.values()].flat(),
		].filter(name => !name.endsWith('/*')),
	);
}

/**
 * The nodes, each followed by those that are rendered in its place when it is not itself in the output: what is written
 * in a block (`{#if}`), a fragment, or a `template` with `v-if`. They are children of the element that has the block as
 * much as the block is. So is what is given to code, which stands for the element that is not known around it
 * (`isUnknownWrapper`).
 */
function getRenderedChildren<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: Iterable<MLNode<T, O>>,
): MLNode<T, O>[] {
	return [...nodes].flatMap(node => {
		if (isUnknownWrapper(node)) {
			return getRenderedChildren(node.childNodes);
		}
		return node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || (node.is(node.ELEMENT_NODE) && node.isRenderedAway)
			? [node, ...getRenderedChildren(node.childNodes)]
			: [node];
	});
}
