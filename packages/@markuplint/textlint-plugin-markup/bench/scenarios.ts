/**
 * What the benchmark measures. A scenario runs in a process of its own (`child.ts`), so that the first run in it is a
 * cold one, and what one scenario leaves in the caches does not make another one faster.
 *
 * Every scenario checks the diagnostics that it gets, as the time of a wrong result is of no use.
 *
 * The modules are read from the build output (`lib`), which is what a user runs.
 *
 * @module
 */
import type { PretendersKind, Shape } from './fixtures.ts';
import type { Measurement } from './summary.ts';
import type { MarkupDocument } from '../lib/markup.js';
import type { TextlintKernelFilterRule, TextlintKernelRule } from '@textlint/kernel';
import type { TextlintMessage } from '@textlint/types';

import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

import { TextlintKernel } from '@textlint/kernel';

import { readComments } from '../lib/comments.js';
import { LineIndex } from '../lib/line-index.js';
import { parseMarkup, resolveSettings } from '../lib/markup.js';
import { MarkupProcessor } from '../lib/processor.js';
import { project } from '../lib/projection.js';
import { readProse } from '../lib/prose.js';
import { restoreMessages } from '../lib/restore.js';
import { load } from '../test/load.ts';
import {
	DIAGNOSTICS_OF_SECTION,
	DIAGNOSTICS_OF_SHAPE,
	SHAPES,
	configOf,
	createBenchProject,
	page,
} from './fixtures.ts';

/** How a file is read: up to the document of markuplint, by the plugin with no rule, or by the plugin with `prh`. */
export type Route = 'dom' | 'plugin' | 'prh';

/** The name of a scenario, which `child.ts` takes. */
export type Scenario = keyof typeof scenarios;

const kernel = new TextlintKernel();

const PRH: TextlintKernelRule = {
	ruleId: 'prh',
	rule: load('textlint-rule-prh'),
	options: { rulePaths: ['./prh.yml'] },
};

/** It ignores what is between two directives in comments. */
const COMMENTS: TextlintKernelFilterRule = { ruleId: 'comments', rule: load('textlint-filter-rule-comments') };

const NO_RULES: ReadonlySet<string> = new Set();

/** What textlint gave to the last `postProcess`, and the time that the plugin took since it was set to 0. */
const observed = { messages: [] as readonly TextlintMessage[], timeInPlugin: 0 };

class ObservedProcessor extends MarkupProcessor {
	override processor(extension: string) {
		const { preProcess, postProcess, ...rest } = super.processor(extension);
		return {
			...rest,
			preProcess: async (...args: Parameters<typeof preProcess>) => {
				const start = performance.now();
				const result = await preProcess(...args);
				observed.timeInPlugin += performance.now() - start;
				return result;
			},
			postProcess: (...args: Parameters<typeof postProcess>) => {
				observed.messages = args[0];
				const start = performance.now();
				const result = postProcess(...args);
				observed.timeInPlugin += performance.now() - start;
				return result;
			},
		};
	}
}

async function lint(
	source: string,
	filePath: string,
	rules: readonly TextlintKernelRule[],
	diagnostics: number,
	filterRules: readonly TextlintKernelFilterRule[] = [],
) {
	const { messages } = await kernel.lintText(source, {
		ext: path.extname(filePath),
		filePath,
		configBaseDir: path.dirname(filePath),
		plugins: [{ pluginId: '@markuplint/markup', plugin: { Processor: ObservedProcessor } }],
		rules: [...rules],
		filterRules: [...filterRules],
	});
	expectDiagnostics(messages, diagnostics);
}

function expectDiagnostics(messages: readonly unknown[], count: number) {
	if (messages.length !== count) {
		throw new Error(
			`${count} diagnostics are expected, and there are ${messages.length}: ${JSON.stringify(messages[0])}`,
		);
	}
}

/** What the plugin does with a document and with the messages of textlint about it. */
function convert(
	document: MarkupDocument,
	source: string,
	messages: readonly TextlintMessage[],
	diagnostics = messages.length,
) {
	const { map } = project(readProse(document), readComments(document));
	expectDiagnostics(restoreMessages(messages, map, new LineIndex(source), NO_RULES), diagnostics);
}

function collectGarbage(type: 'minor' | 'major') {
	if (!globalThis.gc) {
		throw new Error('The benchmark needs --expose-gc');
	}
	globalThis.gc({ type });
}

/** The heap that is in use after what nothing refers to is freed. */
function retainedHeap(): number {
	collectGarbage('major');
	collectGarbage('major');
	return process.memoryUsage().heapUsed;
}

/** The times of each step. */
class Clock {
	readonly #times = new Map<string, number[]>();

	/**
	 * What the steps before it left is collected first, which the time of this step would have otherwise. The
	 * collection is a minor one: a major one throws compiled code away as well.
	 */
	async time<T>(name: string, step: () => T | Promise<T>): Promise<T> {
		collectGarbage('minor');
		const start = performance.now();
		const result = await step();
		this.add(name, performance.now() - start);
		return result;
	}

	add(name: string, time: number) {
		const times = this.#times.get(name) ?? [];
		times.push(time);
		this.#times.set(name, times);
	}

	/**
	 * @param prefix - What the names of the steps come after
	 * @param warmups - How many times each step ran before the times that count
	 */
	measurements(prefix: string, warmups: number): readonly Measurement[] {
		return Array.from(this.#times, ([name, times]) => ({
			name: `${prefix} ${name}`,
			unit: 'ms',
			values: times.slice(warmups),
		}));
	}
}

async function withProject(
	pretenders: PretendersKind,
	components: number,
	measure: (directory: string) => Promise<readonly Measurement[]>,
) {
	const directory = await createBenchProject(pretenders, components);
	try {
		return await measure(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

/**
 * Each step of a run on one page, once the caches are warm. `reading` is all that markuplint does to make the document,
 * the parse included, and `conversion` is all that the plugin adds: the prose, the comments, the projection and the
 * restoration.
 */
function stages({ sections = 20, iterations = 30 }: { sections?: number; iterations?: number }) {
	const warmups = 5;
	return withProject('data', 0, async directory => {
		const file = path.join(directory, 'page.tsx');
		const clock = new Clock();
		for (let i = 0; i < warmups + iterations; i++) {
			const source = page(sections, i);
			const settings = await clock.time('settings', () => resolveSettings(source, file));
			await clock.time('parse', () => settings.parser.parse(source, settings.parserOptions));
			const document = await clock.time('reading', () => parseMarkup(source, settings));
			const blocks = await clock.time('prose', () => readProse(document));
			const { map } = await clock.time('projection', () => project(blocks, readComments(document)));

			for (const [name, rules] of [
				['textlint without a rule', []],
				['textlint with prh', [PRH]],
			] as const) {
				collectGarbage('minor');
				observed.timeInPlugin = 0;
				const start = performance.now();
				await lint(source, file, rules, rules.length * sections * DIAGNOSTICS_OF_SECTION);
				clock.add(name, performance.now() - start - observed.timeInPlugin);
			}

			const { messages } = observed;
			await clock.time('restoration', () => restoreMessages(messages, map, new LineIndex(source), NO_RULES));
			// A document that was read keeps some of what was asked of it
			const unread = parseMarkup(source, settings);
			await clock.time('conversion', () => convert(unread, source, messages));
		}
		return clock.measurements('stages:', warmups);
	});
}

/**
 * The files of one project: all of them in a new process, and all of them again in the same one. The time until the
 * modules are loaded is a figure of its own, and one for every route, as each process loads what all of them need.
 */
function files({
	count,
	route,
	pretenders,
	sections = 4,
}: {
	count: number;
	route: Route;
	pretenders: PretendersKind;
	sections?: number;
}) {
	const loading = performance.now();
	return withProject(pretenders, 0, async directory => {
		const readAll = async () => {
			const times: number[] = [];
			let total = 0;
			for (let id = 0; id < count; id++) {
				const source = page(sections, id);
				const file = path.join(directory, `page-${id}.tsx`);
				const start = performance.now();
				if (route === 'dom') {
					parseMarkup(source, await resolveSettings(source, file));
				} else {
					const rules = route === 'prh' ? [PRH] : [];
					await lint(source, file, rules, rules.length * sections * DIAGNOSTICS_OF_SECTION);
				}
				const time = performance.now() - start;
				times.push(time);
				total += time;
			}
			return { times, total };
		};

		const cold = await readAll();
		const warm = await readAll();
		const name = `files: ${count}, pretenders ${pretenders}, ${route}`;
		return [
			{ name: 'loading of the modules', unit: 'ms', values: [loading] },
			{ name: `${name}, cold total`, unit: 'ms', values: [cold.total] },
			{ name: `${name}, warm total`, unit: 'ms', values: [warm.total] },
			{ name: `${name}, warm file`, unit: 'ms', values: warm.times },
			{ name: `${name}, peak RSS`, unit: 'bytes', values: [process.resourceUsage().maxRSS * 1024] },
			{ name: `${name}, retained heap`, unit: 'bytes', values: [retainedHeap()] },
		];
	});
}

/**
 * What it takes to find the settings for a file, in a project with that many files of components. The files before it
 * have read the components.
 */
function settings({
	pretenders,
	components,
	iterations = 20,
}: {
	pretenders: PretendersKind;
	components: number;
	iterations?: number;
}) {
	const warmups = 3;
	return withProject(pretenders, components, async directory => {
		const file = path.join(directory, 'page.tsx');
		const clock = new Clock();
		if (pretenders === 'scan') {
			// Components that have just been written are read again for each file (see `DiskRecord` of
			// `@markuplint/pretenders`)
			await setTimeout(2100);
		}
		for (let i = 0; i < warmups + iterations; i++) {
			await clock.time('file', () => resolveSettings(page(1, i), file));
		}
		return clock.measurements(`settings: pretenders ${pretenders}, ${components} components,`, warmups);
	});
}

/** The `reading` and the `conversion` (see `stages`) of a source of one shape, by its size. */
function scaling({
	shape,
	sizes = [1, 2, 4],
	iterations = 8,
}: {
	shape: Shape;
	sizes?: readonly number[];
	iterations?: number;
}) {
	const warmups = 3;
	return withProject('none', 0, async directory => {
		const file = path.join(directory, 'page.html');
		const measurements: Measurement[] = [];
		for (const size of sizes) {
			const source = SHAPES[shape](size);
			const settings = await resolveSettings(source, file);
			const diagnostics = (DIAGNOSTICS_OF_SHAPE[shape] ?? 0) * size;
			await lint(source, file, [PRH], diagnostics, [COMMENTS]);
			const { messages } = observed;
			const clock = new Clock();
			for (let i = 0; i < warmups + iterations; i++) {
				const document = await clock.time('reading', () => parseMarkup(source, settings));
				await clock.time('conversion', () => convert(document, source, messages, diagnostics));
			}
			measurements.push(...clock.measurements(`scaling: ${shape} x${size},`, warmups));
		}
		return measurements;
	});
}

/**
 * One file that is linted again after each edit, as an editor does. The configuration changes on the way, and the
 * diagnostics have to change with it.
 */
function editing({ edits = 1500, sections = 4 }: { edits?: number; sections?: number }) {
	return withProject('none', 0, async directory => {
		const file = path.join(directory, 'page.tsx');
		const clock = new Clock();
		const heaps: Measurement[] = [];
		const third = Math.floor(edits / 3);
		for (let i = 0; i < third * 3; i++) {
			// The components are a word only when the configuration says what they stand for
			const isKnown = i >= third && i < third * 2;
			if (i % third === 0) {
				await writeFile(path.join(directory, '.markuplintrc.json'), configOf(isKnown ? 'data' : 'none'));
			}
			const source = `${page(sections, i)}const word = <Text>ウ<Inline>エブ</Inline></Text>;\n`;
			const diagnostics = sections * DIAGNOSTICS_OF_SECTION + (isKnown ? 1 : 0);
			await clock.time('edit', () => lint(source, file, [PRH], diagnostics));
			if (i % third === third - 1) {
				heaps.push({
					name: `editing: retained heap after ${i + 1} edits`,
					unit: 'bytes',
					values: [retainedHeap()],
				});
			}
		}
		return [...clock.measurements('editing:', 0), ...heaps];
	});
}

/** The defaults of the options are the sizes that the budgets are for. */
export const scenarios = { stages, files, settings, scaling, editing };
