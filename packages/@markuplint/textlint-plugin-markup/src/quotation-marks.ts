/**
 * The marks of a language that the table does not have: the one that opens a quotation, the one that closes it, and those
 * of a quotation in it.
 */
const DEFAULT = '“”‘’';

/**
 * The marks of the languages that have others than {@link DEFAULT}, by the four of them. A key with a script or with a
 * region is of the texts of the language that are in the one or for the other.
 *
 * It is the data of the CLDR, version 48, as the table of Firefox has it. That table leaves out what has the marks of
 * another one that is its parent in the CLDR (`parentLocales`): the regions of `pt` whose parent is `pt-PT`, `nb` and `nn`,
 * whose parent is `no`, and `ht`, whose parent is `fr-HT`.
 *
 * @see https://github.com/mozilla-firefox/firefox/blob/main/intl/locale/cldr-quotes.inc
 */
const LANGUAGES: Readonly<Record<string, string>> = {
	'„”‚’': 'agq ff',
	'«»‹›': 'am az-Arab az-Cyrl fa fr-CH gsw jgo kkj mzn rm sdh',
	'”“’‘': 'ar lld ms-Arab syr ur',
	'«»“”':
		'ast blo bm br ca cv dyo el es-US eu ewo ie it kab kk lij mg mua nnh pms sc sg ti ' +
		'pt-AO pt-CH pt-CV pt-FR pt-GQ pt-GW pt-LU pt-MO pt-MZ pt-PT pt-ST pt-TL',
	'«»„“': 'bas be bua ky ru sah tyv uk',
	'„“„“': 'bg lt sgs',
	'„“‚‘': 'bs-Cyrl cs de dsb et hr hsb is lb luy mk sk sl',
	'„”‘’': 'bs',
	'«»‘’': 'dua ksf nb nn no rw',
	'“”«»': 'eo',
	'””’’': 'fi he lag rn sn sv',
	'«»”“': 'fr-CA',
	'«»«»': 'fr ht hy yav',
	'„”»«': 'hu',
	'‘’“”': 'ia ti-ER tn',
	'「」『』': 'ja yue zh-Hant',
	'„“«»': 'ka',
	'»«›‹': 'kk-Arab',
	'‘’‘’': 'nl',
	'„”«»': 'nmg pl ro',
	'«»„”': 'shi zgh',
	'„”’’': 'sr',
	'“’“”': 'st',
	'“”“”': 'tk',
	'“”’‘': 'uz',
};

const marksOf = new Map(
	Object.entries(LANGUAGES).flatMap(([marks, languages]) => languages.split(' ').map(language => [language, marks])),
);

/** The language, the script and the region of a language tag, which `Intl.Locale` takes without an error. */
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?(?=-|$)/i;

/**
 * The marks that a browser puts around the text of a `q` element.
 *
 * > A typographically appropriate quotation mark system is automatically chosen by the UA based on the content language
 * > of the parent (or, if there is no parent, of the element itself).
 *
 * @see https://drafts.csswg.org/css-content-3/#valdef-quotes-auto
 * @param language - The language that the parent of the element has, as a value of `lang`. It can be one that is not known
 * @param depth - The number of the `q` elements that the element is in
 * @returns The mark before the text and the mark after it
 */
export function quotationMarksOf(language: string | undefined, depth: number): readonly [open: string, close: string] {
	const marks = language ? findMarks(language) : DEFAULT;
	return depth === 0 ? [marks.charAt(0), marks.charAt(1)] : [marks.charAt(2), marks.charAt(3)];
}

function findMarks(language: string): string {
	const tag = LANGUAGE_TAG.exec(language)?.[0];
	if (tag === undefined) {
		return DEFAULT;
	}
	// A region tells the script (`zh-TW`)
	const { language: name, script, region } = new Intl.Locale(tag).maximize();
	return marksOf.get(`${name}-${region}`) ?? marksOf.get(`${name}-${script}`) ?? marksOf.get(name) ?? DEFAULT;
}

/**
 * The language of a text that no `lang` tells, which is common for a fragment: another file has the `html` element. Only
 * the script tells it here, so that the one language is Japanese, which has two of its own.
 *
 * @param text - A text
 * @returns The language, or `undefined` when the characters do not tell it
 */
export function guessLanguage(text: string): string | undefined {
	return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? 'ja' : undefined;
}
