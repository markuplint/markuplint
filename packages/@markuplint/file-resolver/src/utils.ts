import fs from 'node:fs';

import { regexParser } from '@markuplint/shared';

let uuidNum = 0;

export function uuid() {
	const out = `${uuidNum}`;
	uuidNum++;
	return out;
}

export function fileExists(filePath: string) {
	return fs.existsSync(filePath);
}

/**
 * A key of `parser` / `specs` that is in the form of a regular expression literal is that regular
 * expression (`regexParser` of `@markuplint/shared`); any other key is a string, which
 * `String#match` reads as a pattern of the whole file name.
 */
export function toRegexp(pattern: string) {
	return regexParser(pattern) ?? pattern;
}
