/**
 * Fails when a published package has a peer of this repository that is out of the range it names:
 * `yarn release:check-peers`. The `release` skill runs it between the version commit and the push, and says what to do
 * then. Between two releases it may fail, as a peer may name the next minor.
 */
import { readWorkspaceManifests } from '../../packages/@markuplint/test-tools/src/workspace-manifests.ts';
import { unmetPeers } from './peers.ts';

const unmet = unmetPeers(readWorkspaceManifests());
if (unmet.length > 0) {
	process.stderr.write(`Do not push this release:\n${unmet.map(line => `  ${line}\n`).join('')}`);
	process.exitCode = 1;
}
