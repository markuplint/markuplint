import { svgElementList } from './const.js';
import { isPotentialCustomElementName } from './decision.js';

/** The elements of HTML, those that are obsolete and those that a specification once had included */
const HTML_ELEMENTS = [
	'a abbr acronym address applet area article aside audio b base basefont bdi bdo bgsound big blink blockquote body br',
	'button camera canvas caption center cite code col colgroup data datalist dd del details dfn dialog dir div dl dt em',
	'embed fencedframe fieldset figcaption figure font footer form frame frameset geolocation h1 h2 h3 h4 h5 h6 head',
	'header hgroup hr html i iframe img input ins install isindex kbd keygen label legend li link listing main map mark',
	'marquee menu menubar menuitem menuitemcheckbox menuitemradio menulist meta meter microphone model multicol nav',
	'nextid nobr noembed noframes noscript object ol optgroup option output p param picture plaintext poster pre progress',
	'q rb rp rt rtc ruby s samp script search section select selectedcontent slot small source spacer span strike strong',
	'style sub submenu summary sup table tbody td template textarea tfoot th thead time title toolbar tr track tt u ul',
	'usermedia var video wbr xmp',
];

const MATHML_ELEMENTS = [
	'annotation annotation-xml maction math menclose merror mfenced mfrac mi mmultiscripts mn mo mover mpadded mphantom',
	'mprescripts mroot mrow ms mspace msqrt mstyle msub msubsup msup mtable mtd mtext mtr munder munderover semantics',
];

const MATHML_NAMES: ReadonlySet<string> = new Set(MATHML_ELEMENTS.flatMap(names => names.split(' ')));

const NAMES: ReadonlySet<string> = new Set([
	...HTML_ELEMENTS.flatMap(names => names.split(' ')),
	...MATHML_NAMES,
	...svgElementList.map(name => name.toLowerCase()),
	// Of SVG 1.1, and a name that a custom element cannot have
	'color-profile',
]);

/**
 * Whether a name is that of an element, and not only the start of one (`h` of `h1`, `my-` of `my-element`). It is
 * for a tag whose name a block of a template language follows at once (`<li<?php … ?>>`, `<h<%= level %>>`), and it
 * errs on the side of the names that are written.
 *
 * @param name - What is written of the name of a tag
 * @returns `true` if it is the name of an element of HTML, SVG or MathML, or a name that a custom element can have
 */
export function isElementName(name: string): boolean {
	return NAMES.has(name.toLowerCase()) || (isPotentialCustomElementName(name.toLowerCase()) && !/[-.]$/.test(name));
}

/**
 * Whether a name is that of an element of MathML, `math` included. The case of it counts, as it does in `isSVGElement`.
 *
 * @param nodeName - The name as it is written
 * @returns `true` for the name of an element of MathML
 */
export function isMathMLElement(nodeName: string): boolean {
	return MATHML_NAMES.has(nodeName);
}
