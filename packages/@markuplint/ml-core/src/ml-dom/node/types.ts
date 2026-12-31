import type { MLAttr } from './attr.js';
import type { MLBlock } from './block.js';
import type { MLChildNode } from './child-node.js';
import type { MLComment } from './comment.js';
import type { MLDocumentFragment } from './document-fragment.js';
import type { MLDocumentType } from './document-type.js';
import type { MLDocument } from './document.js';
import type { MLElement } from './element.js';
import type { MLText } from './text.js';
import type { MLToken } from '../token/token.js';
import type {
	MLASTAttr,
	MLASTComment,
	MLASTDoctype,
	MLASTElement,
	MLASTInvalid,
	MLASTParentNode,
	MLASTPreprocessorSpecificBlock,
	MLASTText,
	MLASTToken as MLASTToken,
	NamespaceURI,
} from '@markuplint/ml-ast/';
import type { PlainData, PretenderARIA, RuleConfigValue } from '@markuplint/ml-config';

/**
 * Maps an AST node type to its corresponding markuplint DOM node wrapper type.
 *
 * @template N - The AST node type to map from
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
// prettier-ignore
export type MappedNode<N, T extends RuleConfigValue, O extends PlainData = undefined>
	= N extends MLASTElement ? MLElement<T, O>
	: N extends MLASTParentNode ? MLElement<T, O>
	: N extends MLASTComment ? MLComment<T, O>
	: N extends MLASTText ? MLText<T, O>
	: N extends MLASTDoctype ? MLDocumentType<T, O>
	: N extends MLASTPreprocessorSpecificBlock ? MLBlock<T, O>
	: N extends MLASTAttr ? MLAttr<T, O>
	: N extends MLASTInvalid ? MLText<T, O>
	: N extends MLASTToken ? MLToken
	: never;

/**
 * Resolves a numeric node type constant to its corresponding markuplint DOM node class type.
 * Used for type narrowing via the `is()` method on nodes.
 *
 * @template NT - The numeric node type constant
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
// prettier-ignore
export type NodeTypeOf<NT extends NodeType, T extends RuleConfigValue, O extends PlainData = undefined>
= NT extends ElementNodeType ? MLElement<T, O>
: NT extends CommentNodeType ? MLComment<T, O>
: NT extends TextNodeType ? MLText<T, O>
: NT extends DocumentNodeType ? MLDocument<T, O>
: NT extends DocumentTypeNodeType ? MLDocumentType<T, O>
: NT extends DocumentFragmentNodeType ? MLDocumentFragment<T, O>
: NT extends MarkuplintPreprocessorBlockType ? MLBlock<T, O>
: NT extends AttributeNodeType ? MLAttr<T, O>
: never;

/** Numeric constant representing an Element node (corresponds to DOM `Node.ELEMENT_NODE`). */
export type ElementNodeType = 1;
/** Numeric constant representing an Attribute node (corresponds to DOM `Node.ATTRIBUTE_NODE`). */
export type AttributeNodeType = 2;
/** Numeric constant representing a Text node (corresponds to DOM `Node.TEXT_NODE`). */
export type TextNodeType = 3;
/** Numeric constant representing a CDATA Section node (corresponds to DOM `Node.CDATA_SECTION_NODE`). */
export type CDATASectionNodeType = 4;
/** Numeric constant representing a Processing Instruction node (corresponds to DOM `Node.PROCESSING_INSTRUCTION_NODE`). */
export type ProcessingInstructionNodeType = 7;
/** Numeric constant representing a Comment node (corresponds to DOM `Node.COMMENT_NODE`). */
export type CommentNodeType = 8;
/** Numeric constant representing a Document node (corresponds to DOM `Node.DOCUMENT_NODE`). */
export type DocumentNodeType = 9;
/** Numeric constant representing a DocumentType node (corresponds to DOM `Node.DOCUMENT_TYPE_NODE`). */
export type DocumentTypeNodeType = 10;
/** Numeric constant representing a DocumentFragment node (corresponds to DOM `Node.DOCUMENT_FRAGMENT_NODE`). */
export type DocumentFragmentNodeType = 11;
/** Numeric constant representing a markuplint preprocessor block node, used for template engine constructs. */
export type MarkuplintPreprocessorBlockType = 101;

/**
 * Union of all supported node type constants in the markuplint DOM,
 * including standard DOM node types and the markuplint-specific preprocessor block type.
 */
export type NodeType =
	| ElementNodeType
	| AttributeNodeType
	| TextNodeType
	| CDATASectionNodeType
	| ProcessingInstructionNodeType
	| CommentNodeType
	| DocumentNodeType
	| DocumentTypeNodeType
	| DocumentFragmentNodeType
	| MarkuplintPreprocessorBlockType;

/**
 * Represents the pretender context for an element, which can be either
 * a pretender (an element acting as another) or a pretended element (the original).
 *
 * @template N - The element type
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type PretenderContext<N extends MLElement<T, O>, T extends RuleConfigValue, O extends PlainData = undefined> =
	| PretenderContextPretender<N, T, O>
	| PretenderContextPretended<N, T, O>;

/**
 * Context for an element that is pretending to be another element.
 * Contains the target element it is pretending to be and optional ARIA overrides.
 *
 * @template N - The element type
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type PretenderContextPretender<
	N extends MLElement<T, O>,
	T extends RuleConfigValue,
	O extends PlainData = undefined,
> = {
	readonly type: 'pretender';
	readonly as: N;
	readonly aria?: PretenderARIA;

	/**
	 * `true` when no pretender is given for the component and the `as` attribute written at the usage
	 * site makes it stand for an element (`<Text as="p">`). The name of the element is what the
	 * component renders, and nothing else of it is known: its props may be consumed instead of
	 * passed on (`MLAttr#mayBeConsumed`), and it may set attributes of its own.
	 */
	readonly fromAsAttribute?: true;

	/**
	 * The name of the attribute written at the usage site whose value named the element: the `as` attribute of a
	 * component that no pretender is given for, or the `elementFromAttr` of the pretender. Absent when the element
	 * is the one that the pretender names, the attribute being not written. The attribute is what makes the
	 * element, never an attribute of it, so `hasAttribute` does not find it.
	 *
	 * It is `as` whenever {@link fromAsAttribute} is `true`, but not the other way round: a custom element that its
	 * `as` attribute names has it, and the attributes that it is written with are what the markup tells of it. A
	 * rule that asks whether the element was pinned by the usage site reads this; one that asks whether what is
	 * written on it is all of its attributes reads {@link fromAsAttribute}.
	 */
	readonly elementFromAttr?: string;

	/**
	 * `true` when the attributes written at the usage site are passed on to the element: the `inheritAttrs` of the
	 * pretender, or a component that its `as` attribute names with no pretender given for it. Without it, the
	 * element has only what the pretender gives (`attrs`), and whether the component passes on the attributes that
	 * the usage site writes is not told: the default of `inheritAttrs` is not a statement that it does not.
	 */
	readonly inheritAttrs?: true;

	/**
	 * Present only when the pretender describes what the component renders around
	 * its children (`contents`, or exactly-one/multiple `slots` wrappers).
	 * Absent means the children given at the usage site are the whole content of
	 * the outermost element, which is the behavior of a bare-string pretender.
	 */
	readonly slotContent?: PretenderSlotContent<N, T, O>;
};

/**
 * What a rule needs to evaluate the children given to a pretended component
 * the way the component actually renders them.
 *
 * @template N - The element type
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type PretenderSlotContent<
	N extends MLElement<T, O>,
	T extends RuleConfigValue,
	O extends PlainData = undefined,
> = {
	/**
	 * The element whose content model governs the evaluated children:
	 * the pretender itself, or the virtual element for the single slot wrapper.
	 * `null` when the wrapper is unknown (several slot wrappers), in which case
	 * the children must not be validated.
	 *
	 * It is the one of the default slot. What is given to another one is in {@link unknownWrappers}.
	 */
	readonly wrapper: N | null;

	/**
	 * Every element that has a place for the children given at the usage site, in the order of the tree: {@link wrapper}
	 * alone when it is known.
	 */
	readonly wrappers: readonly N[];

	/**
	 * For what is given to the component and whose place in it the pretender does not tell, a virtual element that stands
	 * for those that are around it there (`isUnknownWrapper`): one for each slot, by the nodes that the slot renders
	 * (`getNodesOfSameSlot`). It holds these nodes, and is itself in the innermost element that is known to hold them. It is
	 * a component that no pretender resolves to every reader (`MLElement#isUnresolvedComponent`), and is not one of
	 * {@link declared}.
	 */
	readonly unknownWrappers: ReadonlyMap<readonly MLChildNode<T, O>[], N>;

	/**
	 * `true` when what the component renders in {@link wrapper} (in any of them when there
	 * are several) has an entry whose content is unknown at scan time, so a required child
	 * may be rendered there: one that the pretender says it of, or one of {@link unknownWrappers}.
	 */
	readonly mutable: boolean;

	/**
	 * The children of the outermost element as the component renders them: its own elements
	 * and texts as virtual nodes, with the children given at the usage site in {@link wrapper}, or in one of
	 * {@link unknownWrappers}, whose `childNodes` they are then. An element of the second kind comes after every other
	 * node of its parent. Those that the component is not known to render are in none (`slots: null`).
	 */
	readonly childNodes: readonly (N | MLChildNode<T, O>)[];

	/**
	 * How much of {@link childNodes} is told. Absent when only the slot wrappers are declared:
	 * what the component renders beside them is not.
	 */
	readonly knownChildren?: KnownChildren;

	/**
	 * The elements the pretender declares, at any depth: the slot wrappers and the static entries of
	 * `contents`, as virtual elements, in the order they are rendered. They are in no `nodeList`, so a lookup of
	 * the tree reads them through this (`getPretenderDeclaredElements`).
	 *
	 * `before` is what starts before the children given at the usage site, and `after` what comes
	 * after them. The children are placed at the first `{ slot: true }` entry, or after every entry
	 * when there is none; with several wrappers, where they go is not known and every element is in
	 * `before`.
	 */
	readonly declared: {
		readonly before: readonly N[];
		readonly after: readonly N[];
	};

	/**
	 * Builds the children of {@link wrapper} from the nodes given at the usage
	 * site: what the component renders in it as virtual nodes, those of
	 * {@link unknownWrappers} included, with the given
	 * nodes placed at the slot position (appended when there is no slot entry).
	 * Virtual nodes are created once and reused on each call.
	 */
	readonly fill: <C>(given: readonly C[]) => readonly (C | N | MLText<T, O>)[];
};

/**
 * How much of the children of an element the pretender that renders it tells: `'all'` of them, or `'some'`, when it
 * renders something else among them that is not known until it is rendered (`{ dynamic: true }`).
 */
export type KnownChildren = 'all' | 'some';

/**
 * Context for the original element that has been pretended by another element.
 * Contains a reference back to the pretending origin element.
 *
 * @template N - The element type
 * @template T - The rule configuration value type
 * @template O - The rule options type
 */
export type PretenderContextPretended<
	N extends MLElement<T, O>,
	T extends RuleConfigValue,
	O extends PlainData = undefined,
> = {
	readonly type: 'origin';
	readonly origin: N;

	/**
	 * `true` for the element that {@link PretenderContextPretender.fromAsAttribute} makes.
	 */
	readonly fromAsAttribute?: true;

	/**
	 * `true` for a slot wrapper or an entry of `contents` that the pretender declares
	 * (`PretenderSlotContent#declared`), and not for the element `as` that stands for the pretended element.
	 */
	readonly declared?: true;

	/**
	 * How much of the children of a declared element is told. Absent when they are not, so that the lack of a child,
	 * or of a text, says nothing of the element.
	 */
	readonly knownChildren?: KnownChildren;
};

/**
 * The tag of an element as what reads the source takes it. See `MLElement#writtenTag`.
 */
export type WrittenTag = {
	/** The name, whose case is folded as in `MLElement#localName` */
	readonly localName: string;
	readonly namespaceURI: NamespaceURI;
	/** The namespace that the content is read in: that of the element, but for a `template` that patches into SVG or MathML */
	readonly contentNamespaceURI: NamespaceURI;
};

/**
 * Represents the computed accessibility properties for a node,
 * which may be clearly resolved or unknown.
 */
export type AccessibilityProperties = ClearlyAccessibilityProperties | UnknownAccessibilityProperties;

/**
 * Resolved accessibility properties for a node, including its ARIA role,
 * accessible name, focusability, and related ARIA property values.
 */
export type ClearlyAccessibilityProperties = {
	unknown: false;
	exposedToTree: boolean;
	role?: string;
	roleDescription?: string;
	name?: string | { unknown: true };
	nameRequired?: boolean;
	nameProhibited?: boolean;
	focusable?: boolean;
	props?: Record<string, AccessibilityProperty>;
};

/**
 * Represents accessibility properties that could not be resolved,
 * typically when the element or its role is not recognized.
 */
export type UnknownAccessibilityProperties = {
	unknown: true;
};

/**
 * A single ARIA property with its computed value and whether it is required for the role.
 */
export type AccessibilityProperty = {
	/**
	 * `null` when there is none: the property has no default, or the attribute that gives it is known only at run time
	 * (`checked={a}`, `aria-valuenow={a}`), which `from` tells apart
	 */
	value: string | null;
	/** Whether the role requires it of this element (`ARIARequiredState.required` of `@markuplint/ml-spec`) */
	required: boolean;
	/**
	 * Present, only together with `required: true`, when the element itself satisfies the requirement (its implicit
	 * role, a native attribute in its place, or a native state), so that the author need not write it
	 * (`ARIARequiredState.satisfiedByElement`). Its absence says nothing of a property that is not required.
	 */
	satisfiedByElement?: true;
	/**
	 * Where `value` comes from: an `aria-*` attribute, a native attribute or native state (the absence of `checked`) in
	 * its place, or the default (the default of the property, or the implicit value of the role), which the author did
	 * not write
	 */
	from: 'default' | 'html-attr' | 'aria-attr';
};
