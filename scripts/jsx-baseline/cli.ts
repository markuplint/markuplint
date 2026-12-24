/**
 * The reference for another implementation of the JSX parser or of Pretenders (`yarn jsx-baseline`).
 *
 * Another implementation has to give what the present one gives, or something else on purpose. The present one has bugs,
 * and a scanner that sees more is meant to find other components, so a test that only says "equal" would be written again
 * until it passes. What is needed is to see every difference, and what kind it is.
 *
 * - The records in `fixtures/expected` hold what the implementation gives for the inputs of this repository
 *   (`records.ts`), and the specs beside them fail for any difference (`record-parse.spec.ts` says how one is accepted).
 * - `compare` sorts the differences into classes (`compare.ts`). Without a directory it reads the records; with
 *   directories it runs the reference and this checkout on the files in them, for the sources of a real project.
 * - `pinned` makes the reference that this needs: the implementation of a fixed commit, built (`pinned.ts`).
 * - `perf` times a checkout, and with `--old` two of them in one run (`perf.ts`).
 * - `size` lists what installing the packages brings (`size.ts`).
 *
 * No figure of `perf` and `size` is written into the repository: they depend on the machine.
 *
 * Nothing that is published uses any of this. The records are of use to every change of the two packages; the commands,
 * and the commit that they compare with, only until nobody asks any more what that commit gave.
 *
 * @module
 */
import type { Difference } from './compare.ts';
import type { Part } from './differential.ts';

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { compareResults, environment, renderComparison, renderTable } from '../spec-baseline/perf.ts';
import { isCliEntry } from '../spec-citations/entry.ts';
import { compareRecordings, renderDifferences } from './compare.ts';
import { compareImplementations, PARTS } from './differential.ts';
import { loadImplementation, ROOT } from './implementation.ts';
import { EXPECTED } from './inputs.ts';
import { measure, performanceDifferences } from './perf.ts';
import { PINNED_COMMIT, preparePinned } from './pinned.ts';
import { fromText } from './recording.ts';
import { RECORDS } from './records.ts';
import { installedClosure, publishedFiles } from './size.ts';

const HELP = `Usage: yarn jsx-baseline <command> [options]

  pinned        <directory>                       (makes the reference: ${PINNED_COMMIT.slice(0, 9)}, built)
  compare       [--new <checkout>] [--limit <n>]  (against the records of fixtures/expected, which
                                                   the specs write: see record-parse.spec.ts)
  compare       <directory...> --old <checkout> [--new <checkout>] [--parts <${PARTS.join(',')}>] [--limit <n>]
  perf          [--old <checkout>] [--new <checkout>] [--processes <n>] [--seed <n>]
  size          [--root <checkout>] [--top <n>] [<package...>]
`;

const RESAMPLES = 10_000;

/** Reads an option that is a count; anything else stops the run, since it would change the result without a word. */
function count(name: string, value: string | undefined, least: number): number {
	const number = Number(value);
	if (value === undefined || !Number.isInteger(number) || number < least) {
		throw new Error(`--${name} takes an integer of ${least} or more, not "${value}"`);
	}
	return number;
}

function partsOf(value: string): Part[] {
	return value.split(',').map(name => {
		const part = PARTS.find(item => item === name);
		if (!part) {
			throw new Error(`--parts takes ${PARTS.join(', ')}, not "${name}"`);
		}
		return part;
	});
}

function report(differences: readonly Difference[], limit: number): string {
	const [counts = '', ...lines] = renderDifferences(differences).split('\n');
	const more = lines.length > limit ? [`... and ${lines.length - limit} more (--limit)`] : [];
	return [counts, ...lines.slice(0, limit), ...more].join('\n');
}

async function compare(args: readonly string[]): Promise<string> {
	const { values, positionals } = parseArgs({
		args: [...args],
		allowPositionals: true,
		options: {
			old: { type: 'string' },
			new: { type: 'string', default: ROOT },
			parts: { type: 'string', default: PARTS.join(',') },
			limit: { type: 'string', default: '100' },
		},
	});
	const limit = count('limit', values.limit, 0);
	const parts = partsOf(values.parts);
	if (positionals.length === 0) {
		if (values.old !== undefined) {
			throw new Error('--old is for the files of a directory: the records are the reference without one');
		}
		const implementation = await loadImplementation(resolve(values.new));
		const differences: Difference[] = [];
		for (const { file, run } of RECORDS) {
			const expected = fromText(readFileSync(join(EXPECTED, file), 'utf8'));
			differences.push(...compareRecordings(expected, await run(implementation)));
		}
		return `${RECORDS.length} records\n${report(differences, limit)}`;
	}
	if (values.old === undefined) {
		throw new Error('--old takes the checkout of the reference: yarn jsx-baseline pinned <directory>');
	}
	const before = await loadImplementation(resolve(values.old));
	const after = await loadImplementation(resolve(values.new));
	const out: string[] = [];
	for (const directory of positionals) {
		const covered: string[] = [];
		const differences = await compareImplementations(before, after, {
			base: resolve(directory),
			parts,
			onPart: (part, files, recordings) => covered.push(`${part}: ${files} files, ${recordings} recordings`),
		});
		out.push(directory, ...covered, report(differences, limit), '');
	}
	return out.join('\n').trimEnd();
}

function perf(args: readonly string[]): string {
	const { values } = parseArgs({
		args: [...args],
		options: {
			old: { type: 'string' },
			new: { type: 'string', default: ROOT },
			processes: { type: 'string', default: '9' },
			seed: { type: 'string', default: '1' },
		},
	});
	const seed = count('seed', values.seed, 0);
	// The interval of a ratio comes from the spread of the processes, and one has none
	const processes = count('processes', values.processes, values.old === undefined ? 1 : 2);
	const roots = {
		...(values.old === undefined ? {} : { old: resolve(values.old) }),
		new: resolve(values.new),
	};
	const results = measure({ roots, seed, processes }, (name, index, total) =>
		process.stderr.write(`\r${index + 1}/${total} ${name}          `),
	);
	process.stderr.write('\n');
	const { node, platform, arch, cpus, cpu } = environment(ROOT);
	const bootstrap = { resamples: RESAMPLES, seed };
	const out = [`node ${node}, ${platform} ${arch}, ${cpus} x ${cpu}`];
	for (const [side, root] of Object.entries(roots)) {
		out.push('', `${side}: ${root}`, renderTable(results[side] ?? {}, bootstrap));
	}
	if (results.old && results.new) {
		const rows = compareResults(results.old, results.new, bootstrap);
		out.push(
			'',
			'the ratio of the mean of new to the mean of old, with a 95% interval:',
			renderComparison(rows),
			'',
			renderDifferences(performanceDifferences(rows)),
		);
	}
	return out.join('\n');
}

function size(args: readonly string[]): string {
	const { values, positionals } = parseArgs({
		args: [...args],
		allowPositionals: true,
		options: { root: { type: 'string', default: ROOT }, top: { type: 'string', default: '12' } },
	});
	const top = count('top', values.top, 1);
	const names = positionals.length > 0 ? positionals : ['@markuplint/jsx-parser', '@markuplint/pretenders'];
	const bytes = (value: number) => value.toLocaleString('en-US').padStart(12);
	const root = resolve(values.root);
	const published = publishedFiles(root);
	return [names, ...(names.length > 1 ? names.map(name => [name]) : [])]
		.map(asked => {
			const closure = installedClosure(root, asked, () => published);
			const total = closure.reduce((sum, item) => sum + item.bytes, 0);
			return [
				`${asked.join(' + ')}: ${closure.length} packages, ${total.toLocaleString('en-US')} bytes`,
				...closure
					.slice(0, top)
					.map(item => `${bytes(item.bytes)}  ${item.name}@${item.version}  (${item.path.join(' > ')})`),
			].join('\n');
		})
		.join('\n\n');
}

/**
 * Runs a command.
 *
 * @param argv - The command and its options
 * @returns The report to print
 */
export function run(argv: readonly string[]): string | Promise<string> {
	const [command, ...rest] = argv;
	switch (command) {
		case 'pinned': {
			const [directory] = rest;
			if (!directory) {
				throw new Error(HELP);
			}
			return preparePinned(directory)
				? `built ${PINNED_COMMIT} in ${resolve(directory)}`
				: `${resolve(directory)} is built already`;
		}
		case 'compare': {
			return compare(rest);
		}
		case 'perf': {
			return perf(rest);
		}
		case 'size': {
			return size(rest);
		}
		default: {
			return HELP;
		}
	}
}

if (isCliEntry(import.meta.url)) {
	process.stdout.write(`${await run(process.argv.slice(2))}\n`);
}
