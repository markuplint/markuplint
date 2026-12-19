import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Replaces the exports of Bun's built-in `undici` with those of the real package, when the specs
 * run under Bun.
 *
 * Bun answers `require('undici')` with a shim of its own that lacks parts of the API. jsdom calls
 * `interceptors.decompress()` in every `new JSDOM()` (Bun 1.4.5: each spec that built a document
 * failed with "undiciInterceptors.decompress is not a function"), and `JSDOM.fromURL()` and the
 * loading of subresources call `dispatcher.request()` on the global dispatcher, which the shim
 * lacks too (Bun 1.5.0 added `decompress` to the shim but not `request()`).
 * Lending one function is not enough: the global dispatcher has to be the real package's, so that
 * it and the interceptors belong together. A Vite plugin cannot reroute that `require`, since
 * vitest leaves a dependency of `node_modules` to the runtime, so this runs as a `setupFiles`
 * entry of `vitest.config.ts` and copies the exports of the real package, which Bun loads when
 * it is required by its file path, onto the object the shim answers with.
 *
 * Assumptions: `jsdom`, which `@markuplint/test-tools` declares, and the `undici` of jsdom are
 * found by hoisting (`nodeLinker: node-modules` in `.yarnrc.yml`), and the `main` of `undici` is
 * `index.js`. Without them every spec fails under Bun with an error that names this file. The
 * `catch` does not call `isFatalError()` as the packages do: a vitest config and its setup files
 * load before the packages are built, so they cannot import `@markuplint/shared`. Only
 * `vitest.config.ts` loads this file, as the other configs run on Node.js.
 *
 * Node.js is left alone, as it has the real package. The call can go once the shim of Bun is
 * complete enough for jsdom (the Bun job of `.github/workflows/nightly.yml` shows it).
 */
export function useRealUndiciUnderBun() {
	if (!('bun' in process.versions)) {
		return;
	}
	const root = path.resolve(import.meta.dirname, '..');
	type Undici = {
		interceptors?: { decompress?: unknown };
		getGlobalDispatcher: () => { request?: unknown };
	};
	let shim: Undici;
	let real: Undici;
	try {
		const fromTestTools = createRequire(path.join(root, 'packages/@markuplint/test-tools/package.json'));
		const fromJsdom = createRequire(fromTestTools.resolve('jsdom/package.json'));
		shim = fromJsdom('undici') as typeof shim;
		// The shim is complete when it has both of what jsdom calls (Bun 1.5.0 has `decompress`, and
		// still no `request()` on its global dispatcher).
		if (
			typeof shim.interceptors?.decompress === 'function' &&
			typeof shim.getGlobalDispatcher().request === 'function'
		) {
			return;
		}
		// By the file path, which bypasses the override of Bun that answers the name `undici`.
		real = fromJsdom(fromJsdom.resolve('undici/package.json').replace(/package\.json$/, 'index.js')) as Undici;
		Object.assign(shim, real);
	} catch (error) {
		throw new Error('scripts/vitest-bun-undici.ts cannot replace the undici of Bun with the real one', {
			cause: error,
		});
	}
	if (
		typeof shim.interceptors?.decompress !== 'function' ||
		typeof shim.getGlobalDispatcher().request !== 'function'
	) {
		throw new TypeError(
			'scripts/vitest-bun-undici.ts: the undici of Bun lacks interceptors.decompress or request() after the copy',
		);
	}
}

useRealUndiciUnderBun();
