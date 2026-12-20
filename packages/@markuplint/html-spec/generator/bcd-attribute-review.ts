import type { BCDReview, BCDReviewEntry } from './bcd.ts';

/**
 * @module The decisions of whether a key of `@mdn/browser-compat-data` (BCD) beneath an element, or among the global
 * attributes of a namespace, that the sources (`src/*.jsonc`) lack is an attribute. `applyBCD` of `bcd.ts` adds
 * the key as a `nonStandard` attribute only where this says `attribute`.
 *
 * Why a decision and not a rule: BCD has no field that tells what a feature is. Its keys beneath an element are
 * attributes (`canvas.moz-opaque`), behaviors of the element (`iframe.cross-origin-top-navigation-by-user-activation`)
 * and syntax of a URL fragment (`view.svgView`) alike, and carry the same fields: a rule on the shape of the name, or
 * on `description`, that is right for today's keys misses the next one. Someone has to read what the feature is. That
 * someone is the run of the `spec-check` skill, which writes the entry here with the passages it read. A key that BCD
 * has and no entry covers is left out of the data, and the spec watch reports it with the signals that a script can
 * read (`scripts/spec-citations/bcd-review.ts`: BCD's description, specification and MDN page, and whether the
 * Attributes section of MDN's page lists it), as it reports an entry that no key matches and an entry that a signal
 * contradicts. The signals are evidence, not the decision. `test/structure.spec.mjs` fails for the same two gaps, so a
 * bump of BCD does not merge past them.
 *
 * An entry is not a flag: `nonStandard`, `experimental` and `deprecated` of an attribute that is added are BCD's, as
 * the module comment of `bcd.ts` says. An attribute that a specification of the WHATWG, the W3C or the CSSWG defines
 * is written in the sources instead (`packages/@markuplint/html-spec/CLAUDE.md`, "Data precedence").
 */

const MDN = 'https://developer.mozilla.org/docs/Web';

/**
 * @param reason - What the key is
 * @param sources - The passages that show it
 */
function attribute(reason: string, ...sources: string[]): BCDReviewEntry {
	return { verdict: 'attribute', reason, sources };
}

/**
 * @param reason - What the key is, as it is not an attribute
 * @param sources - The passages that show it
 */
function notAttribute(reason: string, ...sources: string[]): BCDReviewEntry {
	return { verdict: 'not-attribute', reason, sources };
}

/**
 * The attribute that the Attributes section of the MDN page of an element lists.
 *
 * @param page - The path of the page beneath `https://developer.mozilla.org/docs/Web`
 * @param name - The attribute, as MDN writes it
 */
function listedByMDN(page: string, name: string) {
	return attribute(`MDN lists \`${name}\` in the Attributes section of the page of the element.`, `${MDN}/${page}`);
}

/** The reason of `moz-opaque`. */
const MOZ_OPAQUE_REASON = 'The Attributes section of MDN lists it, and no specification defines it: a Gecko attribute.';

/**
 * @param name - An attribute that the HTML Standard lists as obsolete on `col`, and that BCD has on `colgroup`
 * @returns The decision for that attribute of `colgroup`
 */
const colgroupLegacy = (name: string) =>
	attribute(
		`The HTML Standard defines \`${name}\` as an obsolete feature on \`col\` elements only (the data has it there); BCD has it on \`colgroup\` as well, and MDN lists it.`,
		'https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features',
		`${MDN}/HTML/Reference/Elements/colgroup`,
	);

/**
 * The decisions, by the path of the key in BCD (`bcdReviewKey` of `bcd.ts`), sorted by path.
 */
export const BCD_ATTRIBUTE_REVIEW: BCDReview = {
	'html.elements.a.hreftranslate': attribute(
		'`hreftranslate` is a content attribute of `a` that Chromium ships (BCD: `support.chrome`). Its explainer (hinting to the translation engine of the browser that the linked page is to be translated) is the only definition; no standard has it.',
		'https://github.com/dtapuska/html-translate',
		'BCD: html.elements.a.hreftranslate',
	),
	'html.elements.canvas.moz-opaque': attribute(MOZ_OPAQUE_REASON, `${MDN}/HTML/Reference/Elements/canvas`),
	'html.elements.colgroup.align': colgroupLegacy('align'),
	'html.elements.colgroup.char': colgroupLegacy('char'),
	'html.elements.colgroup.charoff': colgroupLegacy('charoff'),
	'html.elements.colgroup.valign': colgroupLegacy('valign'),
	'html.elements.colgroup.width': colgroupLegacy('width'),
	'html.elements.iframe.allowpaymentrequest': listedByMDN('HTML/Reference/Elements/iframe', 'allowpaymentrequest'),
	'html.elements.iframe.browsingtopics': listedByMDN('HTML/Reference/Elements/iframe', 'browsingtopics'),
	'html.elements.iframe.cross-origin-top-navigation-by-user-activation': notAttribute(
		'The feature is a behavior of Chrome 68: cross-origin top navigation requires user activation (the `description` of BCD). The content attributes that the HTML Standard defines for `iframe` do not include it, and the Attributes section of MDN does not list it. The sandbox keyword `allow-top-navigation-by-user-activation` is the related markup.',
		'https://html.spec.whatwg.org/multipage/iframe-embed-object.html#the-iframe-element',
		`${MDN}/HTML/Reference/Elements/iframe`,
		'https://groups.google.com/a/chromium.org/d/msg/blink-dev/Xi8-y4ySjA4/9_96y_F6CAAJ',
	),
	'html.elements.tbody.bgcolor': listedByMDN('HTML/Reference/Elements/tbody', 'bgcolor'),
	'html.elements.tfoot.bgcolor': listedByMDN('HTML/Reference/Elements/tfoot', 'bgcolor'),
	'html.elements.thead.bgcolor': listedByMDN('HTML/Reference/Elements/thead', 'bgcolor'),
	'html.global_attributes.anchor': attribute(
		'`anchor` is a global attribute that Chromium has in preview behind a flag (BCD: `support.chrome`); MDN has a page for it.',
		`${MDN}/HTML/Reference/Global_attributes/anchor`,
	),
	'mathml.global_attributes.drawable': attribute(
		'`drawable` is the attribute of HTML-in-Canvas (BCD: `web-features:canvas-html`, shipped in Chromium). Its explainer defines it on the descendants of a `canvas` and does not name MathML elements, which BCD records separately.',
		'https://github.com/WICG/html-in-canvas',
		'BCD: mathml.global_attributes.drawable',
	),
	'mathml.global_attributes.href': attribute(
		'`href` on any MathML element is the legacy link of MathML 3 that BCD records as deprecated (removed from Firefox, still in Safari).',
		`${MDN}/MathML/Reference/Global_attributes/href`,
	),
	'svg.elements.defs.systemLanguage': attribute(
		'`systemLanguage` is an attribute of SVG 2 (conditional processing). The sources, which follow SVG 2, give it to the elements of `#SVGConditionalProcessingAttrs` and `defs` is not among them: it is there because the browsers implement it, so it stays `nonStandard`.',
		'https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute',
		'https://w3c.github.io/svgwg/svg2-draft/types.html#__svg__SVGTests__systemLanguage',
	),
	'svg.elements.feImage.fetchpriority': listedByMDN('SVG/Reference/Element/feImage', 'fetchpriority'),
	'svg.elements.feImage.referrerpolicy': attribute(
		'`referrerpolicy` is a content attribute of `feImage` that Firefox ships (BCD: `support.firefox`): its `SVGFEImageElement` parses the attribute as a referrer policy. No specification defines it for `feImage`.',
		'https://github.com/mozilla-firefox/firefox/blob/main/dom/svg/SVGFEImageElement.cpp',
		'BCD: svg.elements.feImage.referrerpolicy',
	),
	'svg.elements.filter.xlink_href': listedByMDN('SVG/Reference/Element/filter', 'xlink:href'),
	'svg.elements.image.fetchpriority': listedByMDN('SVG/Reference/Element/image', 'fetchpriority'),
	'svg.elements.pattern.systemLanguage': attribute(
		'`systemLanguage` is an attribute of SVG 2 (conditional processing). The sources, which follow SVG 2, give it to the elements of `#SVGConditionalProcessingAttrs` and `pattern` is not among them: it is there because the browsers implement it, so it stays `nonStandard`.',
		'https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute',
		'https://w3c.github.io/svgwg/svg2-draft/types.html#__svg__SVGTests__systemLanguage',
	),
	'svg.elements.script.fetchpriority': listedByMDN('SVG/Reference/Element/script', 'fetchpriority'),
	'svg.elements.view.svgView': notAttribute(
		'`svgView(...)` is a form of the fragment identifier of a URL (the `description` of BCD), not an attribute. The Attributes section of MDN for `view` lists `preserveAspectRatio`, `viewBox` and `zoomAndPan`, and the sub-features that BCD has beneath it are parameters of the function.',
		'https://w3c.github.io/svgwg/svg2-draft/linking.html#SVGViewSpecification',
		`${MDN}/SVG/Reference/Element/view`,
	),
	'svg.global_attributes.drawable': attribute(
		'`drawable` is the attribute of HTML-in-Canvas (BCD: `web-features:canvas-html`, shipped in Chromium). Its explainer defines it on the descendants of a `canvas`, which can be SVG elements.',
		'https://github.com/WICG/html-in-canvas',
		'BCD: svg.global_attributes.drawable',
	),
	'svg.global_attributes.focusgroup': attribute(
		'`focusgroup` is the attribute of the focusgroup proposal (BCD: `web-features:focusgroup`, shipped in Chromium). Its explainer puts the `focusGroup` property on `HTMLOrSVGElement`, so an SVG element has it.',
		'https://open-ui.org/components/scoped-focusgroup.explainer/',
		'BCD: svg.global_attributes.focusgroup',
	),
	'svg.global_attributes.focusgroupstart': attribute(
		'`focusgroupstart` is the attribute of the same proposal as `focusgroup`; its explainer puts the `focusGroupStart` property on `HTMLOrSVGElement`, so an SVG element has it.',
		'https://open-ui.org/components/scoped-focusgroup.explainer/',
		'BCD: svg.global_attributes.focusgroupstart',
	),
	'svg.global_attributes.font-width': attribute(
		'`font-width` is an SVG attribute for which MDN has a page.',
		`${MDN}/SVG/Reference/Attribute/font-width`,
	),
};
