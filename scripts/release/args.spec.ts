import { expect, test } from 'vitest';

import { releaseArgs } from './args.ts';

test('a release takes the packages of the native code along, which have no change of their own', () => {
	const args = releaseArgs('5.11.0', []);
	const [option = '', names = ''] = (args.find(arg => arg.startsWith('--force-publish')) ?? '').split('=');
	expect(option).toBe('--force-publish');
	expect(names.split(',')).toStrictEqual([
		'@markuplint/js-native-darwin-arm64',
		'@markuplint/js-native-darwin-x64',
		'@markuplint/js-native-linux-arm64-gnu',
		'@markuplint/js-native-linux-arm64-musl',
		'@markuplint/js-native-linux-x64-gnu',
		'@markuplint/js-native-linux-x64-musl',
		'@markuplint/js-native-win32-arm64-msvc',
		'@markuplint/js-native-win32-x64-msvc',
		'@markuplint/js-native-wasm32',
	]);
	expect(args).not.toContain('--conventional-graduate');
});

test('a release that ends a series of prereleases is for every package that is in it', () => {
	expect(releaseArgs('6.0.0-rc.4', [])).toStrictEqual([
		'version',
		'--exact',
		'--conventional-commits',
		'--conventional-graduate',
		'--no-push',
	]);
});

test('the kind of the version is passed on', () => {
	expect(releaseArgs('5.11.0', ['minor']).at(-1)).toBe('minor');
	expect(releaseArgs('6.0.0-rc.4', ['minor']).at(-1)).toBe('minor');
});
