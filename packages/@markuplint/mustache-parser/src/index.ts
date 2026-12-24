/**
 * @module @markuplint/mustache-parser
 * Markuplint parser plugin for Mustache and Handlebars templates. Extends the standard HTML parser to treat
 * Mustache/Handlebars tags, unescaped expressions, and comments as blocks: markuplint checks the HTML around them,
 * and reads of their code only which branch of a condition or a loop each part of the source is in.
 */

export { parser } from './parser.js';
