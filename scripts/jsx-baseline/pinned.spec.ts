import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { entryOf, ROOT } from './implementation.ts';
import { MARKER, PINNED_COMMIT, preparePinned } from './pinned.ts';

let directory = '';

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'jsx-baseline-'));
});

afterEach(() => {
	rmSync(directory, { recursive: true, force: true });
});

/** Records what would be run. The build makes the entry, unless it goes wrong without an error. */
const recorded = (built: (cwd: string) => string | null = cwd => cwd) => {
	const calls: (readonly [string, readonly string[], string])[] = [];
	return {
		calls,
		run: (program: string, args: readonly string[], cwd: string) => {
			calls.push([program, args, cwd]);
			const root = args.includes('build') ? built(cwd) : null;
			if (root !== null) {
				const entry = entryOf(root, 'markuplint');
				mkdirSync(join(entry, '..'), { recursive: true });
				writeFileSync(entry, '');
			}
		},
	};
};

describe('preparePinned', () => {
	test('takes the commit out of this repository, then installs and builds it where it is', () => {
		const { calls, run } = recorded();
		const target = join(directory, 'new');
		expect(preparePinned(target, run)).toBe(true);
		expect(calls.map(([program, args, cwd]) => [program, args[0], cwd])).toStrictEqual([
			['git', 'archive', ROOT],
			['tar', '-xf', target],
			['yarn', 'install', target],
			// Nx takes another directory for the root when it is in the environment, or when one above has an `nx.json`
			['env', `NX_WORKSPACE_ROOT_PATH=${target}`, target],
			// `yarn build` leaves the native code out, and without it the parser of the commit reads nothing
			['yarn', 'build:js-native', target],
		]);
		expect(calls[3]?.[1].slice(1)).toStrictEqual(['NX_DAEMON=false', 'yarn', 'build']);
		expect(calls[0]?.[1]).toContain(PINNED_COMMIT);
		// The dependencies are those of the commit
		expect(calls[2]?.[1]).toContain('--immutable');
		expect(readFileSync(join(target, MARKER), 'utf8')).toBe(PINNED_COMMIT);
	});

	test('does nothing when the checkout is there', () => {
		const entry = entryOf(directory, 'markuplint');
		mkdirSync(join(entry, '..'), { recursive: true });
		writeFileSync(entry, '');
		writeFileSync(join(directory, MARKER), PINNED_COMMIT);
		const { calls, run } = recorded();
		expect(preparePinned(directory, run)).toBe(false);
		expect(calls).toStrictEqual([]);
	});

	test.each([null, 'a'.repeat(40)])('refuses a checkout that is built of something else: %s', commit => {
		const entry = entryOf(directory, 'markuplint');
		mkdirSync(join(entry, '..'), { recursive: true });
		writeFileSync(entry, '');
		if (commit !== null) {
			writeFileSync(join(directory, MARKER), commit);
		}
		const { calls, run } = recorded();
		expect(() => preparePinned(directory, run)).toThrow(`is not the checkout of ${PINNED_COMMIT}`);
		expect(calls).toStrictEqual([]);
	});

	test('does not take a build for done that left nothing in the checkout', () => {
		const { calls, run } = recorded(() => join(directory, 'elsewhere'));
		expect(() => preparePinned(join(directory, 'new'), run)).toThrow('was not built');
		// The native code takes minutes, and would be for nothing
		expect(calls.flatMap(([, args]) => args)).not.toContain('build:js-native');
	});

	test('says of a checkout that it did not finish what to do with it', () => {
		const target = join(directory, 'new');
		const { run } = recorded();
		const failing = (...call: Parameters<typeof run>) => {
			run(...call);
			if (call[1].includes('build:js-native')) {
				throw new Error('Command failed');
			}
		};
		expect(() => preparePinned(target, failing)).toThrow('Command failed');
		expect(() => preparePinned(target, run)).toThrow(`${target}, and did not finish it: delete it first`);
	});

	test('leaves a directory alone that has something else in it', () => {
		writeFileSync(join(directory, 'a'), '');
		const { calls, run } = recorded();
		expect(() => preparePinned(directory, run)).toThrow('is not empty');
		expect(calls).toStrictEqual([]);
	});

	test.each([ROOT, join(ROOT, 'pinned')])('refuses a directory of this checkout: %s', target => {
		const { calls, run } = recorded();
		expect(() => preparePinned(target, run)).toThrow('is in this checkout');
		expect(calls).toStrictEqual([]);
	});
});
