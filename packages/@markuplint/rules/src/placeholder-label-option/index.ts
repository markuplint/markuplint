import type { Block, Element } from '@markuplint/ml-core';

import { createRule, findPossiblePrecedingElements, mayBeAbsentWith } from '@markuplint/ml-core';
import { getSelectDisplaySize } from '@markuplint/ml-spec';

import { isAttrUnknown, mayRenderUnknownChildren } from '../helpers.js';

import meta from './meta.js';

/**
 * HTML LS §4.10.7 The select element:
 *
 * > If a select element has a required attribute specified, does not have a
 * > multiple attribute specified, and has a display size of 1, then the
 * > select element must have a placeholder label option.
 *
 * `needPlaceholderLabelOption` gates whether the requirement applies to this
 * `<select>`; `mayHavePlaceholderLabelOption` then decides whether an existing
 * option already satisfies it.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element
 */
export default createRule<boolean>({
	meta: meta,
	verify({ document, report, t }) {
		for (const select of document.deepQuerySelectorAll('select')) {
			if (select.rule.disabled || !needPlaceholderLabelOption(select)) {
				continue;
			}

			if (mayHavePlaceholderLabelOption(select)) {
				continue;
			}

			report({
				scope: select,
				message: t('need {0}', t('the {0}', 'placeholder label option')),
			});
		}
	},
});

/**
 * HTML LS §4.10.7 The select element:
 *
 * > If a select element has a required attribute specified, does not have a
 * > multiple attribute specified, and has a display size of 1, then the
 * > select element must have a placeholder label option.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element
 */
function needPlaceholderLabelOption(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
) {
	// A `required` that the markup does not tell (`isAttrUnknown`) may not be there
	const required = select.getAttributeNode('required');
	if (!required || isAttrUnknown(required)) {
		return false;
	}

	const hasMultiple = select.hasAttribute('multiple');
	if (hasMultiple) {
		return false;
	}
	// A `multiple` that code may set (a spread, the component that an `as` attribute makes stand for the select) is
	// not read as absent
	if (select.attributeMayBeSetByCode('multiple')) {
		return false;
	}

	return displaySize(select) === 1;
}

/**
 * HTML LS §4.10.7 The select element — placeholder label option definition:
 *
 * > If a select element has a required attribute specified, and has a display size of 1; and if the value of the first
 * > option element in the select element's list of options (if any) is the empty string, and that option element does
 * > not have an ancestor optgroup in between itself and the select element, then that option is the select element's
 * > placeholder label option.
 *
 * The conditions on the `<select>` itself (required, display size) are
 * `needPlaceholderLabelOption`'s, which `verify` asks first; this decides the
 * rest. It is true, too, when the markup does not tell the first option, or that option may be the placeholder label
 * option in some render. The "(if any)" clause requires a first option to exist for the
 * placeholder label option to exist at all; an empty `<select>` therefore has
 * no placeholder label option and must be reported by `verify`.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#placeholder-label-option
 */
function mayHavePlaceholderLabelOption(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
) {
	// > the first option element in the select element's list of options (if any)
	// No first option → no placeholder label option exists.
	const candidates: FirstOption[] = [];
	if (collectFirstOptions(select, select, false, candidates) === 'unknown') {
		return true;
	}

	return candidates.some(first => {
		// > does not have an ancestor optgroup in between itself and the select element
		if (first.insideOptgroup) {
			return false;
		}

		// > the value of [it] is the empty string
		// An option whose value cannot be known (a template interpolation as its text) is not reported.
		const value = optionValue(first.option);
		return value === '' || value === null;
	});
}

/**
 * The display size of a `<select>`, as {@link getSelectDisplaySize} defines it.
 *
 * `null` when the markup does not tell the size: it is given by an expression (`:size="n"`, `size={n}`), a component
 * may take it for itself or a spread may override it (`isAttrUnknown`), or it is not written but code may set it
 * (`MLElement#attributeMayBeSetByCode`). The rule must not assume it is 1 then.
 */
function displaySize(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
): number | null {
	const size = select.getAttributeNode('size');
	if (size ? isAttrUnknown(size) : select.attributeMayBeSetByCode('size')) {
		return null;
	}
	return getSelectDisplaySize(size?.value ?? null, select.hasAttribute('multiple'));
}

type FirstOption = { readonly option: Element<boolean>; readonly insideOptgroup: boolean };

/**
 * Adds the options that may be the first one in the list of options of a `select`: one that is in a conditional block may
 * not be rendered, and then the one after it is the first.
 *
 * It follows the algorithm of HTML for the list of options, which goes through the descendants in tree order and
 * skips the subtree of `select`, `hr`, `datalist`, `selectedcontent` and an `optgroup` in an `optgroup`.
 *
 * @returns `'found'` if one of them is always rendered, `'unknown'` if something before that may render an option that
 *   the markup does not tell (`{options}`, a component, a `slot`), or `'none'`
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list
 */
function collectFirstOptions(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element<boolean> | Block<boolean>,
	insideOptgroup: boolean,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	found: FirstOption[],
): 'found' | 'none' | 'unknown' {
	// The options that code gives may be values that exclude each other (`{a ? <option /> : <option />}`)
	const isCode = parent.is(parent.MARKUPLINT_PREPROCESSOR_BLOCK) && parent.isUnread;
	for (const child of parent.getPureChildNodes()) {
		const isBlock = child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK);
		if (!isBlock && !child.is(child.ELEMENT_NODE)) {
			continue;
		}
		if (!isBlock && child.localName === 'option') {
			if (mayBeFirst(child, select, found)) {
				found.push({ option: child, insideOptgroup });
			}
			if (isCode || mayBeAbsentWith(child, parent)) {
				continue;
			}
			return 'found';
		}
		if (!isBlock && ['select', 'hr', 'datalist', 'selectedcontent'].includes(child.localName)) {
			continue;
		}
		// The code of a block that has elements gives those
		const isCodeWithElements = isBlock && [...child.getPureChildNodes()].some(node => node.is(node.ELEMENT_NODE));
		if (!isCodeWithElements && mayRenderUnknownChildren(child)) {
			// What is in an `optgroup` is not the placeholder label option, whatever it is
			if (insideOptgroup || !mayBeFirst(child, select, found)) {
				continue;
			}
			return 'unknown';
		}
		const isOptgroup = !isBlock && child.localName === 'optgroup';
		if (isOptgroup && insideOptgroup) {
			continue;
		}
		const result = collectFirstOptions(select, child, insideOptgroup || isOptgroup, found);
		if (result === 'unknown' || (result === 'found' && !isBlock && !mayBeAbsentWith(child, parent))) {
			return result;
		}
	}
	return 'none';
}

/**
 * Whether some render has none of the options before a node: not the second one of `{#if a}<option>…<option>…{/if}`, nor one
 * after a conditional that has an option in every branch.
 */
function mayBeFirst(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Element<boolean> | Block<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	found: readonly FirstOption[],
): boolean {
	const options = new Set<Element<boolean>>(found.map(({ option }) => option));
	return findPossiblePrecedingElements(node, el => el === select || options.has(el)).some(el => el === select);
}

/**
 * The value of an `<option>`, or `null` when it cannot be known statically.
 *
 * > The value of an option element is the value of the value content attribute, if there is one, or, if there is not,
 * > the result of get HTML-aware text content given this and false.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#attr-option-value
 */
function optionValue(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	option: Element<boolean>,
): string | null {
	const valueAttr = option.getAttributeNode('value');
	if (valueAttr) {
		// A value given by an expression (`:value="v"`, `value={v}`) is not known until the template runs, and neither
		// is a prop that the component may take for itself or a value that a spread after it may override.
		return isAttrUnknown(valueAttr) ? null : valueAttr.value;
	}
	// A value that code may set (a spread, the component that an `as` attribute makes stand for the option) is not
	// read as absent
	if (option.attributeMayBeSetByCode('value')) {
		return null;
	}
	const text = htmlAwareTextContent(option);
	return text === null ? null : stripAndCollapseAsciiWhitespace(text);
}

/**
 * Get HTML-aware text content with `includeAltText` false: the data of the
 * Text descendants. The algorithm also skips `script` and `img` subtrees; that
 * changes nothing here, because the HTML parser's tree does not expose a
 * script's source as a Text node and an `img` has no text descendants.
 * `null` when a template construct stands where text would be.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#get-html-aware-text-content
 */
function htmlAwareTextContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: Element<boolean>,
): string | null {
	let text = '';
	for (const child of element.childNodes) {
		if (child.is(child.TEXT_NODE)) {
			// The data of the node, with the character references (`&#32;`) decoded
			text += child.textContent ?? '';
		} else if (child.is(child.ELEMENT_NODE)) {
			const inner = htmlAwareTextContent(child);
			if (inner === null) {
				return null;
			}
			text += inner;
		} else if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK)) {
			return null;
		}
	}
	return text;
}

/** ASCII whitespace only: `trim()` would also strip a no-break space, which is part of the text. */
function stripAndCollapseAsciiWhitespace(text: string): string {
	return text.replaceAll(/[\t\n\f\r ]+/g, ' ').replaceAll(/^ | $/g, '');
}
