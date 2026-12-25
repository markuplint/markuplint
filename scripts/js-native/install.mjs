/**
 * Installs `@markuplint/js-native` from tarballs into a new directory, as a user has it installed from the registry, and
 * fails unless the package manager has chosen the one package that is for this platform.
 *
 * `node install.mjs <directory of the tarballs> <new directory> [--wasm]`. With `--wasm`, it is installed as on a platform
 * that has no native code, with the package of WebAssembly beside it.
 *
 * It is one file that needs nothing but Node.js and npm, as `smoke.mjs` is, to be run in a container.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [tarballs = '', directory = '', option] = process.argv.slice(2);
const isWasm = option === '--wasm';
const SCOPE = '@markuplint/';

const files = new Map(
	readdirSync(tarballs).map(file => [
		// `npm pack` names the file `markuplint-js-native-wasm32-1.2.3.tgz`
		SCOPE + file.replace(/^markuplint-/, '').replace(/-\d+\.\d+\.\d.*$/, ''),
		`file:${path.resolve(tarballs, file).replaceAll('\\', '/')}`,
	]),
);
const loader = `${SCOPE}js-native`;
const wasm = `${SCOPE}js-native-wasm32`;
const native = [...files].filter(([name]) => name !== loader && name !== wasm);

mkdirSync(directory);
writeFileSync(
	path.join(directory, 'package.json'),
	JSON.stringify({
		private: true,
		dependencies: { [loader]: files.get(loader), ...(isWasm ? { [wasm]: files.get(wasm) } : {}) },
		// What the registry would have for the version that the package asks for
		overrides: Object.fromEntries(native),
	}),
);
execFileSync('npm', ['install', '--no-audit', '--no-fund', ...(isWasm ? ['--omit=optional'] : [])], {
	cwd: directory,
	stdio: 'inherit',
	// On Windows, npm is a `.cmd` file, which only a shell runs
	shell: process.platform === 'win32',
});

/** The end of the name of the package that is for this platform: the C library on Linux, and the ABI on Windows. */
function abi() {
	if (process.platform === 'linux') {
		return process.report.getReport().header.glibcVersionRuntime ? '-gnu' : '-musl';
	}
	return process.platform === 'win32' ? '-msvc' : '';
}

const installed = readdirSync(path.join(directory, 'node_modules', SCOPE)).filter(name => name !== 'js-native');
const expected = isWasm ? 'js-native-wasm32' : `js-native-${process.platform}-${process.arch}${abi()}`;
if (installed.join(',') !== expected) {
	throw new Error(`Installed ${installed.join(', ') || 'nothing'}, and not ${expected}`);
}
process.stdout.write(`Installed ${installed.join(', ')}\n`);
