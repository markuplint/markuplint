import type { Log } from '../types.js';
import type { MLEngine } from 'markuplint';
import type { TextDocument } from 'vscode-languageserver-textdocument';

import path from 'node:path';

type MLFile = NonNullable<Awaited<ReturnType<typeof MLEngine.toMLFile>>>;
type MLEngineOptions = ConstructorParameters<typeof MLEngine>[1];
type OnError = (error: unknown) => void;

type PendingEdit = {
	/** Gives the text to the engine and lints it, unless that is done or another edit has followed */
	readonly lint: () => Promise<void>;
	/** Whether the engine failed to take the text */
	isRefused: boolean;
};

type PendingResult = {
	/** Publishes the result, once however often it is called, and resolves when it is published */
	readonly publish: () => Promise<void>;
	readonly timer: ReturnType<typeof setTimeout>;
};

/** How long to wait for one more edit before a lint, and again for a newer result before publishing one */
const DEBOUNCE_MS = 300;

/**
 * The linting of one open document: its engine, and what decides which results are published, so that the last ones
 * are those of the latest text. A client tells the server of an edit once, so an edit that is dropped here shows as
 * diagnostics at the old positions until the next one.
 *
 * - From an edit until the engine has the text of it, every result is of an older text ({@link isResultOutdated}).
 *   Comparing the text of a result with that of the document would not do: an engine that the text did not reach would
 *   then publish nothing at all.
 * - An edit and a result wait on a timer each, and each document has its own two. On a shared one, a result would drop the
 *   edit that waits, and a document what another one waits for.
 *
 * The engine is that of the markuplint in the user's project, which may be any version from v2 on. So nothing here
 * relies on what only some versions of `MLEngine` do, such as running one thing after another, which v5.1 is the first
 * to do.
 */
export class DocumentLint {
	/**
	 * Makes the engine of a document that was opened.
	 *
	 * @param document - The opened document
	 * @param filePath - The absolute path of the document
	 * @param workspace - The working directory the document belongs to; the base for config discovery
	 * @param Engine - The class of the engine, of the markuplint in the user's project
	 * @param options - The options of the engine
	 * @returns `null` when there is no such file
	 */
	static async open(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: TextDocument,
		filePath: string,
		workspace: string,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		Engine: typeof MLEngine,
		options: MLEngineOptions,
	) {
		const sourceCode = document.getText();
		// `name` must be the workspace-relative path (not just the basename), or
		// MLFile.path collapses subdirectory files to workspace-root + basename —
		// which breaks pretender import resolution, nested config discovery, and
		// excludeFiles/overrides glob matching for anything outside the workspace root.
		const name = path.relative(workspace, filePath);
		const file = await Engine.toMLFile({ sourceCode, name, workspace });
		if (!file) {
			return null;
		}

		const latestCode = document.getText();
		if (latestCode !== sourceCode) {
			// Edited while the file was being made. No edit has been handled yet, as there is no engine.
			file.setCode(latestCode);
		}
		return new DocumentLint(new Engine(file, options), file, document);
	}

	readonly engine: MLEngine;
	readonly #document: TextDocument;
	readonly #file: MLFile;
	#isClosed = false;
	/** The latest edit, until the engine has the text of it */
	#pendingEdit: PendingEdit | null = null;
	#pendingResult: PendingResult | null = null;
	/** Settles with the last of what the engine was told to do, and does not reject */
	#queue: Promise<void> = Promise.resolve();

	/**
	 * @param engine - The engine of the document
	 * @param file - The file that the engine was made with
	 * @param document - The document, which is read when a lint starts
	 */
	constructor(
		engine: MLEngine,
		file: MLFile,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: TextDocument,
	) {
		this.engine = engine;
		this.#file = file;
		this.#document = document;

		engine.on('lint', () => {
			// The engine lints again, after a change of the configuration for example, which may have mended what the text
			// failed on. Its result is of the text before, or tells that text's violations with the source of the new one.
			if (this.#pendingEdit?.isRefused) {
				void this.#pendingEdit.lint();
			}
		});
	}

	/**
	 * Whether a result that the engine gives now is not to be published: a newer one follows, or the document is closed.
	 */
	get isResultOutdated() {
		return this.#isClosed || this.#pendingEdit !== null;
	}

	/**
	 * Drops what waits, and closes the engine.
	 */
	async close() {
		this.#isClosed = true;
		this.#pendingEdit = null;
		this.#dropResult();
		await this.engine.close();
	}

	/**
	 * Lints the document for the first time.
	 *
	 * @param log - Logger for messages
	 * @param onError - Called with the error of a lint that fails, this one or one after a change of the configuration.
	 *   What it throws (a fatal error, see `createParserErrorHandler`) ends the process as an unhandled rejection.
	 */
	start(log: Log, onError: OnError) {
		this.#takeOverConfigChanges(log, onError);
		this.#queue = this.#exec(log, onError);
	}

	/**
	 * Lints the edited document once no other edit has followed for a while. When the engine fails to take the text, the
	 * diagnostics stay as they are, and the text is given again when the engine lints the next time.
	 *
	 * @param log - Logger for messages
	 * @param onError - Called with the error of a lint that fails, as that of {@link start} is
	 */
	lintLater(log: Log, onError: OnError) {
		this.#dropResult();
		const edit: PendingEdit = {
			lint: () =>
				this.#enqueue(async () => {
					if (this.#pendingEdit !== edit) {
						return;
					}

					const code = this.#document.getText();
					const isAccepted = await this.#giveToEngine(code, log);
					if (this.#pendingEdit !== edit) {
						return;
					}

					if (!isAccepted) {
						edit.isRefused = true;
						return;
					}
					this.#pendingEdit = null;

					// The engine of an earlier markuplint does not keep the text when it has nothing to lint with (the
					// configuration does not load, or excludes the file), and says nothing about it. When the
					// configuration changes, it lints what the file has.
					this.#file.setCode(code);

					log(`Lint the edited text: ${this.#document.uri}`, 'debug');
					await this.#exec(log, onError);
				}),
			isRefused: false,
		};
		this.#pendingEdit = edit;
		setTimeout(() => void edit.lint(), DEBOUNCE_MS);
	}

	/**
	 * Publishes a result once no newer one, and no edit, has followed for a while.
	 *
	 * @param task - Publishes the result. A task that waits for something first asks the function that it is given
	 *   whether the result is still the latest one.
	 */
	publish(task: (isLatest: () => boolean) => Promise<void> | void) {
		this.#dropResult();
		const isLatest = () => this.#pendingResult === result;
		let publishing: Promise<void> | undefined;
		const result: PendingResult = {
			publish: () => (publishing ??= waitForEnd(run())),
			timer: setTimeout(() => void result.publish(), DEBOUNCE_MS),
		};
		this.#pendingResult = result;

		// Turns what the task throws into a rejection as well
		async function run() {
			await task(isLatest);
		}
	}

	/**
	 * Lints and publishes at once what waits for more edits, and resolves when the result of the text that the document
	 * has now is published. An edit that follows in the meantime is not waited for.
	 */
	async flush() {
		void this.#pendingEdit?.lint();
		await this.#queue;

		// A newer result, which a change of the configuration gives for example, drops the one that is being published
		let published: PendingResult | null = null;
		while (this.#pendingResult && this.#pendingResult !== published) {
			published = this.#pendingResult;
			await published.publish();
		}
	}

	#dropResult() {
		clearTimeout(this.#pendingResult?.timer);
		this.#pendingResult = null;
	}

	/**
	 * Does one thing after another: an engine before v5.1 runs `setCode()` beside a lint in progress, and would tell its
	 * result as that of the new text.
	 */
	#enqueue(task: () => Promise<void>) {
		this.#queue = this.#queue.then(() => (this.#isClosed ? undefined : task()));
		return this.#queue;
	}

	#exec(log: Log, onError: OnError) {
		return this.#report(this.engine.exec(), log, onError);
	}

	#report(lint: Promise<unknown>, log: Log, onError: OnError) {
		return waitForEnd(
			lint.catch((error: unknown) => {
				log(String(error), 'error');
				onError(error);
			}),
		);
	}

	/**
	 * @returns Whether the engine has the text
	 */
	async #giveToEngine(code: string, log: Log) {
		try {
			await this.engine.setCode(code);
			return true;
		} catch (error: unknown) {
			// Whatever the error is, a fatal one included, unlike that of a lint: a text that is being written is where a
			// parser, maybe one of an old version, meets what it does not expect, and the next edit may well mend it. The
			// server has other documents to lint until then.
			const cause = error instanceof Error ? (error.stack ?? error.message) : `UnknownError: ${error}`;
			log(`Failed to take the edit of ${this.#document.uri}: ${cause}`, 'error');
			return false;
		}
	}

	/**
	 * Puts what an engine before v5 does by itself when the configuration changes into the queue, and reports its error.
	 * Such an engine leaves the rejection to nobody, so a parser that is not installed would end the server with every
	 * document in it.
	 *
	 * The method is private to the engine, but those versions do not change any more. That of v5 is out of reach (`#`), and
	 * v5.1 is the first to do both itself.
	 */
	#takeOverConfigChanges(log: Log, onError: OnError) {
		const engine = this.engine as unknown as { onChange?: (filePath: string) => Promise<void> };
		const onChange = engine.onChange?.bind(engine);
		if (!onChange) {
			return;
		}
		engine.onChange = filePath => this.#enqueue(() => this.#report(onChange(filePath), log, onError));
		// The engine has bound the method that it had when it began to watch
		this.engine.watchMode(false);
		this.engine.watchMode(true);
	}
}

/**
 * Waits for the end of a task without taking its rejection over, which ends the process as an unhandled one: that is what
 * an error that nobody handled is to do, however many wait for the task.
 */
async function waitForEnd(task: Promise<unknown>) {
	void task.then(() => {});
	await task.catch(() => {});
}
