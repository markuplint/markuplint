import type { Block, ChildNode, Element } from '@markuplint/ml-core';

import { createRule, mayBeAbsentWith } from '@markuplint/ml-core';
import { getSelectDisplaySize } from '@markuplint/ml-spec';

import { getKnownTextContent, hasTextInEveryRender, isAttrUnknown, mayRenderUnknownElement } from '../helpers.js';
import {
	getUnmovedChildren,
	getReportedNode,
	selectContentOwners,
	tellsRenderedChildren,
} from '../rendered-children.js';

import meta from './meta.js';

/**
 * What is the first option of a select's list of options in one of the ways that the select may be rendered: `null` when
 * there is none, and `'unknown'` when the markup does not tell it.
 */
type FirstOption =
	| {
			readonly option: Element<boolean>;
			/** Whether an `optgroup` lies between it and the select. */
			readonly insideOptgroup: boolean;
	  }
	| 'unknown'
	| null;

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
		for (const select of selectContentOwners(document, 'select')) {
			if (select.rule.disabled || !needPlaceholderLabelOption(select)) {
				continue;
			}

			if (mayHavePlaceholderLabelOption(select)) {
				continue;
			}

			report({
				scope: getReportedNode(select),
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
 * rest. The "(if any)" clause requires a first option to exist for the
 * placeholder label option to exist at all; an empty `<select>` therefore has
 * no placeholder label option and must be reported by `verify`.
 *
 * It is true, too, when the markup does not tell the first option, or when the first option depends on a condition of the
 * template and is the placeholder label option in some render.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#placeholder-label-option
 */
function mayHavePlaceholderLabelOption(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	select: Element<boolean>,
) {
	return firstOptionsOf(select, false).some(first => {
		if (first === 'unknown') {
			return true;
		}

		// > the first option element in the select element's list of options (if any)
		// No first option → no placeholder label option exists.
		if (!first) {
			return false;
		}

		// > does not have an ancestor optgroup in between itself and the select element
		if (first.insideOptgroup) {
			return false;
		}

		// > the value of [it] is the empty string
		// An option whose value cannot be known (a template interpolation as its text) is not reported, unless a text
		// that is written beside it makes the value one that is not empty (`Choose {name}`).
		const value = optionValue(first.option);
		return value === '' || (value === null && !(isValueText(first.option) && hasTextInEveryRender(first.option)));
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

/**
 * The first option of a select's list of options, in each way that the select may be rendered.
 *
 * Following the algorithm literally, an `option` found while descending is
 * appended and its subtree is skipped; so are the subtrees of a nested `select`,
 * `hr`, `datalist` or `selectedcontent`, and of an `optgroup` that has an `optgroup` ancestor below
 * the select. Any other element, such as the wrapper that a customizable select
 * allows, is looked through.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-option-list
 */
function firstOptionsOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element<boolean>,
	insideOptgroup: boolean,
): readonly FirstOption[] {
	if (!tellsRenderedChildren(parent)) {
		return [insideOptgroup ? null : 'unknown'];
	}
	return firstOptionsAmong(getUnmovedChildren(parent), parent, insideOptgroup);
}

/**
 * What comes after an option may have the first one when the option may not be rendered: it is in a condition, in a loop
 * (of a list that may be empty) or in an expression. A chain of branches (`if` with its `else`, whether they are blocks
 * or the directives of an element) has the first option when each of its branches has one and one of them is always
 * rendered.
 */
function firstOptionsAmong(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	children: Iterable<ChildNode<boolean>>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: Element<boolean> | Block<boolean>,
	insideOptgroup: boolean,
): readonly FirstOption[] {
	const found: FirstOption[] = [];
	let openChain = '';
	let foundInChain: FirstOption[] = [];
	for (const child of children) {
		if (child.is(child.TEXT_NODE) || child.is(child.COMMENT_NODE)) {
			continue;
		}
		const inChild = firstOptionsIn(child, insideOptgroup);
		for (const first of inChild) {
			if (first !== null && !found.some(former => isAlwaysBefore(former, first))) {
				found.push(first);
			}
		}

		const [chain = '', clause] = getCondition(child)?.split(':') ?? [];
		if (!clause || chain !== openChain) {
			foundInChain = [];
		}
		openChain = chain;
		foundInChain.push(...inChild);
		const isRendered = chain
			? clause === 'else' || clause === 'default' || clause === 'then'
			: !mayBeAbsentWith(child, parent);
		if (isRendered && !foundInChain.includes(null)) {
			return found;
		}
	}
	return [...found, null];
}

/** Whether every render that has the latter option has the former one before it */
function isAlwaysBefore(former: FirstOption, latter: FirstOption): boolean {
	return (
		former !== null &&
		former !== 'unknown' &&
		latter !== null &&
		latter !== 'unknown' &&
		!mayBeAbsentWith(former.option, latter.option)
	);
}

function getCondition(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean>,
): string | undefined {
	const type =
		node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK) || node.is(node.ELEMENT_NODE)
			? node.blockBehavior?.type
			: undefined;
	return type === 'each' || type === 'end' ? undefined : type;
}

function firstOptionsIn(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	child: ChildNode<boolean>,
	insideOptgroup: boolean,
): readonly FirstOption[] {
	if (mayRenderUnknownElement(child)) {
		// What is in an `optgroup` is not the placeholder label option, whatever it is
		return [insideOptgroup ? null : 'unknown'];
	}
	if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return firstOptionsAmong(child.childNodes, child, insideOptgroup);
	}
	if (!child.is(child.ELEMENT_NODE)) {
		return [null];
	}
	switch (child.localName) {
		case 'option': {
			return [{ option: child, insideOptgroup }];
		}
		case 'select':
		case 'hr':
		case 'datalist':
		case 'selectedcontent': {
			return [null];
		}
		case 'optgroup': {
			return insideOptgroup ? [null] : firstOptionsOf(child, true);
		}
		default: {
			return firstOptionsOf(child, insideOptgroup);
		}
	}
}

/**
 * The value of an `<option>`, or `null` when it cannot be known statically.
 *
 * > The value of an option element is the value of the value content attribute, if there is one, or, if there is not,
 * > the result of get HTML-aware text content given this and false.
 *
 * That algorithm skips `script` and `img` subtrees; that
 * changes nothing here, because the HTML parser's tree does not expose a
 * script's source as a Text node and an `img` has no text descendants.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#attr-option-value
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#get-html-aware-text-content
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
	const text = getKnownTextContent(option);
	return text === null ? null : stripAndCollapseAsciiWhitespace(text);
}

/** Whether the value of an option is its text: it has no `value`, and code does not set one. */
function isValueText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	option: Element<boolean>,
): boolean {
	return !option.getAttributeNode('value') && !option.attributeMayBeSetByCode('value');
}

/** ASCII whitespace only: `trim()` would also strip a no-break space, which is part of the text. */
function stripAndCollapseAsciiWhitespace(text: string): string {
	return text.replaceAll(/[\t\n\f\r ]+/g, ' ').replaceAll(/^ | $/g, '');
}
