import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['./packages/**/*.spec.{js,mjs,ts}', './vscode/src/**/*.spec.{js,mjs,ts}'],
		// The tests of the CLI start processes: one took 8 seconds on a busy Mac (arm64), and the macOS runner of CI (Intel) is slower
		testTimeout: 30_000,
	},
});
