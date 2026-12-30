import type { MLFile } from './ml-file/index.js';
import type { MLParser, MLParserModule, ParserOptions } from '@markuplint/ml-ast';
import type { ParserConfig } from '@markuplint/ml-config';

import path from 'node:path';

import { generalImport } from './general-import.js';
import { nameOfModule } from './resolve-module.js';
import { toRegexp } from './utils.js';

const parsers = new Map<string, MLParser>();

/**
 * Resolves the appropriate parser for a given file based on the parser configuration.
 *
 * Matches the file's basename against patterns in the parser config to find
 * the correct parser module. Falls back to the HTML parser if no pattern matches.
 *
 * @param file - The file to find a parser for
 * @param parserConfig - A mapping of file extension patterns to parser module names
 * @param parserOptions - Parser options to pass through
 * @returns The resolved parser, its module name, parser options, and whether a pattern matched
 */
export async function resolveParser(
	file: Readonly<MLFile>,
	parserConfig?: ParserConfig,
	parserOptions?: ParserOptions,
) {
	parserConfig = {
		...parserConfig,
		'/\\.html?$/i': '@markuplint/html-parser',
	};
	parserOptions = parserOptions ?? {};

	let parserModName = '@markuplint/html-parser';
	let matched = false;

	for (const pattern of Object.keys(parserConfig)) {
		// eslint-disable-next-line unicorn/prefer-regexp-test
		if (path.basename(file.path).match(toRegexp(pattern))) {
			const modName = parserConfig[pattern];
			if (!modName) {
				continue;
			}
			parserModName = modName;
			matched = true;
			break;
		}
	}

	const parser = await importParser(parserModName);

	return {
		parserModName,
		parser,
		parserOptions,
		matched,
	};
}

async function importParser(parserModName: string): Promise<MLParser> {
	const entity = parsers.get(parserModName);
	if (entity) {
		return entity;
	}
	const parserMod = await generalImport<MLParserModule>(parserModName);

	if (!parserMod) {
		throw new Error(`Parser module "${nameOfModule(parserModName) ?? parserModName}" is not found.`);
	}

	return parserMod.parser;
}
