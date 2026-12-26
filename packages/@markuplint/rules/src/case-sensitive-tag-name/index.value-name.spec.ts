import { mlRuleTest } from 'markuplint';
import { expect, test } from 'vitest';

import rule from './index.js';

// The name is not in the tag, so lowercasing the tag (the fix of this rule) would not change it.
test.each([
	['vue', '<template><Component is="p">a</Component></template>'],
	['pug', '#{"P"} a'],
])('[case-sensitive-tag-name-022] %s: a name that a string gives is not reported: %s', async (language, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${language}-parser` } });
	expect(violations).toStrictEqual([]);
});
