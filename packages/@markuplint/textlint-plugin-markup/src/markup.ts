import type { MLFile } from '@markuplint/file-resolver';
import type { Block, Element, PretenderSlotContent, Text } from '@markuplint/ml-core';

import path from 'node:path';

import {
	ConfigProvider,
	createPretenderStore,
	resolveFiles,
	resolveParser,
	resolveSpecs,
} from '@markuplint/file-resolver';
import { MLCore, convertRuleset } from '@markuplint/ml-core';
import { ConfigLoadError, ConfigParserError, ParserError } from '@markuplint/shared';

import { LineIndex } from './line-index.js';

type MLCoreParams = ConstructorParameters<typeof MLCore>[0];

/** What markuplint reads a file into. No rule is set to a node of it. */
export type MarkupDocument = Exclude<MLCore['document'], Error>;

/** A node of the document at any depth. */
export type MarkupNode = MarkupDocument['nodeList'][number];

/** The type parameters are about the values of the rules, which nothing here reads. */
export type MarkupElement = Element<any, any>;

/** The type parameters are those of {@link MarkupElement}. */
export type MarkupText = Text<any, any>;

/** An expression, or a block of a template engine. The type parameters are those of {@link MarkupElement}. */
export type MarkupBlock = Block<any, any>;

/** What a component renders around its children. The type parameters are those of {@link MarkupElement}. */
export type MarkupSlotContent = PretenderSlotContent<MarkupElement, any, any>;

/** What the configuration of markuplint says that a file is read with. */
export type MarkupSettings = Pick<MLCoreParams, 'filename' | 'parser' | 'parserOptions' | 'pretenders' | 'schemas'>;

/**
 * What the configuration of markuplint needs for the parser of each language that the plugin reads other than HTML, which
 * markuplint reads by itself, by the extension of its files. The extensions of this table and `.html` are those of the
 * plugin.
 */
export const PARSER_SETTINGS: Readonly<Record<string, string>> = {
	'.jsx': '"\\\\.[jt]sx$": "@markuplint/jsx-parser"',
	'.tsx': '"\\\\.[jt]sx$": "@markuplint/jsx-parser"',
	'.vue': '"\\\\.vue$": "@markuplint/vue-parser"',
	'.svelte': '"\\\\.svelte$": "@markuplint/svelte-parser"',
	'.astro': '"\\\\.astro$": "@markuplint/astro-parser"',
};

/** All that is kept from one file to the next. Nothing of a file is: neither its document nor its text */
const components = createPretenderStore();

/**
 * Finds what markuplint reads a file with: the parser, the specifications and the pretenders of the configuration that
 * it finds from the path of the file.
 *
 * Only what makes the document is taken from the configuration. The errors that leave it usable (a rule that does not
 * exist) are for markuplint to report, and `excludeFiles` says which files markuplint does not check, not which ones
 * textlint does not.
 *
 * A process that lives long (an editor) sees a change to a configuration written in JSON, as it is read again each time,
 * and to the components that `pretenders.auto`, `pretenders.scan` and `pretenders.globalComponents` find, as they are read
 * again when one of them has changed ({@link createPretenderStore}). It does not see one to what is loaded with
 * `import()`: a configuration that is a module, the files of `pretenders.files` and of `specs`, a parser.
 *
 * @param source - The content of the file, which tells which component a name is
 * @param filePath - The path of the file, which need not exist
 * @returns What {@link parseMarkup} takes
 * @throws An error that says what to do when the configuration has no parser for the file: read as HTML, which
 *   markuplint does in that case, a file of another language would give words that are not in it. The error of the
 *   configuration when it cannot be loaded, or when a pretender in it has a selector that is not one
 */
export async function resolveSettings(source: string, filePath: string): Promise<MarkupSettings> {
	// One content gives one file
	const [file] = (await resolveFiles([{ sourceCode: source, name: filePath }])) as [MLFile];

	const provider = new ConfigProvider();
	provider.invalidate();
	const configPath = await provider.search(file);
	const configSet = configPath === null ? null : await provider.resolve(file, [configPath]);
	const config = configSet?.config ?? {};
	const error = configSet?.errs.find(
		error =>
			error instanceof ConfigLoadError ||
			// The other ones are of what only the rules read: their selectors and severities
			(error instanceof ConfigParserError &&
				config.pretenders?.data?.some(({ selector }) => selector === error.raw)),
	);
	if (error) {
		throw error;
	}

	const { parser, parserOptions, matched } = await resolveParser(file, config.parser, config.parserOptions);
	if (!matched) {
		const setting = PARSER_SETTINGS[path.extname(file.path).toLowerCase()];
		throw new Error(
			`markuplint has no parser for ${path.basename(file.path)}. ` +
				'Install the parser of the language, and name it in the configuration of markuplint' +
				(setting ? `: { "parser": { ${setting} } }` : '.'),
		);
	}

	const { schemas } = await resolveSpecs(file.path, config.specs);
	const pretenders = await components.resolve(config.pretenders, { filePath: file.path, sourceCode: source });
	return { filename: file.path, parser, parserOptions, schemas, pretenders };
}

/**
 * Parses markup once, and makes the document that the rules of markuplint read, without running one.
 *
 * @param source - The content of the file
 * @param settings - What {@link resolveSettings} gives for the file
 * @returns The document
 * @throws An error whose message has the position when the source has an error of syntax, as textlint reports the
 *   message alone. The error of the configuration when a pretender that it finds in a file has a selector that is not
 *   one
 */
export function parseMarkup(source: string, settings: MarkupSettings): MarkupDocument {
	const { document } = new MLCore({
		...settings,
		sourceCode: source,
		ruleset: convertRuleset(),
		rules: [],
		severity: {},
		locale: { locale: 'en' },
		ruleCommonSettings: {},
	});
	if (document instanceof ConfigParserError) {
		throw document;
	}
	if (document instanceof ParserError) {
		const position = describePosition(document, source);
		throw new Error(`The markup cannot be read${position}: ${document.message}`, { cause: document });
	}
	return document;
}

/**
 * The position of an error as textlint counts it: a CR alone ends a line for textlint, and none for markuplint. Nothing
 * when the parser does not tell the position.
 */
function describePosition({ line, col }: ParserError, source: string): string {
	if (line === 0 || col === 0) {
		return '';
	}
	const linesBefore = source.split('\n').slice(0, line - 1);
	const offset = linesBefore.reduce((length, text) => length + text.length + 1, col - 1);
	const position = new LineIndex(source).at(offset);
	return ` (${position.line}:${position.column + 1})`;
}
