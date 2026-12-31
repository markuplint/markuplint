import { expect, test, vi } from 'vitest';

import { analyzeImports } from './index.js';

// The export throws, as Vitest wraps an error of the factory in its own, which has no `code`
vi.mock('@markuplint/mdx-parser', () => ({
	get parser() {
		throw Object.assign(new Error("Cannot find package '@markuplint/mdx-parser' imported from /project/index.js"), {
			code: 'ERR_MODULE_NOT_FOUND',
		});
	},
}));

test('without the parser of MDX, the imports at the start of a file are read', async () => {
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	const source = "import B from './b';\nimport {\n  A,\n} from './a';\n\n<A />\n\nimport C from './c';\n";
	const result = await analyzeImports('page.mdx', source);
	expect(result!.bindings.map(it => it.localName)).toStrictEqual(['B', 'A']);
	expect(warn).not.toHaveBeenCalled();
});
