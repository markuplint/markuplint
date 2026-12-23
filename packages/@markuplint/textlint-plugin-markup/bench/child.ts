/**
 * One process of the benchmark. The last line of its output is the measurements as JSON:
 *
 * ```sh
 * node --expose-gc --experimental-strip-types child.ts <scenario> <options as JSON>
 * ```
 *
 * @module
 */
import type { Scenario } from './scenarios.ts';

import { scenarios } from './scenarios.ts';

const [scenario, options = '{}'] = process.argv.slice(2);
const run = scenarios[scenario as Scenario] as (options: unknown) => Promise<unknown>;
process.stdout.write(`${JSON.stringify(await run(JSON.parse(options)))}\n`);
