import type { MLFile } from '@markuplint/file-resolver';
import type { Element, Text } from '@markuplint/ml-core';

import path from 'node:path';

import {
	ConfigProvider,
	createPretenderResolver,
	disambiguatePretendersForFile,
	invalidatePretenderResolutionCaches,
	resolveFiles,
	resolveParser,
	resolveSpecs,
} from '@markuplint/file-resolver';
import { MLCore, convertRuleset } from '@markuplint/ml-core';
import { ConfigLoadError, ConfigParserError, ParserError } from '@markuplint/shared';

import { LineIndex } from './line-index.js';

type MLCoreParams = ConstructorParameters<typeof MLCore>[0];

type PretendersConfig = NonNullable<Parameters<typeof createPretenderResolver>[0]>;

/** What markuplint reads a file into. No rule is set to a node of it. */
export type MarkupDocument = Exclude<MLCore['document'], Error>;

/** A node of the document at any depth. */
export type MarkupNode = MarkupDocument['nodeList'][number];

/** The type parameters are about the values of the rules, which nothing here reads. */
export type MarkupElement = Element<any, any>;

/** The type parameters are those of {@link MarkupElement}. */
export type MarkupText = Text<any, any>;

/** What the configuration of markuplint says that a file is read with. */
export type MarkupSettings = Pick<MLCoreParams, 'filename' | 'parser' | 'parserOptions' | 'pretenders' | 'schemas'>;

/**
 * Finds what markuplint reads a file with: the parser, the specifications and the pretenders of the configuration that
 * it finds from the path of the file.
 *
 * Only what makes the document is taken from the configuration. The errors that leave it usable (a rule that does not
 * exist) are for markuplint to report, and `excludeFiles` says which files markuplint does not check, not which ones
 * textlint does not.
 *
 * A configuration written in JSON, and the components that `pretenders.auto` and `pretenders.scan` find, are read again
 * each time, so that a process that lives long (an editor) sees a change to them. What is loaded with `import()` is
 * not: a configuration that is a module, the files of `pretenders.files` and of `specs`, a parser.
 *
 * @param source - The content of the file, which tells which component a name is
 * @param filePath - The path of the file, which need not exist
 * @returns What {@link parseMarkup} takes
 * @throws An error that says what to do when the configuration has no parser for the file: read as HTML, which
 *   markuplint does in that case, JSX would give words that are not in it. The error of the configuration when it
 *   cannot be loaded, or when a pretender in it has a selector that is not one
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
			// The other selectors are those of the rules
			(error instanceof ConfigParserError &&
				config.pretenders?.data?.some(({ selector }) => selector === error.raw)),
	);
	if (error) {
		throw error;
	}

	const { parser, parserOptions, matched } = await resolveParser(file, config.parser, config.parserOptions);
	if (!matched) {
		throw new Error(
			`markuplint has no parser for ${path.basename(file.path)}. ` +
				'Install the parser of the language, and name it in the configuration of markuplint. ' +
				'For JSX: { "parser": { "\\\\.[jt]sx$": "@markuplint/jsx-parser" } }',
		);
	}

	const { schemas } = await resolveSpecs(file.path, config.specs);
	if (config.pretenders && readsComponents(config.pretenders)) {
		await invalidatePretenderResolutionCaches();
	}
	const pretenders = await createPretenderResolver(config.pretenders).resolve({
		filePath: file.path,
		sourceCode: source,
	});
	return {
		filename: file.path,
		parser,
		parserOptions,
		schemas,
		pretenders: await disambiguatePretendersForFile(file.path, source, pretenders),
	};
}

/**
 * Whether the files of components are read for the pretenders: to find them, or to tell those of one name apart. For
 * others, `@markuplint/pretenders` is not needed, and it is not loaded to clear its caches, as it loads TypeScript.
 */
function readsComponents({ data = [], ...sources }: PretendersConfig): boolean {
	return Object.values(sources).some(Boolean) || data.some(({ filePath }) => filePath !== undefined);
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
