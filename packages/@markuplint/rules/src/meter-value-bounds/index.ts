import { createRule } from '@markuplint/ml-core';

import meta from './meta.js';
import { parseFloatingPointNumberValue } from '@markuplint/shared';
import { isAttrUnknown, isPretenderAttrsUnknown } from '../helpers.js';

const DEFAULT_MIN = 0;
const DEFAULT_MAX = 1;

function parseFloatAttr(raw: string | undefined): number | null {
	// The number the browser reads from the value; that it is not a valid number is `no-invalid-attr-value`'s to say
	return raw === undefined ? null : parseFloatingPointNumberValue(raw);
}

/**
 * Enforce HTML LS §4.10.14 inequalities for `<meter>`:
 * minimum ≤ value ≤ maximum, plus minimum ≤ low/high/optimum ≤ maximum
 * and low ≤ high when both are specified. Defaults: min=0, max=1,
 * value=min.
 *
 * @see https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element
 */
export default createRule<boolean, null>({
	meta: meta,
	defaultValue: true,
	defaultOptions: null,
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			if (el.localName !== 'meter') return;
			if (isPretenderAttrsUnknown(el)) return;

			const valueAttr = el.getAttributeNode('value');
			const minAttr = el.getAttributeNode('min');
			const maxAttr = el.getAttributeNode('max');
			const lowAttr = el.getAttributeNode('low');
			const highAttr = el.getAttributeNode('high');
			const optimumAttr = el.getAttributeNode('optimum');

			if (
				[valueAttr, minAttr, maxAttr, lowAttr, highAttr, optimumAttr].some(
					attr => attr !== null && isAttrUnknown(attr),
				)
			) {
				return;
			}

			const valueNum = parseFloatAttr(valueAttr?.value);
			const minNum = parseFloatAttr(minAttr?.value);
			const maxNum = parseFloatAttr(maxAttr?.value);
			const lowNum = parseFloatAttr(lowAttr?.value);
			const highNum = parseFloatAttr(highAttr?.value);
			const optimumNum = parseFloatAttr(optimumAttr?.value);

			// Authored-but-unparsable values are reported by `no-invalid-attr-value`; skip the bounds
			// check entirely so we don't compound the diagnostic noise.
			if (
				(valueAttr && valueNum === null) ||
				(minAttr && minNum === null) ||
				(maxAttr && maxNum === null) ||
				(lowAttr && lowNum === null) ||
				(highAttr && highNum === null) ||
				(optimumAttr && optimumNum === null)
			) {
				return;
			}

			// A default stands for an attribute that is not written only when code may not set it: a comparison with
			// one that code may set is not made
			const minUnknown = !minAttr && el.attributeMayBeSetByCode('min');
			const maxUnknown = !maxAttr && el.attributeMayBeSetByCode('max');
			// A value that is not written is the min (`valueValue`), so it is not known when the min is not
			const valueUnknown = !valueAttr && (el.attributeMayBeSetByCode('value') || minUnknown);

			const minValue = minNum ?? DEFAULT_MIN;
			const maxValue = maxNum ?? DEFAULT_MAX;
			const valueValue = valueNum ?? minValue;

			type ReportableAttr = ReturnType<typeof el.getAttributeNode>;
			const reportLE = (
				lowerName: string,
				lowerAttr: ReportableAttr,
				upperName: string,
				upperAttr: ReportableAttr,
				upperDefault: number,
			) => {
				const upperDesc = upperAttr
					? t('the value of the "{0*}" attribute', upperName)
					: t(
							'{0} when the "{1*}" attribute is absent',
							upperDefault === 1 ? 'one' : String(upperDefault),
							upperName,
						);
				const message = t(
					'The value of the "{0*}" attribute must be less than or equal to {1}',
					lowerName,
					upperDesc,
				);
				const scope = lowerAttr ?? upperAttr;
				if (scope) {
					report({
						scope: scope,
						line: scope.valueNode?.startLine,
						col: scope.valueNode?.startCol,
						raw: scope.valueNode?.raw,
						message: message,
					});
				} else {
					report({ scope: el, message: message });
				}
			};

			if (!minUnknown && !maxUnknown && minValue > maxValue) {
				reportLE('min', minAttr, 'max', maxAttr, DEFAULT_MAX);
			}
			if (!minUnknown && !valueUnknown && minValue > valueValue) {
				reportLE('min', minAttr, 'value', valueAttr, DEFAULT_MIN);
			}
			if (!valueUnknown && !maxUnknown && valueValue > maxValue) {
				reportLE('value', valueAttr, 'max', maxAttr, DEFAULT_MAX);
			}

			if (lowAttr && lowNum !== null) {
				if (!minUnknown && minValue > lowNum) {
					reportLE('min', minAttr, 'low', lowAttr, DEFAULT_MIN);
				}
				if (!maxUnknown && lowNum > maxValue) {
					reportLE('low', lowAttr, 'max', maxAttr, DEFAULT_MAX);
				}
			}

			if (highAttr && highNum !== null) {
				if (!minUnknown && minValue > highNum) {
					reportLE('min', minAttr, 'high', highAttr, DEFAULT_MIN);
				}
				if (!maxUnknown && highNum > maxValue) {
					reportLE('high', highAttr, 'max', maxAttr, DEFAULT_MAX);
				}
			}

			if (optimumAttr && optimumNum !== null) {
				if (!minUnknown && minValue > optimumNum) {
					reportLE('min', minAttr, 'optimum', optimumAttr, DEFAULT_MIN);
				}
				if (!maxUnknown && optimumNum > maxValue) {
					reportLE('optimum', optimumAttr, 'max', maxAttr, DEFAULT_MAX);
				}
			}

			if (lowAttr && highAttr && lowNum !== null && highNum !== null && lowNum > highNum) {
				reportLE('low', lowAttr, 'high', highAttr, 0);
			}
		});
	},
});
