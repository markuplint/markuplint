import type { WorkspaceManifest } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';

import { expect, test } from 'vitest';

import { unmetPeers } from './peers.ts';

const plugin = (range: string, others: Partial<WorkspaceManifest> = {}): WorkspaceManifest => ({
	name: '@markuplint/plugin',
	version: '5.12.0',
	peerDependencies: { '@markuplint/parser': range, textlint: '^99.0.0' },
	...others,
});
const parser = (version: string): WorkspaceManifest => ({ name: '@markuplint/parser', version });

test.each([
	['^5.12.0', '5.12.0'],
	['^5.4.0', '5.12.0'],
	['^5.9.0', '5.10.0'],
	['^6.0.0-rc.0', '6.0.0-rc.1'],
])('%s is met by %s', (range, version) => {
	expect(unmetPeers([plugin(range), parser(version)])).toStrictEqual([]);
});

test.each([
	['a lower version, as of a release without a `feat`', '^5.12.0', '5.11.1'],
	['another major', '^5.12.0', '6.0.0'],
	['a prerelease that the range does not name', '^5.12.0', '5.12.0-rc.0'],
])('a peer is unmet: %s', (_, range, version) => {
	expect(unmetPeers([plugin(range), parser(version)])).toStrictEqual([
		`@markuplint/plugin needs @markuplint/parser@${range}, which is at ${version}`,
	]);
});

test('only the peer without a new version is named, as Lerna gives none to a package without a change', () => {
	const peerDependencies = { '@markuplint/parser': '^5.12.0', '@markuplint/scanner': '^5.12.0' };
	expect(
		unmetPeers([
			plugin('', { peerDependencies }),
			parser('5.12.0'),
			{ name: '@markuplint/scanner', version: '5.11.0' },
		]),
	).toStrictEqual(['@markuplint/plugin needs @markuplint/scanner@^5.12.0, which is at 5.11.0']);
});

test('a peer that the repository does not have is unmet', () => {
	expect(unmetPeers([plugin('^5.12.0')])).toStrictEqual([
		'@markuplint/plugin needs @markuplint/parser@^5.12.0, which is not in this repository',
	]);
});

test('a private package is not published, whatever it names', () => {
	expect(unmetPeers([plugin('^5.12.0', { private: true }), parser('5.11.1')])).toStrictEqual([]);
});
