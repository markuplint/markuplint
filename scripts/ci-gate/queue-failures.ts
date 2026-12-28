/**
 * Whether Renovate has to stop putting a pull request into the merge queue: the decision of
 * `.github/workflows/renovate-dequeued.yml`, which runs it through `dequeued.ts`.
 *
 * Every run of Renovate queues each pull request that automerges, whose checks are all green and which
 * is not in the queue. A failure in the queue leaves no check on the pull request, so Renovate queues it
 * again at its next run, a few minutes later, and does so for as long as the failure lasts. It does not
 * get out of that by itself: on a branch with a merge queue, it rebases a pull request only on a
 * conflict. The job of that workflow is the missing check. A push gives the pull request a new head
 * without it, so an update of the branch by Renovate starts again from nothing.
 *
 * The first failure can be one of a runner or of a registry, which a later try passes, so it does not
 * stop Renovate. It holds it back for a while (the job waits, and a check that is not finished is not
 * green), as the next try would otherwise come within minutes and fail in the same outage. An outage
 * longer than the wait does stop it.
 */

/** What the job does: let Renovate queue the pull request, do so after a wait, or stop it. */
export type Verdict = 'pass' | 'wait' | 'stop';

/** An item of the timeline of a pull request, as the GraphQL API of GitHub gives it. */
export type TimelineItem =
	| { readonly __typename: 'HeadRefForcePushedEvent' | 'PullRequestCommit' }
	| { readonly __typename: 'RemovedFromMergeQueueEvent'; readonly reason: string };

/**
 * The reasons that say that the checks did not pass. The others say nothing of the change, and Renovate
 * rebases on a conflict by itself, so a head that leaves the queue for one of them is not stopped,
 * however often that is. GitHub does not document the values: these are the ones that its API returns.
 */
const FAILURES: ReadonlySet<string> = new Set(['failed_checks', 'checks_timed_out']);

/**
 * Counts how often the head of a pull request has failed its checks in the merge queue.
 *
 * @param items - The pushes and the removals from the queue, oldest first
 * @returns The removals for checks that did not pass since the last push
 */
export function failuresSinceLastPush(items: readonly TimelineItem[]): number {
	const lastPush = items.findLastIndex(item => item.__typename !== 'RemovedFromMergeQueueEvent');
	return items
		.slice(lastPush + 1)
		.filter(item => item.__typename === 'RemovedFromMergeQueueEvent' && FAILURES.has(item.reason)).length;
}

/**
 * Decides what the failures of a head mean for Renovate.
 *
 * @param failures - What {@link failuresSinceLastPush} counts
 * @returns The verdict
 */
export function verdictOn(failures: number): Verdict {
	if (failures === 0) {
		return 'pass';
	}
	return failures === 1 ? 'wait' : 'stop';
}
