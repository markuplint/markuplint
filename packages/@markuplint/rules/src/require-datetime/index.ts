import type { Lang } from './types.js';
import type { ChildNode, Element, RenderedPart } from '@markuplint/ml-core';

import { createRule, getRenderedParts } from '@markuplint/ml-core';
import { check } from '@markuplint/types';

import { contentIsGivenByAttr, getKnownTextOfCode, mayRenderUnknownChildren } from '../helpers.js';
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

			const renders = getRenders(time);
			if (!renders || !hasRenderWithoutValue(renders)) {
				continue;
			}
			const contents = [...new Set(renders.map(({ text }) => text).filter(text => text !== ''))];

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

/** The text of a `time` in a render, and the branches that it is of. A choice of which it has no branch stands for that */
type Render = {
	readonly text: string;
	readonly branches: readonly object[];
};

/** What every render has: nothing that a condition decides */
const EVERY = {};

/**
 * Whether a render that the page may have is no date and time. Which of the conditions are met together is not told: in
 * `{a && <b>2024</b>}{!a && <i>2025</i>}` never both are. So a branch counts, the lack of any among them, when its text is
 * none whatever the others render, as each is rendered at some time.
 *
 * A render without a text (`<time>{#if a}2024-01-05{/if}</time>`) is not wrong, unless there is no other.
 */
function hasRenderWithoutValue(renders: readonly Render[]): boolean {
	if (renders.every(({ text }) => text === '')) {
		return true;
	}
	const isWrong = (text: string) => text !== '' && !check(text, 'DateTime').matched;
	const branches = new Set(renders.flatMap(render => render.branches));
	return [...branches].some(branch =>
		renders.every(({ text, branches }) => !branches.includes(branch) || isWrong(text)),
	);
}

/**
 * The text of a `time` in each way that the conditionals in it are rendered.
 *
 * @param time - The element
 * @returns The renders, or `null` when the markup does not tell them all (it is the text of the descendants, which a
 *   component or an expression may render), or when they are too many to read
 */
function getRenders(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	time: Element<boolean, Options>,
): readonly Render[] | null {
	return (
		getRendersOfNode(time)?.map(({ text, branches }) => ({
			text: trimAsciiWhitespace(text),
			branches: [EVERY, ...branches],
		})) ?? null
	);
}

function getRendersOfNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<boolean, Options>,
): readonly Render[] | null {
	if (node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		const text = getKnownTextOfCode(node);
		return text === null ? null : [{ text, branches: [] }];
	}
	if (node.is(node.ELEMENT_NODE)) {
		return mayRenderUnknownChildren(node) || contentIsGivenByAttr(node) || !tellsRenderedChildren(node)
			? null
			: getRendersOfParts(getRenderedParts(node));
	}
	return [{ text: node.is(node.TEXT_NODE) ? node.data : '', branches: [] }];
}

function getRendersOfParts(parts: readonly RenderedPart<boolean, Options>[]): readonly Render[] | null {
	let renders: readonly Render[] = [{ text: '', branches: [] }];
	for (const part of parts) {
		const ofPart = getRendersOfPart(part);
		if (!ofPart || renders.length * ofPart.length > MAX_TEXTS) {
			return null;
		}
		renders = renders.flatMap(before =>
			ofPart.map(render => ({
				text: before.text + render.text,
				branches: [...before.branches, ...render.branches],
			})),
		);
	}
	return renders;
}

function getRendersOfPart(part: RenderedPart<boolean, Options>): readonly Render[] | null {
	if ('text' in part) {
		return [{ text: part.text, branches: [] }];
	}
	if ('node' in part) {
		return part.isAlwaysRendered ? getRendersOfNode(part.node) : null;
	}
	const renders: Render[] = part.isExhaustive ? [] : [{ text: '', branches: [part] }];
	for (const branch of part.branches) {
		const ofBranch = getRendersOfParts(branch);
		if (!ofBranch) {
			return null;
		}
		renders.push(...ofBranch.map(({ text, branches }) => ({ text, branches: [branch, ...branches] })));
	}
	return renders;
}
