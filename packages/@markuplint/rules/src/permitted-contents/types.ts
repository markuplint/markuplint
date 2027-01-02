import type {
	Element as _Element,
	ChildNode as _ChildNode,
	Document as _Document,
	RenderedPart as _RenderedPart,
} from '@markuplint/ml-core';
import type { ContentModel, MLMLSpec } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

/**
 * An element node parameterized with the permitted-contents rule's TagRule and Options.
 */
export type Element = _Element<TagRule[], Options>;

/**
 * A document parameterized with the permitted-contents rule's TagRule and Options.
 */
export type Document = _Document<TagRule[], Options>;

/**
 * A child node parameterized with the permitted-contents rule's TagRule and Options.
 */
export type ChildNode = _ChildNode<TagRule[], Options>;

export type RenderedPart = _RenderedPart<TagRule[], Options>;

/** The entries of a content model definition that is not `true` or `false` */
export type Contents = Exclude<ReadonlyDeep<ContentModel['contents']>, boolean>;

/**
 * What of the children of an element the markup does not tell: nothing, texts alone (`{name}` of Svelte, `{{ name }}`), or
 * anything.
 */
export type Unknown = 'none' | 'text' | 'any';

/**
 * A subset of the full ML spec containing only the fields needed
 * for content model validation: citation references, global definitions,
 * and per-element content model specifications.
 */
export type Specs = {
	readonly cites?: MLMLSpec['cites'];
	readonly def: MLMLSpec['def'];
	readonly specs: readonly {
		readonly name: string;
		readonly contentModel: {
			readonly contents: MLMLSpec['specs'][0]['contentModel']['contents'];
		};
	}[];
};

/**
 * The final result of content model validation for a single child node,
 * indicating whether the node is permitted, missing, or unexpected
 * within its parent element's content model.
 */
export type ContentModelResult = {
	type: MatchedReason | UnmatchedReason;
	scope: ChildNode;
	query: Result['query'];
	hint: Result['hint'];
};

/**
 * An intermediate result produced during content model pattern matching.
 * Tracks which child nodes were matched, which were unmatched, and
 * provides diagnostic hints about the nature of a mismatch.
 *
 * @template T - Additional result type strings beyond the standard matched/unmatched reasons.
 */
export type Result<T extends string = MatchedReason> = {
	type: MatchedReason | UnmatchedReason | T;
	matched: ChildNode[];
	unmatched: ChildNode[];
	zeroMatch: boolean;
	query: string;
	hint: Hints;
};

/**
 * Diagnostic hints attached to a content model result, providing additional
 * context for error reporting such as maximum allowed count, the offending
 * node, or information about transparent model violations.
 */
export type Hints = {
	max?: number;
	not?: ChildNode;
	/** The element that does not take the node, when it is not the one whose children are validated */
	owner?: Element;
	transparent?: Element;
	/** The selectors of which the missing node had to match one */
	alternatives?: readonly string[];
	missing?: {
		barelyMatchedElements?: number;
		need?: string;
	};
};

/**
 * Reasons indicating that a content model pattern successfully matched.
 * `MATCHED` means one or more nodes matched; `MATCHED_ZERO` means the pattern
 * matched vacuously (zero nodes consumed, but the pattern allows it).
 */
export type MatchedReason = 'MATCHED' | 'MATCHED_ZERO';

/**
 * Reasons indicating that a content model pattern did not match.
 * Includes cases where content is disallowed entirely, an unexpected node
 * was found, a transparent model forbids the node, or a required node is missing.
 */
export type UnmatchedReason = 'NOTHING' | 'UNEXPECTED_EXTRA_NODE' | 'TRANSPARENT_MODEL_DISALLOWS' | MissingNodeReason;

/**
 * Specific reasons for a missing node: either a required element is absent,
 * or one-or-more occurrences are expected but none were found.
 */
export type MissingNodeReason = 'MISSING_NODE_REQUIRED' | 'MISSING_NODE_ONE_OR_MORE';

/**
 * A regular-expression-like repeat sign used to describe the quantifier
 * of a content model pattern (e.g., `?` for optional, `+` for one-or-more,
 * `*` for zero-or-more, or `{min,max}` for a specific range).
 */
export type RepeatSign = '' | '?' | '+' | '*' | `{${number},${number}}`;

/**
 * A user-defined tag rule that associates an element tag name with
 * its permitted content model definition. An element that the specification has is checked by both, each on its own: the
 * rule limits what the specification allows and does not loosen it.
 */
export type TagRule = {
	readonly tag: string;
} & ReadonlyDeep<ContentModel>;

/**
 * Which identity of an element is being evaluated during a
 * content-model check, and by what. `'pretended'` is the default view: the element is
 * validated against the HTML spec for the name that it has in the DOM (e.g. a
 * `<Breadcrumbs>` pretending to `<nav>` is validated as `<nav>`). An element that the specification does not have is
 * evaluated in the mode `'tag-rule'` instead.
 * `'origin'` re-runs the validation with the element as it is written, so it
 * is validated against any user-defined tag rule keyed on the original AST
 * name (e.g. `Breadcrumbs`).
 * `'tag-rule'` validates the same element as `'pretended'` does, whether it has a pretender or not, against the
 * user-defined tag rule for its name in the DOM (e.g. `nav`), and takes a child by either of its names (`BreadcrumbList`
 * and `ol`).
 *
 * The mode is threaded through every helper so that selector matching,
 * transparent-model resolution, and content-model lookups all agree on the
 * same view of the element identity.
 */
export type Mode = 'origin' | 'pretended' | 'tag-rule';

/**
 * Options for the permitted-contents rule that control validation behavior.
 */
export type Options = {
	/**
	 * When true, skips reporting missing-node errors on elements that
	 * have mutable children (e.g., elements whose children may be
	 * dynamically injected by a framework or template engine).
	 */
	readonly ignoreHasMutableChildren: boolean;

	/**
	 * @experimental
	 * When true, evaluates conditional child node branches (e.g., from
	 * template blocks like `{#if}`) to validate each possible branch
	 * against the content model.
	 */
	readonly evaluateConditionalChildNodes: boolean;
};

/**
 * {@link Options} with what is decided for the element that is evaluated.
 */
export type EvaluationOptions = Options & {
	/**
	 * Whether the components that no pretender resolved are left out. What such a component is and what attributes it has in
	 * the output are not known (the `tabIndex` of `<Icon tabIndex={-1} />` may go nowhere), so nothing is disallowed for the
	 * component itself, only for what is written in it.
	 */
	readonly ignoresUnresolvedComponents?: boolean;
	/**
	 * Which of the content models that the markup leaves open an element in the one that is evaluated is looked through by
	 * (`resolveContentModelsOfChild`): the first when it is not given, and the last when the element has fewer.
	 */
	readonly modelOfChild?: number;
	/** Takes the elements that are looked through and have more than one such content model, with how many they have */
	readonly undecided?: Map<Element, number>;
};
