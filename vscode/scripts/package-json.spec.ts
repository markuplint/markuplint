import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

type SettingSchema = {
	readonly type?: string;
	readonly deprecationMessage?: string;
};

type Manifest = {
	readonly contributes: {
		readonly configuration: {
			readonly properties: {
				readonly 'markuplint.workingDirectories': {
					readonly items: {
						readonly anyOf: readonly {
							readonly required?: readonly string[];
							readonly properties?: Readonly<Record<string, SettingSchema>>;
						}[];
					};
				};
			};
		};
	};
};

const manifest = JSON.parse(
	readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
) as Manifest;

describe('markuplint.workingDirectories', () => {
	const { anyOf } = manifest.contributes.configuration.properties['markuplint.workingDirectories'].items;

	// The language server never reads `"!cwd"`. The schema keeps it only to show this message: the entries have
	// `additionalProperties: false`, so without it an editor would report a property that the extension used to offer
	// as "not allowed", and not say why.
	test.each(['directory', 'pattern'])('"!cwd" beside "%s" is deprecated, and says that it has no effect', key => {
		const entry = anyOf.find(({ required }) => required?.includes(key));

		expect(entry?.properties?.['!cwd']).toStrictEqual({
			type: 'boolean',
			deprecationMessage:
				'This property has no effect and will be removed in v6. Delete it: Markuplint does not change the working directory of its process.',
		});
	});
});
