import type { Attribute } from '@markuplint/ml-spec';

import { createRule, getAttrSpecs, getSpec } from '@markuplint/ml-core';
import { asciiLowerCase } from '@markuplint/shared';

import { createIgnoreFeaturesLookup, findAttrSpec, isFlagCheckedElement } from '../helpers.js';
import meta from './meta.js';

/**
 * Options for the `no-experimental-features` rule.
 */
type Options = {
	/**
	 * Features to ignore: an element name ("dialog"), an attribute of an element ("input[list]") or a family
	 * of attribute names of an element ("p[msg-*]", which ignores every member of the family). The
	 * element name is a local name with no namespace, so it names the element of that name in HTML, SVG
	 * and MathML alike ("a[interestfor]" covers the HTML and the SVG `a`). It is compared as the
	 * document compares tag names, the attribute name as the DOM compares it with the attribute that is
	 * checked; a key of an attribute also ignores its experimental values. A key that names no feature (a
	 * selector such as `input[type=text]`) is an error: see `IGNORE_FEATURE_PATTERN` of `../helpers.ts`.
	 */
	readonly ignoreFeatures?: readonly string[];
};

export default createRule<boolean, Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {},
	async verify({ document, report, t }) {
		const ignored = createIgnoreFeaturesLookup(document.tagNameCaseSensitive, document.rule.options.ignoreFeatures);

		await document.walkOn('Element', el => {
			if (!isFlagCheckedElement(el)) {
				return;
			}

			const elName = el.localName;
			const elIgnoreFeatures = el.rule.options.ignoreFeatures;

			if (!ignored.isElementIgnored(elIgnoreFeatures, elName)) {
				const spec = getSpec(el, document.specs.specs);
				if (spec?.experimental) {
					report({
						scope: el,
						message: t('{0} is {1:c}', t('the "{0*}" {1}', elName, 'element'), 'experimental'),
					});
				}
			}

			const attrSpecs = getAttrSpecs(el, document.specs);

			for (const attr of el.attributes) {
				// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
				if (attr.mayBeConsumed) {
					continue;
				}
				if (attr.isDirective) {
					continue;
				}

				const attrName = attr.name;

				if (ignored.isAttrIgnored(elIgnoreFeatures, elName, attr)) {
					continue;
				}

				const attrSpec = attrSpecs && findAttrSpec(attrSpecs, attr);

				if (attrSpec?.experimental) {
					report({
						scope: attr,
						line: attr.nameNode?.startLine,
						col: attr.nameNode?.startCol,
						raw: attr.nameNode?.raw,
						message: t('{0} is {1:c}', t('the "{0*}" {1}', attrName, 'attribute'), 'experimental'),
					});
					continue;
				}

				// The keywords that a proposal adds to an attribute that is not experimental itself: the value
				// (`experimentalValues`), or a token of a space-separated list (`experimentalTokens`), is the
				// experimental feature, so the report names it and is placed at it. The value is what the language
				// makes of the source (character references decoded, the literal of an expression rendered); a value
				// known only at run time is not judged.
				if (attrSpec && !attr.isDynamicValue) {
					for (const part of experimentalParts(attr.value, attrSpec)) {
						// An expression's value is what its code results in, so `locateInValue` gives no place in
						// it and the whole value that is written is reported
						const where = attr.locateInValue(part.start, part.end) ?? attr.valueNode;
						report({
							scope: attr,
							line: where?.startLine,
							col: where?.startCol,
							raw: where?.raw,
							message: t('{0} is {1:c}', t('the "{0*}" {1}', part.keyword, 'value'), 'experimental'),
						});
					}
				}
			}
		});
	},
});

const ASCII_WHITESPACE: ReadonlySet<string> = new Set(['\t', '\n', '\f', '\r', ' ']);

/**
 * The parts of the value that the spec of the attribute lists as experimental: the whole value stripped of leading and
 * trailing ASCII whitespace, as the type of a script is read, compared ASCII case-insensitively, as an enumerated
 * attribute compares its keywords; and each token of a list of tokens separated by ASCII whitespace, as a set of
 * space-separated tokens is split.
 *
 * @see https://html.spec.whatwg.org/multipage/scripting.html#prepare-the-script-element
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#set-of-space-separated-tokens
 * @param value - The value of the attribute
 * @param spec - The spec of the attribute
 * @returns The keyword as written, with its offsets in the value
 */
function experimentalParts(value: string, spec: Pick<Attribute, 'experimentalValues' | 'experimentalTokens'>) {
	const parts: { keyword: string; start: number; end: number }[] = [];
	// The value stripped of leading and trailing ASCII whitespace, as the type of a script is read; a keyword of an
	// enumerated attribute with whitespace around it is no valid value either, which `no-invalid-attr-value` reports
	let start = 0;
	let end = value.length;
	while (start < end && ASCII_WHITESPACE.has(value[start]!)) {
		start++;
	}
	while (end > start && ASCII_WHITESPACE.has(value[end - 1]!)) {
		end--;
	}
	const keyword = value.slice(start, end);
	if (keyword !== '' && spec.experimentalValues?.includes(asciiLowerCase(keyword))) {
		parts.push({ keyword, start, end });
	}
	if (spec.experimentalTokens) {
		for (const token of value.matchAll(/[^\t\n\f\r ]+/g)) {
			if (spec.experimentalTokens.includes(asciiLowerCase(token[0]))) {
				parts.push({ keyword: token[0], start: token.index, end: token.index + token[0].length });
			}
		}
	}
	return parts;
}
