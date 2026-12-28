/**
 * In a file of its own, for the reason that `deep-nesting.first-document.spec.ts` gives.
 */
import { expect, test } from 'vitest';

import { lint } from './api/lint.js';

/** How many `<ins>` there are. The `<p>`, the `<div>` and its text are levels too, of the 700 that `@markuplint/jsx-parser` reads. */
const LEVELS = 697;

test(
	'JSX in which transparent elements are nested deeply can be the first document of a run',
	{ timeout: 60_000 },
	async () => {
		// `permitted-contents` calls itself for each `<ins>` to find what the `<p>` contains
		const sourceCode = `<p>${'<ins>'.repeat(LEVELS)}<div>a</div>${'</ins>'.repeat(LEVELS)}</p>`;
		const [result] = await lint([{ sourceCode, name: '0.jsx' }], {
			noSearchConfig: true,
			config: {
				parser: { '\\.jsx$': '@markuplint/jsx-parser' },
				specs: { '\\.jsx$': '@markuplint/react-spec' },
				rules: { 'permitted-contents': true },
			},
		});
		expect(result?.violations.map(({ raw }) => raw)).toStrictEqual(['<div>']);
	},
);
