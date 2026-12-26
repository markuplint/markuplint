/**
 * Says in how many shards the `test` job of `.github/workflows/test.yml` runs: three for the whole suite, which is bound
 * by the CPU time of its specs and not by one long spec, and one for a selection. It prints the line that the `changes`
 * job appends to `$GITHUB_OUTPUT`.
 *
 * ```sh
 * git diff -z --name-status --no-renames HEAD^1 HEAD | node --experimental-strip-types scripts/affected-tests/shards.ts
 * node --experimental-strip-types scripts/affected-tests/shards.ts --all    # for the whole suite, whatever has changed
 * ```
 *
 * The job has installed no dependency, so this must not import `probe.ts`, which reads the Vitest config. No spec is lost if the two ever disagree: a single
 * shard asks `index.ts`, which makes its own plan, and three of them run everything.
 *
 * The workflow relies on the form of the values, `i/n`: what is done once is done in the shard that starts with `1/`, and
 * `1/1` is a selection.
 *
 * @module
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { parseChanges, wholeSuiteReason } from './classify.ts';

const { values } = parseArgs({ options: { all: { type: 'boolean', default: false } } });

const reason = values.all ? null : wholeSuiteReason(parseChanges(readFileSync(0, 'utf8')));
if (reason !== null) {
	// Not on the standard output, which is the output of the job
	process.stderr.write(`Running every spec: ${reason}.\n`);
}

process.stdout.write(`shards=${JSON.stringify(values.all || reason !== null ? ['1/3', '2/3', '3/3'] : ['1/1'])}\n`);
