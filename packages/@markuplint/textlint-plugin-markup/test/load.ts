import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * Loads a published rule or plugin of textlint. It is a CommonJS module compiled from an ES module, without types.
 *
 * @param name - The name of the package
 * @returns The default export of the package
 */
export function load(name: string) {
	const mod = require(name);
	return mod.default ?? mod;
}
