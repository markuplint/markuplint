import type { ChildNode, Element } from '@markuplint/ml-core';

import { createRule, getNodesInPlace, isConditionInExpression, readValuesOfExpression } from '@markuplint/ml-core';
import {
	getAlternativeContentModels,
	getContentModel,
	isAriaTrue,
	isNothingContentModel,
	isPalpableElement,
} from '@markuplint/ml-spec';
import { hasText } from '@markuplint/shared';

import { contentIsGivenByAttr, getKnownTextOfCode } from '../helpers.js';
import { isTextOnly } from '../permitted-contents/utils.js';
import {
	getUnmovedChildren,
	getReportedNode,
	selectContentOwners,
	tellsRenderedChildren,
} from '../rendered-children.js';

import meta from './meta.js';

/**
 * Configuration options for the no-empty-palpable-content rule.
 */
type Options = {
	/** Whether to extend checking to exposable elements beyond standard palpable content. */
	extendsExposableElements?: boolean;
	/** Whether to ignore elements marked with `aria-busy="true"`. */
	ignoreIfAriaBusy?: boolean;
};

/**
 * Elements that are allowed to be empty because they are filled by user
 * interaction or are inherently palpable by themselves.
 */
const allowedElements = new Set([
	// These elements are possibly empty because it to be filled by user interaction.
	'textarea',
	'output',

	// Since the element itself is palpable, there is no need to determine whether its content is empty.
	'audio',
	'canvas',
	'video',
	'img',
	// What `model` renders is its model, its poster or a transparent black box, never its children, and it does so
	// without a model source as well: a `model` with nothing in it is an empty box, as an empty `canvas` is, whose
	// source a script may set later. It represents nothing only when a load fails and it has no fallback content.
	// @see https://immersive-web.github.io/model-element/#model-poster-display
	// > Otherwise, if its poster frame is not null, the element represents that poster frame. Otherwise, the element
	// > represents transparent black with no natural dimensions. The absence of a model source alone MUST NOT be treated
	// > as a load failure for these display rules.
	'model',

	// The user agent draws the control of these elements itself; what they hold is rendered by a user agent that does
	// not support them.
	// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-rendering
	// > The geolocation element is a non-devolvable widget and is chiefly rendered like a button.
	// @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
	// > It's expected that the presentation is chiefly that of a button, with text and/or an icon to indicate this is
	// > managing camera access.
	// @see https://w3c.github.io/mediacapture-extensions/#the-microphone-html-element
	// > It's expected that the presentation is chiefly that of a button, with text and/or an icon to indicate this is
	// > managing microphone access.
	// @see https://w3c.github.io/mediacapture-extensions/#the-usermedia-html-element
	// > It's expected that the presentation is chiefly that of a button, with text and/or an icon to indicate this is
	// > managing camera and microphone access.
	'geolocation',
	'camera',
	'microphone',
	'usermedia',
	// @see https://wicg.github.io/install-element/#install-element
	// > The child nodes of an <install> element are fallback content. While the native control is rendered, those
	// > nodes are not rendered, focusable, or exposed in the accessibility tree.
	'install',
]);

export default createRule<boolean, Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {
		extendsExposableElements: true,
		ignoreIfAriaBusy: true,
	},
	verify({ document, report, t }) {
		for (const el of selectContentOwners(document, '*')) {
			if (el.rule.disabled || allowedElements.has(el.localName)) {
				continue;
			}

			const { extendsExposableElements, ignoreIfAriaBusy } = el.rule.options;
			if (
				!isPalpableElement(el, el.ownerMLDocument.specs, {
					extendsSvg: false,
					extendsExposableElements,
				})
			) {
				continue;
			}

			// By its name too: the data does not tell the content model of an `input` in an `svg`
			if (isNothingContentModel(el) || mayTakeTextAloneOrNothing(el)) {
				continue;
			}

			if (ignoreIfAriaBusy) {
				// The value that code gives (`aria-busy={loading}`) is not the code, and a spread attribute may set it:
				// the element may be busy when it is rendered
				if (
					el.getAttributeNode('aria-busy')?.isDynamicValue === true ||
					el.attributeMayBeSetByCode('aria-busy')
				) {
					continue;
				}
				if (isAriaTrue(el.getAttribute('aria-busy'))) {
					continue;
				}
			}

			const isEmpty =
				!contentIsGivenByAttr(el) &&
				tellsRenderedChildren(el) &&
				getUnmovedChildren(el).every(node => rendersBlank(node));

			if (isEmpty) {
				report({
					scope: getReportedNode(el),
					message: t('{0} should not {1}', t('the {0}', 'element'), 'empty'),
				});
			}
		}
	},
});

/**
 * Whether a content model that the element may have, as far as the markup tells, is nothing (`option` with `label` and
 * `value`) or text alone (`option` in a `datalist`, `rp`), so that the element is right without content. That a text is
 * required (`title`) is not asked: `permitted-contents` reports it when it is missing.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#palpable-content
 * > As a general rule, elements whose content model allows any flow content or phrasing content should have at least one node in its contents that is palpable content and that does not have the hidden attribute specified.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#text-content
 * > Text, in the context of content models, means either nothing, or Text nodes.
 */
function mayTakeTextAloneOrNothing(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
): boolean {
	const { specs } = el.ownerMLDocument.specs;
	return [getContentModel(el, specs), ...getAlternativeContentModels(el, specs)].some(
		model => model === false || (model != null && isTextOnly(model)),
	);
}

/**
 * Whether a child renders nothing but white space, whichever branch of a condition is rendered and however many times a
 * loop renders its content (`{#if a} {/if}`, `<template v-if="a"> </template>`).
 *
 * @param node - A child of the element
 * @returns `true` if there is nothing in it in any render
 */
function rendersBlank(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean, Options>,
): boolean {
	if (node.is(node.TEXT_NODE)) {
		return node.isWhitespace();
	}
	if (node.is(node.COMMENT_NODE)) {
		return true;
	}
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		if (node.isDefinition) {
			return true;
		}
		const values = readValuesOfExpression(node);
		const rendersItsNodes: boolean = values !== null || isConditionInExpression(node);
		if (rendersItsNodes) {
			return !values?.some(({ text }) => hasText(text)) && childrenRenderBlank(node);
		}
		// A block that is read has no text of its own, except the value of an expression (`{a.map(b => c)}` of Astro)
		const text = node.renderedText || node.isUnread ? getKnownTextOfCode(node) : '';
		return text !== null && !hasText(text) && childrenRenderBlank(node);
	}
	return (
		node.is(node.ELEMENT_NODE) &&
		(node.isRenderedAway || node.isFragment) &&
		node.localName !== 'slot' &&
		node.slotTarget === undefined &&
		childrenRenderBlank(node)
	);
}

function childrenRenderBlank(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean, Options>,
): boolean {
	return getNodesInPlace(node).every(child => rendersBlank(child));
}
