import { parser } from '@markuplint/mdx-parser';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { analyzeImports, collectReferencedModules } from './index.js';

const parse = vi.spyOn(parser, 'parse');

afterEach(() => {
	parse.mockReset();
});

describe('the parser of MDX', () => {
	test('is asked once for a file', async () => {
		const source = "# Title\n\nimport { A } from './once';\n\n<A />\n";
		await analyzeImports('page.mdx', source);
		expect(await collectReferencedModules('page.mdx', source)).toStrictEqual(['./once']);
		expect(parse).toHaveBeenCalledTimes(1);
	});

	test('is not asked when all the ESM is at the start of the file', async () => {
		const source = "---\ntitle: x\n---\n\nimport { A } from './start';\n\n<A />\n";
		expect(await collectReferencedModules('page.mdx', source)).toStrictEqual(['./start']);
		expect(parse).not.toHaveBeenCalled();
	});

	test('is asked when the ESM at the start of the file is not complete', async () => {
		const source = "import {\n\n  A,\n} from './incomplete';\n\n<A />\n";
		expect(await collectReferencedModules('page.mdx', source)).toStrictEqual(['./incomplete']);
		expect(parse).toHaveBeenCalledTimes(1);
	});

	test('fails with an error that is not of the file', async () => {
		parse.mockImplementationOnce(() => {
			throw new TypeError('a bug');
		});
		await expect(analyzeImports('page.mdx', "# Title\n\nimport { A } from './bug';\n")).rejects.toThrow('a bug');
	});
});
