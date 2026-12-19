import type { SpecElement } from '../../types/spec-element.js';
import type { ElementSpec } from '../../types/index.js';
import type { PermittedContentPattern } from '../../types/permitted-structures.js';
import type { ReadonlyDeep } from 'type-fest';

import { getSpec } from '../../utils/get-spec.js';
import { getMatchState } from '../../utils/match-state.js';

type Specs = readonly Pick<ElementSpec, 'name' | 'contentModel'>[];

type ContentModelValue = ReadonlyDeep<PermittedContentPattern[]> | boolean | null;

const contentModelCache = new WeakMap<
	SpecElement,
	{ readonly model: ContentModelValue; readonly alternatives: readonly ContentModelValue[] }
>();

/**
 * Retrieves the permitted content model for an element. Evaluates any conditional
 * content models based on the element's current attributes (e.g., different content
 * models for `<ol>` vs `<ol reversed>`). Results are cached per element.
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
	el: SpecElement,
	specs: Specs,
): ContentModelValue {
	return resolve(el, specs).model;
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
	el: SpecElement,
	specs: Specs,
): readonly ContentModelValue[] {
	return resolve(el, specs).alternatives;
}

function resolve(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: SpecElement,
	specs: Specs,
): { readonly model: ContentModelValue; readonly alternatives: readonly ContentModelValue[] } {
	const cached = contentModelCache.get(el);
	if (cached !== undefined) {
		return cached;
	}

	const spec = getSpec<'contentModel'>(el, specs);
	if (!spec) {
		const none = { model: null, alternatives: [] };
		contentModelCache.set(el, none);
		return none;
	}

	// The models of the conditions before the one that is met, which the markup does not decide
	const alternatives: ContentModelValue[] = [];
	let model: ContentModelValue = spec.contentModel.contents;
	for (const cond of spec.contentModel.conditional ?? []) {
		const state = getMatchState(el, cond.condition);
		if (state === 'matched') {
			model = cond.contents;
			break;
		}
		if (state === 'unknown') {
			alternatives.push(cond.contents);
		}
	}

	const resolved = { model, alternatives: alternatives.filter(alt => alt !== model) };
	contentModelCache.set(el, resolved);
	return resolved;
}
