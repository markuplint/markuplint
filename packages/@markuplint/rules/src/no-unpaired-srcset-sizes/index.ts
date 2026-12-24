import type { Element } from '@markuplint/ml-core';

import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { attrMatchState } from '../helpers.js';
import { parseSrcset } from '../srcset-sizes-constraint/parse-srcset.js';
import { allowsAutoSizes, findFollowingImgs, isLazyLoading } from '../srcset-sizes-constraint/sibling-helpers.js';

import meta from './meta.js';

/**
 * HTML LS § img/source `srcset` attributes and link `imagesrcset`: `sizes` and a width-descriptor
 * `srcset` are mutually required. Split out of the former
 * `srcset-sizes-constraint` rule's Checks 1 and 5, the two directions of this
 * one constraint.
 *
 * `<source>`'s direction (Check 5) is conditional: `sizes` "may" be omitted
 * when the following sibling `<img>` allows auto-sizes (`loading="lazy"` and
 * `sizes="auto"`; see `allowsAutoSizes`). `<img>`'s direction (Check 1) has no
 * such escape.
 *
 * `<link>` pairs `imagesrcset` with `imagesizes` in this direction only, on an image preload: `imagesizes` is no
 * `sizes` that may be `auto`, so there is no escape. `require-attr` cannot ask for it: its `required` is a selector,
 * which does not read descriptors.
 *
 * @see https://html.spec.whatwg.org/multipage/semantics.html#attr-link-imagesizes
 * > If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the
 * > imagesizes attribute must also be present, and is a sizes attribute.
 */
export default createRule<boolean>({
	meta,
	async verify({ document, report }) {
		const verifyLink = (el: Element<boolean, undefined>) => {
			// `imagesrcset` of a `link` has no `sizes` to be paired with where it may not be specified (not an image
			// preload): `no-disallowed-attr` reports the `imagesrcset` there. A rel or an as that is known only when it
			// is rendered may be an image preload.
			const imagesrcsetSpec = getAttrSpecs(el, document.specs)?.find(spec => spec.name === 'imagesrcset');
			if (attrMatchState(el, imagesrcsetSpec?.condition) === 'unmatched') {
				return;
			}

			const imagesrcset = el.getAttributeNode('imagesrcset');
			// `imagesizes` of a `link` is no `sizes` that may be `auto`, so there is no escape as `source` has
			if (!imagesrcset || imagesrcset.isDynamicValue || el.hasAttribute('imagesizes')) {
				return;
			}

			if (parseSrcset(imagesrcset.value).hasWidth) {
				report({
					scope: el,
					message:
						'The "imagesizes" attribute is required when the "imagesrcset" attribute uses width descriptors',
				});
			}
		};

		await document.walkOn('Element', el => {
			const localName = el.localName;

			// Only check img, source (inside picture) and link elements
			if (localName !== 'img' && localName !== 'source' && localName !== 'link') {
				return;
			}

			// source is only relevant inside <picture>
			if (localName === 'source' && el.treeParentElement?.localName !== 'picture') {
				return;
			}

			// Skip if element has spread attributes (dynamic props)
			if (el.hasSpreadAttr) {
				return;
			}

			// Which of the two a render has is not known when one is written in a branch of a template language
			if (['srcset', 'sizes', 'imagesrcset', 'imagesizes'].some(name => el.attributeMayBeSetByCode(name))) {
				return;
			}

			if (localName === 'link') {
				verifyLink(el);
				return;
			}

			const srcsetAttr = el.getAttributeNode('srcset');
			if (!srcsetAttr) {
				return;
			}

			const srcsetIsDynamic = srcsetAttr.isDynamicValue;
			const sizesAttr = el.getAttributeNode('sizes');
			const sizesIsDynamic = sizesAttr?.isDynamicValue;

			// Parse srcset unless dynamic
			const parsed = srcsetIsDynamic ? null : parseSrcset(srcsetAttr.value);

			// sizes present → srcset must use width descriptors
			if (sizesAttr && !sizesIsDynamic && parsed && !parsed.hasWidth) {
				report({
					scope: el,
					line: srcsetAttr.valueNode?.startLine,
					col: srcsetAttr.valueNode?.startCol,
					raw: srcsetAttr.valueNode?.raw,
					message: 'The "srcset" attribute requires width descriptors when the "sizes" attribute is present',
				});
			}

			// img / source-in-picture with w descriptors → sizes required.
			//
			// HTML LS § img srcset: unconditional — the sizes attribute must
			// also be present when any candidate uses a width descriptor.
			//
			// HTML LS § source: conditional — sizes may be omitted only when
			// the following sibling img allows auto-sizes (loading=lazy and
			// sizes=auto; the same condition is the second source of truth for
			// `sizes-auto-requires-lazy-loading`).
			//
			// @see https://html.spec.whatwg.org/multipage/embedded-content.html#allows-auto-sizes
			if (parsed && parsed.hasWidth && !sizesAttr) {
				// For `<source>`, `findFollowingImgs` may return none (malformed
				// <picture> with no img): an absent img cannot supply
				// auto-sizes, so sizes is required (fail-closed). An img that the
				// markup does not tell, and a dynamic `loading` / `sizes` on the
				// img, are not known → not reported.
				const imgs = localName === 'source' ? findFollowingImgs(el) : [];
				const notAutoSized = imgs?.find(img => allowsAutoSizes(img) === false);
				if (imgs?.length === 0 || notAutoSized) {
					// A lazy img that is not auto-sized is the case a reader
					// least expects to be rejected: name what would allow it.
					const needsImgSizes = notAutoSized !== undefined && isLazyLoading(notAutoSized) === true;
					report({
						scope: el,
						message: needsImgSizes
							? 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors, unless the following sibling "img" element has loading="lazy" and sizes="auto"'
							: 'The "sizes" attribute is required when the "srcset" attribute uses width descriptors',
					});
				}
			}
		});
	},
});
