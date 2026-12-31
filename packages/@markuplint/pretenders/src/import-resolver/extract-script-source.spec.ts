import { describe, test, expect } from 'vitest';

import { extractVueScript, extractMdxEsm } from './extract-script-source.js';

describe('extractVueScript: the `lang` of the block', () => {
	test.each([
		['<script lang="tsx">', 'tsx'],
		["<script lang='jsx'>", 'jsx'],
		['<script lang=ts>', 'ts'],
		['<script data-x="a lang=\'tsx\'" lang="ts">', 'ts'],
	])('is read from %s', (startTag, lang) => {
		expect(extractVueScript(`${startTag}\nexport default {}\n</script>`)?.lang).toBe(lang);
	});

	test.each([['<script>'], ['<script data-lang="tsx">'], ['<script lang>'], ['<script data-x="a lang=\'tsx\'">']])(
		'is absent for %s',
		startTag => {
			expect(extractVueScript(`${startTag}\nexport default {}\n</script>`)).not.toHaveProperty('lang');
		},
	);
});

describe('extractVueScript', () => {
	test('extracts regular <script> content', () => {
		const source = `<template><div /></template>

<script>
import Button from './Button.vue'
export default {
  components: { Button }
}
</script>`;
		const result = extractVueScript(source);
		expect(result).not.toBeNull();
		expect(result!.content).toContain("import Button from './Button.vue'");
		expect(result!.content).toContain('components: { Button }');
	});

	test('extracts <script lang="ts"> content', () => {
		const source = `<script lang="ts">
import Button from './Button.vue'
export default { components: { Button } }
</script>

<template><Button /></template>`;
		const result = extractVueScript(source);
		expect(result).not.toBeNull();
		expect(result!.content).toContain("import Button from './Button.vue'");
	});

	test('ignores <script setup> blocks', () => {
		const source = `<script setup>
import { ref } from 'vue'
</script>

<template><div /></template>`;
		const result = extractVueScript(source);
		expect(result).toBeNull();
	});

	test('gives the file of a block that has no content of its own', () => {
		const setup = '<script setup>const a = 1</script>';
		expect(extractVueScript(`<script lang="ts" src="./setup.ts"></script>${setup}`)).toStrictEqual({
			content: '',
			offset: 35,
			src: './setup.ts',
		});
		expect(extractVueScript(`<script src='./page.js' />${setup}`)).toMatchObject({ content: '', src: './page.js' });
		expect(extractVueScript('<script data-src="./page.js">a</script>')).toMatchObject({ content: 'a' });
	});

	test('returns null when no script tag exists', () => {
		const source = '<template><div>hello</div></template>';
		const result = extractVueScript(source);
		expect(result).toBeNull();
	});

	test('offset points to content start (after opening tag)', () => {
		const source = "<script>\nimport X from './X'\n</script>";
		const result = extractVueScript(source);
		expect(result).not.toBeNull();
		// offset is right after '<script>' (8 chars)
		expect(result!.offset).toBe('<script>'.length);
	});

	test('picks regular <script> when both setup and regular exist', () => {
		const source = `<script setup>
import { ref } from 'vue'
</script>

<script>
import Button from './Button.vue'
export default { components: { Button } }
</script>

<template><Button /></template>`;
		const result = extractVueScript(source);
		expect(result).not.toBeNull();
		expect(result!.content).toContain("import Button from './Button.vue'");
		expect(result!.content).not.toContain('ref');
	});
});

describe('extractMdxEsm', () => {
	test('extracts source when import statements are present', () => {
		const source = `import Button from './Button'
import { Card } from './ui'

# Hello World

<Button>Click me</Button>`;
		const result = extractMdxEsm(source);
		expect(result).not.toBeNull();
		expect(result!.content).toContain("import Button from './Button'");
		expect(result!.content).toContain("import { Card } from './ui'");
		expect(result!.offset).toBe(0);
	});

	test('returns null when no import statements exist', () => {
		const source = '# Hello World\n\nSome markdown content';
		const result = extractMdxEsm(source);
		expect(result).toBeNull();
	});

	test('returns null for empty source', () => {
		const result = extractMdxEsm('');
		expect(result).toBeNull();
	});

	test('extracts an import on several lines', () => {
		const source = `import {
  Button,
  Card,
} from './ui'

# Hello`;
		const result = extractMdxEsm(source);
		expect(result?.content).toBe("import {\n  Button,\n  Card,\n} from './ui'\n");
	});

	test('extracts an import on one line and the one on several lines after it', () => {
		const source = `import Layout from './Layout'
import {
  Button,
} from './ui'

# Hello`;
		const result = extractMdxEsm(source);
		expect(result).toStrictEqual({
			content: "import Layout from './Layout'\nimport {\n  Button,\n} from './ui'\n",
			offset: 0,
		});
	});

	test('extracts what comes after the frontmatter', () => {
		expect(extractMdxEsm("---\ntitle: import x\n---\n\nimport A from './a'\n\n# Hello")).toStrictEqual({
			content: "\nimport A from './a'\n",
			offset: 24,
		});
	});

	test('does not extract an import in what no `import` or `export` starts', () => {
		expect(extractMdxEsm("<Card style={{\n  a: 1,\n}}>\n\nText {\nimport { X } from './x'\n}\n")).toBeNull();
	});

	test('handles single-line export with balanced braces', () => {
		// Braces that open and close on the same line keep braceDepth at 0,
		// so the line is evaluated normally as ESM.
		const source = `export { Button } from './ui'
import Card from './Card'

# Hello`;
		const result = extractMdxEsm(source);
		expect(result).not.toBeNull();
		expect(result!.content).toContain("export { Button } from './ui'");
		expect(result!.content).toContain("import Card from './Card'");
		expect(result!.content).not.toContain('# Hello');
	});
});
