/**
 * One process of a timing: `node --expose-gc --experimental-strip-types perf-child.ts <side>:<scenario> <options as JSON>`.
 * The side (`old`, `new`) is only carried into the names of the figures, as the harness gathers the figures by name.
 *
 * `perf.ts` starts one for each sample, as `scripts/spec-baseline/perf-child.ts` is started, whose reasons for a fresh
 * process, for a first iteration that is kept apart and for a collection before a reading of the heap are the same here.
 *
 * What each scenario measures, and why it is what it is:
 *
 * - `start-parser` and `start-pretenders`: from nothing to the first result, for one small file. It is what a run on
 *   one file and the start of an editor pay, and the most of it is the loading of TypeScript.
 * - `parse`: the parser alone on sources of three sizes, and the heap that a tree keeps for each of its nodes.
 * - `lint`: the engine over many generated files with the recommended rules, where the parser is one part of many: how
 *   much a faster parser can change for a user is bounded by this figure and not by the one before.
 * - `scan`: every component of a project, with the caches cleared before each pass, as a new process has them.
 * - `edit`: one file linted again and again with `pretenders.auto` while its text changes, as an editor does.
 *
 * Each scenario also reports the most memory that its process had (`maxRSS`), native memory included, and the time that
 * its process was on a processor, all threads together.
 *
 * @module
 */
import type { Measurement } from '../spec-baseline/perf.ts';
import type * as FileResolver from '@markuplint/file-resolver';
import type { MLParser } from '@markuplint/ml-ast';
import type * as Pretenders from '@markuplint/pretenders';
import type * as Markuplint from 'markuplint';

import { join } from 'node:path';

import { isCliEntry } from '../spec-citations/entry.ts';
import { loadPackage } from './implementation.ts';
import { PROJECTS, readFiles } from './inputs.ts';

/** What the parent passes to a scenario. */
export interface ChildOptions {
	/** The directory of the checkout whose packages are measured. */
	readonly root: string;
	/** How many iterations of a series. */
	readonly iterations: number;
	/** How many files `lint` reads. */
	readonly files?: number;
}

const gc = (globalThis as { gc?: () => void }).gc;

function heapUsed(): number {
	if (!gc) {
		throw new Error('Run with --expose-gc: the memory figures need a collection before each reading');
	}
	gc();
	gc();
	return process.memoryUsage().heapUsed;
}

/** Values that are read so that no step of the timed code can be left out as dead. */
const sink: unknown[] = [];
(globalThis as { __sink?: unknown[] }).__sink = sink;

/**
 * Makes a component whose markup has what the parser does work for: attributes of each kind, text with character
 * references, and elements in expressions.
 *
 * @param sections - How many times the markup is repeated; each has 11 elements, in one `main`
 * @param seed - A number that makes the text of the source its own
 * @returns The code
 */
export function generateComponent(sections: number, seed = 0): string {
	const section = (index: number) =>
		`<section id="s${seed}-${index}" className="card"><h2>Title ${index}</h2><ul>{items.map(item => <li key={item.id} onClick={() => go(item)}>{item.name}</li>)}</ul><p title={t('a')} {...rest}>text &amp; more {cond ? <b>a</b> : <i>b</i>}</p><a href="/a?b=${index}&amp;c=1"><img src={src} alt="" width={10} /></a>{/* a comment */}<button type="button" disabled={!cond}>go</button><input type="text" value={value} aria-label="Name" /></section>`;
	const sectionsText = Array.from({ length: sections }, (_, index) => `\t\t\t${section(index)}`).join('\n');
	return `export function App${seed}({ items, rest, cond, src, value }) {\n\treturn (\n\t\t<main>\n${sectionsText}\n\t\t</main>\n\t);\n}\n`;
}

async function timed<T>(run: () => Promise<T> | T): Promise<{ readonly ms: number; readonly value: T }> {
	const start = performance.now();
	const value = await run();
	return { ms: performance.now() - start, value };
}

async function startParser({ root }: ChildOptions): Promise<Measurement[]> {
	const loaded = await timed(() => loadPackage<{ parser: MLParser }>(root, '@markuplint/jsx-parser'));
	const first = await timed(() => loaded.value.parser.parse(generateComponent(1)));
	sink.push(first.value.nodeList.length);
	return [
		{ name: 'start-parser-import', unit: 'ms', values: [loaded.ms] },
		{ name: 'start-parser-first-parse', unit: 'ms', values: [first.ms] },
	];
}

function componentsProject(): { readonly path: string; readonly source: string; readonly name: string }[] {
	const project = PROJECTS.find(({ name }) => name === 'components');
	if (!project) {
		throw new Error('There is no project of components');
	}
	return readFiles(project.base);
}

async function startPretenders({ root }: ChildOptions): Promise<Measurement[]> {
	const props = componentsProject().find(file => file.name === 'props.tsx');
	if (!props) {
		throw new Error('There is no props.tsx');
	}
	const loaded = await timed(() => loadPackage<typeof Pretenders>(root, '@markuplint/pretenders'));
	const first = await timed(() => loaded.value.scan([props.path]));
	sink.push(first.value.length);
	return [
		{ name: 'start-pretenders-import', unit: 'ms', values: [loaded.ms] },
		{ name: 'start-pretenders-first-scan', unit: 'ms', values: [first.ms] },
	];
}

async function parse({ root, iterations }: ChildOptions): Promise<Measurement[]> {
	const { parser } = await loadPackage<{ parser: MLParser }>(root, '@markuplint/jsx-parser');
	const measurements: Measurement[] = [];
	for (const [name, sections] of [
		['small', 2],
		['medium', 20],
		['large', 200],
	] as const) {
		const source = generateComponent(sections);
		const values: number[] = [];
		for (let i = 0; i < iterations; i++) {
			const start = performance.now();
			const document = parser.parse(source);
			values.push(performance.now() - start);
			sink.push(document.nodeList.length);
		}
		measurements.push({ name: `parse-${name}`, unit: 'ms', values });
	}
	const source = generateComponent(200, 1);
	const before = heapUsed();
	const document = parser.parse(source);
	const retained = heapUsed() - before;
	sink.push(document);
	measurements.push({
		name: 'heap-per-node',
		unit: 'bytes',
		values: [retained / document.nodeList.length],
	});
	return measurements;
}

async function lint({ root, iterations, files = 100 }: ChildOptions): Promise<Measurement[]> {
	const { MLEngine } = await loadPackage<typeof Markuplint>(root, 'markuplint');
	const { ConfigProvider } = await loadPackage<typeof FileResolver>(root, '@markuplint/file-resolver');
	const targets = Array.from({ length: files }, (_, index) => ({
		sourceCode: generateComponent(1 + (index % 8), index),
		name: join(root, `generated-${index}.tsx`),
	}));
	const values: number[] = [];
	for (let i = 0; i < iterations; i++) {
		// One provider for the pass, as the command has for a run: the configuration is resolved once
		const configProvider = new ConfigProvider();
		const pass = await timed(async () => {
			let violations = 0;
			for (const target of targets) {
				const engine = await MLEngine.fromCode(target.sourceCode, {
					name: target.name,
					config: {
						extends: ['markuplint:recommended-react'],
						parser: { '\\.tsx$': '@markuplint/jsx-parser' },
						specs: { '\\.tsx$': '@markuplint/react-spec' },
					},
					noSearchConfig: true,
					locale: 'en',
					ignoreExt: true,
					importPresetRules: true,
					configProvider,
				});
				const result = await engine.exec();
				violations += result?.violations.length ?? 0;
			}
			return violations;
		});
		values.push(pass.ms);
		sink.push(pass.value);
	}
	return [{ name: 'lint', unit: 'ms', values }];
}

async function scan({ root, iterations }: ChildOptions): Promise<Measurement[]> {
	const { scan: run, clearPretenderCaches } = await loadPackage<typeof Pretenders>(root, '@markuplint/pretenders');
	const paths = PROJECTS.flatMap(({ base }) => readFiles(base)).map(file => file.path);
	const values: number[] = [];
	for (let i = 0; i < iterations; i++) {
		clearPretenderCaches();
		const pass = await timed(() => run(paths));
		values.push(pass.ms);
		sink.push(pass.value.length);
	}
	return [{ name: 'scan', unit: 'ms', values }];
}

async function edit({ root, iterations }: ChildOptions): Promise<Measurement[]> {
	const { MLEngine } = await loadPackage<typeof Markuplint>(root, 'markuplint');
	const page = componentsProject().find(file => file.name === 'page.tsx');
	if (!page) {
		throw new Error('There is no page.tsx');
	}
	const engine = await MLEngine.fromCode(page.source, {
		name: page.path,
		config: {
			extends: ['markuplint:recommended-react'],
			parser: { '\\.tsx$': '@markuplint/jsx-parser' },
			specs: { '\\.tsx$': '@markuplint/react-spec' },
			pretenders: { auto: true },
		},
		noSearchConfig: true,
		locale: 'en',
		ignoreExt: true,
		importPresetRules: true,
	});
	const values: number[] = [];
	for (let i = 0; i < iterations; i++) {
		const pass = await timed(async () => {
			await engine.setCode(page.source.replace('in a button', `in a button ${i}`));
			return engine.exec();
		});
		values.push(pass.ms);
		sink.push(pass.value?.violations.length);
	}
	return [{ name: 'edit', unit: 'ms', values }];
}

/** The scenarios by name. */
export const SCENARIOS = {
	'start-parser': startParser,
	'start-pretenders': startPretenders,
	parse,
	lint,
	scan,
	edit,
} as const satisfies Readonly<Record<string, (options: ChildOptions) => Promise<Measurement[]>>>;

if (isCliEntry(import.meta.url)) {
	const [run = '', options = '{}'] = process.argv.slice(2);
	const [side = '', name = ''] = run.split(':');
	const scenario = SCENARIOS[name as keyof typeof SCENARIOS];
	if (!scenario) {
		throw new Error(`There is no scenario "${name}"`);
	}
	const measured = await scenario(JSON.parse(options) as ChildOptions);
	const { user, system } = process.cpuUsage();
	const measurements = [
		...measured,
		{ name: `cpu-${name}`, unit: 'ms', values: [(user + system) / 1000] },
		// `maxRSS` is in kilobytes
		{ name: `max-rss-${name}`, unit: 'bytes', values: [process.resourceUsage().maxRSS * 1024] },
	];
	const named = measurements.map(measurement => ({ ...measurement, name: `${side}:${measurement.name}` }));
	process.stdout.write(`\n${JSON.stringify({ measurements: named })}\n`);
}
