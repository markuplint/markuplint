import type { Target } from '../types.js';
import type { Stats } from 'node:fs';

import { promises as fs } from 'node:fs';
import path from 'node:path';

import ignore from 'ignore';
import { minimatch } from 'minimatch';

import { normalizeForIgnore, toMatchPattern } from '../path-utils.js';

export class MLFile {
	#basename: string;
	#code: string | null;
	#dirname: string;
	/**
	 * - `Stats`: Exists
	 * - `null`: Not exists
	 * - `undefined`: Doesn't read yet
	 */
	#stat: Stats | null | undefined = undefined;
	#type: 'file-base' | 'code-base';

	constructor(target: Target) {
		if (typeof target === 'string') {
			this.#basename = path.basename(target);
			this.#dirname = path.dirname(target);
			this.#code = null;
			this.#type = 'file-base';
			return;
		}
		if (!target.workspace && target.name && path.isAbsolute(target.name)) {
			this.#basename = path.basename(target.name);
			this.#dirname = path.dirname(target.name);
		} else {
			this.#basename = target.name ?? '<AnonymousFile>';
			this.#dirname = target.workspace ?? process.cwd();
		}
		this.#code = target.sourceCode;
		this.#type = 'code-base';
	}

	get dirname() {
		return this.#dirname;
	}

	/**
	 * Whether {@link setCode} throws: the code is that of the file on the disk.
	 */
	get isReadonly() {
		return this.#type === 'file-base';
	}

	/**
	 * Normalized `MLFile.dirname`
	 */
	get nDirname() {
		return normalizeForIgnore(this.dirname);
	}

	/**
	 * Normalized `MLFile.path`
	 */
	get nPath() {
		return normalizeForIgnore(this.path);
	}

	get path() {
		return path.resolve(this.#dirname, this.#basename);
	}

	/**
	 * The path that a pattern is matched with: without the drive letter, and with slashes as separators. A backslash is a
	 * separator on Windows alone. Elsewhere it is a character of a name, which the pattern has as an escaped one.
	 */
	get #matchPath() {
		return process.platform === 'win32' ? this.nPath : this.path;
	}

	/**
	 * Whether the file's directory exists. Only ENOENT counts as missing; any other `stat` failure
	 * throws. Kept as part of the public `MLFile` type, though nothing in this repository calls it.
	 */
	async dirExists() {
		return !!(await stat(this.#dirname));
	}

	async getCode() {
		if (this.#code != null) {
			return this.#code;
		}
		if (this.#type === 'file-base' && (await this.isExist())) {
			return await this.#fetch();
		}
		return '';
	}

	/**
	 * @param globPath - Patterns in the style of `.gitignore`, as `resolveConfigPattern` gives them
	 */
	ignored(globPath: string | readonly string[]) {
		globPath = typeof globPath === 'string' ? [globPath] : globPath;
		// @ts-ignore
		const ig = ignore().add(globPath.map(p => toMatchPattern(p, true)));
		const ignored = ig.ignores(this.#matchPath.replace(/^\/+/, ''));
		return ignored;
	}

	async isExist() {
		if (this.#type === 'code-base') {
			return true;
		}
		const stat = await this.#loadStat();
		return !!stat;
	}

	async isFile() {
		if (this.#type === 'code-base') {
			return true;
		}
		const stat = await this.#loadStat();
		return !!stat && stat.isFile();
	}

	/**
	 * @param globPath - A glob pattern, as `resolveConfigPattern` gives it
	 */
	matches(globPath: string) {
		return minimatch(this.#matchPath, toMatchPattern(globPath));
	}

	setCode(code: string) {
		if (this.isReadonly) {
			throw new Error(`This file object is readonly (File-base: ${this.path})`);
		}
		this.#code = code;
	}

	async #fetch() {
		const code = await fs.readFile(this.path, { encoding: 'utf8' });
		this.#code = code;
		return code;
	}

	async #loadStat() {
		if (this.#stat) {
			return this.#stat;
		}
		this.#stat = await stat(this.path);
		return this.#stat;
	}
}

async function stat(filePath: string) {
	try {
		return await fs.stat(filePath);
	} catch (error) {
		if (
			// @ts-ignore
			'code' in error &&
			// @ts-ignore
			error.code === 'ENOENT'
		) {
			return null;
		}
		throw error;
	}
}
