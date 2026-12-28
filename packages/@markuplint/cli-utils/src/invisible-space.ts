import { getWidth } from './get-width.js';

/**
 * Converts all visible characters in a string to spaces, preserving
 * the visual width. Tabs are expanded to four spaces before conversion. Line breaks are kept.
 * Useful for generating indentation-preserving blank lines in CLI output.
 *
 * @param str - The input string whose characters will be replaced with spaces
 * @returns A string of the same visual width consisting only of space characters
 */
export function invisibleSpace(str: string) {
	return str.replaceAll('\t', ' '.repeat(4)).replaceAll(/.+/g, text => ' '.repeat(getWidth(text)));
}
