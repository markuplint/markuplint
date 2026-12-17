import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

/**
 * Issue #5238: the props of a component that its `as` attribute makes stand for an element were judged
 * as attributes of the element. What the scanner writes for a component (`omitInheritedAttrs`,
 * `elementFromAttr`) has to be what `@markuplint/ml-core` reads, so this goes from the source of the
 * components to the report of a rule.
 */

const config = {
	parser: { '\\.tsx$': '@markuplint/jsx-parser' },
	specs: { '\\.tsx$': '@markuplint/react-spec' },
	pretenders: { auto: true },
	rules: { 'no-obsolete-attr': true, 'permitted-contents': true },
};

const components = {
	'Text.tsx': `export const Text = ({ align, ...rest }) => <p {...rest} />;`,
	'Poly.tsx': `export const Poly = ({ as: Tag = 'p', ...rest }) => <Tag {...rest} />;`,
};

describe('pretenders.auto: issue #5238', () => {
	let tmpDir: string;

	beforeEach(async () => {
		tmpDir = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-5238-'));
		for (const [name, code] of Object.entries(components)) {
			await writeFile(path.join(tmpDir, name), code);
		}
	});

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true });
	});

	async function lint(body: string) {
		const file = path.join(tmpDir, 'usage.tsx');
		await writeFile(
			file,
			`import { Text } from './Text';\nimport { Poly } from './Poly';\nexport function Example() {\n\treturn (\n${body}\n\t);\n}\n`,
		);
		const { violations } = await mlTestFile(file, config);
		return violations.map(v => `${v.ruleId}: ${v.raw}`);
	}

	test('a prop that the component takes for itself is not an attribute of its element', async () => {
		expect(await lint('<Text align="center" />')).toStrictEqual([]);
	});

	test('the element that the usage site writes is the element', async () => {
		expect(await lint('<Poly as="table" border="1" />')).toStrictEqual(['no-obsolete-attr: border']);
		expect(await lint('<ul><Poly as="li" /></ul>')).toStrictEqual([]);
		expect(await lint('<ul><Poly as="p" /></ul>')).toStrictEqual(['permitted-contents: <Poly as="p" />']);
	});

	test('the default of the prop is the element when the usage site writes none, and the props are passed on', async () => {
		expect(await lint('<Poly align="center" />')).toStrictEqual(['no-obsolete-attr: align']);
		expect(await lint('<ul><Poly /></ul>')).toStrictEqual(['permitted-contents: <Poly />']);
	});

	test('a value that is known only when it is rendered names no element', async () => {
		expect(await lint('<ul><Poly as={tag} border="1" /></ul>')).toStrictEqual([]);
	});
});
