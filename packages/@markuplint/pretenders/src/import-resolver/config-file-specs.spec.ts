import { describe, expect, test } from 'vitest';

import { matchesConfigFileSpecs } from './config-file-specs.js';

const root = '/project';

const matches = (
	filePath: string,
	specs: { files?: readonly string[]; include?: readonly string[]; exclude?: readonly string[] },
	caseSensitive = true,
) =>
	matchesConfigFileSpecs(
		filePath,
		{
			files: specs.files?.map(spec => `${root}/${spec}`),
			include: (specs.include ?? []).map(spec => `${root}/${spec}`),
			exclude: (specs.exclude ?? []).map(spec => `${root}/${spec}`),
		},
		caseSensitive,
	);

describe('matchesConfigFileSpecs', () => {
	test.each([
		['src/**/*', '/project/src/App.vue', true],
		['src/**/*', '/project/src/pages/deep/index.astro', true],
		['src/**/*', '/project/other/App.vue', false],
		['src', '/project/src/pages/Page.svelte', true],
		['src/*', '/project/src/App.vue', true],
		['src/*', '/project/src/pages/App.vue', false],
		['src/**/*.vue', '/project/src/pages/App.vue', true],
		['src/**/*.vue', '/project/src/pages/App.svelte', false],
		['src/?pp.vue', '/project/src/App.vue', true],
		['src/?pp.vue', '/project/src/Appp.vue', false],
		['src/App.vue', '/project/src/App.vue', true],
	])('include %s matches %s: %s', (include, filePath, expected) => {
		expect(matches(filePath, { include: [include] })).toBe(expected);
	});

	test('a wildcard does not match a directory or a file whose name starts with a dot', () => {
		expect(matches('/project/src/.hidden/App.vue', { include: ['src/**/*'] })).toBe(false);
		expect(matches('/project/src/.App.vue', { include: ['src/**/*'] })).toBe(false);
		expect(matches('/project/.storybook/Preview.vue', { include: ['.storybook/*'] })).toBe(true);
	});

	test('a wildcard does not walk into node_modules, bower_components or jspm_packages', () => {
		expect(matches('/project/node_modules/ui/App.vue', { include: ['**/*'] })).toBe(false);
		expect(matches('/project/src/bower_components/App.vue', { include: ['src/**/*'] })).toBe(false);
		expect(matches('/project/node_modules/ui/App.vue', { include: ['node_modules/ui/*'] })).toBe(true);
	});

	test('an include pattern that ends in `**` matches nothing', () => {
		expect(matches('/project/src/App.vue', { include: ['src/**'] })).toBe(false);
	});

	test('exclude removes a file the include matched, by pattern or by directory', () => {
		expect(
			matches('/project/src/__tests__/App.vue', { include: ['src/**/*'], exclude: ['src/**/__tests__/*'] }),
		).toBe(false);
		expect(matches('/project/src/legacy/old/App.vue', { include: ['src/**/*'], exclude: ['src/legacy'] })).toBe(
			false,
		);
		expect(matches('/project/src/App.vue', { include: ['src/**/*'], exclude: ['src/legacy'] })).toBe(true);
		expect(matches('/project/src/.cache/App.vue', { include: ['src/*/App.vue'], exclude: ['src/**/.cache'] })).toBe(
			false,
		);
	});

	test('a file named in `files` is included even when an exclude pattern matches it', () => {
		expect(matches('/project/src/App.vue', { files: ['src/App.vue'], exclude: ['src'] })).toBe(true);
		expect(matches('/project/src/Other.vue', { files: ['src/App.vue'] })).toBe(false);
	});

	test('regular expression characters in a pattern are literal', () => {
		expect(matches('/project/src/(group)/App.vue', { include: ['src/(group)/*'] })).toBe(true);
		expect(matches('/project/src/xgroupx/App.vue', { include: ['src/(group)/*'] })).toBe(false);
		expect(matches('/project/src/a+b/App.vue', { include: ['src/a+b/*'] })).toBe(true);
	});

	test('compares case-insensitively on a case-insensitive file system', () => {
		expect(matches('/project/SRC/App.vue', { include: ['src/**/*'] }, false)).toBe(true);
		expect(matches('/project/SRC/App.vue', { include: ['src/**/*'] }, true)).toBe(false);
		expect(matches('/project/src/APP.vue', { files: ['src/App.vue'] }, false)).toBe(true);
	});
});

describe('matchesConfigFileSpecs on a path with a drive letter', () => {
	const specs = (include: string, exclude: string[] = []) => ({ files: undefined, include: [include], exclude });

	test('matches below the drive as below a POSIX root', () => {
		expect(matchesConfigFileSpecs('C:/project/src/App.vue', specs('C:/project/src/**/*'), false)).toBe(true);
		expect(matchesConfigFileSpecs('C:/project/other/App.vue', specs('C:/project/src/**/*'), false)).toBe(false);
		expect(
			matchesConfigFileSpecs(
				'C:/project/src/legacy/App.vue',
				specs('C:/project/src/**/*', ['C:/project/src/legacy']),
				false,
			),
		).toBe(false);
	});

	test('takes a drive letter of either case for the same drive on a case-insensitive file system', () => {
		expect(matchesConfigFileSpecs('c:/project/src/App.vue', specs('C:/project/src/**/*'), false)).toBe(true);
	});
});
