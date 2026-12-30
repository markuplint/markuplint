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
 * | `extractMdxEsm`                  | MDX top-level ESM (no parser package for MDX)        |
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

/**
 * Known limitation: the closing line of a multi-line block (e.g., `} from '...'`)
 * is not recognized as ESM, so standalone multi-line imports are not captured.
 * Single-line imports preceding a multi-line block are still returned correctly.
 */
export function extractMdxEsm(source: string): ScriptSourceBlock | null {
	const lines = source.split('\n');
	let esmEnd = 0;
	let pos = 0;
	let braceDepth = 0;

	for (const line of lines) {
		const trimmed = line.trim();

		// Track brace depth for multi-line imports
		for (const ch of line) {
			if (ch === '{') {
				braceDepth++;
			}
			if (ch === '}') {
				braceDepth--;
			}
		}

		pos += line.length + 1; // +1 for '\n'

		// Inside a multi-line import/export block
		if (braceDepth > 0) {
			continue;
		}

		// ESM-like lines: import, export, empty, single-line comments
		if (trimmed === '' || /^import\s/.test(trimmed) || /^export\s/.test(trimmed) || trimmed.startsWith('//')) {
			esmEnd = pos;
			continue;
		}

		// Non-ESM content (markdown, JSX, etc.) — stop
		break;
	}

	if (esmEnd === 0) {
		return null;
	}

	const content = source.slice(0, esmEnd);

	// Verify the extracted block actually contains import/export statements
	if (!/\b(?:import|export)\s/.test(content)) {
		return null;
	}

	return {
		content,
		offset: 0,
	};
}
