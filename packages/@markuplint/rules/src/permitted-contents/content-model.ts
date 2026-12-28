import type { ContentModelResult, Element, EvaluationOptions, Mode, Options, Specs, TagRule } from './types.js';
import type { ContentModel, MLMLSpec } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { getAlternativeContentModels, getContentModel, getSpec } from '@markuplint/ml-spec';

import { isKnownToBeRendered } from '../rendered-children.js';

import { withoutTransparentMode } from './represent-transparent-nodes.js';
import { getContentOwner, getSlotContent } from './slot-content.js';
import { start } from './start.js';
import { getWrittenName } from './utils.js';

/**
 * Top-level entry point for content model validation of a single element.
 * Resolves the element's content model from the spec (possibly augmented
 * by user-defined tag rules), then delegates to `start` to validate
 * the element's child nodes against that model.
 *
 * @param el - The element whose children are to be validated against its content model.
 * @param rules - User-defined tag rules that can override or extend built-in content models.
 * @param options - Validation behavior options (e.g., whether to ignore mutable children).
 * @param mode - Which identity to evaluate the element as (`'origin'` consults user
 *               rules keyed on the pre-pretender AST name; `'pretended'` uses the
 *               HTML spec for the pretender target).
 * @returns An array of content model results, one per child node issue found (empty if all valid).
 */
export function contentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	options: Options,
	mode: Mode,
): ContentModelResult[] {
	const slotContent = getSlotContent(el, mode);
	const owner = getContentOwner(el, mode);
	if ((slotContent && !slotContent.wrapper) || !isKnownToBeRendered(owner)) {
		// Several slot wrappers: which one a given child belongs to is unknown. Or a slot wrapper that the component
		// may not render, as nothing is given to it.
		return [
			{
				type: 'MATCHED',
				scope: el,
				query: '*',
				hint: {},
			},
		];
	}
	const { model, specs } = createModel(owner, rules, mode);
	if (model == null) {
		return [
			{
				type: 'MATCHED',
				scope: el,
				query: '*',
				hint: {},
			},
		];
	}
	const ignoreUnresolvedComponents = options.ignoreHasMutableChildren && !hasUserTagRule(el, rules, mode);
	const evaluationOptions: EvaluationOptions = {
		...options,
		isModelOfUser: isModelOfUser(owner, mode),
	};
	const result = start(model, el, rules, specs, evaluationOptions, mode, ignoreUnresolvedComponents);

	// A condition of the content model that the markup does not decide (a value known only when it is rendered, an
	// attribute that a spread attribute may set) is read as not met above. What the element has if it were met is
	// read as well, and a child is reported when both disallow it: the markup does not tell that the element has the one
	// model and not the other. When the two disallow different children, something is wrong whichever the element has.
	const alternatives = resolveAlternativeContentModels(owner, rules, specs, mode);
	if (alternatives.length === 0 || result.every(r => !isViolation(r))) {
		return result;
	}
	const others = alternatives.map(alternative =>
		withoutTransparentMode(() =>
			start(alternative, el, rules, specs, evaluationOptions, mode, ignoreUnresolvedComponents),
		),
	);
	if (others.some(other => !other.some(o => isViolation(o)))) {
		return result.filter(r => !isViolation(r));
	}
	const common = result.filter(r => !isViolation(r) || others.every(other => other.some(o => isOnSameNode(r, o))));
	return common.some(r => isViolation(r)) ? common : result;
}

/**
 * Whether a result is something to report: one that is neither a match nor a match that is empty.
 *
 * @param result - A result of content model validation
 * @returns `true` if the rule reports it
 */
function isViolation(result: ContentModelResult) {
	return result.type !== 'MATCHED' && result.type !== 'MATCHED_ZERO';
}

/**
 * Whether two results are of the same kind for the same node, whatever the content model asks for in its place.
 *
 * @param a - A result
 * @param b - Another result
 * @returns `true` if both models have the same node for the problem
 */
function isOnSameNode(a: ContentModelResult, b: ContentModelResult) {
	return a.type === b.type && a.scope === b.scope && a.hint.not === b.hint.not;
}

/**
 * Builds the content model and merged specs for a given element.
 * Combines the element's document-level specs with any user-defined
 * tag rules, then resolves the content model for the current {@link Mode}.
 *
 * @param el - The element to look up the content model for.
 * @param rules - User-defined tag rules to merge into the spec.
 * @param mode - Which identity to resolve against.
 * @returns An object containing the resolved content model and merged specs.
 */
export function createModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
) {
	const specs = cachedSpecs(el.ownerMLDocument.specs, rules);
	const model = resolveContentModel(el, rules, specs, mode);
	return {
		model,
		specs,
	};
}

/**
 * Resolves the content model for an element while honoring the current
 * {@link Mode}. In `'origin'` mode for a pretendered element, the lookup
 * first consults user-defined tag rules keyed on the element's original AST
 * name (`rawName`); if no such rule exists the returned model is `null`,
 * which signals the caller to skip validation for this mode. In all other
 * cases the standard spec lookup (`getContentModel`) is used, which keys on
 * the visible `localName` — i.e. the pretender target when pretending is
 * active.
 *
 * Exported so that {@link representTransparentNodes} can reuse the same
 * resolution logic when recursing into child content models.
 */
export function resolveContentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	specs: Specs,
	mode: Mode,
): ReadonlyDeep<ContentModel['contents']> | null {
	if (mode === 'origin' && el.pretenderContext?.type === 'pretender') {
		const userRule = rules.find(r => hasTagRule(el, r));
		return userRule ? contentsOfTagRule(el, userRule) : null;
	}
	const model = getContentModel(el, specs.specs);
	if (model != null || el.pretenderContext?.type === 'pretender') {
		return model;
	}
	// A rule written for a component under another spelling of its name (`FooBar` for `<foo-bar>`):
	// the lookup of the spec is by the name as written, which the element does not have.
	const userRule = rules.find(r => el.matchesTagNameVariant(r.tag));
	if (!userRule) {
		return null;
	}
	return contentsOfTagRule(el, userRule);
}

/**
 * Whether the content model that {@link resolveContentModel} gives an element is of a tag rule: the specification is asked
 * first, so it is when the specification does not have the element, or when a component is read as it is written.
 *
 * @param el - An element that has a content model
 * @param mode - Which identity it is resolved against
 * @returns `true` if the user wrote it
 */
function isModelOfUser(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	mode: Mode,
): boolean {
	return (
		(mode === 'origin' && el.pretenderContext?.type === 'pretender') ||
		getSpec(el, el.ownerMLDocument.specs.specs) === null
	);
}

/**
 * The other content models that the element has when a condition that the markup does not decide is met: the lookup
 * of {@link resolveContentModel} for what it reads as not met.
 *
 * @param el - The element whose content model is looked up
 * @param rules - The user's tag rules
 * @param specs - The specs merged with the tag rules
 * @param mode - Which identity to resolve against
 * @returns The other models; empty when every condition is decided
 */
export function resolveAlternativeContentModels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	specs: Specs,
	mode: Mode,
): readonly ReadonlyDeep<ContentModel['contents']>[] {
	if (mode === 'origin' && el.pretenderContext?.type === 'pretender') {
		const userRule = rules.find(r => hasTagRule(el, r));
		return userRule ? alternativeContentsOfTagRule(el, userRule) : [];
	}
	if (getContentModel(el, specs.specs) != null || el.pretenderContext?.type === 'pretender') {
		return getAlternativeContentModels(el, specs.specs).filter(
			(model): model is ReadonlyDeep<ContentModel['contents']> => model != null,
		);
	}
	const userRule = rules.find(r => el.matchesTagNameVariant(r.tag));
	return userRule ? alternativeContentsOfTagRule(el, userRule) : [];
}

/**
 * The contents of a user's tag rule for the element: those of the first `conditional` entry whose
 * condition the element meets, or else the rule's own, as `getContentModel` of `@markuplint/ml-spec`
 * reads a spec. It is for the lookups that find the rule without `getContentModel`.
 *
 * The rule is found by the name that the element is written with, and a condition of it is about the element as it is
 * written as well. `[title]` is met by an attribute that is written on the component, not by one that only the pretender
 * gives. `:has(i)` is met by an `i` that is written in it, even if the component stands for a `template`, which holds its
 * contents in a tree of their own.
 *
 * @param el - The element
 * @param rule - The user's tag rule written for the element
 * @returns The contents that apply to the element
 */
function contentsOfTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rule: TagRule,
): ReadonlyDeep<ContentModel['contents']> {
	const met = el.readAsWritten(() => rule.conditional?.find(({ condition }) => el.matches(condition)));
	return met?.contents ?? rule.contents;
}

/**
 * The contents of the `conditional` entries of the user's tag rule that come before the one that the element meets and
 * whose condition the markup does not decide: what the element has if the condition were met. The conditions are read as
 * {@link contentsOfTagRule} reads them.
 *
 * @param el - The element
 * @param rule - The user's tag rule written for the element
 * @returns The other contents; empty when every condition is decided
 */
function alternativeContentsOfTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rule: TagRule,
): readonly ReadonlyDeep<ContentModel['contents']>[] {
	const alternatives: ReadonlyDeep<ContentModel['contents']>[] = [];
	for (const { condition, contents } of rule.conditional ?? []) {
		const state = el.readAsWritten(() => el.matchState(condition));
		if (state === 'matched') {
			break;
		}
		if (state === 'unknown') {
			alternatives.push(contents);
		}
	}
	return alternatives;
}

/**
 * Whether the user's tag rule is written for the element: the name of the rule is the name
 * the element is written with, or another spelling of it that the document resolves to the
 * same component (see `MLElement#matchesTagNameVariant`).
 *
 * @param el - The element
 * @param rule - The user's tag rule
 * @returns Whether the rule is written for the element
 */
export function hasTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rule: TagRule,
): boolean {
	return rule.tag === getWrittenName(el) || el.matchesTagNameVariant(rule.tag);
}

/**
 * Whether the user's tag rules include one written for the element whose content model governs
 * the children of `el` (see {@link getContentOwner}).
 *
 * Such a rule lists the components that the element takes by the name that they are written with,
 * and the components are evaluated by it. Without one, a component that no pretender resolved renders
 * something that is not known, and what holds whatever it renders is the only thing to report.
 *
 * @param el - The element whose children are validated
 * @param rules - The user's tag rules
 * @param mode - Which identity to resolve against
 * @returns Whether a tag rule is written for the element
 */
export function hasUserTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): boolean {
	const owner = getContentOwner(el, mode);
	return rules.some(rule => hasTagRule(owner, rule));
}

/**
 * Cache for merged specs: for each base spec of a document, keyed by the JSON-serialized tag rules.
 * Avoids re-merging the same set of user-defined tag rules on every element check.
 */
const caches = new WeakMap<MLMLSpec, Map<string, Specs>>();

/**
 * Returns a Specs object that merges the base ML spec with user-defined
 * tag rules. Results are cached by the specs of the document and the serialized rules to avoid redundant
 * merging: the specs differ by document (the `specs` of the config is by file), so what is merged
 * for one must not be given to another.
 *
 * Exported for the spec of the cache.
 *
 * @param specs - The base ML spec from the document.
 * @param rules - User-defined tag rules to merge.
 * @returns The merged Specs, either from cache or freshly computed.
 */
export function cachedSpecs(specs: MLMLSpec, rules: readonly TagRule[]): Specs {
	if (rules.length === 0) {
		return specs;
	}

	const key = JSON.stringify(rules);

	let cache = caches.get(specs);
	if (!cache) {
		cache = new Map<string, Specs>();
		caches.set(specs, cache);
	}
	const cached = cache.get(key);
	if (cached) {
		return cached;
	}

	const merged: Specs = {
		...specs,
		specs: [
			...specs.specs,
			...rules.map(tag => ({
				name: tag.tag,
				contentModel: tag,
			})),
		],
	};

	cache.set(key, merged);

	return merged;
}
