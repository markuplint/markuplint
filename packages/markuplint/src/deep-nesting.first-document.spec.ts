/**
 * In a file of its own, as Vitest runs each in a new process: code that other documents have gone through is optimized and
 * takes less of the stack, so that a test after another one may pass where a run that starts with its document fails.
 */
import { expect, test } from 'vitest';

import { lint } from './api/lint.js';

/**
 * How many `<a>` are around the innermost one. That one and its text are levels too, and `@markuplint/jsx-parser` reads 700:
 * `MAX_LEVELS` of its `nodes.ts`.
 */
const OTHERS = 698;

test('JSX that is nested deeply can be the first document of a run', { timeout: 60_000 }, async () => {
	// For the innermost `<a>`, `permitted-contents` goes through all the ancestors, and through all that is in each (`:has()`)
	const sourceCode = `${'<a>'.repeat(OTHERS)}<a className="innermost">a</a>${'</a>'.repeat(OTHERS)}`;
	const [result] = await lint([{ sourceCode, name: '0.jsx' }], {
		noSearchConfig: true,
		config: {
			parser: { '\\.jsx$': '@markuplint/jsx-parser' },
			specs: { '\\.jsx$': '@markuplint/react-spec' },
			nodeRules: [{ selector: '.innermost', rules: { 'permitted-contents': true } }],
		},
	});
	// Each `<a>` in another one
	expect(result?.violations).toHaveLength(OTHERS);
});
