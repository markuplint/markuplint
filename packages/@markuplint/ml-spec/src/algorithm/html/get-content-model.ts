import type { ElementSpec } from '../../types/index.js';
import type { PermittedContentPattern } from '../../types/permitted-structures.js';
import type { ReadonlyDeep } from 'type-fest';

import { keepIfSettled } from '../../utils/answer-memo.js';
import { getSpec } from '../../utils/get-spec.js';
import { getMatchState } from '../../utils/match-state.js';
import { getTreeParentElement, rendersUnknownElement } from '../dom/tree-boundary.js';

type Specs = readonly Pick<ElementSpec, 'name' | 'contentModel'>[];

type ContentModelValue = ReadonlyDeep<PermittedContentPattern[]> | boolean | null;

type ContentModels = { readonly model: ContentModelValue; readonly alternatives: readonly ContentModelValue[] };

const contentModelCache = new WeakMap<Element, ContentModels>();

/** A condition that is met only in an element of one of some names: `dl > div`, `:is(select, option) div` */
const IN_NAMED_ELEMENT = /^(?:([a-z\d]+)|:is\(([a-z\d]+(?:, [a-z\d]+)*)\)) [^+,~]+$/;

const ancestorNamesCache = new WeakMap<Element, ReadonlySet<string>>();

/**
 * Retrieves the permitted content model for an element. Evaluates any conditional
 * content models based on the element's current attributes (e.g., different content
 * models for `<ol>` vs `<ol reversed>`). Results are cached per element once it is settled ({@link keepIfSettled}).
 *
 * A condition that the markup does not decide (a value known only when it is rendered, an attribute that a spread
 * attribute may set) is read as not met, as `Element#matches` reads it: {@link getAlternativeContentModels} gives
 * the models that the element would have if it were.
 *
 * @param el - The DOM element to retrieve the content model for
 * @param specs - The element specifications containing content model definitions
 * @returns The permitted content patterns array, a boolean (true for any content, false for no content), or null if no spec exists
 */
export function getContentModel(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: Specs,
): ContentModelValue {
	return getContentModels(el, specs).model;
}

/**
 * The content models that the element has instead of the one {@link getContentModel} gives when a condition that the
 * markup does not decide is met. A reader reports only what every one of them reports, so that what the markup does
 * not tell is not reported.
 *
 * @param el - The DOM element to retrieve the content models for
 * @param specs - The element specifications containing content model definitions
 * @returns The other models the element may have; empty when every condition is decided
 */
export function getAlternativeContentModels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: Specs,
): readonly ContentModelValue[] {
	return getContentModels(el, specs).alternatives;
}

function getContentModels(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: Specs,
): ContentModels {
	return keepIfSettled(contentModelCache, el, el, () => resolve(el, specs));
}

function resolve(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: Specs,
): ContentModels {
	const spec = getSpec<'contentModel'>(el, specs);
	if (!spec) {
		return { model: null, alternatives: [] };
	}

	// The models of the conditions before the one that is met, which the markup does not decide
	const alternatives: ContentModelValue[] = [];
	let model: ContentModelValue = spec.contentModel.contents;
	for (const cond of spec.contentModel.conditional ?? []) {
		if (!mayBeInNamedElement(el, cond.condition)) {
			continue;
		}
		const state = getMatchState(el, cond.condition);
		if (state === 'matched') {
			model = cond.contents;
			break;
		}
		if (state === 'unknown') {
			alternatives.push(cond.contents);
		}
	}

	return { model, alternatives: alternatives.filter(alt => alt !== model) };
}

/**
 * Whether the names of the ancestors of an element let it meet a condition on what it is in.
 *
 * A selector is tried on every ancestor before it is known not to match, and most `div` elements are in no `select`, so
 * that the time for a document would grow with the square of its depth. The names are found once for each element. The
 * parent may have any name when it is a component whose output is not known.
 */
function mayBeInNamedElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	condition: string,
): boolean {
	const [, name, names = name] = IN_NAMED_ELEMENT.exec(condition) ?? [];
	if (names === undefined) {
		return true;
	}
	const parent = getTreeParentElement(el);
	if (parent && rendersUnknownElement(parent)) {
		return true;
	}
	const ancestorNames = getAncestorNames(el);
	return names.split(', ').some(name => ancestorNames.has(name));
}

/**
 * The names of the elements that an element is in, in lower case. The elements that are in the same ones share a set.
 */
function getAncestorNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): ReadonlySet<string> {
	return keepIfSettled(ancestorNamesCache, el, el, () => {
		const parent = getTreeParentElement(el);
		const names = parent ? getAncestorNames(parent) : new Set<string>();
		const parentName = parent?.localName.toLowerCase();
		return parentName === undefined || names.has(parentName) ? names : new Set([...names, parentName]);
	});
}
