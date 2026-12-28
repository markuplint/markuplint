// @ts-ignore
import eastasianwidth from 'eastasianwidth';

const eaw: { eastAsianWidth: (char: string) => 'F' | 'H' | 'W' | 'Na' | 'A' | 'N' } = eastasianwidth;

const EMOJI = /\p{Emoji_Presentation}|\uFE0F/u;

/** The soft hyphen (U+00AD) is a format character that terminals show. The jamo here join the one before them */
const ZERO_WIDTH = /(?!\u00AD)[\p{Mn}\p{Me}\p{Cf}\u1160-\u11FF\uD7B0-\uD7FF]/u;

/**
 * The wide characters of Unicode 17 that the table of `eastasianwidth` is too old to have.
 *
 * @see https://www.unicode.org/Public/UCD/latest/ucd/EastAsianWidth.txt
 */
const WIDE =
	/[\u{16FF0}-\u{16FF6}\u2630-\u2637\u268A-\u268F\u2FFC-\u2FFF\u312E\u312F\u31BB-\u31BF\u31E4\u31E5\u31EF\u32FF\u4DC0-\u4DFF\u{16FE0}-\u{16FE3}\u{17000}-\u{18CD5}\u{18CFF}-\u{18D1E}\u{18D80}-\u{18DF2}\u{1AFF0}-\u{1AFFE}\u{1B002}-\u{1B122}\u{1B132}\u{1B150}-\u{1B152}\u{1B155}\u{1B164}-\u{1B167}\u{1B170}-\u{1B2FB}\u{1D300}-\u{1D356}\u{1D360}-\u{1D376}\u{1F23B}\u{1F260}-\u{1F265}]/u;

const graphemes = new Intl.Segmenter();

/**
 * Calculates the visual display width of a string, accounting for
 * East Asian wide characters and emojis that occupy two columns in a terminal.
 *
 * A combining mark and a format character occupy none, and a sequence that is one emoji occupies two. A character of the
 * ambiguous width (`é`, `→`) occupies one, as terminals do by default: the `characterLength` of the library takes it for
 * two.
 *
 * @param s - The string to measure
 * @returns The total display width in terminal columns
 */
export function getWidth(s: string): number {
	// Most lines end here or at the next one, which are only for speed
	if (/^[\u0020-\u007E]*$/.test(s)) {
		return s.length;
	}
	if (!EMOJI.test(s)) {
		return getWidthOfChars(s);
	}
	let width = 0;
	for (const { segment } of graphemes.segment(s)) {
		width += EMOJI.test(segment) ? 2 : getWidthOfChars(segment);
	}
	return width;
}

function getWidthOfChars(s: string) {
	let width = 0;
	for (const char of s) {
		if (char <= '~') {
			width++;
		} else if (!ZERO_WIDTH.test(char)) {
			const category = eaw.eastAsianWidth(char);
			width += category === 'W' || category === 'F' || WIDE.test(char) ? 2 : 1;
		}
	}
	return width;
}
