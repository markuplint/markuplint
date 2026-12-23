import type { Job } from './jobs.ts';
import type { Budget, Figure, Measurement, Verdict } from './summary.ts';

import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

import { judge, summarize } from './summary.ts';

const CHILD = path.join(import.meta.dirname, 'child.ts');

/**
 * Runs the jobs, and compares the figures with the budgets.
 *
 * Each job is a process of its own, one after another, and the jobs that have more than one sample are run in rounds,
 * so that a slow moment of the machine does not fall on one of them alone.
 *
 * @param jobs - What is measured
 * @param budgets - What is asked of the figures of the jobs
 * @returns Every value with the environment it was measured in, the report in Markdown, and whether every budget is met
 */
export function runBenchmark(jobs: readonly Job[], budgets: readonly Budget[]) {
	// Before the jobs, as the repository can change while they run
	const environment = readEnvironment();
	const measurements = runAll(jobs);
	const figures = summarize(measurements);
	const verdicts = judge(budgets, figures);
	return {
		result: { environment, measurements },
		report: formatReport(environment, figures, verdicts),
		isMet: verdicts.every(({ isMet }) => isMet),
	};
}

function runAll(jobs: readonly Job[]): readonly Measurement[] {
	const rounds = Math.max(...jobs.map(({ samples = 1 }) => samples));
	const runs = Array.from({ length: rounds }, (_, round) => jobs.filter(({ samples = 1 }) => round < samples)).flat();
	return runs.flatMap((job, i) => {
		if (process.stderr.isTTY) {
			process.stderr.write(`\r${i + 1}/${runs.length} ${job.scenario}          \r`);
		}
		return run(job);
	});
}

function run({ scenario, options }: Job): readonly Measurement[] {
	const output = execFileSync(
		process.execPath,
		['--expose-gc', '--experimental-strip-types', CHILD, scenario, JSON.stringify(options)],
		{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] },
	);
	return JSON.parse(output.trimEnd().split('\n').at(-1) ?? '');
}

function readEnvironment() {
	const require = createRequire(import.meta.url);
	const versionOf = (name: string): string => require(`${name}/package.json`).version;
	const [cpu] = os.cpus();
	return {
		commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: import.meta.dirname, encoding: 'utf8' }).trim(),
		node: process.version,
		machine: `${os.platform()} ${os.arch()}, ${os.cpus().length} x ${cpu?.model}, ${os.totalmem() / 1024 ** 3} GB`,
		textlint: versionOf('textlint'),
		prh: versionOf('textlint-rule-prh'),
	};
}

function formatReport(
	environment: Readonly<Record<string, string>>,
	figures: readonly Figure[],
	verdicts: readonly Verdict[],
): string {
	const lines = [
		...Object.entries(environment).map(([name, value]) => `${name}: ${value}`),
		'',
		'| Figure | Values | Median | p95 |',
		'| --- | --- | --- | --- |',
		...figures.map(
			({ name, unit, count, median, p95 }) =>
				`| ${name} | ${count} | ${format(median, unit)} | ${format(p95, unit)} |`,
		),
		'',
		'| Budget | Value | Limit | |',
		'| --- | --- | --- | --- |',
		...verdicts.map(({ name, by, value, limit, isMet }) => {
			const show = (of: number) => (by === 'ratio' ? `x ${of.toFixed(2)}` : format(of, 'bytes'));
			return `| ${name} | ${show(value)} | ${show(limit)} | ${isMet ? 'met' : 'NOT MET'} |`;
		}),
	];
	return `${lines.join('\n')}\n`;
}

function format(value: number, unit: Figure['unit']): string {
	return unit === 'bytes' ? `${(value / 1024 ** 2).toFixed(1)} MB` : `${value.toFixed(2)} ms`;
}
