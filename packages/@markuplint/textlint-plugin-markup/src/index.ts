/**
 * textlint plugin that checks the text of HTML and JSX as markuplint reads it.
 *
 * A source becomes a document of markuplint, the document becomes blocks of text, and the blocks become the text and
 * the AST that textlint checks. The diagnostics go the same way back.
 *
 * - **textlint gets another text than the source.** A word that a tag stands in the middle of (`ウ<span>エブ</span>`)
 *   is a word for a reader, and a rule finds it only in a text that has it in one piece. The markup is therefore left
 *   out of the text, and every diagnostic is given back the place it has in the source.
 * - **The text also has what the source does not.** The marks around a `q` and the texts of a component are there for the
 *   sentence that they stand in. A diagnostic about one of them has no place in the source, and is dropped
 *   (`restore.ts`).
 * - **The package is `private` until textlint can be trusted with it.** textlint gives the text of a plugin as the
 *   output of a fix, and writes it to the file, even when it has fixed nothing. The plugin refuses where it is asked
 *   again ({@link MarkupProcessor}), but with rules none of which can fix, it is not asked, and the file loses its
 *   markup. A plugin cannot tell a fix from a lint, and guessing it (from the arguments of the process, from a stack
 *   trace) would destroy a file when the guess is wrong.
 * - **`package.json` has a `main` beside its `exports`.** textlint finds a plugin with `path.join(<the directory of the
 *   packages>, <the name>)`. Node.js reads no `exports` for a directory, and on Windows not for the name alone either,
 *   as it has a `\` in it then. Without the `main`, textlint finds no plugin there and checks nothing.
 * - **markuplint does not depend on textlint.** The dependency goes from this package to those of markuplint, so that
 *   installing markuplint does not install textlint.
 * - **`markup.ts` is the only place that asks markuplint for a document**, and `content-categories.ts` the only one
 *   that asks for the data of the specification, so that a change to the API of markuplint is a change to one file.
 *   `prose.ts` knows nothing of textlint.
 *
 * @see https://textlint.org/docs/plugin
 * @module @markuplint/textlint-plugin-markup
 */

import type { TextlintPluginCreator } from '@textlint/types';

import { MarkupProcessor } from './processor.js';

/** What textlint loads by the name of the package, which `@markuplint/markup` is short for in its configuration. */
const plugin = { Processor: MarkupProcessor } satisfies TextlintPluginCreator;

export default plugin;
