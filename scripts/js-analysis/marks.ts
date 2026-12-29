/**
 * JSX has no meaning of its own in JavaScript, and types are no part of it, so what runs is not what is in the source. Each
 * of these characters, which no program has for anything else, stands for the one text in the source and for the other in
 * what runs.
 */
const MARKS: Readonly<Record<string, readonly [inSource: string, inRun: string]>> = {
	'\uE000': ['', 'through('],
	'\uE001': ['', ')'],
	'\uE002': ['<x a={', 'use({ a: '],
	'\uE003': ['} {...', ', ...'],
	'\uE004': ['}>{', ' }, '],
	'\uE005': ['}</x>', ')'],
	'\uE006': ['<>{', 'use('],
	'\uE007': ['}</>', ')'],
	'\uE008': ['!', ''],
	'\uE009': [' as any', ''],
	'\uE00A': [' satisfies any', ''],
};

/**
 * Says of an expression that the analysis may say of its value that it is unknown.
 *
 * @param expression - The text of it
 * @returns The text to write in a program
 */
export function maybeUnknown(expression: string): string {
	return `\uE000${expression}\uE001`;
}

/**
 * Puts the texts for the marks into a program.
 *
 * @param program - What a writer wrote
 * @param side - Whether it is to be read as the source, or to be run
 * @returns The program without a mark
 */
export function withoutMarks(program: string, side: 'source' | 'run'): string {
	return program.replaceAll(/[\uE000-\uE00A]/g, mark => MARKS[mark]?.[side === 'source' ? 0 : 1] ?? '');
}
