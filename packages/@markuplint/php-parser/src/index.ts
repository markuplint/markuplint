/**
 * @module @markuplint/php-parser
 * Markuplint parser plugin for PHP templates. Extends the standard HTML parser to treat PHP code blocks and short
 * echo tags as blocks: markuplint checks the HTML around them, and reads of their code only which branch of a
 * condition or a loop each part of the source is in.
 */

export { parser } from './parser.js';
