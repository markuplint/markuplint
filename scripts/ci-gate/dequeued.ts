/**
 * Prints what the failures of a pull request in the merge queue mean for Renovate (`queue-failures.ts`
 * says why), as the `verdict=pass|wait|stop` line that `.github/workflows/renovate-dequeued.yml` appends
 * to `$GITHUB_OUTPUT`. It only reads, so it can be run by hand on any pull request:
 *
 * ```sh
 * node --experimental-strip-types scripts/ci-gate/dequeued.ts <number>
 * ```
 */
import type { TimelineItem } from './queue-failures.ts';

import { execFileSync } from 'node:child_process';

import { failuresSinceLastPush, verdictOn } from './queue-failures.ts';

const QUERY = `query($owner: String!, $repo: String!, $number: Int!) {
	repository(owner: $owner, name: $repo) {
		pullRequest(number: $number) {
			timelineItems(last: 100, itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT, PULL_REQUEST_COMMIT, REMOVED_FROM_MERGE_QUEUE_EVENT]) {
				nodes { __typename ... on RemovedFromMergeQueueEvent { reason } }
			}
		}
	}
}`;

const number = process.argv[2] ?? '';
if (!/^\d+$/.test(number)) {
	throw new Error('usage: dequeued.ts <number of the pull request>');
}

const items = JSON.parse(
	execFileSync(
		'gh',
		[
			'api',
			'graphql',
			// `gh` fills in the braces from the repository of the checkout
			'--field=owner={owner}',
			'--field=repo={repo}',
			`--field=number=${number}`,
			`--raw-field=query=${QUERY}`,
			'--jq=.data.repository.pullRequest.timelineItems.nodes',
		],
		{ encoding: 'utf8' },
	),
) as TimelineItem[];

const failures = failuresSinceLastPush(items);
// Not on the standard output, which is the output of the step
process.stderr.write(`#${number} has failed ${failures} time(s) in the merge queue since its last push.\n`);
process.stdout.write(`verdict=${verdictOn(failures)}\n`);
