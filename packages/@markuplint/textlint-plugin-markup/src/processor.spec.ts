import type { TextlintMessage } from '@textlint/types';

import { readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

import { createProject } from '../test/project.js';
import { MarkupProcessor } from './processor.js';

let project: string;
let file: string;

beforeAll(async () => {
	project = await createProject({
		'.markuplintrc.json': JSON.stringify({ parser: { '\\.[jt]sx$': '@markuplint/jsx-parser' } }),
	});
	file = path.join(project, 'a.tsx');
});

afterEach(() => {
	vi.restoreAllMocks();
});

afterAll(async () => {
	await rm(project, { recursive: true, force: true });
});

const SOURCE = 'const a = <p>一</p>;';
const SYNTAX_ERROR = 'const a = <p>一</div>;';

/** A diagnostic about the first character of the projected text. */
const message = {
	type: 'lint',
	ruleId: 'rule',
	message: 'message',
	severity: 2,
	index: 0,
	line: 1,
	column: 1,
	range: [0, 1],
	loc: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
} as const satisfies TextlintMessage;

test('reads HTML and JSX', () => {
	expect(new MarkupProcessor().availableExtensions()).toStrictEqual(['.html', '.jsx', '.tsx']);
});

test('tells textlint that it supports no fix', () => {
	expect(new MarkupProcessor().processor('.html').supportsAutofix).toBe(false);
});

test('the version of textlint that the error asks for is the lower bound of the peer', async () => {
	const { preProcess } = new MarkupProcessor().processor('.tsx');
	await preProcess(SOURCE, file);
	const manifest = JSON.parse(await readFile(path.resolve(import.meta.dirname, '../package.json'), 'utf8'));
	const lowerBound = manifest.peerDependencies.textlint.replace(/^\^/, '');
	await expect(preProcess(SOURCE, file)).rejects.toThrow(`Update textlint to ${lowerBound} or later`);
});

describe('the textlint that runs the plugin', () => {
	/** It calls `preProcess` as the kernel of textlint does, from a file of its package. */
	const READ = 'async (processor, ...args) => await processor.processor(".tsx").preProcess(...args);';

	async function readWith(version: string, type: 'commonjs' | 'module' = 'commonjs') {
		const kernel = `${version}/node_modules/@textlint/kernel`;
		const directory = await createProject({
			[`${kernel}/package.json`]: JSON.stringify({ name: '@textlint/kernel', version, type }),
			[`${kernel}/lib/src/textlint-kernel.js`]: `${type === 'module' ? 'export const read' : 'exports.read'} = ${READ}`,
		});
		try {
			const { read } = createRequire(import.meta.url)(
				path.join(directory, kernel, 'lib', 'src', 'textlint-kernel.js'),
			);
			return await read(new MarkupProcessor(), SOURCE, file);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	}

	test.each(['13.4.1', '16.1.4', '16.2.0'])(
		'%s is refused before it has a text, which it would replace the file with',
		async version => {
			await expect(readWith(version)).rejects.toThrow(`textlint ${version} `);
		},
	);

	test.each(['16.2.1', '16.2.10', '16.10.0', '17.0.0-next.0'])('%s is not', async version => {
		await expect(readWith(version)).resolves.toMatchObject({ text: '一' });
	});

	test('its version is read as well when it is an ES module', async () => {
		await expect(readWith('16.2.0', 'module')).rejects.toThrow('textlint 16.2.0 ');
		await expect(readWith('16.2.1', 'module')).resolves.toMatchObject({ text: '一' });
	});
});

describe('the options', () => {
	test.each([[{ partialTextRules: 'prh' }], [{ partialTextRules: [1] }], [{ partialTextRules: null }]])(
		'%j is refused, as it is not a list of rule ids',
		options => {
			expect(() => new MarkupProcessor(options)).toThrow('"partialTextRules" has to be a list of rule ids');
		},
	);

	test('an option that the plugin does not have is refused', () => {
		expect(() => new MarkupProcessor({ partialTextRule: ['prh'] })).toThrow(
			'The option "partialTextRule" is not known. The options are: partialTextRules',
		);
	});
});

describe('a run', () => {
	test('takes its two steps from two calls of processor, as textlint does', async () => {
		const processor = new MarkupProcessor();
		const { text } = await processor.processor('.tsx').preProcess(SOURCE, file);
		expect(text).toBe('一');

		const result = processor.processor('.tsx').postProcess([message], file);
		expect(result.filePath).toBe(file);
		expect(result.messages.map(({ index }) => index)).toStrictEqual([SOURCE.indexOf('一')]);
	});

	test('counts the positions without a byte order mark, as textlint does', async () => {
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		await preProcess(`\uFEFF${SOURCE}`, file);
		expect(postProcess([message], file).messages.map(({ index }) => index)).toStrictEqual([SOURCE.indexOf('一')]);
	});

	test('has the character of a byte order mark in the text where it is not one', async () => {
		const { preProcess } = new MarkupProcessor().processor('.html');
		expect((await preProcess('<p>一\uFEFF二</p>', file)).text).toBe('一\uFEFF二');
	});

	test('can be of a text without a path, which is read by its extension in the current directory', async () => {
		vi.spyOn(process, 'cwd').mockReturnValue(project);
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		expect((await preProcess(SOURCE)).text).toBe('一');
		expect(postProcess([message])).toMatchObject({
			messages: [{ index: SOURCE.indexOf('一') }],
			filePath: '<markup>',
		});
	});
});

describe('an instance', () => {
	test('refuses another text than the one it has read', async () => {
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		await preProcess(SOURCE, file);
		await expect(preProcess('一', file)).rejects.toThrow('only lints');
		postProcess([], file);
		await expect(preProcess('一', file)).rejects.toThrow('only lints');
	});

	test('refuses a text while it reads another, which goes on', async () => {
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		const first = preProcess(SOURCE, file);
		await expect(preProcess('const a = <p>二</p>;', file)).rejects.toThrow('only lints');
		expect(() => postProcess([message], file)).toThrow('preProcess');
		expect((await first).text).toBe('一');
		expect(postProcess([message], file).messages).toHaveLength(1);
	});

	test('takes the diagnostics of the text in more than one part', async () => {
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		await preProcess(SOURCE, file);
		const first = postProcess([message], file);
		expect(first.messages).toHaveLength(1);
		expect(postProcess([message], file)).toStrictEqual(first);
	});

	test('takes no diagnostics of a text that it could not read, but another text', async () => {
		const { preProcess, postProcess } = new MarkupProcessor().processor('.tsx');
		await expect(preProcess(SYNTAX_ERROR, file)).rejects.toThrow('cannot be read');
		expect(() => postProcess([], file)).toThrow('preProcess');
		expect((await preProcess(SOURCE, file)).text).toBe('一');
	});

	test('takes no diagnostics before a text', () => {
		expect(() => new MarkupProcessor().processor('.tsx').postProcess([], file)).toThrow('preProcess');
	});
});
