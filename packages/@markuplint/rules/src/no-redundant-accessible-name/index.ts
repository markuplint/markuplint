import type { Translator } from '@markuplint/i18n';
import type { PlainData } from '@markuplint/ml-config';
import type { Element, RuleConfigValue, Document } from '@markuplint/ml-core';
import type { ComputedRole } from '@markuplint/ml-spec';

import { createRule, getComputedRole, mayBeAbsentWith } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, isExposed, matchesSpecSelector, takesPlaceholder } from '@markuplint/ml-spec';
import { hasText, splitOnAsciiWhitespace } from '@markuplint/shared';

import { accnameMayBeMutable, labelledbyTargetGivesKnownText, textContentOfEveryBranch } from '../helpers.js';
import { getUnmovedChildrenOfEveryBranch } from '../rendered-children.js';

import meta from './meta.js';

type NamingSource = {
	readonly label: string;
};

/**
 * Labels are names (shown as written, `{n*}`) except `content`, which is a word and is translated.
 */
function showLabel(t: Translator, label: string) {
	return label === 'content' ? t('content') : label;
}

/**
 * An `aria-labelledby` is a naming source only when a reference gives a text that is known and not empty
 * (`labelledbyTargetGivesKnownText`): a reference to an element with no text gives no name, and one to an
 * element whose text is not known (an element that a pretender declares, which has no content declared, or
 * one with content that is rendered later) may or may not, so neither is counted.
 */
export default createRule({
	meta,
	defaultSeverity: 'warning',
	defaultOptions: {
		checkTitleFallback: false,
		checkPlaceholderFallback: false,
	},
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			const ariaVersion = ARIA_RECOMMENDED_VERSION;

			// Skip mutable elements (template expressions etc.)
			if (accnameMayBeMutable(el, ariaVersion)) {
				return;
			}

			// Skip hidden elements
			if (!isExposed(el, document.specs, ariaVersion)) {
				return;
			}

			// Skip nameFrom: "prohibited" roles (generic, none, presentation)
			const computed = getComputedRole(document.specs, el, ariaVersion);
			if (computed.role?.accessibleNameProhibited) {
				return;
			}

			const sources = collectNamingSources(el, document, el.rule.options, computed);

			if (sources.length >= 2) {
				const winner = sources[0]!;
				const overridden = sources.slice(1);
				for (const loser of overridden) {
					report({
						scope: el,
						message: t(
							'The accessible name from "{0*}" overrides "{1*}"',
							showLabel(t, winner.label),
							showLabel(t, loser.label),
						),
					});
				}
			}
		});
	},
});

function collectNamingSources<V extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<V, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<V, O>,
	options: {
		readonly checkTitleFallback: boolean;
		readonly checkPlaceholderFallback: boolean;
	},
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	computed: ComputedRole,
): readonly NamingSource[] {
	const sources: NamingSource[] = [];

	// 1. aria-labelledby
	//
	// A node that references itself is not overridden by its own aria-labelledby: when the
	// traversal reaches the node again, accname step 2B is skipped and the name falls through
	// to 2D–2F (aria-label, native sources, content). aria-labelledby then only composes the
	// node's own name with the other referenced elements, so it is not a competing source.
	// https://w3c.github.io/accname/#comp_labelledby (see Example 5 under 2D)
	//
	// The remaining sources are still ranked as usual: inside the self-referencing traversal,
	// aria-label (2D) still wins over a label (2E) or content (2F), so those are reported exactly
	// as on an element without aria-labelledby. A self-reference is not an exemption from that.
	//
	// Step 2C (Embedded Control) does not apply to a self-referencing textbox, combobox, listbox or range: it is for a
	// control that is embedded in the label of another widget.
	// https://w3c.github.io/accname/#comp_embedded_control
	const ariaLabelledbyAttr = el.getAttributeNode('aria-labelledby');
	const ids = splitOnAsciiWhitespace(ariaLabelledbyAttr?.value ?? '');
	if (ariaLabelledbyAttr && ids.length > 0) {
		// An IDREF resolves to the first element with that id, so with duplicate ids a
		// reference only counts as self-referencing when this element is that first match.
		const isSelfReferencing = ids.some(id => el.getReferencedElement(id) === el);
		// Step 2B goes on to the next step when the text of the references is empty, so a reference that gives
		// no text is not a source; what a pretender declares, or any other element whose text is not known,
		// is not counted either
		const givesText = ids.some(id => {
			const target = el.getReferencedElement(id);
			return !!target && labelledbyTargetGivesKnownText(target, el, ARIA_RECOMMENDED_VERSION);
		});
		if (givesText && !isSelfReferencing) {
			sources.push({ label: 'aria-labelledby' });
		}
	}

	// 2. aria-label
	const ariaLabel = el.getAttribute('aria-label');
	if (hasText(ariaLabel)) {
		sources.push({ label: 'aria-label' });
	}

	// 3. label (explicit or implicit) — only for labelable elements, or the `label` attribute that HTML names an
	// `option` or an `optgroup` with
	const hostSource = el.getHostLanguageLabelSource(ARIA_RECOMMENDED_VERSION);
	if (hasLabelWithText(el) || hostSource === 'label-attribute') {
		sources.push({ label: 'label' });
	}

	// 4. alt — img, area, input[type=image]
	if (matchesSpecSelector(el, 'img, area, input[type=image i]')) {
		const alt = el.getAttribute('alt');
		if (hasText(alt)) {
			sources.push({ label: 'alt' });
		}
	}

	// 5. content — role allows nameFromContent
	// A branch of a conditional block is content when it is rendered, so the text of any of them counts.
	// An element whose name the user agent gives (the `default` source of step 2E: `install`, whose content is
	// fallback content) has no name from its content. Neither has an `option` with a `label`, whose content is its
	// value and not what is shown.
	if (computed.role?.accessibleNameFromContent && hostSource !== 'default' && hostSource !== 'label-attribute') {
		const hasContent = hasText(textContentOfEveryBranch(el));
		if (hasContent) {
			sources.push({ label: 'content' });
		}
	}

	// 6. value — input[type=button/submit/reset]
	if (matchesSpecSelector(el, 'input:is([type=button i], [type=submit i], [type=reset i])')) {
		const value = el.getAttribute('value');
		if (hasText(value)) {
			sources.push({ label: 'value' });
		}
	}

	// 7. legend — fieldset, and toolbar (the first child legend names it: https://open-ui.org/components/toolbar.explainer/#naming)
	// (direct child only, in any branch of a conditional block)
	if (matchesSpecSelector(el, 'fieldset, toolbar') && hasFirstLegendWithText(el)) {
		sources.push({ label: 'legend' });
	}

	// The first element child `legend` of an `optgroup` names it, over its `label` attribute
	if (el.localName === 'optgroup' && hostSource === 'legend') {
		sources.push({ label: 'legend' });
		if (hasText(el.getAttribute('label'))) {
			sources.push({ label: 'label' });
		}
	}

	// 8. caption — table (direct child only, in any branch of a conditional block)
	if (matchesSpecSelector(el, 'table') && hasChildWithText(el, 'caption')) {
		sources.push({ label: 'caption' });
	}

	// 9. title (optional)
	if (options.checkTitleFallback) {
		const title = el.getAttribute('title');
		if (hasText(title)) {
			sources.push({ label: 'title' });
		}
	}

	// 10. placeholder (optional)
	if (options.checkPlaceholderFallback && takesPlaceholder(el)) {
		const placeholder = el.getAttribute('placeholder');
		if (hasText(placeholder)) {
			sources.push({ label: 'placeholder' });
		}
	}

	return sources;
}

/**
 * Whether a `label` is known to label the element, and to have a text for its name, in any branch of a conditional
 * block. A `label` that has none but the control in it (`<label><input aria-label="a"></label>`) names nothing, so nothing
 * overrides it. One that the markup does not tell to label the element (`<label htmlFor={id}>`) is not counted.
 */
function hasLabelWithText<V extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<V, O>,
): boolean {
	const labels = el.getLabels();
	if (labels.every(({ isKnown }) => isKnown)) {
		return labels.length > 0 && el.getHostLanguageLabelSource(ARIA_RECOMMENDED_VERSION, true) === 'label';
	}
	// The computation of the name reads every label, and one of them may not label the element
	return labels.some(({ label, isKnown }) => isKnown && hasText(textContentOfEveryBranch(label, el)));
}

/**
 * Whether the first child `legend` has a text: HTML-AAM names a `fieldset` from the first `legend` child, and the
 * explainer of `toolbar` from the first child `legend`. A later `legend` is read only where a conditional block may
 * leave the earlier one out, as `findChildrenByLocalName` of `@markuplint/ml-spec` reads it.
 *
 * @see https://www.w3.org/TR/html-aam/#fieldset-element-accessible-name-computation
 * > use the subtree of the first such element.
 * @see https://open-ui.org/components/toolbar.explainer/#naming
 * > The first child legend, if present, will be used for calculating the accessible name of the toolbar.
 */
function hasFirstLegendWithText<V extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<V, O>,
): boolean {
	const earlier: Element<V, O>[] = [];
	for (const child of getUnmovedChildrenOfEveryBranch(el)) {
		if (!child.is(child.ELEMENT_NODE) || child.localName !== 'legend') {
			continue;
		}
		if (earlier.every(other => mayBeAbsentWith(other, child)) && hasText(textContentOfEveryBranch(child, el))) {
			return true;
		}
		earlier.push(child);
	}
	return false;
}

function hasChildWithText<V extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<V, O>,
	localName: string,
): boolean {
	for (const child of getUnmovedChildrenOfEveryBranch(el)) {
		if (
			child.is(child.ELEMENT_NODE) &&
			child.localName === localName &&
			hasText(textContentOfEveryBranch(child, el))
		) {
			return true;
		}
	}
	return false;
}
