import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

const config = {
	parser: { '\\.tsx$': '@markuplint/jsx-parser' },
	specs: { '\\.tsx$': '@markuplint/react-spec' },
	pretenders: { auto: true },
	rules: { 'permitted-contents': true },
};

const components = `
import React, { Component } from 'react';
export class Pic extends Component { render() { return <img src="x.png" />; } }
export class PurePic extends React.PureComponent { render() { return <img src="x.png" />; } }
export class Frame extends Component { render() { return <div>{this.props.children}</div>; } }
export class Own extends BaseWidget { render() { return <img src="x.png" />; } }
`;

/**
 * A React class component (`extends Component` / `PureComponent` with a `render`) pretends to be
 * the element its `render` returns, as a function component does. A class that extends anything
 * else is not read, so its tag stays unchecked.
 */
describe('pretenders.auto: a React class component', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-4290-'));
		await writeFile(path.join(tmpDir, 'Components.tsx'), components);
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	async function lint(body: string) {
		const file = path.join(tmpDir, 'App.tsx');
		await writeFile(
			file,
			`import { Pic, PurePic, Frame, Own } from './Components';\nexport const App = () => (${body});`,
		);
		const { violations } = await mlTestFile(file, config);
		return violations.map(v => `${v.ruleId}: ${v.raw}`);
	}

	test('a class component rendering a void element rejects a child', async () => {
		expect(await lint('<Pic><span>c</span></Pic>')).toStrictEqual(['permitted-contents: <Pic>']);
		expect(await lint('<PurePic><span>c</span></PurePic>')).toStrictEqual(['permitted-contents: <PurePic>']);
	});

	test('a class component rendering a void element accepts no child', async () => {
		expect(await lint('<Pic />')).toStrictEqual([]);
	});

	test('a class component rendering a div is rejected where a div is', async () => {
		expect(await lint('<p><Frame>c</Frame></p>')).toStrictEqual(['permitted-contents: <Frame>']);
	});

	test('a class component that renders its children as the content accepts a child', async () => {
		expect(await lint('<Frame><span>c</span></Frame>')).toStrictEqual([]);
	});

	test('a class that extends a class of the project is not read', async () => {
		expect(await lint('<Own><span>c</span></Own>')).toStrictEqual([]);
	});
});
