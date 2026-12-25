/**
 * Appends the pnpm `overrides` of a sandbox (`overrides.ts`) to its `pnpm-workspace.yaml`, which keeps
 * what is committed there (`allowBuilds`) and is created when the sandbox has none.
 *
 * Usage, from the sandbox directory: `node --experimental-strip-types <repository>/scripts/isolated-env/index.ts`
 *
 * The `isolated-env` job of `.github/workflows/nightly.yml` runs it for the pnpm leg, before the install.
 */
import { appendFileSync, readFileSync } from 'node:fs';

import { pnpmOverrides } from './overrides.ts';

const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as {
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
};

appendFileSync('pnpm-workspace.yaml', pnpmOverrides({ ...manifest.dependencies, ...manifest.optionalDependencies }));
