import type { Config } from '@markuplint/ml-config';

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

describe('the ESM of an MDX file', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-mdx-imports-'));
		await writeFile(path.join(tmpDir, 'Item.jsx'), 'export const Item = () => <p>text</p>;');
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	async function lint(source: string, pretenders: Config['pretenders']) {
		const file = path.join(tmpDir, 'page.mdx');
		await writeFile(file, source);
		const { violations } = await mlTestFile(file, {
			parser: { '\\.mdx$': '@markuplint/mdx-parser' },
			specs: { '\\.mdx$': '@markuplint/react-spec' },
			pretenders,
			rules: { 'permitted-contents': true },
		});
		return violations.map(it => it.message);
	}

	test.each([
		['on one line', "import { Item } from './Item.jsx';"],
		['on several lines', "import {\n  Item,\n} from './Item.jsx';"],
		['after the frontmatter', "---\ntitle: x\n---\n\nimport { Item } from './Item.jsx';"],
	])('a component of an import %s is the element that it renders', async (_, esm) => {
		expect(await lint(`${esm}\n\n<ul><Item /></ul>\n`, { auto: true })).toStrictEqual([
			'The "p" element is not allowed in the "ul" element in this context',
		]);
	});

	test('a component that the file declares after the frontmatter is not one of another file', async () => {
		const esm = "import * as icons from 'some-icons';\nexport const Item = icons.star;";
		const scan = [{ files: path.join(tmpDir, 'Item.jsx') }];
		expect(await lint('---\ntitle: x\n---\n\n<ul><Item /></ul>\n', { scan })).toHaveLength(1);
		expect(await lint(`---\ntitle: x\n---\n\n${esm}\n\n<ul><Item /></ul>\n`, { scan })).toStrictEqual([]);
	});
});
