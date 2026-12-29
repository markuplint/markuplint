/**
 * Runs an implementation on the inputs and records what it gives (`recording.ts`): the tree, every function of
 * `@markuplint/pretenders`, and what the rules say with and without them.
 *
 * What a function gives for a file is recorded even when it is only the input of the next one. A wrong component that no
 * rule looks at gives the same lint, and a lint that differs does not say which of the steps before it was the one.
 *
 * @module
 */
import type { Implementation } from './implementation.ts';
import type { Item, Json, Recording } from './recording.ts';
import type { MLParser } from '@markuplint/ml-ast';
import type { Config, Pretender } from '@markuplint/ml-config';
import type { ImportBinding } from '@markuplint/pretenders';

import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

import { inOrder, recordDocument, recordError } from './recording.ts';

/** A source with the path that it is linted under. */
export interface SourceFile {
	/** How the input is called in a recording. */
	readonly name: string;
	readonly path: string;
	readonly source: string;
}

/** The languages that have a parser and a spec of their own. */
const LANGUAGES: Pick<Config, 'parser' | 'specs'> = {
	parser: {
		'\\.[cm]?[jt]sx?$': '@markuplint/jsx-parser',
		'\\.vue$': '@markuplint/vue-parser',
		'\\.svelte$': '@markuplint/svelte-parser',
		'\\.astro$': '@markuplint/astro-parser',
		'\\.mdx$': '@markuplint/mdx-parser',
	},
	specs: {
		'\\.[cm]?[jt]sx?$': '@markuplint/react-spec',
		'\\.vue$': '@markuplint/vue-spec',
		'\\.svelte$': '@markuplint/svelte-spec',
		'\\.mdx$': '@markuplint/react-spec',
	},
};

const SCRIPT = /\.[cm]?[jt]sx?$/;

const slashed = (path: string) => path.split(sep).join('/');

/**
 * Names a file in a way that is the same in every checkout.
 *
 * @param path - A path, absolute or from the working directory
 * @param base - The directory of the inputs
 * @returns The path from `base`, with `/`
 */
export function nameOf(path: string, base: string): string {
	return slashed(relative(base, isAbsolute(path) ? path : resolve(path)));
}

async function attempt(input: string, of: string, run: () => Promise<readonly Item[]>): Promise<Recording> {
	try {
		return { input, of, items: await run() };
	} catch (error) {
		// Whatever is thrown is what the implementation gives for the input
		return { input, of, items: [], error: recordError(error) };
	}
}

/**
 * Records the tree of a source.
 *
 * @param implementation - What parses it
 * @param input - The name of the input
 * @param source - The code
 * @returns The recording of the tree, or of the error
 */
export function recordParse(implementation: Implementation, input: string, source: string): Recording {
	try {
		return recordDocument(input, source, implementation.parse(source));
	} catch (error) {
		return { input, of: 'mlast', items: [], error: recordError(error) };
	}
}

/** The functions of a parser that answer for a name. */
const ANSWERS = ['isComponentName', 'isNativeTag', 'isPassThroughComponent'] as const;

/** Every other thing that a parser can say of its language: one that is added to the type and not here is a type error. */
const FLAGS = {
	endTag: true,
	booleanish: true,
	attrExpressionLanguage: true,
	literalValues: true,
	templateContent: true,
	slotElement: true,
	hasChildrenProp: true,
	tagNameCaseSensitive: true,
	componentNameVariants: true,
	attrNameCaseSensitive: true,
	attrNameRoute: true,
	duplicateAttrPrecedence: true,
	componentDuplicateAttrPrecedence: true,
	attrValueDecoding: true,
	componentAttrValueDecoding: true,
	integrationPoints: true,
	markupInCode: true,
	textReading: true,
} as const satisfies Readonly<Record<Exclude<keyof MLParser, 'parse' | (typeof ANSWERS)[number]>, true>>;

/**
 * Records what the parser says of its language: the flags that the core reads, and what its functions answer.
 *
 * @param implementation - The implementation
 * @returns One recording
 */
export function recordParserFlags(implementation: Implementation): Recording {
	const { parser } = implementation;
	const names = [
		'div',
		'Div',
		'_a',
		'$a',
		'x-y',
		'a.b',
		'A.b',
		'svg:rect',
		'React.Fragment',
		'Fragment',
		'écran',
		'É',
		'𝒳',
	];
	return {
		input: 'the parser',
		of: 'flags',
		items: [
			...(Object.keys(FLAGS) as (keyof typeof FLAGS)[]).map(name => ({
				name,
				value: inOrder(parser[name] ?? null),
			})),
			...ANSWERS.flatMap(name =>
				parser[name]
					? names.map(argument => ({ name: `${name}(${argument})`, value: parser[name]?.(argument) ?? null }))
					: [{ name, value: null }],
			),
		],
	};
}

/** `path:line:col` of a component as its parts, so that a comparison tells another file from another place. */
function recordPretender(pretender: Readonly<Pretender>, base: string): Item {
	const { filePath, ...rest } = pretender;
	const parts = /^(?<file>.*?)(?::(?<line>\d+):(?<col>\d+))?$/s.exec(filePath ?? '')?.groups;
	return inOrder({
		...rest,
		...(parts?.file ? { file: nameOf(parts.file, base) } : {}),
		...(parts?.line ? { line: Number(parts.line), col: Number(parts.col) } : {}),
	}) as Item;
}

/**
 * Records which of the pretenders that a function was given it gives back: whether they are in their order, then those
 * that it dropped and those that are new. The ones that it kept are not listed, since a file has no say in most of the
 * components of a project. They are told by what they say, as an implementation may return copies.
 */
function recordKept(given: readonly Pretender[], kept: readonly Pretender[], base: string): Item[] {
	const items = given.map(pretender => recordPretender(pretender, base));
	const waiting = new Map<string, number[]>();
	for (const [index, item] of items.entries()) {
		const text = JSON.stringify(item);
		waiting.set(text, [...(waiting.get(text) ?? []), index]);
	}
	const places: number[] = [];
	const added: Item[] = [];
	for (const pretender of kept) {
		const item = recordPretender(pretender, base);
		const place = waiting.get(JSON.stringify(item))?.shift();
		if (place === undefined) {
			added.push({ ...item, kind: 'new' });
		} else {
			places.push(place);
		}
	}
	const isKept = new Set(places);
	return [
		{ name: 'kept', isInOrder: places.every((place, index) => index === 0 || place > (places[index - 1] ?? -1)) },
		...items.filter((_, index) => !isKept.has(index)).map(item => ({ ...item, kind: 'dropped' })),
		...added,
	];
}

/** The names of the tags that a source has in its text, whatever the language. */
function tagNames(source: string): string[] {
	return [
		...new Set([...source.matchAll(/<([\p{ID_Start}$_][\p{ID_Continue}$.-]*)/gu)].map(([, name]) => name ?? '')),
	];
}

/** How the scanner of JSX is asked about a file, besides its defaults. */
const SCANNER_OPTIONS: Readonly<
	Record<string, NonNullable<Parameters<Implementation['pretenders']['jsxScanner']>[1]>>
> = {
	'jsxScanner without imports': { followImports: false },
	'jsxScanner with ignored names': { ignoreComponentNames: ['Button', 'Local'] },
	'jsxScanner with fragments': { asFragment: ['Wrapper', /^Layout$/] },
	'jsxScanner with wrappers': { extendingWrapper: ['wrap', { identifier: /^connect$/, numberOfArgument: 2 }] },
	'jsxScanner with styling': { taggedStylingComponent: [/^css\.(?<tagName>[a-z][\da-z]*)$/] },
};

/**
 * Records what every function of `@markuplint/pretenders` gives for the files of a project: first the scan of all of
 * them at once, as the `scan` of a configuration does it, then file by file.
 *
 * @param implementation - The implementation
 * @param files - The files of the project
 * @param base - The directory that the files are named from
 * @param options - `variants`: also with each option of the scanners
 * @returns The recordings
 */
export async function recordPretenders(
	implementation: Implementation,
	files: readonly SourceFile[],
	base: string,
	options: { readonly variants?: boolean } = {},
): Promise<Recording[]> {
	const { pretenders: api } = implementation;
	api.clearPretenderCaches();
	let all: readonly Pretender[] = [];
	const recordings: Recording[] = [
		await attempt('the project', 'scan of every file', async () => {
			all = await api.scan(files.map(file => file.path));
			return all.map(pretender => recordPretender(pretender, base));
		}),
	];
	for (const { name, path, source } of files) {
		const record = async (of: string, run: () => Promise<readonly Item[]>) => {
			recordings.push(await attempt(name, of, run));
		};
		const recordScan = async (of: string, run: (dependencies: Set<string>) => Promise<readonly Pretender[]>) => {
			const dependencies = new Set<string>();
			await record(of, async () => {
				const found = await run(dependencies);
				return found.map(pretender => recordPretender(pretender, base));
			});
			recordings.push({
				input: name,
				of: `${of} dependencies`,
				// The order is the one in which the files were read, which nothing depends on
				items: [...dependencies]
					.map(file => nameOf(file, base))
					.toSorted()
					.map(file => ({ name: file })),
			});
		};

		if (SCRIPT.test(path)) {
			await record('jsxScanner', async () => {
				const found = await api.jsxScanner([path]);
				return found.map(pretender => recordPretender(pretender, base));
			});
		}
		await recordScan('scan', dependencies => api.scan([path], { dependencies }));
		await recordScan('autoScan', dependencies => api.autoScan(path, source, { dependencies }));

		let bindings: readonly ImportBinding[] = [];
		await record('analyzeImports', async () => {
			const analysis = await api.analyzeImports(path, source);
			bindings = analysis?.bindings ?? [];
			return analysis ? bindings.map(binding => inOrder(binding) as Item) : [{ result: null }];
		});
		await record('resolveComponentImport', () =>
			Promise.resolve(
				tagNames(source).map(tag => {
					const binding = api.resolveComponentImport(tag, bindings, path);
					return { name: tag, result: binding ? inOrder(binding) : null };
				}),
			),
		);
		await record('resolveBarrelExport', () =>
			Promise.resolve(
				bindings.map(({ source: specifier, importedName }) => ({
					importedName,
					specifier,
					result: api.resolveBarrelExport(specifier, importedName, path),
				})),
			),
		);
		await record('disambiguatePretenders', async () => {
			const kept = await api.disambiguatePretenders(all, { filePath: path, sourceCode: source });
			return recordKept(all, kept, base);
		});

		if (options.variants) {
			if (SCRIPT.test(path)) {
				for (const [of, scannerOptions] of Object.entries(SCANNER_OPTIONS)) {
					await recordScan(of, dependencies => api.jsxScanner([path], { ...scannerOptions, dependencies }));
				}
			}
			for (const depth of [0, 1]) {
				await recordScan(`autoScan to depth ${depth}`, dependencies =>
					api.autoScan(path, source, { depth, dependencies }),
				);
			}
			// The text of an editor that is not saved: a component that the file on the disk does not have
			// JSX is a syntax error in a `.ts` file
			const added = /\.[cm]?ts$/.test(path) ? 'null' : '<mark />';
			const unsaved = SCRIPT.test(path) ? `${source}\nexport function Unsaved() { return ${added}; }\n` : source;
			await recordScan('scan of an unsaved buffer', dependencies =>
				api.scan([path], { sources: new Map([[slashed(path), unsaved]]), dependencies }),
			);
			await recordScan('autoScan of an unsaved buffer', dependencies =>
				api.autoScan(path, unsaved, { dependencies }),
			);
		}
	}
	return recordings;
}

/** How the components of a file are told to the rules. */
export interface LintMode {
	/** The name of the recording. */
	readonly of: string;
	readonly pretenders?: Config['pretenders'];
}

/**
 * Records what every rule reports for a file, and the code after the fix.
 *
 * The violations are in the order in which the engine gives them: a reporter prints them so.
 *
 * @param implementation - The implementation
 * @param file - The file
 * @param mode - How the components are told
 * @returns The recordings of the violations and of the fix
 */
export async function recordLint(
	implementation: Implementation,
	file: SourceFile,
	mode: LintMode,
): Promise<Recording[]> {
	const run = async (fix: boolean) => {
		const engine = await implementation.markuplint.MLEngine.fromCode(file.source, {
			name: file.path,
			config: {
				...LANGUAGES,
				rules: Object.fromEntries(implementation.ruleNames.map(name => [name, true])),
				...(mode.pretenders ? { pretenders: mode.pretenders } : {}),
			},
			noSearchConfig: true,
			locale: 'en',
			ignoreExt: true,
			importPresetRules: true,
			fix,
		});
		const result = await engine.exec();
		if (!result) {
			// `exec()` gives nothing for a file that is not linted; a record of nothing would be taken for a clean file
			throw new Error('The engine gave no result');
		}
		return result;
	};
	return [
		await attempt(file.name, mode.of, async () => {
			const { violations } = await run(false);
			return violations.map(violation => inOrder(violation) as Item);
		}),
		await attempt(file.name, `${mode.of} fix`, async () => {
			const { fixedCode, fixSummary } = await run(true);
			return [
				{
					name: 'fix',
					fixedCode: fixedCode === file.source ? null : fixedCode,
					summary: inOrder(fixSummary ?? null) as Json,
				},
			];
		}),
	];
}

/**
 * Reads a file as an input.
 *
 * @param path - The path
 * @param base - The directory that it is named from
 * @returns The file
 */
export function readSource(path: string, base: string): SourceFile {
	return { name: nameOf(path, base), path, source: readFileSync(path, 'utf8') };
}

/**
 * Tells a file that `@markuplint/jsx-parser` parses.
 *
 * @param path - A path
 * @returns `true` for a script; a file of another language has a parser of its own
 */
export function hasJsxParser(path: string): boolean {
	return SCRIPT.test(path);
}

/** The files of the languages besides {@link SCRIPT} that can be recorded. */
const TEMPLATE = /\.(?:vue|svelte|astro|mdx)$/;

/**
 * Tells a file whose language is recorded.
 *
 * @param path - A path
 * @returns `true` for a file in one of the languages that is not a declaration file
 */
export function isRecorded(path: string): boolean {
	return (SCRIPT.test(path) || TEMPLATE.test(path)) && !/\.d\.[cm]?ts$/.test(path);
}
