import { test, expect } from 'vitest';

import { resolveSpecs } from './resolve-specs.js';

test('resolveSpecs reads every flag of a key in the form of a regular expression literal', async () => {
	const { schemas } = await resolveSpecs('/path/to/ANGULAR.HTML', {
		'/^angular\\p{Po}html$/iu': '@markuplint/vue-spec',
	});
	expect(schemas).toHaveLength(2);
});

test('resolveSpecs does not use a spec for a key that does not match', async () => {
	const { schemas } = await resolveSpecs('/path/to/ANGULAR.HTML', {
		'/^angular\\p{Po}html$/u': '@markuplint/vue-spec',
	});
	expect(schemas).toHaveLength(1);
});
