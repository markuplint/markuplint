import { fileURLToPath } from 'node:url';

/** The programs that are in the repository, for `cargo test` to read. */
export const COMMITTED = { seed: 1, count: 1000 } as const;

/** The file that they are in. `yarn js-analysis-programs` writes it. */
export const FILE = fileURLToPath(
	new URL('../../crates/markuplint-js-analysis/tests/returned/programs.txt', import.meta.url),
);
