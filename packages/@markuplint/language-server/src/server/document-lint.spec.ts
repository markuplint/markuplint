import type { MLEngine } from 'markuplint';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';

import { DocumentLint } from './document-lint.js';

const log = vi.fn();
const onError = vi.fn();

function createLint() {
	const listeners: (() => void)[] = [];
	const engine = {
		on: (_event: 'lint', listener: () => void) => void listeners.push(listener),
		emitResult() {
			for (const listener of listeners) {
				listener();
			}
		},
		exec: vi.fn(() => Promise.resolve(null)),
		setCode: vi.fn((_code: string) => Promise.resolve()),
		close: vi.fn(() => Promise.resolve()),
	};
	const file = { setCode: vi.fn((_code: string) => {}) };
	const document = TextDocument.create('file:///index.html', 'html', 1, 'a');
	return { engine, file, lint: new DocumentLint(engine as unknown as MLEngine, file as never, document), document };
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

describe('lintLater', () => {
	test('lints once for edits that follow one another, with the text of the last one', async () => {
		const { engine, file, lint, document } = createLint();
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(200);
		TextDocument.update(document, [{ text: 'b' }], 2);
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(299);
		expect(engine.setCode).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(engine.setCode.mock.calls).toStrictEqual([['b']]);
		expect(file.setCode.mock.calls).toStrictEqual([['b']]);
		expect(engine.exec).toHaveBeenCalledTimes(1);
	});

	test('is outdated until the engine has the text', async () => {
		const { engine, lint } = createLint();
		const taking = Promise.withResolvers<void>();
		engine.setCode.mockReturnValueOnce(taking.promise);
		expect(lint.isResultOutdated).toBe(false);
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(300);
		expect(lint.isResultOutdated).toBe(true);
		taking.resolve();
		await vi.advanceTimersByTimeAsync(0);
		expect(lint.isResultOutdated).toBe(false);
	});

	test.each([
		['an error', Object.assign(new Error('a'), { stack: 'Error: a\n    at b' }), 'Error: a\n    at b'],
		[
			'a fatal error',
			Object.assign(new TypeError('a'), { stack: 'TypeError: a\n    at b' }),
			'TypeError: a\n    at b',
		],
		['an error without a stack', Object.assign(new Error('a'), { stack: undefined }), 'a'],
		['what is not an error', 'a', 'UnknownError: a'],
	])('logs %s of an engine that does not take the text, and does not lint', async (_, error, cause) => {
		const { engine, file, lint } = createLint();
		engine.setCode.mockRejectedValueOnce(error);
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(300);
		expect(log.mock.calls).toStrictEqual([[`Failed to take the edit of file:///index.html: ${cause}`, 'error']]);
		expect(file.setCode).not.toHaveBeenCalled();
		expect(engine.exec).not.toHaveBeenCalled();
		expect(onError).not.toHaveBeenCalled();
		expect(lint.isResultOutdated).toBe(true);
	});

	test('gives the text again at the next result of an engine that did not take it, and at none after that', async () => {
		const { engine, lint } = createLint();
		engine.setCode.mockRejectedValueOnce(new Error('a')).mockRejectedValueOnce(new Error('b'));
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(300);
		for (const [times, isOutdated] of [
			[2, true],
			[3, false],
			[3, false],
		] as const) {
			engine.emitResult();
			await vi.advanceTimersByTimeAsync(0);
			expect(engine.setCode).toHaveBeenCalledTimes(times);
			expect(lint.isResultOutdated).toBe(isOutdated);
		}
		expect(engine.exec).toHaveBeenCalledTimes(1);
	});

	test('does not hurry an edit that waits when a result comes', async () => {
		const { engine, lint } = createLint();
		engine.setCode.mockRejectedValueOnce(new Error('a'));
		lint.lintLater(log, onError);
		await vi.advanceTimersByTimeAsync(300);
		lint.lintLater(log, onError);
		engine.emitResult();
		await vi.advanceTimersByTimeAsync(299);
		expect(engine.setCode).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(engine.setCode).toHaveBeenCalledTimes(2);
	});
});

test('two edits while the engine takes the text of the one before are given to it one after the other', async () => {
	const { engine, lint, document } = createLint();
	const taking = Promise.withResolvers<void>();
	engine.setCode.mockReturnValueOnce(taking.promise);
	lint.lintLater(log, onError);
	await vi.advanceTimersByTimeAsync(300);
	TextDocument.update(document, [{ text: 'b' }], 2);
	lint.lintLater(log, onError);
	await vi.advanceTimersByTimeAsync(300);
	expect(engine.setCode.mock.calls).toStrictEqual([['a']]);
	taking.resolve();
	await vi.advanceTimersByTimeAsync(0);
	expect(engine.setCode.mock.calls).toStrictEqual([['a'], ['b']]);
});

describe('an error that the handler of errors throws', () => {
	const rejected = vi.fn();

	beforeEach(() => {
		vi.useRealTimers();
		process.on('unhandledRejection', rejected);
	});

	afterEach(() => {
		process.off('unhandledRejection', rejected);
	});

	test('is an unhandled rejection, even when something waits for the lint', async () => {
		const { engine, lint } = createLint();
		const error = new TypeError('a');
		engine.exec.mockRejectedValueOnce(error);
		onError.mockImplementationOnce((reason: unknown) => {
			throw reason;
		});
		lint.start(log, onError);
		await lint.flush();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(rejected.mock.calls.map(([reason]) => reason)).toStrictEqual([error]);
	});

	test('is an unhandled rejection in a task that publishes, even when something waits for it', async () => {
		const { lint } = createLint();
		const error = new TypeError('a');
		lint.publish(() => Promise.reject(error));
		await lint.flush();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(rejected.mock.calls.map(([reason]) => reason)).toStrictEqual([error]);
	});
});

describe('publish', () => {
	test('runs the task of the last result alone', async () => {
		const { lint } = createLint();
		const [first, second] = [vi.fn(), vi.fn()];
		lint.publish(first);
		await vi.advanceTimersByTimeAsync(200);
		lint.publish(second);
		await vi.advanceTimersByTimeAsync(300);
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
	});

	test.each([
		['nothing', () => {}, true],
		['a newer result', (lint: DocumentLint) => lint.publish(() => {}), false],
		['an edit', (lint: DocumentLint) => lint.lintLater(log, onError), false],
		['the closing of the document', (lint: DocumentLint) => void lint.close(), false],
	])('tells the task whether its result is the latest one still after %s', async (_, follow, expected) => {
		const { lint } = createLint();
		let isLatest = () => false;
		lint.publish(fn => {
			isLatest = fn;
		});
		await vi.advanceTimersByTimeAsync(300);
		follow(lint);
		expect(isLatest()).toBe(expected);
	});
});

describe('flush', () => {
	test('publishes the result that waits at once, and once', async () => {
		const { lint } = createLint();
		const task = vi.fn();
		lint.publish(task);
		await lint.flush();
		expect(task).toHaveBeenCalledTimes(1);
		await lint.flush();
		await vi.advanceTimersByTimeAsync(300);
		expect(task).toHaveBeenCalledTimes(1);
	});

	test('waits for a result that is being published', async () => {
		const { lint } = createLint();
		const publishing = Promise.withResolvers<void>();
		lint.publish(() => publishing.promise);
		await vi.advanceTimersByTimeAsync(300);
		const flushed = vi.fn();
		void lint.flush().then(flushed);
		await vi.advanceTimersByTimeAsync(0);
		expect(flushed).not.toHaveBeenCalled();
		publishing.resolve();
		await vi.advanceTimersByTimeAsync(0);
		expect(flushed).toHaveBeenCalledTimes(1);
	});

	test('resolves when nothing waits, also after the document is closed', async () => {
		const { lint } = createLint();
		await expect(lint.flush()).resolves.toBeUndefined();
		await lint.close();
		await expect(lint.flush()).resolves.toBeUndefined();
	});
});

test('close: closes the engine, and every result from then on is outdated', async () => {
	const { engine, lint } = createLint();
	await lint.close();
	expect(engine.close).toHaveBeenCalledTimes(1);
	expect(lint.isResultOutdated).toBe(true);
});
