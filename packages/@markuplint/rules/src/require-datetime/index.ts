import type { Lang } from './types.js';
import type { ChildNode, Element } from '@markuplint/ml-core';

import { createRule, mayBeRenderedTogether } from '@markuplint/ml-core';
import { check } from '@markuplint/types';

import { getRenderPatterns } from '../render-patterns.js';

import meta from './meta.js';
import { getCandidateDatetimeString } from './utils.js';
import { trimAsciiWhitespace } from '@markuplint/shared';

/**
 * Configuration options for the require-datetime rule.
 */
type Options = {
	/** Languages to read the text with, for the value that the message suggests. */
	langs?: Lang[];
};

/** How many texts a `time` is read with at most. The conditionals of its descendants multiply */
const MAX_TEXTS = 64;

export default createRule<boolean, Options>({
	meta: meta,
	defaultOptions: {
		langs: undefined,
	},
	verify({ document, report, t }) {
		for (const time of document.deepQuerySelectorAll('time:not([datetime])')) {
			if (time.rule.disabled) {
				continue;
			}

			// The text of the element is the text of its descendants, which a component may render
			if (time.hasMutableChildren() || [...time.querySelectorAll('*')].some(el => el.isUnresolvedComponent())) {
				continue;
			}

			const contents = getContents(time);
			if (!contents || contents.every(content => check(content, 'DateTime').matched)) {
				continue;
			}

			// The attribute has one value whichever branch is rendered
			const candidate =
				contents.length === 1 ? getCandidateDatetimeString(contents[0]!, time.rule.options.langs) : null;

			if (candidate) {
				report({
					scope: time,
					message: t('need {0*}', `datetime="${candidate}"`),
				});
				continue;
			}

			report({
				scope: time,
				message: t('need {0}', t('the "{0*}" {1}', 'datetime', 'attribute')),
			});
		}
	},
});

/**
 * The text of a `time` in each way that the conditionals in it are rendered. One in which none of them renders anything
 * (`<time>{#if date}{date}{/if}</time>`) is not among them, unless there is no other.
 *
 * @param time - The element
 * @returns The texts, or `null` when the conditionals are too many to read
 */
function getContents(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	time: Element<boolean, Options>,
): readonly string[] | null {
	const texts = getTexts(time)?.map(text => trimAsciiWhitespace(text));
	if (!texts) {
		return null;
	}
	const written = new Set(texts.filter(text => text !== ''));
	return written.size > 0 ? [...written] : [''];
}

function getTexts(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parent: ChildNode<boolean, Options>,
): readonly string[] | null {
	const texts: string[] = [];
	for (const nodes of getRenderPatterns(parent) ?? [null]) {
		if (!nodes) {
			return null;
		}
		let textsOfPattern = [''];
		for (const [index, node] of nodes.entries()) {
			const textsOfNode = node.is(node.TEXT_NODE)
				? [node.data]
				: node.is(node.ELEMENT_NODE)
					? getTexts(node)
					: [''];
			if (!textsOfNode) {
				return null;
			}
			const space = index > 0 && isSpaceBetween(nodes[index - 1]!, node) ? ' ' : '';
			textsOfPattern = textsOfPattern.flatMap(before => textsOfNode.map(text => before + space + text));
			if (textsOfPattern.length > MAX_TEXTS) {
				return null;
			}
		}
		texts.push(...textsOfPattern);
	}
	return texts;
}

/** Whether a white space that `MLNode#conditionalChildNodes` leaves out is between two nodes of a pattern */
function isSpaceBetween(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	before: ChildNode<boolean, Options>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	after: ChildNode<boolean, Options>,
): boolean {
	const end = (before.is(before.ELEMENT_NODE) && before.closeTag?.endOffset) || before.endOffset;
	return after.ownerMLDocument.nodeList.some(
		node =>
			node.is(node.TEXT_NODE) &&
			node.isWhitespace() &&
			end <= node.startOffset &&
			node.startOffset < after.startOffset &&
			mayBeRenderedTogether(node, before) &&
			mayBeRenderedTogether(node, after),
	);
}
