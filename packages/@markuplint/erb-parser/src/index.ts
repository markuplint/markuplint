/**
 * @module @markuplint/erb-parser
 * Markuplint parser plugin for ERB (Embedded Ruby) templates. Extends the standard HTML parser to treat ERB tags
 * as blocks: markuplint checks the HTML around them, and reads of their code only which branch of a condition or a
 * loop each part of the source is in.
 */

export { parser } from './parser.js';
