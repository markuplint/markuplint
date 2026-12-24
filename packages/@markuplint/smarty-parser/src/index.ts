/**
 * @module @markuplint/smarty-parser
 * Markuplint parser plugin for Smarty templates. Extends the standard HTML parser to treat Smarty literal blocks,
 * comments, and scriptlet tags as blocks: markuplint checks the HTML around them, and reads of their code only
 * which branch of a condition or a loop each part of the source is in.
 */

export { parser } from './parser.js';
