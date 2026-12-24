import type { Config } from '../types.js';
import type { MLEngine } from 'markuplint';
import type { CodeAction, CodeActionKind, PublishDiagnosticsParams } from 'vscode-languageserver';

import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';

import { loadSuppressions } from './suppression-support.js';
import * as v2 from './v2.js';
import * as v3 from './v3.js';
import * as v4 from './v4.js';
import * as v5 from './v5.js';

vi.mock('./suppression-support.js', () => ({
	loadSuppressions: vi.fn(() => Promise.resolve(null)),
	applySuppressionsToViolations: vi.fn(),
}));

type Listener = (...args: readonly unknown[]) => void;

class FakeFile {
	code: string;

	constructor(code: string) {
		this.code = code;
	}

	setCode(code: string) {
		this.code = code;
	}
}

/**
 * An engine whose lint takes until {@link finishLint}, and reports the text that it lints as the rule of its only
 * violation, which it fixes.
 */
class FakeEngine {
	static instances: FakeEngine[] = [];

	static toMLFile({ sourceCode }: { readonly sourceCode: string }) {
		return Promise.resolve(new FakeFile(sourceCode));
	}

	/** `null` as long as there is nothing to lint with: the configuration does not load, or excludes the file */
	text: string | null;
	readonly close = vi.fn(() => Promise.resolve());
	readonly setCode = vi.fn((code: string) => {
		this.text &&= code;
		return Promise.resolve();
	});
	readonly #file: FakeFile;
	readonly #listeners: { readonly event: string; readonly listener: Listener }[] = [];
	#endOfLint: PromiseWithResolvers<void> | null = null;

	constructor(file: FakeFile) {
		FakeEngine.instances.push(this);
		this.#file = file;
		this.text = file.code;
	}

	on(event: string, listener: Listener) {
		this.#listeners.push({ event, listener });
	}

	exec() {
		this.#endOfLint = Promise.withResolvers();
		return this.#endOfLint.promise;
	}

	async finishLint() {
		this.emitResult();
		this.#endOfLint!.resolve();
		await flush();
	}

	async failLint(error: unknown) {
		this.#endOfLint!.reject(error);
		await flush();
	}

	/** The lint that the engine runs by itself when the configuration changes */
	emitResult() {
		this.text ??= this.#file.code;
		const fix = { edits: [{ range: [0, 0], text: `fix of ${this.text}` }] };
		const violation = { ruleId: this.text, severity: 'error', message: 'a', line: 1, col: 1, raw: '', fix };
		for (const { listener } of this.#listeners.filter(({ event }) => event === 'lint')) {
			listener('/index.html', this.text, [violation], `fixed ${this.text}`, null, null);
		}
	}
}

const FakeMLEngine = FakeEngine as unknown as typeof MLEngine;

const root = path.join(os.tmpdir(), 'markuplint-language-server-edit');
const config: Config = { enable: true, debug: false, hover: { accessibility: { enable: true } } };
const log = vi.fn();
const noop = vi.fn();
const send = vi.fn<(params: PublishDiagnosticsParams) => void>();
const onError = vi.fn();

/** What is the same for the engine of every version; v2 alone publishes a result as soon as it has it */
const handlers = [
	{
		version: 2,
		firstResult: ['opened'],
		open: (doc: TextDocument, Engine = FakeMLEngine) =>
			v2.onDidOpen(doc, Engine, config, 'en', send, onError, root, log),
		change: (doc: TextDocument) => v2.onDidChangeContent(doc, onError),
		close: (doc: TextDocument) => v2.onDidClose(doc.uri),
	},
	{
		version: 3,
		firstResult: [],
		open: (doc: TextDocument, Engine = FakeMLEngine) =>
			v3.onDidOpen(doc, Engine, config, 'en', log, noop, send, onError, root),
		change: (doc: TextDocument) => v3.onDidChangeContent(doc, log, onError),
		close: (doc: TextDocument) => v3.onDidClose(doc.uri),
	},
	{
		version: 4,
		firstResult: [],
		open: (doc: TextDocument, Engine = FakeMLEngine) =>
			v4.onDidOpen(doc, Engine, config, 'en', log, noop, send, onError, root),
		change: (doc: TextDocument) => v4.onDidChangeContent(doc, log, onError),
		close: (doc: TextDocument) => v4.onDidClose(doc.uri),
	},
	{
		version: 5,
		firstResult: [],
		open: (doc: TextDocument, Engine = FakeMLEngine) =>
			v5.onDidOpen(doc, Engine, config, 'en', log, noop, send, onError, root),
		change: (doc: TextDocument) => v5.onDidChangeContent(doc, log, onError),
		close: (doc: TextDocument) => v5.onDidClose(doc.uri),
	},
] as const;

function createDocument(name = 'index.html') {
	return TextDocument.create(pathToFileURL(path.join(root, name)).href, 'html', 1, 'opened');
}

function flush() {
	return vi.advanceTimersByTimeAsync(0);
}

function wait(ms: number) {
	return vi.advanceTimersByTimeAsync(ms);
}

const cleanups: (() => Promise<void>)[] = [];

/** The texts whose results were published, in order */
function published(doc: TextDocument) {
	return send.mock.calls
		.filter(([{ uri }]) => uri === doc.uri)
		.map(([{ diagnostics }]) => diagnostics.map(({ code }) => code).join(','));
}

beforeEach(() => {
	FakeEngine.instances = [];
	vi.useFakeTimers();
	vi.spyOn(console, 'log').mockImplementation(() => {});
});

// Also after a test that fails, as the handlers would take the next document for one that is open already
afterEach(async () => {
	for (const cleanup of cleanups.splice(0)) {
		await cleanup();
	}
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

describe.each(handlers)('v$version', ({ version, firstResult, change, close, ...handler }) => {
	function open(doc: TextDocument) {
		cleanups.push(() => close(doc));
		return handler.open(doc);
	}

	function edit(doc: TextDocument, text: string) {
		TextDocument.update(doc, [{ text }], doc.version + 1);
		change(doc);
	}

	async function openAndGetEngine(doc: TextDocument) {
		await open(doc);
		return FakeEngine.instances.at(-1)!;
	}

	test('publishes the result of the text that was opened', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['opened']);
	});

	test('an edit before the engine exists', async () => {
		const file = Promise.withResolvers<FakeFile>();
		vi.spyOn(FakeEngine, 'toMLFile').mockReturnValueOnce(file.promise);
		const doc = createDocument();
		const opening = open(doc);
		edit(doc, 'edited');
		await wait(300);
		file.resolve(new FakeFile('opened'));
		await opening;
		await FakeEngine.instances[0]!.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['edited']);
	});

	test.each([
		['ends before the wait for more edits', 100],
		['ends after the wait for more edits', 500],
	])('an edit during the first lint, which %s', async (_, duration) => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		edit(doc, 'edited');
		await wait(duration);
		await engine.finishLint();
		await wait(300);
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['edited']);
	});

	test('the text of an edit is not given to the engine while it lints', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		edit(doc, 'edited');
		await wait(300);
		expect(engine.setCode).not.toHaveBeenCalled();
		await engine.finishLint();
		expect(engine.setCode.mock.calls).toStrictEqual([['edited']]);
	});

	test('an edit between a result and its publishing', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(100);
		edit(doc, 'edited');
		await wait(300);
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual([...firstResult, 'edited']);
	});

	test('an edit while the engine takes the text of the one before', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(300);
		const taking = Promise.withResolvers<void>();
		engine.setCode.mockReturnValueOnce(taking.promise);
		edit(doc, 'edited');
		await wait(300);
		edit(doc, 'edited again');
		taking.resolve();
		await wait(300);
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['opened', 'edited again']);
	});

	test('two documents opened at once', async () => {
		const [a, b] = [createDocument('a.html'), createDocument('b.html')];
		const engineOfA = await openAndGetEngine(a);
		const engineOfB = await openAndGetEngine(b);
		await engineOfA.finishLint();
		await wait(100);
		await engineOfB.finishLint();
		await wait(300);
		expect([published(a), published(b)]).toStrictEqual([['opened'], ['opened']]);
	});

	test('two documents edited one right after the other', async () => {
		const [a, b] = [createDocument('a.html'), createDocument('b.html')];
		const engineOfA = await openAndGetEngine(a);
		const engineOfB = await openAndGetEngine(b);
		await engineOfA.finishLint();
		await engineOfB.finishLint();
		await wait(300);
		edit(a, 'edited a');
		await wait(100);
		edit(b, 'edited b');
		await wait(300);
		await engineOfA.finishLint();
		await engineOfB.finishLint();
		await wait(300);
		expect([published(a), published(b)]).toStrictEqual([
			['opened', 'edited a'],
			['opened', 'edited b'],
		]);
	});

	test('an edit while the engine has nothing to lint with, which it gets later', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		engine.text = null;
		edit(doc, 'edited');
		await engine.failLint(new Error('The configuration does not load'));
		await wait(300);
		engine.emitResult();
		await wait(300);
		expect(published(doc)).toStrictEqual(['edited']);
	});

	test.each([
		['has nothing to lint with', null],
		['lints the text before', 'opened'],
	])('an edit whose text the engine fails to take, and then %s', async (_, text) => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(300);
		engine.text = text;
		engine.setCode.mockRejectedValueOnce(new Error('Parser module "x" is not found.'));
		edit(doc, 'edited');
		await wait(300);
		engine.emitResult();
		await flush();
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['opened', 'edited']);
		expect(engine.setCode.mock.calls).toStrictEqual([['edited'], ['edited']]);
		expect(onError).not.toHaveBeenCalled();
	});

	test('closed while an edit waits for the lint that runs', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		edit(doc, 'edited');
		await wait(300);
		await close(doc);
		await engine.finishLint();
		await wait(300);
		expect(engine.setCode).not.toHaveBeenCalled();
		expect(published(doc)).toStrictEqual([]);
	});

	test('closed while the engine takes the text of an edit', async () => {
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		const taking = Promise.withResolvers<void>();
		engine.setCode.mockReturnValueOnce(taking.promise);
		edit(doc, 'edited');
		await wait(300);
		await engine.finishLint();
		const exec = vi.spyOn(engine, 'exec');
		await close(doc);
		taking.resolve();
		await wait(300);
		expect(exec).not.toHaveBeenCalled();
		expect(published(doc)).toStrictEqual([]);
	});

	test('a lint that fails is told once, and leaves no rejection that ends the server', async () => {
		const rejected = vi.fn();
		process.on('unhandledRejection', rejected);
		cleanups.push(() => Promise.resolve(void process.off('unhandledRejection', rejected)));
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		const error = new Error('Parser module "x" is not found.');
		await engine.failLint(error);
		vi.useRealTimers();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(onError.mock.calls).toStrictEqual([[error]]);
		if (version > 2) {
			expect(log).toHaveBeenCalledWith('Error: Parser module "x" is not found.', 'error');
		}
		expect(rejected).not.toHaveBeenCalled();
	});
});

describe('v5', () => {
	async function openAndGetEngine(doc: TextDocument) {
		cleanups.push(() => v5.onDidClose(doc.uri));
		await v5.onDidOpen(doc, FakeMLEngine, config, 'en', log, noop, send, onError, root);
		return FakeEngine.instances[0]!;
	}

	function edit(doc: TextDocument, text: string) {
		TextDocument.update(doc, [{ text }], doc.version + 1);
		v5.onDidChangeContent(doc, log, onError);
	}

	test('an edit while the suppressions of a result are loading', async () => {
		const suppressions = Promise.withResolvers<null>();
		vi.mocked(loadSuppressions).mockReturnValueOnce(suppressions.promise);
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(300);
		edit(doc, 'edited');
		suppressions.resolve(null);
		await wait(300);
		await engine.finishLint();
		await wait(300);
		expect(published(doc)).toStrictEqual(['edited']);
	});

	test('a newer result while the suppressions of the one before are loading', async () => {
		const suppressions = Promise.withResolvers<null>();
		vi.mocked(loadSuppressions).mockReturnValueOnce(suppressions.promise);
		const doc = createDocument();
		const engine = await openAndGetEngine(doc);
		await engine.finishLint();
		await wait(300);
		engine.emitResult();
		await wait(300);
		suppressions.resolve(null);
		await flush();
		expect(published(doc)).toStrictEqual(['opened']);
	});

	test('a fatal error while the suppressions are loading is an unhandled rejection, which ends the server', async () => {
		const rejected = vi.fn();
		process.on('unhandledRejection', rejected);
		cleanups.push(() => Promise.resolve(void process.off('unhandledRejection', rejected)));
		const error = new TypeError('a');
		vi.mocked(loadSuppressions).mockRejectedValueOnce(error);
		const engine = await openAndGetEngine(createDocument());
		await engine.finishLint();
		await wait(300);
		vi.useRealTimers();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(rejected.mock.calls.map(([reason]) => reason)).toStrictEqual([error]);
	});

	describe('the code actions', () => {
		function request(doc: TextDocument, only?: CodeActionKind[]) {
			const violation = { range: { start: doc.positionAt(0), end: doc.positionAt(0) }, message: 'a' };
			return v5.onCodeAction({
				textDocument: { uri: doc.uri },
				range: violation.range,
				context: { diagnostics: [{ ...violation, data: { violationIndex: 0 } }], only },
			});
		}

		function getNewTexts(actions: readonly CodeAction[], doc: TextDocument) {
			return actions.map(({ kind, edit }) => [kind, edit!.changes![doc.uri]!.map(({ newText }) => newText)]);
		}

		test.each([['source.fixAll.markuplint'], ['source.fixAll'], ['source']])(
			'asked for by the kind "%s" right after an edit are those of the edited text, at once',
			async kind => {
				const doc = createDocument();
				const engine = await openAndGetEngine(doc);
				await engine.finishLint();
				await wait(300);
				edit(doc, 'edited');
				const actions = request(doc, [kind]);
				await flush();
				await engine.finishLint();
				expect(getNewTexts(await actions, doc)).toStrictEqual([['source.fixAll.markuplint', ['fixed edited']]]);
				expect(published(doc)).toStrictEqual(['opened', 'edited']);
				await wait(600);
				expect(published(doc)).toStrictEqual(['opened', 'edited']);
				expect(engine.setCode).toHaveBeenCalledTimes(1);
			},
		);

		test('asked for on save during the first lint are those of its result', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			const actions = request(doc, ['source.fixAll']);
			await flush();
			await engine.finishLint();
			expect(getNewTexts(await actions, doc)).toStrictEqual([['source.fixAll.markuplint', ['fixed opened']]]);
		});

		test('asked for on save are those of a newer result that comes while the first one is published', async () => {
			const suppressions = Promise.withResolvers<null>();
			vi.mocked(loadSuppressions).mockReturnValueOnce(suppressions.promise);
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			const actions = request(doc, ['source.fixAll']);
			await flush();
			await engine.finishLint();
			engine.emitResult();
			suppressions.resolve(null);
			expect(getNewTexts(await actions, doc)).toStrictEqual([['source.fixAll.markuplint', ['fixed opened']]]);
			expect(published(doc)).toStrictEqual(['opened']);
		});

		test('asked for on save are none when another edit follows', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			await engine.finishLint();
			await wait(300);
			edit(doc, 'edited');
			const actions = request(doc, ['source.fixAll']);
			await flush();
			edit(doc, 'edited again');
			await engine.finishLint();
			expect(await actions).toStrictEqual([]);
		});

		test('asked for by the cursor right after an edit are none, and do not hurry the lint', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			await engine.finishLint();
			await wait(300);
			edit(doc, 'edited');
			expect(await request(doc)).toStrictEqual([]);
			expect(await request(doc, ['quickfix'])).toStrictEqual([]);
			expect(engine.setCode).not.toHaveBeenCalled();
		});

		test('asked for without an edit are the fix of the diagnostic and that of the document', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			await engine.finishLint();
			await wait(300);
			const expected = [
				['quickfix', ['fix of opened']],
				['source.fixAll.markuplint', ['fixed opened']],
			];
			expect(getNewTexts(await request(doc), doc)).toStrictEqual(expected);
			expect(getNewTexts(await request(doc, ['quickfix', 'source.fixAll']), doc)).toStrictEqual(expected);
		});
	});
});

/** The engine of a markuplint before v5 lints by a method of its own when the configuration changes */
describe.each(handlers.filter(({ version }) => version < 5))(
	'a change of the configuration in v$version',
	({ open, change, close }) => {
		class WatchingEngine extends FakeEngine {
			readonly changing: PromiseWithResolvers<void>[] = [];
			#watchers: ((filePath: string) => Promise<void>)[] = [];

			constructor(file: FakeFile) {
				super(file);
				this.watchMode(true);
			}

			onChange(_filePath: string) {
				const change = Promise.withResolvers<void>();
				this.changing.push(change);
				return change.promise;
			}

			watchMode(enable: boolean) {
				this.#watchers = enable ? [...this.#watchers, this.onChange.bind(this)] : [];
			}

			changeConfig() {
				for (const watcher of this.#watchers) {
					void watcher('.markuplintrc');
				}
				return flush();
			}
		}

		async function openAndGetEngine(doc: TextDocument) {
			cleanups.push(() => close(doc));
			await open(doc, WatchingEngine as unknown as typeof MLEngine);
			return FakeEngine.instances[0] as WatchingEngine;
		}

		test('whose lint fails is told, and leaves no rejection that ends the server', async () => {
			const rejected = vi.fn();
			process.on('unhandledRejection', rejected);
			cleanups.push(() => Promise.resolve(void process.off('unhandledRejection', rejected)));
			const engine = await openAndGetEngine(createDocument());
			await engine.finishLint();
			const error = new Error('Parser module "x" is not found.');
			await engine.changeConfig();
			engine.changing[0]!.reject(error);
			vi.useRealTimers();
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(onError.mock.calls).toStrictEqual([[error]]);
			expect(rejected).not.toHaveBeenCalled();
		});

		test('waits for the lint that runs, and an edit waits for it', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			await engine.changeConfig();
			expect(engine.changing).toHaveLength(0);
			await engine.finishLint();
			expect(engine.changing).toHaveLength(1);
			TextDocument.update(doc, [{ text: 'edited' }], 2);
			change(doc);
			await wait(300);
			expect(engine.setCode).not.toHaveBeenCalled();
			engine.changing[0]!.resolve();
			await flush();
			expect(engine.setCode.mock.calls).toStrictEqual([['edited']]);
		});

		test('is not linted when the document is closed before its turn', async () => {
			const doc = createDocument();
			const engine = await openAndGetEngine(doc);
			await engine.changeConfig();
			await close(doc);
			await engine.finishLint();
			expect(engine.changing).toHaveLength(0);
		});
	},
);

describe.each([
	{ version: 4, handler: v4 },
	{ version: 5, handler: v5 },
])('the fix state of v$version', ({ handler }) => {
	test('is dropped by an edit, as its positions are those of the text before', async () => {
		const doc = createDocument();
		cleanups.push(() => handler.onDidClose(doc.uri));
		await handler.onDidOpen(doc, FakeMLEngine, config, 'en', log, noop, send, onError, root);
		const engine = FakeEngine.instances[0]!;
		await engine.finishLint();
		await wait(300);
		expect(handler.getFixState(doc.uri)?.sourceCode).toBe('opened');
		TextDocument.update(doc, [{ text: 'edited' }], 2);
		handler.onDidChangeContent(doc, log, onError);
		expect(handler.getFixState(doc.uri)).toBeUndefined();
		await wait(300);
		await engine.finishLint();
		await wait(300);
		expect(handler.getFixState(doc.uri)?.sourceCode).toBe('edited');
	});
});
