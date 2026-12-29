import type { AccnameElement, AccnameResolver } from './accname/types.js';
import type { ARIAVersion, MLMLSpec } from '../../types/index.js';

import { computeAccessibleName } from './accname/compute.js';
import { isHiddenFromName } from './accname/is-hidden-from-name.js';
import { EMBEDDED_CONTROL_ROLES, escapeCSS, findAncestorLabels } from './accname/helpers.js';
import { isNativeEmbeddedControl } from '../../const/index.js';
import { answerForAnyName, memoizeAnswer } from '../../utils/answer-memo.js';
import { getComputedRole } from './get-computed-role.js';
import { isExposedAsPresentational } from './is-presentational.js';
import { hasClosedText, isClosedLayer } from '../dom/is-closed-by-markup.js';
import { isInvisibleByStyle } from '../dom/inline-style.js';

/**
 * Computes the accessible name for a DOM `Element` using the AccName 1.2 algorithm.
 *
 * This is the public facade that bridges the pure AccName algorithm (in `accname/compute.ts`)
 * with the DOM environment. It creates a DOM-based `AccnameResolver` and delegates to
 * `computeAccessibleName`.
 *
 * **Reentrance**: a role is asked for without the names first (`answerForAnyName`). When it depends on them, a
 * condition of the ARIA spec may ask for the name of the element whose name is being computed
 * (`getAccname` → `getComputedRole` → `getARIA` → `matches(':aria(has name)')` → `getAccname`).
 * That question gets no name, and what was computed from it is not kept (`memoizeAnswer`). The name itself
 * is not kept either: the element may be one of a live DOM.
 *
 * @param el - The DOM element to compute the accessible name for
 * @param specs - The ML specification data for role resolution
 * @param version - The ARIA version to use for role computation
 * @returns The computed accessible name string, or an empty string if none is found
 * @see https://w3c.github.io/accname/#computation-steps — AccName 1.2 §4.3.2
 */
export function getAccname(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): string {
	return memoizeAnswer(
		null,
		el,
		`accname:${version}`,
		() => computeAccessibleName(el, createDomResolver(el, specs, version)).name,
		() => '',
	);
}

/**
 * Creates an `AccnameResolver` from a DOM Element's owner document.
 *
 * [Implementation-specific] This resolver bridges the pure AccName algorithm
 * with the DOM API. It uses `getComputedRole` for spec-driven role resolution
 * (determining `allowsNameFromContent` and `isEmbeddedControl`) instead of
 * hardcoded role lists, ensuring accuracy across ARIA versions.
 */
function createDomResolver(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
	specs: MLMLSpec,
	version: ARIAVersion,
): AccnameResolver {
	const root = getRootNode(el);
	return {
		getElementById(id: string): AccnameElement | null {
			if ('getElementById' in root && typeof root.getElementById === 'function') {
				return root.getElementById(id);
			}
			return root.querySelector(`[id="${escapeCSS(id)}"]`) ?? null;
		},
		getLabelsForId(id: string): readonly AccnameElement[] {
			const labels = root.querySelectorAll(`label[for="${escapeCSS(id)}"]`);
			return [...labels];
		},
		getLabels(target: AccnameElement): readonly AccnameElement[] {
			// Of two elements that have the ID, a `for` refers to the first
			const isReferred = target.id !== '' && this.getElementById(target.id, target) === target;
			const labels = new Set([
				...(isReferred ? this.getLabelsForId(target.id) : []),
				...findAncestorLabels(target),
			]);
			if (labels.size < 2) {
				return [...labels];
			}
			// In tree order, whichever way each label refers to the element
			return [...root.querySelectorAll('label')].filter(label => labels.has(label));
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		allowsNameFromContent(target: AccnameElement): boolean {
			// TODO: Remove cast when getComputedRole accepts AccnameElement (#3178)
			return answerForAnyName(
				() => !!getComputedRole(specs, target as Element, version).role?.accessibleNameFromContent,
			);
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		hidesText(target: AccnameElement): boolean {
			// TODO: Remove cast when isInvisibleByStyle accepts AccnameElement (#3178)
			return isInvisibleByStyle(target as Element) || isComputedInvisible(target as Element);
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		hasClosedText(target: AccnameElement): boolean {
			return hasClosedText(target as Element, el);
		},
		isHidden(target: AccnameElement): boolean {
			if (isHiddenFromName(target as Element, el)) {
				return true;
			}
			// Closed in the markup, but taken as open for the element whose name is asked for: a computed `display` of
			// `none` is that closing, so it is not read
			const isTakenAsOpen = isClosedLayer(target as Element);
			// Best-effort CSS visibility check: only where the environment provides a global
			// `getComputedStyle` (a browser or JSDOM). It is not wrapped in a `catch`: a failure is not
			// "visible", it propagates to the boundary of the accessible-name computation
			// (`accname.ts` in `@markuplint/ml-core`), which treats the element as unnamed. A node
			// that is not connected to a document gets an empty declaration from `getComputedStyle`
			// and is taken as visible: attribute checks above cover static analysis.
			if (typeof getComputedStyle === 'function') {
				// TODO: Remove cast when getComputedStyle dependency is decoupled (#3178)
				const style = getComputedStyle(target as Element);
				if (style.display === 'none' && !isTakenAsOpen) {
					return true;
				}
				// `visibility` is inherited and can be set back: an element that holds a visible one is not skipped
				if (
					isInvisibleValue(style.visibility) &&
					[...(target as Element).querySelectorAll('*')].every(isComputedInvisible)
				) {
					return true;
				}
			}
			return false;
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		isEmbeddedControl(target: AccnameElement): boolean {
			// TODO: Remove cast when getComputedRole accepts AccnameElement (#3178)
			return answerForAnyName(() => {
				const { role } = getComputedRole(specs, target as Element, version);
				// A native control counts whatever its role is
				return (!!role?.name && EMBEDDED_CONTROL_ROLES.has(role.name)) || isNativeEmbeddedControl(target);
			});
		},
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		isExposedAsPresentational(target: AccnameElement): boolean {
			// TODO: Remove cast when getComputedRole accepts AccnameElement (#3178)
			return answerForAnyName(() =>
				isExposedAsPresentational(getComputedRole(specs, target as Element, version)),
			);
		},
	};
}

/**
 * Finds the root node (Document or DocumentFragment) of the tree the element is in: for an
 * element in the content of a `template` element or a shadow root, that content, not the
 * document. A host that holds the content in the syntax tree under the `template` element (the
 * markuplint DOM) answers it in `getRootNode()`, as the DOM does.
 */
function getRootNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): Document | DocumentFragment {
	const root = el.getRootNode();
	if (root.nodeType === 9 || root.nodeType === 11) {
		return root as Document | DocumentFragment;
	}
	// Fallback: if we reach a disconnected element, use ownerDocument
	return el.ownerDocument;
}

/**
 * Whether the computed `visibility` of the element hides it, where the environment computes styles
 * (see `isHidden` of {@link createDomResolver}).
 */
function isComputedInvisible(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): boolean {
	return typeof getComputedStyle === 'function' && isInvisibleValue(getComputedStyle(el).visibility);
}

function isInvisibleValue(visibility: string): boolean {
	return visibility === 'hidden' || visibility === 'collapse';
}
