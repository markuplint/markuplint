import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import { collectAll, collectFiles, listCitingFiles } from './discover.ts';
import { classify } from './file-kind.ts';
import { INDEX_SECTIONS, INDEX_SOURCE } from './indices.ts';

describe('classify', () => {
	test('[discover-001] reads rule READMEs of both languages as READMEs', () => {
		expect(classify('packages/@markuplint/rules/src/no-duplicate-id/README.md')).toBe('readme');
		expect(classify('packages/@markuplint/rules/src/no-duplicate-id/README.ja.md')).toBe('readme');
		expect(classify('packages/@markuplint/rules/README.md')).toBeNull();
	});

	test('[discover-002] reads rule sources but not their specs or declarations', () => {
		expect(classify('packages/@markuplint/rules/src/wai-aria/checkings/tab-requires-tabpanel.ts')).toBe('source');
		expect(classify('packages/@markuplint/rules/src/no-duplicate-id/index.spec.ts')).toBeNull();
		expect(classify('packages/@markuplint/rules/src/types.d.ts')).toBeNull();
	});

	test('[discover-003] reads a rule schema as data and website prose as documentation', () => {
		expect(classify('packages/@markuplint/rules/src/no-input-file-value/schema.json')).toBe('data');
		expect(classify('website/docs/migration/v4-to-v5/rules/invalid-attr.md')).toBe('doc');
		expect(classify('website/i18n/ja/docusaurus-plugin-content-docs/current/guides/ai.mdx')).toBe('doc');
		expect(classify('website/src/pages/index.tsx')).toBeNull();
	});
});

describe('classify: the declarations of how a framework renders', () => {
	test('[discover-006] reads the declaration of a spec package and the table of a parser as sources', () => {
		expect(classify('packages/@markuplint/react-spec/src/index.ts')).toBe('source');
		expect(classify('packages/@markuplint/alpine-spec/src/index.ts')).toBe('source');
		expect(classify('packages/@markuplint/astro-parser/src/literal-values.ts')).toBe('source');
		expect(classify('packages/@markuplint/pug-parser/src/literal-values.ts')).toBe('source');
	});

	test('[discover-007] reads the other sources of those packages, but not their specs or READMEs', () => {
		expect(classify('packages/@markuplint/react-spec/src/index.spec.ts')).toBeNull();
		expect(classify('packages/@markuplint/react-spec/README.md')).toBeNull();
		expect(classify('packages/@markuplint/astro-parser/src/parser.ts')).toBe('source');
	});
});

describe('classify: the spec data and the selector engine', () => {
	test('[discover-009] reads the spec data of html-spec and the sources of the selector engine as sources', () => {
		expect(classify('packages/@markuplint/html-spec/src/spec-common.contents.jsonc')).toBe('source');
		expect(classify('packages/@markuplint/html-spec/src/spec.style.jsonc')).toBe('source');
		expect(classify('packages/@markuplint/selector/src/content-model-first-child.ts')).toBe('source');
		expect(classify('packages/@markuplint/selector/src/extended-selector/content-model-pseudo-class.ts')).toBe(
			'source',
		);
	});

	test('[discover-010] does not read the other files of those packages', () => {
		expect(classify('packages/@markuplint/html-spec/index.json')).toBeNull();
		expect(classify('packages/@markuplint/html-spec/generator/fetch.ts')).toBeNull();
		expect(classify('packages/@markuplint/selector/src/selector.spec.ts')).toBeNull();
		expect(classify('packages/@markuplint/selector/src/types.d.ts')).toBeNull();
		expect(classify('packages/@markuplint/html-spec/src/nested/spec.a.jsonc')).toBeNull();
		expect(classify('packages/@markuplint/selector/README.md')).toBeNull();
	});
});

describe('listCitingFiles', () => {
	test('[discover-004] lists tracked files only, relative to the root with forward slashes', () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const paths = listCitingFiles(root).map(f => f.path);
		expect(paths).toContain('packages/@markuplint/rules/src/no-input-file-value/README.md');
		expect(paths.every(p => !p.includes('\\') && !p.startsWith('/'))).toBe(true);
	});
});

describe('listCitingFiles: the declarations of how a framework renders', () => {
	test('[discover-008] lists the declaration of a spec package', () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const found = listCitingFiles(root).find(f => f.path === 'packages/@markuplint/react-spec/src/index.ts');
		expect(found?.kind).toBe('source');
	});
});

describe('listCitingFiles: the spec data and the selector engine', () => {
	test('[discover-011] lists the spec data of html-spec and the sources of the selector engine', () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const files = listCitingFiles(root);
		expect(files.find(f => f.path === 'packages/@markuplint/html-spec/src/spec-common.contents.jsonc')?.kind).toBe(
			'source',
		);
		expect(files.find(f => f.path === 'packages/@markuplint/selector/src/selector.ts')?.kind).toBe('source');
	});
});

describe('the declarations that a spec package keeps beside its index', () => {
	test('[discover-012] reads a source file of a spec package at any depth, but not its specs', () => {
		expect(classify('packages/@markuplint/react-spec/src/react-18.ts')).toBe('source');
		expect(classify('packages/@markuplint/react-spec/src/nested/other.ts')).toBe('source');
		expect(classify('packages/@markuplint/react-spec/src/react-18.spec.ts')).toBeNull();
		expect(classify('packages/@markuplint/react-spec/src/types.d.ts')).toBeNull();
	});

	test('[discover-013] lists the declaration of React that holds its table', () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const found = listCitingFiles(root).find(f => f.path === 'packages/@markuplint/react-spec/src/react-18.ts');
		expect(found?.kind).toBe('source');
	});
});

describe('a citation that moves between packages stays watched', () => {
	test('[discover-014] reads the sources of every package, under any depth of src', () => {
		expect(classify('packages/@markuplint/ml-spec/src/algorithm/html/select-display-size.ts')).toBe('source');
		expect(classify('packages/@markuplint/ml-spec/src/algorithm/aria/accname/compute.ts')).toBe('source');
		expect(classify('packages/@markuplint/ml-spec/src/const/accname.ts')).toBe('source');
		expect(classify('packages/@markuplint/types/src/defs.ts')).toBe('source');
		expect(classify('packages/@markuplint/ml-core/src/ml-dom/node/element.ts')).toBe('source');
		expect(classify('packages/@markuplint/parser-utils/src/get-location.ts')).toBe('source');
	});

	test('[discover-015] does not read specs, declaration files, generated output or what is outside src', () => {
		expect(classify('packages/@markuplint/ml-spec/src/algorithm/html/select-display-size.spec.ts')).toBeNull();
		expect(classify('packages/@markuplint/types/src/types.d.ts')).toBeNull();
		expect(classify('packages/@markuplint/ml-spec/lib/index.js')).toBeNull();
		expect(classify('packages/@markuplint/ml-spec/README.md')).toBeNull();
		expect(classify('packages/@markuplint/types/package.json')).toBeNull();
	});

	test('[discover-016] lists a source of ml-spec and collects the citation that #4558 lost', async () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const path = 'packages/@markuplint/ml-spec/src/algorithm/html/select-display-size.ts';
		const found = listCitingFiles(root).find(f => f.path === path);
		expect(found?.kind).toBe('source');
		const { citations } = await collectFiles(root, [{ path, kind: 'source' }]);
		expect(citations.map(c => `${c.page}#${c.fragment}`)).toContain(
			'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers',
		);
	});
});

describe('collectFiles', () => {
	test('[discover-005] skips a tracked file that has been deleted from the working tree', async () => {
		const root = fileURLToPath(new URL('../../', import.meta.url));
		const result = await collectFiles(root, [
			{ path: 'packages/@markuplint/rules/src/deleted-rule/README.md', kind: 'readme' },
		]);
		expect(result).toStrictEqual({ citations: [], orphanQuotes: [], inlineQuotes: [] });
	});
});

describe('collectAll', () => {
	const root = fileURLToPath(new URL('../../', import.meta.url));

	test('[discover-017] adds the sections of ARIA that the generated data defines to the citations of the files', async () => {
		const all = await collectAll(root);
		const files = await collectFiles(root, listCitingFiles(root));
		const derived = all.citations.filter(c => c.file === 'packages/@markuplint/html-spec/index.json');
		expect(derived.length).toBeGreaterThan(0);
		expect(derived.map(c => c.url)).toContain('https://w3c.github.io/aria/#button');
		expect(all.citations).toHaveLength(files.citations.length + derived.length + INDEX_SECTIONS.length);
	});

	test('[discover-018] leaves the quotes of the files as they are', async () => {
		const all = await collectAll(root);
		const files = await collectFiles(root, listCitingFiles(root));
		expect(all.orphanQuotes).toStrictEqual(files.orphanQuotes);
		expect(all.inlineQuotes).toStrictEqual(files.inlineQuotes);
	});

	test('[discover-019] fails for a tree without the generated data, rather than watching less without saying so', async () => {
		await expect(collectAll(join(root, 'scripts'))).rejects.toThrow(/index\.json/);
	});

	test('[discover-020] reads the cite of the source file of each element, obsolete ones included', async () => {
		const urls = (await collectAll(root)).citations.map(c => c.url);
		expect(urls).toContain('https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features');
	});

	test('[discover-021] cites every section of the index of the HTML Standard from the module that lists them', async () => {
		const index = (await collectAll(root)).citations.filter(c => c.file === INDEX_SOURCE);
		expect(index.map(c => c.fragment)).toStrictEqual([...INDEX_SECTIONS]);
		expect(new Set(index.map(c => c.page))).toStrictEqual(
			new Set(['https://html.spec.whatwg.org/multipage/indices.html']),
		);
	});
});
