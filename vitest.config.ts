import { defineConfig } from 'vitest/config';

import { nodeBareSpecifierResolution } from './scripts/vitest-node-resolution.ts';

export default defineConfig({
	plugins: [nodeBareSpecifierResolution()],
	test: {
		include: [
			'./packages/**/*.spec.{js,mjs,ts}',
			'./vscode/scripts/**/*.spec.{js,mjs,ts}',
			'./tests/external/bench/*.spec.{js,mjs,ts}',
			'./scripts/**/*.spec.{js,mjs,ts}',
		],
		testTimeout: 10000,
		// Under Bun, jsdom calls `undici.interceptors.decompress`, which Bun's built-in `undici` lacks;
		// the file swaps in the real one. A no-op on Node.js.
		setupFiles: ['./scripts/vitest-bun-undici.ts'],
		// `--expose-gc` lets a few GC-sensitive regression tests (e.g. the
		// per-document NodeStore scoping in `@markuplint/ml-core`) force a
		// synchronous collection and assert via `WeakRef` that nothing still
		// holds the old reference, instead of guessing at GC timing. This
		// presumes the default `forks` pool: Node rejects `--expose-gc` in a
		// worker thread's `execArgv` (`ERR_WORKER_INVALID_EXEC_ARGV`), so with
		// `--pool=threads` no test file would start.
		execArgv: ['--expose-gc'],
	},
});
