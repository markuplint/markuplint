import type { Projection } from './projection.js';
import type { SourceMap } from './source-map.js';
import type {
	TextlintMessage,
	TextlintPluginOptions,
	TextlintPluginPostProcessResult,
	TextlintPluginProcessor,
} from '@textlint/types';

import { readComments } from './comments.js';
import { getCallingKernelVersion, isCalledToFix } from './kernel-version.js';
import { LineIndex } from './line-index.js';
import { PARSER_SETTINGS, parseMarkup, resolveSettings } from './markup.js';
import { project } from './projection.js';
import { readProse } from './prose.js';
import { restoreMessages } from './restore.js';

/**
 * The first version of textlint that leaves a file as it is when the plugin says that it supports no fix. The lower
 * bound of the peer is the same, but Yarn and pnpm only warn about a peer that is not met.
 */
const FIRST_SAFE_VERSION = '16.2.1';

/** What `preProcess` leaves for `postProcess` of the same run. */
type Run = {
	readonly map: SourceMap;
	readonly sourceLines: LineIndex;
};

/**
 * The processor of the plugin.
 *
 * What one run needs is kept in the instance, never in the module or by the path of the file. textlint makes an
 * instance for each run, and asks it for the two steps apart ({@link MarkupProcessor.processor} is called once for
 * `preProcess` and once more for `postProcess`), so the instance is what the steps of one run share, and what two runs
 * of the same path at the same time do not. It is released with the instance, not by `postProcess`, which textlint calls
 * once for each rule that can fix when it fixes a text.
 *
 * An instance therefore reads one text, and refuses another one.
 *
 * @see https://textlint.org/docs/plugin
 */
export class MarkupProcessor implements TextlintPluginProcessor {
	readonly #partialTextRules: ReadonlySet<string>;

	/** `reading` until `preProcess` is done, and `null` when no text was read. */
	#run: Run | 'reading' | null = null;

	/**
	 * @param options - The options of the plugin in the configuration of textlint.
	 *   `partialTextRules` is a list of rule ids, as textlint reports them, whose diagnostics are kept in a text that
	 *   is only a part of a paragraph, such as one beside an image or a JSX expression. It is empty by default
	 * @throws {TypeError} When an option is not known, or not of its type. Left alone, a name with a typing error in it
	 *   would leave diagnostics out without a word
	 */
	constructor({ partialTextRules = [], ...others }: TextlintPluginOptions = {}) {
		const [unknownOption] = Object.keys(others);
		if (unknownOption !== undefined) {
			throw new TypeError(`The option "${unknownOption}" is not known. The options are: partialTextRules`);
		}
		if (!Array.isArray(partialTextRules) || partialTextRules.some(id => typeof id !== 'string')) {
			throw new TypeError(
				`The option "partialTextRules" has to be a list of rule ids: ${JSON.stringify(partialTextRules)}`,
			);
		}
		this.#partialTextRules = new Set(partialTextRules);
	}

	/**
	 * @returns The extensions of the files that the plugin reads
	 */
	availableExtensions(): string[] {
		return ['.html', ...Object.keys(PARSER_SETTINGS)];
	}

	/**
	 * @param extension - The extension of the file
	 * @returns The two steps of a run
	 */
	processor(extension: string) {
		return {
			/** What a rule would fix is in the text that `preProcess` gives, which is not the one of the file. */
			supportsAutofix: false,

			/**
			 * @param text - The content of the file
			 * @param filePath - The path of the file
			 * @returns The text to check, and its AST
			 * @throws An error when textlint does not know `supportsAutofix`. Its `--fix` replaces the file with the
			 *   text that the plugin gives, without its markup. With rules none of which can fix, this is the last call
			 *   that the plugin gets before that, and it does not tell a fix from a lint, so both are refused. textlint
			 *   writes no file before it has read all of them, so an error here keeps the files as they are
			 * @throws An error when a textlint whose version is not known fixes, such as one that is bundled in another
			 *   program. It may be one that does not know `supportsAutofix`, and it reads that only after this call, so
			 *   one that does is refused as well
			 * @throws An error when the instance has read a text
			 */
			preProcess: async (text: string, filePath?: string): Promise<Pick<Projection, 'text' | 'ast'>> => {
				const version = getCallingKernelVersion();
				if (version !== null && version.localeCompare(FIRST_SAFE_VERSION, 'en', { numeric: true }) < 0) {
					throw new Error(
						`textlint ${version} is too old for @markuplint/textlint-plugin-markup: ` +
							'its --fix would replace a file with the text in it, without the markup. ' +
							`Update textlint to ${FIRST_SAFE_VERSION} or later.`,
					);
				}
				if (version === null && isCalledToFix()) {
					throw new Error(
						'The version of textlint cannot be told, and @markuplint/textlint-plugin-markup only lints: ' +
							`the --fix of a textlint before ${FIRST_SAFE_VERSION} would replace a file with the text in it, ` +
							`without the markup. No file has been changed. Run --fix without the ${extension} files.`,
					);
				}
				if (this.#run) {
					throw new Error(
						'@markuplint/textlint-plugin-markup only lints, and textlint reads the text again to fix it. ' +
							'No file has been changed. ' +
							`Update textlint to ${FIRST_SAFE_VERSION} or later, which leaves the files that this plugin reads as they are.`,
					);
				}
				this.#run = 'reading';
				let run: Run | null = null;
				try {
					// textlint counts the positions of a file without its byte order mark
					const source = text.replace(/^\uFEFF/, '');
					const settings = await resolveSettings(source, filePath ?? `anonymous${extension}`);
					const document = parseMarkup(source, settings);
					const projection = project(readProse(document), readComments(document));
					run = { map: projection.map, sourceLines: new LineIndex(source) };
					return { text: projection.text, ast: projection.ast };
				} finally {
					this.#run = run;
				}
			},

			/**
			 * @param messages - Diagnostics of the text that `preProcess` gave
			 * @param filePath - The path of the file
			 * @returns Those of the file
			 */
			postProcess: (messages: TextlintMessage[], filePath?: string): TextlintPluginPostProcessResult => {
				const run = this.#run;
				if (run === null || run === 'reading') {
					throw new Error('postProcess has to be called when preProcess is done');
				}
				return {
					messages: restoreMessages(messages, run.map, run.sourceLines, this.#partialTextRules),
					filePath: filePath ?? '<markup>',
				};
			},
		};
	}
}
