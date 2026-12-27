/**
 * Reads the jobs and the blocks of a workflow of `.github/workflows/`, for the specs that hold the workflows to a policy.
 *
 * The specs read the files as text, because the repository has no YAML parser at the root. A spec takes the end of a job,
 * a step or a key from here and does not look for it by itself: one that reads the lines of another job passes on them,
 * and nothing shows that its policy is not checked. For the same reason a form that is not read here throws, instead of
 * being left out.
 *
 * The indentation is taken from the file, as its amount says nothing about the content.
 *
 * @see https://yaml.org/spec/1.2.2/#61-indentation-spaces
 * @module
 */

/** A key, or an item of a list, with what belongs to it. */
export interface Block {
	/** The number, from 1, of the line in the file before the first of `lines`: that of the key, for a key. */
	readonly line: number;
	/**
	 * The text after the key on its line, without a comment, an anchor or a null. It can be the start of a value that goes
	 * on in `lines`: {@link readValue} throws on that.
	 */
	readonly value: string;
	/** The lines below the key, as they are in the file. Those of an item start with the line of its dash. */
	readonly lines: readonly string[];
}

const KEY = /^ *(?:'([^']+)'|"([^"\\]+)"|([\w-]+))[ \t]*:(?:[ \t](.*))?$/;
const ITEM = /^\s*-(?:\s|$)/;
/** Not a value with an escape (`"\n"`), which is not read here: it is left to throw. */
const QUOTED = /^(?:'(?:[^']|'')*'|"[^"\\]*")/;
/** What a plain scalar does not start with, and a `: `, which makes a mapping of it. */
const NOT_PLAIN = /^(?:[[\]{},#&*!|>'"%@`]|[-?:](?:\s|$))|:(?:\s|$)/;

const indentOf = (line: string) => /^ */.exec(line)![0].length;
const isContent = (line: string) => !/^\s*(?:#|$)/.test(line);

function withoutComment(text: string): string {
	const trimmed = text.trim();
	const quoted = QUOTED.exec(trimmed)?.[0] ?? '';
	return quoted + trimmed.slice(quoted.length).replace(/(?:^|\s+)#.*$/, '');
}

/** The lines after the one at `index` up to the last that `belongs`, when only comments and blank lines are between. */
function linesAfter(lines: readonly string[], index: number, belongs: (line: string) => boolean): readonly string[] {
	const rest = lines.slice(index + 1);
	let length = 0;
	for (const [offset, line] of rest.entries()) {
		if (line.trim() !== '' && belongs(line)) {
			length = offset + 1;
		} else if (isContent(line)) {
			break;
		}
	}
	return rest.slice(0, length);
}

/**
 * The lines below a key. A list at the indentation of its key belongs to it. A comment or a blank line ends nothing, and
 * those that stand between the last line of the key and the next key are left out.
 *
 * @param lines - The lines that hold the key
 * @param index - The index of the line of the key
 * @returns The lines, as they are in the file
 * @see https://yaml.org/spec/1.2.2/#823-block-nodes
 */
export function linesBelow(lines: readonly string[], index: number): readonly string[] {
	const indent = /^ *(?:- +)*/.exec(lines[index]!)![0].length;
	return linesAfter(lines, index, line => indentOf(line) > indent || (indentOf(line) === indent && ITEM.test(line)));
}

function assertBlock({ line, value }: Block): void {
	if (value !== '') {
		throw new Error(`${line}: \`${value}\` is not written as a block`);
	}
}

/**
 * The entries of a mapping that is written as a block.
 *
 * @param block - The key that holds the mapping, or the item of a list that is one
 * @returns The entries by their key, in the order of the file
 */
export function readEntries(block: Block): ReadonlyMap<string, Block> {
	const { lines } = block;
	if (/^\{\s*\}$/.test(block.value) && !lines.some(line => isContent(line))) {
		return new Map();
	}
	assertBlock(block);
	const entries = new Map<string, Block>();
	const indent = indentOf(lines.find(line => isContent(line)) ?? '');
	for (let index = 0; index < lines.length; index++) {
		const text = lines[index]!;
		if (!isContent(text)) {
			continue;
		}
		const line = block.line + 1 + index;
		const [, single, double, plain, value = ''] = KEY.exec(text) ?? [];
		const name = single ?? double ?? plain;
		if (name === undefined || indentOf(text) !== indent || entries.has(name)) {
			throw new Error(`${line}: \`${text.trim()}\` is not a new key of the mapping`);
		}
		const below = linesBelow(lines, index);
		const own = withoutComment(value)
			.replace(/^&\S+\s*/, '')
			.replace(/^(?:~|null)$/i, '');
		entries.set(name, { line, value: own, lines: below });
		index += below.length;
	}
	return entries;
}

/**
 * The items of a list that is written as a block.
 *
 * @param block - The key that holds the list
 * @returns The items. The dash of each is a space in its lines, so that one that is a mapping can be read as such.
 */
export function readItems(block: Block): readonly Block[] {
	assertBlock(block);
	const { lines } = block;
	const items: Block[] = [];
	const indent = indentOf(lines.find(line => isContent(line)) ?? '');
	for (let index = 0; index < lines.length; index++) {
		const text = lines[index]!;
		if (!isContent(text)) {
			continue;
		}
		if (indentOf(text) !== indent || !ITEM.test(text)) {
			throw new Error(`${block.line + 1 + index}: \`${text.trim()}\` is not an item of the list`);
		}
		const below = linesAfter(lines, index, line => indentOf(line) > indent);
		items.push({ line: block.line + index, value: '', lines: [text.replace('-', ' '), ...below] });
		index += below.length;
	}
	return items;
}

/**
 * A value of one line, without its quotes and its comment.
 *
 * @param text - The text of the value
 * @returns The value, which is empty when there is none
 */
export function readScalar(text: string): string {
	const value = withoutComment(text);
	if (value !== '' && QUOTED.exec(value)?.[0] === value) {
		return value.startsWith("'") ? value.slice(1, -1).replaceAll("''", "'") : value.slice(1, -1);
	}
	if (NOT_PLAIN.test(value)) {
		throw new Error(`\`${value}\` is not a scalar of one line`);
	}
	return value;
}

function assertOneLine({ line, value, lines }: Block): void {
	if (lines.some(text => isContent(text))) {
		throw new Error(`${line}: \`${value}\` goes on below`);
	}
}

/**
 * The value of a key that is written on the line of the key.
 *
 * @param block - The key
 * @returns The value without its quotes, which is empty when there is none
 */
export function readValue(block: Block): string {
	assertOneLine(block);
	return readScalar(block.value);
}

/**
 * The values that a key has: one value, or a list in the flow form (`[a, b]`, on one line) or the block form.
 *
 * @param block - The key
 * @returns The values
 */
export function readList(block: Block): readonly string[] {
	const { value } = block;
	if (value === '') {
		return readItems(block).map(item => {
			const content = item.lines.filter(text => isContent(text));
			if (content.length > 1) {
				throw new Error(`${item.line + 1}: the item is not a scalar of one line`);
			}
			return readScalar(content[0] ?? '');
		});
	}
	assertOneLine(block);
	const flow = /^\[(.*)\]$/.exec(value)?.[1];
	return flow === undefined
		? [readScalar(value)]
		: flow
				.split(',')
				.map(text => readScalar(text))
				.filter(text => text !== '');
}

/**
 * The keys at the top level of a workflow.
 *
 * @param source - The text of the file
 * @returns The entries by their key
 * @see https://yaml.org/spec/1.2.2/#54-line-break-characters
 */
export function readTopLevel(source: string): ReadonlyMap<string, Block> {
	// A line break in YAML as well, by which a key would be hidden in the value of the one before it
	if (/\r(?!\n)/.test(source)) {
		throw new Error('a carriage return without a line feed');
	}
	return readEntries({ line: 0, value: '', lines: source.split(/\r?\n/) });
}

/**
 * What starts a workflow, in any form that GitHub takes: `push`, `[push, pull_request]`, a list below the key, or a
 * mapping. Only the events of a mapping have lines of their own.
 *
 * @param source - The text of the file
 * @returns The events by their name
 * @see https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#on
 */
export function readTriggers(source: string): ReadonlyMap<string, Block> {
	const on = readTopLevel(source).get('on');
	if (!on) {
		throw new Error('no `on:` in the workflow');
	}
	if (on.value === '' && !ITEM.test(on.lines.find(line => isContent(line)) ?? '')) {
		return readEntries(on);
	}
	return new Map(readList(on).map(name => [name, { line: on.line, value: '', lines: [] }]));
}

/**
 * The jobs of a workflow. One ends at the key of the next one, and at the next key of the top level.
 *
 * @param source - The text of the file
 * @returns The jobs by their name, in the order of the file
 */
export function readJobs(source: string): ReadonlyMap<string, Block> {
	const jobs = readTopLevel(source).get('jobs');
	if (!jobs) {
		throw new Error('no `jobs:` in the workflow');
	}
	const entries = readEntries(jobs);
	for (const job of entries.values()) {
		assertBlock(job);
	}
	return entries;
}

/**
 * One job of a workflow.
 *
 * @param source - The text of the file
 * @param name - The key of the job
 * @returns The job
 */
export function readJob(source: string, name: string): Block {
	const job = readJobs(source).get(name);
	if (!job) {
		throw new Error(`no job \`${name}\` in the workflow`);
	}
	return job;
}

/**
 * The jobs that a job needs, in any form that GitHub takes: `a`, `[a, b]`, or a list below the key.
 *
 * @param job - The job
 * @returns The names of the jobs, of which there are none without the key
 * @see https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds
 */
export function readNeeds(job: Block): readonly string[] {
	const needs = readEntries(job).get('needs');
	return needs ? readList(needs) : [];
}
