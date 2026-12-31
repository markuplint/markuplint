import { isFatalError } from '@markuplint/shared';

import { loadParser, type LoadedParser } from '../scanner-loader.js';
import { sourceFileOf } from '../source-file.js';

import { extractMdxEsm } from './extract-script-source.js';

/** What starts ESM in MDX, which is nowhere but at the start of a line. */
const RE_ESM_START = /^\uFEFF?(?:import|export) /m;

let latest: { readonly source: string; readonly parser: LoadedParser | null; readonly esm: string | null } | undefined;

/**
 * Reads the ESM of an MDX file, which can be in any part of it.
 *
 * Where ESM starts and ends depends on the Markdown around it (a code block, a paragraph) and on the code itself, which goes on
 * over an empty line until it is complete. So the parser of MDX tells it. It is not asked, as it takes much longer than the
 * rest of this, when all that can be ESM is at the start of the file and is complete. Without its answer (it is not installed,
 * or the file has a syntax error, for which it gives no tree) only the ESM at the start of the file is read.
 *
 * Only the last answer is kept, as several parts of this package ask for that of a file while it is linted.
 *
 * @param source - The text of the file
 * @returns The code of all the parts, in the order of the source, or `null` when there is none
 * @see https://mdxjs.com/docs/what-is-mdx/#esm
 */
export async function readMdxEsm(source: string): Promise<string | null> {
	if (!RE_ESM_START.test(source)) {
		return null;
	}
	const parser = await loadParser('.mdx');
	if (latest?.source !== source || latest.parser !== parser) {
		latest = { source, parser, esm: read(source, parser) };
	}
	return latest.esm;
}

function read(source: string, parser: LoadedParser | null): string | null {
	const { content = null, offset = 0 } = extractMdxEsm(source) ?? {};
	const isAll =
		content !== null &&
		!RE_ESM_START.test(source.slice(offset + content.length)) &&
		!sourceFileOf('script.tsx', content).module.isBroken;
	return isAll || !parser ? content : (askParser(parser, source) ?? content);
}

/**
 * Takes the ESM from the tree of the parser. The name of its nodes is a part of what the two packages agree on, whose releases
 * can differ: a file of which no node has it has no ESM.
 *
 * @param parser - The parser of MDX
 * @param source - The text of the file
 * @returns The code, empty when the file has none, or `null` when the parser cannot read the file
 */
function askParser(parser: LoadedParser, source: string): string | null {
	try {
		return parser
			.parse(source)
			.nodeList.filter(node => node.nodeName === '#ps:mdxjsEsm')
			.map(node => node.raw)
			.join('\n');
	} catch (error: unknown) {
		if (isFatalError(error)) {
			throw error;
		}
		// The lint of the file reports the syntax error
		return null;
	}
}
