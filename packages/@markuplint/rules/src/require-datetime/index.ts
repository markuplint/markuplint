import type { Lang } from './types.js';
import type { ChildNode, Element, RenderedPart } from '@markuplint/ml-core';

import { createRule, getRenderedParts } from '@markuplint/ml-core';
import { check } from '@markuplint/types';

import { getKnownTextOfCode, mayRenderUnknownChildren } from '../helpers.js';
import { getReportedNode, selectContentOwners, tellsRenderedChildren } from '../rendered-children.js';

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
		for (const time of selectContentOwners(document, 'time:not([datetime])')) {
			if (time.rule.disabled) {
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
					scope: getReportedNode(time),
					message: t('need {0*}', `datetime="${candidate}"`),
				});
				continue;
			}

			report({
				scope: getReportedNode(time),
				message: t('need {0}', t('the "{0*}" {1}', 'datetime', 'attribute')),
			});
		}
	},
});

/**
 * The text of a `time` in each way that the conditionals in it are rendered. One in which none of them renders anything
 * (`<time>{#if a}2024-01-05{/if}</time>`) is not among them, unless there is no other.
 *
 * @param time - The element
 * @returns The texts, or `null` when the markup does not tell them all (it is the text of the descendants, which a
 *   component or an expression may render), or when they are too many to read
 */
function getContents(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	time: Element<boolean, Options>,
): readonly string[] | null {
	const texts = getTextsOfNode(time)?.map(text => trimAsciiWhitespace(text));
	if (!texts) {
		return null;
	}
	const written = new Set(texts.filter(text => text !== ''));
	return written.size > 0 ? [...written] : [''];
}

function getTextsOfNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean, Options>,
): readonly string[] | null {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		const text = getKnownTextOfCode(node);
		return text === null ? null : [text];
	}
	if (node.is(node.ELEMENT_NODE)) {
		return mayRenderUnknownChildren(node) || !tellsRenderedChildren(node)
			? null
			: getTextsOfParts(getRenderedParts(node));
	}
	return [node.is(node.TEXT_NODE) ? node.data : ''];
}

function getTextsOfParts(parts: readonly RenderedPart<boolean, Options>[]): readonly string[] | null {
	let texts: readonly string[] = [''];
	for (const part of parts) {
		const textsOfPart = getTextsOfPart(part);
		if (!textsOfPart || texts.length * textsOfPart.length > MAX_TEXTS) {
			return null;
		}
		texts = texts.flatMap(before => textsOfPart.map(text => before + text));
	}
	return texts;
}

function getTextsOfPart(part: RenderedPart<boolean, Options>): readonly string[] | null {
	if ('node' in part) {
		return part.isAlwaysRendered ? getTextsOfNode(part.node) : null;
	}
	const texts = part.isExhaustive ? [] : [''];
	for (const branch of part.branches) {
		const textsOfBranch = getTextsOfParts(branch);
		if (!textsOfBranch) {
			return null;
		}
		texts.push(...textsOfBranch);
	}
	return texts;
}
