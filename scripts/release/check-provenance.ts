/**
 * Fails when a published package is not on the registry at the version of its `package.json`, is there without a
 * provenance attestation, or could not be checked: `yarn release:check-provenance`. The `release` skill runs it after
 * the publication.
 *
 * Every published package is asked for, not only the ones with the version of the release: `lerna publish from-package`
 * publishes whatever version the registry lacks, an older one too.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { readPublishedManifests } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';
import { checkProvenance, run } from './provenance.ts';

const { version } = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../lerna.json'), 'utf8')) as {
	readonly version: string;
};
const specs = readPublishedManifests().map(manifest => `${manifest.name}@${manifest.version}`);

// npm gives up on its own before the timeout of `run()`: that one kills the shell, which need not stop npm, as on Windows
const LIMITS = '--fetch-timeout=20000 --fetch-retries=1';

const { passed, report } = await checkProvenance(version, specs, spec =>
	run(`npm view ${spec} version dist --json ${LIMITS}`),
);

if (passed) {
	process.stdout.write(`${report}\n`);
} else {
	process.stderr.write(`${report}\n`);
	process.exitCode = 1;
}
