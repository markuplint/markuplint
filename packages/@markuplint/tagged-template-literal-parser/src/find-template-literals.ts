import { readTaggedTemplates } from '@markuplint/js-native';
import { ParserError, PositionFinder } from '@markuplint/parser-utils';

export interface TemplateExpression {
	readonly raw: string;
	readonly start: number;
	readonly end: number;
}

export interface TemplateLiteralInfo {
	readonly tagName: string;
	readonly htmlContent: string;
	readonly contentStart: number;
	readonly contentEnd: number;
	/** Each `${a}`, with its `${` and its `}` */
	readonly expressions: readonly TemplateExpression[];
}

/**
 * Finds the template literals with one of the tags, in the order that they start in. The source is read by native code
 * (`crates/markuplint-jsx-parser/src/templates.rs`).
 *
 * @param sourceCode - The source, which is TypeScript or JavaScript without JSX
 * @param tagNames - The names of the tags
 * @returns The template literals
 * @throws {ParserError} When the source has a syntax error
 */
export function findTemplateLiterals(
	sourceCode: string,
	tagNames: readonly string[] = ['html'],
): readonly TemplateLiteralInfo[] {
	const templates = readTaggedTemplates(sourceCode);
	if ('message' in templates) {
		throw new ParserError(templates.message, new PositionFinder(sourceCode).at(templates.offset));
	}
	return templates
		.filter(({ name }) => tagNames.includes(name))
		.map(({ name, content: [contentStart, contentEnd], expressions }) => ({
			tagName: name,
			htmlContent: sourceCode.slice(contentStart, contentEnd),
			contentStart,
			contentEnd,
			expressions: expressions.map(([start, end]) => ({ raw: sourceCode.slice(start, end), start, end })),
		}));
}
