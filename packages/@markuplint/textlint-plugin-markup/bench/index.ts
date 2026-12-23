/**
 * Measures the speed and the memory of the plugin, and compares the figures with its budgets:
 *
 * ```sh
 * yarn build
 * yarn workspace @markuplint/textlint-plugin-markup bench [--out <an absolute path outside the repository>]
 * ```
 *
 * It exits with 1 when a budget is not met, and `--out` writes every value. Run it on a machine that does nothing else,
 * before a merge that changes how the plugin reads, projects or maps a text, and after a major update of textlint: no
 * workflow does, and no spec looks at a time.
 *
 * A budget is about two figures of one run, never about a time or a size alone, which would be about the machine. What
 * was measured is not written in the repository for the same reason. `scripts/spec-baseline/perf.ts` is another tool,
 * as it compares two runs, each with an interval, while this one judges a single run.
 *
 * @module
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { runBenchmark } from './benchmark.ts';
import { BUDGETS, JOBS } from './jobs.ts';

const { values } = parseArgs({ options: { out: { type: 'string' } } });
const { result, report, isMet } = runBenchmark(JOBS, BUDGETS);
if (values.out) {
	writeFileSync(values.out, `${JSON.stringify(result, null, '\t')}\n`);
}
process.stdout.write(report);
process.exitCode = isMet ? 0 : 1;
