import { expect, test, vi } from 'vitest';

import { resolvePretenders } from './resolve-pretenders.js';

/** `@markuplint/pretenders` of a version from before `pretenders.globalComponents`, which the range of the peer allows. */
vi.mock('@markuplint/pretenders', () => ({ scan: () => [], readGlobalComponents: undefined }));

test('globalComponents fails with how to update @markuplint/pretenders, naming the option', async () => {
	const result = resolvePretenders({ globalComponents: './nothing/main.ts' });
	await expect(result).rejects.toThrow(
		'The "pretenders.globalComponents" option needs a newer version of @markuplint/pretenders',
	);
});

test('an option that the version has resolves with it', async () => {
	await expect(resolvePretenders({ scan: [{ files: import.meta.filename }] })).resolves.toStrictEqual([]);
});
