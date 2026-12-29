import type { ContentModelResult, Element, Mode, Options, TagRule } from './types.js';
import type { ContentModel } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import {
	getAlternativeContentModels,
	getContentModel,
	getSpec,
	getSpecByTagName,
	resolveNamespace,
} from '@markuplint/ml-spec';
import { typeNameMatches } from '@markuplint/selector';
import { asciiLowerCase } from '@markuplint/shared';

import { isKnownToBeRendered } from '../rendered-children.js';
import { HTML_NAMESPACE } from '../text-content-elements.js';

import { mayBeTransparent, withoutTransparentMode } from './represent-transparent-nodes.js';
import { getContentOwner, getSlotContent } from './slot-content.js';
import { start } from './start.js';
import { getWrittenName } from './utils.js';

/**
 * Top-level entry point for content model validation of a single element.
 * Resolves the element's content model from the specification or from a
 * user-defined tag rule, then delegates to `start` to validate
 * the element's child nodes against that model.
 *
 * @param el - The element whose children are to be validated against its content model.
 * @param rules - User-defined tag rules.
 * @param options - Validation behavior options (e.g., whether to ignore mutable children).
 * @param givenMode - Which identity to evaluate the element as, and by what.
 * @returns An array of content model results, one per child node issue found (empty if all valid).
 */
export function contentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	options: Options,
	givenMode: Mode,
): ContentModelResult[] {
	const slotContent = getSlotContent(el, givenMode);
	const owner = getContentOwner(el, givenMode);
	const mode = givenMode === 'pretended' && !hasSpec(owner) ? 'tag-rule' : givenMode;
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
	const model = resolveContentModel(owner, rules, mode);
	const { specs } = el.ownerMLDocument;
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
	// A tag rule lists the components that the element takes by the name that they are written with, and they are evaluated by
	// it. For the specification, a component that no pretender resolved renders something that is not known, and what holds
	// whatever it renders is the only thing to report
	const ignoreUnresolvedComponents = options.ignoreHasMutableChildren && mode === 'pretended';
	const undecided = new Map<Element, number>();
	const evaluate = (contents: ReadonlyDeep<ContentModel['contents']>, modelOfChild: number) =>
		start(contents, el, rules, specs, { ...options, modelOfChild, undecided }, mode, ignoreUnresolvedComponents);
	const result = evaluate(model, 0);

	// A condition of the content model that the markup does not decide (a value known only when it is rendered, an
	// attribute that a spread attribute may set) is read as not met above. What the element has if it were met is
	// read as well, and a child is reported when both disallow it: the markup does not tell that the element has the one
	// model and not the other. When the two disallow different children, something is wrong whichever the element has.
	// It is the same for a condition that decides whether an element in it is transparent.
	if (result.every(r => !isViolation(r))) {
		return result;
	}
	const models = [model, ...resolveAlternativeContentModels(owner, rules, mode)];
	const countOfModelsOfChild = Math.max(1, ...undecided.values());
	const others = models.flatMap((contents, i) =>
		Array.from({ length: countOfModelsOfChild }, (_, modelOfChild) => modelOfChild)
			.filter(modelOfChild => i > 0 || modelOfChild > 0)
			.map(modelOfChild => withoutTransparentMode(() => evaluate(contents, modelOfChild))),
	);
	if (others.length === 0) {
		return result;
	}
	if (others.some(other => !other.some(o => isViolation(o)))) {
		return result.filter(r => !isViolation(r));
	}
	const common = result.filter(r => !isViolation(r) || others.every(other => other.some(o => isOnSameNode(r, o))));
	// The conditions of two elements may be met in ways that are not read
	return common.some(r => isViolation(r)) || undecided.size > 1 ? common : result;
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
 * Resolves the content model that an element has in a {@link Mode}: that of the specification, or that of a tag rule
 * ({@link isReadByTagRule}).
 *
 * @param el - The element to look up the content model for
 * @param rules - The user's tag rules
 * @param mode - Which identity to resolve against
 * @returns The contents, or `null` when nothing tells what the element may contain, so that it is not validated: an element
 *   that is unknown to both, or a component without a tag rule for its name in the mode `'origin'`
 */
export function resolveContentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): ReadonlyDeep<ContentModel['contents']> | null {
	if (isReadByTagRule(el, rules, mode)) {
		return contentsOfTagRule(el, getTagRule(el, rules, mode)!, mode);
	}
	return isWritten(el, mode) ? null : getContentModel(el, el.ownerMLDocument.specs.specs);
}

/** Whether an element is a component that is read as it is written, which the specification does not have */
function isWritten(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	mode: Mode,
): boolean {
	return mode === 'origin' && el.isPretending;
}

/** The tag rule for the name that the element has in a mode */
function getTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): TagRule | undefined {
	return isWritten(el, mode) ? rules.find(rule => hasTagRule(el, rule)) : findTagRule(el, rules);
}

/**
 * Whether the content model that {@link resolveContentModel} gives an element is the one of a tag rule.
 *
 * @param el - The element
 * @param rules - The user's tag rules
 * @param mode - Which identity it is resolved against
 * @returns `true` if the user wrote it
 */
function isReadByTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): boolean {
	return !!getTagRule(el, rules, mode) && (mode === 'tag-rule' || isWritten(el, mode) || !hasSpec(el));
}

/**
 * The content models that an element may have when the one around it is evaluated: the one that the markup tells, then those
 * that it has when a condition that the markup does not decide is met.
 *
 * An element of the specification is looked through by its own tag rule only when that makes it transparent, and the element
 * around it is not evaluated by the specification. So an `a` stays transparent even if a rule limits its contents.
 *
 * @param el - The element in the one that is evaluated
 * @param rules - The user's tag rules
 * @param mode - Which identity to resolve against ({@link getModeOfChild})
 * @returns The content models; empty when nothing tells what the element may contain
 */
export function resolveContentModelsOfChild(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): readonly ReadonlyDeep<ContentModel['contents']>[] {
	const specs = isWritten(el, mode) || !hasSpec(el) ? null : el.ownerMLDocument.specs.specs;
	const bySpec = specs
		? [getContentModel(el, specs), ...getAlternativeContentModels(el, specs)].filter(model => model != null)
		: [];
	const rule = mode === 'pretended' && specs ? undefined : getTagRule(el, rules, mode);
	if (!rule) {
		return bySpec;
	}
	const byRule = [contentsOfTagRule(el, rule, mode), ...alternativeContentsOfTagRule(el, rule, mode)];
	return specs ? byRule.flatMap(model => (isTransparentModel(model) ? [model] : bySpec)) : byRule;
}

function isTransparentModel(contents: ReadonlyDeep<ContentModel['contents']>): boolean {
	return typeof contents !== 'boolean' && mayBeTransparent(contents);
}

/**
 * The mode that a child is looked through in: an element that the specification does not have is read by its tag rule, which
 * names components as they are written, also when the element around it is read by the specification.
 *
 * @param el - The child
 * @param rules - The user's tag rules
 * @param mode - The mode that the element around it is evaluated in
 * @returns The mode
 */
export function getModeOfChild(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): Mode {
	return mode === 'pretended' && isReadByTagRule(el, rules, mode) ? 'tag-rule' : mode;
}

/**
 * Whether the specification has the element.
 *
 * @param el - The element
 * @returns `true` if it does
 */
export function hasSpec(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return getSpec(el, el.ownerMLDocument.specs.specs) !== null;
}

/**
 * The user's tag rule for the name that the element has in the DOM: the first one, when there are more. In the mode
 * `'origin'` it is the name in the source that counts ({@link hasTagRule}).
 *
 * A `template` that the framework renders away (`v-if`) is syntax, and not the `template` that a rule names.
 *
 * @param el - The element
 * @param rules - The user's tag rules
 * @returns The tag rule, or `undefined` when there is none
 */
export function findTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
): TagRule | undefined {
	return el.isRenderedAway && hasSpec(el) ? undefined : rules.find(({ tag }) => isNameOf(tag, el));
}

/**
 * Whether the name of a tag rule is that of an element: what the type selector of the name matches. In a document that does
 * not tell the case of names apart, neither is that of a custom element or of an element of SVG.
 *
 * A name that HTML has is the element of HTML, as the specification names it: `a` is not the one of SVG, which is `svg:a`.
 */
function isNameOf(
	tag: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	const { localName, namespaceURI, ownerMLDocument: document } = el;
	const tellsCaseApart = document.tagNameCaseSensitive || document.componentNameVariants;
	const isSame = (name: string, nameOfElement: string) =>
		name === nameOfElement ||
		(!tellsCaseApart && el.elementType !== 'authored' && asciiLowerCase(name) === asciiLowerCase(nameOfElement));
	if (namespaceURI !== HTML_NAMESPACE) {
		// The name of the element is not asked: `foo:a` is no `a` of SVG
		const { namespace } = resolveNamespace('', namespaceURI);
		if (isSame(tag, `${namespace}:${localName}`)) {
			return true;
		}
		if (getSpecByTagName(document.specs.specs, tellsCaseApart ? tag : asciiLowerCase(tag), HTML_NAMESPACE)) {
			return false;
		}
	}
	return isSame(tag, localName) || typeNameMatches(tag, el);
}

/**
 * The other content models that the element has when a condition that the markup does not decide is met: the lookup
 * of {@link resolveContentModel} for what it reads as not met.
 *
 * @param el - The element whose content model is looked up
 * @param rules - The user's tag rules
 * @param mode - Which identity to resolve against
 * @returns The other models; empty when every condition is decided
 */
export function resolveAlternativeContentModels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rules: readonly TagRule[],
	mode: Mode,
): readonly ReadonlyDeep<ContentModel['contents']>[] {
	if (isReadByTagRule(el, rules, mode)) {
		return alternativeContentsOfTagRule(el, getTagRule(el, rules, mode)!, mode);
	}
	return isWritten(el, mode)
		? []
		: getAlternativeContentModels(el, el.ownerMLDocument.specs.specs).filter(
				(model): model is ReadonlyDeep<ContentModel['contents']> => model != null,
			);
}

/**
 * The contents of a user's tag rule for the element: those of the first `conditional` entry whose
 * condition the element meets, or else the rule's own, as `getContentModel` of `@markuplint/ml-spec`
 * reads a spec.
 *
 * In `'origin'` mode the rule is found by the name that the element is written with, and a condition of it is about the
 * element as it is written as well. `[title]` is met by an attribute that is written on the component, not by one that only the pretender
 * gives. `:has(i)` is met by an `i` that is written in it, even if the component stands for a `template`, which holds its
 * contents in a tree of their own.
 *
 * @param el - The element
 * @param rule - The user's tag rule written for the element
 * @param mode - Which identity the rule is found by
 * @returns The contents that apply to the element
 */
function contentsOfTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rule: TagRule,
	mode: Mode,
): ReadonlyDeep<ContentModel['contents']> {
	const met = rule.conditional?.find(({ condition }) => matchCondition(el, condition, mode) === 'matched');
	return met?.contents ?? rule.contents;
}

/**
 * The contents of the `conditional` entries of the user's tag rule that come before the one that the element meets and
 * whose condition the markup does not decide: what the element has if the condition were met. The conditions are read as
 * {@link contentsOfTagRule} reads them.
 *
 * @param el - The element
 * @param rule - The user's tag rule written for the element
 * @param mode - Which identity the rule is found by
 * @returns The other contents; empty when every condition is decided
 */
function alternativeContentsOfTagRule(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	rule: TagRule,
	mode: Mode,
): readonly ReadonlyDeep<ContentModel['contents']>[] {
	const alternatives: ReadonlyDeep<ContentModel['contents']>[] = [];
	for (const { condition, contents } of rule.conditional ?? []) {
		const state = matchCondition(el, condition, mode);
		if (state === 'matched') {
			break;
		}
		if (state === 'unknown') {
			alternatives.push(contents);
		}
	}
	return alternatives;
}

function matchCondition(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	condition: string,
	mode: Mode,
) {
	return mode === 'origin' ? el.readAsWritten(() => el.matchState(condition)) : el.matchState(condition);
}

/**
 * Whether the user's tag rule is written for the element as it is in the source: what the mode `'origin'` asks of a component,
 * whose name in the DOM is that of the element it stands for ({@link findTagRule}).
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
	return rule.tag === getWrittenName(el) || el.readAsWritten(() => isNameOf(rule.tag, el));
}
