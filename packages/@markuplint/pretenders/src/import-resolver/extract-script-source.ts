/**
 * @module extract-script-source
 *
 * Script source extractors for component files.
 *
 * Vue `<script setup>`, Svelte `<script>`, and Astro frontmatter extraction
 * has been moved to each parser's `component-scanner` subpath export.
 * This module retains only:
 *
 * | Function                         | Purpose                                              |
 * |----------------------------------|------------------------------------------------------|
 * | `extractVueScript`               | Vue Options API `<script>` block (non-setup)         |
 * | `extractMdxEsm`                  | ESM at the start of an MDX file, without a parser    |
 */

export interface ScriptSourceBlock {
	readonly content: string;
	/** The offset (in characters) of the content start within the original source */
	readonly offset: number;
	/** The `lang` attribute of the start tag as written, when it has one */
	readonly lang?: string;
	/** The `src` attribute of the start tag: the file that has the script, in place of the content, which is then empty */
	readonly src?: string;
}

/**
 * Matches only a regular `<script>` block, never `<script setup>`.
 */
export function extractVueScript(source: string): ScriptSourceBlock | null {
	// A start tag or a block without an end has no other after it, so none is looked for
	const re = /<script(?:\s[^>]*)?(?:>|$)/gi;
	let match: RegExpExecArray | null;

	while ((match = re.exec(source)) !== null) {
		const startTag = match[0];

		if (!startTag.endsWith('>')) {
			return null;
		}

		// Skip <script setup> blocks
		if (attributeOf(startTag, 'setup') !== undefined) {
			continue;
		}

		const contentStart = match.index + startTag.length;
		const src = attributeOf(startTag, 'src');
		if (src) {
			// It may have no end tag (`<script src="./item.js" />`)
			return { content: '', offset: contentStart, src };
		}
		const remaining = source.slice(contentStart);
		const endMatch = /<\/script\s*>/i.exec(remaining);
		if (!endMatch) {
			return null;
		}

		const lang = attributeOf(startTag, 'lang');

		return {
			content: remaining.slice(0, endMatch.index),
			offset: contentStart,
			...(lang ? { lang } : {}),
		};
	}

	return null;
}

/**
 * The value of an attribute of a start tag, empty when it has none. The attributes are read one by one, so that
 * ` lang='tsx'` inside the quoted value of another attribute is not one. (`@markuplint/vue-parser`
 * reads the `lang` of the `<script setup>` block the same way; this package reads the other one.)
 */
function attributeOf(startTag: string, attribute: string): string | undefined {
	for (const [, name, double, single, bare] of startTag.matchAll(
		/\s([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
	)) {
		if (name?.toLowerCase() === attribute) {
			return double ?? single ?? bare ?? '';
		}
	}
	return undefined;
}

/** The frontmatter, which is YAML between two lines of `---` at the start of a file. */
const RE_FRONTMATTER = /^\uFEFF?---[\t ]*\r?\n(?:[\s\S]*?\n)?---[\t ]*(?:\r?\n|$)/;

/**
 * Finds the ESM at the start of an MDX file, after the frontmatter: the parts, which an empty line ends, up to the first that
 * does not start with an `import` or an `export`. It knows no other Markdown and does not read the code, so a part with an
 * empty line in it is cut there (`readMdxEsm` asks the parser of MDX then).
 *
 * @param source - The text of the file
 * @returns The block, or `null` when there is none
 */
export function extractMdxEsm(source: string): ScriptSourceBlock | null {
	const offset = RE_FRONTMATTER.exec(source)?.[0].length ?? 0;
	let end = offset;
	let pos = offset;
	let isInEsm = false;

	for (const line of source.slice(offset).split('\n')) {
		pos += line.length + 1; // +1 for '\n'
		if (/^[\t\r ]*$/.test(line)) {
			isInEsm = false;
			continue;
		}
		isInEsm ||= /^\uFEFF?(?:import|export) /.test(line);
		if (!isInEsm) {
			break;
		}
		end = pos;
	}

	return end === offset ? null : { content: source.slice(offset, end), offset };
}
