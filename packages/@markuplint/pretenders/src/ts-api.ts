/**
 * @module ts-api
 *
 * The one place that starts and stops the TypeScript compiler API, which runs the compiler as a child
 * process (a platform package, `@typescript/typescript-<platform>`, that the `typescript` package
 * depends on optionally) and talks to it over a pipe. Other modules ask it through {@link callTsApi}
 * (module resolution, config files, programs) or {@link parseSource}, and walk the syntax trees through
 * `typescript/ast`; none of them starts the compiler itself.
 *
 * - One {@link API} is started on first use and reused until {@link closeTsApi}, which
 *   `clearPretenderCaches()` calls: starting the process is the cost of the first call, not of each.
 *   The library unrefs the child, so a host that never closes it still exits.
 * - A syntax tree is decoded on this side when it is returned, so it stays readable after the remote
 *   lease it came with is released, and no caller has to release anything.
 * - Content that has no file yet (an editor's unsaved buffer) reaches the compiler through the file
 *   system callbacks of the API, which read {@link withVirtualSources} before the disk. The callbacks
 *   know files, not directories: a source in a directory that does not exist on disk is read by path,
 *   but directory-based module resolution does not see it.
 * - A failure to start or talk to the child (no platform package for this machine, a runtime whose
 *   `node:child_process` the API cannot drive synchronously, a crashed process) is a
 *   {@link TsApiError}: the parsers do not throw on any input, so such an error is never about the
 *   source being read, and callers must not take it for one. Only calls of the API run inside
 *   {@link callTsApi}, so an error of this package's own code is not taken for one.
 * - The process is started with the `cwd` of the host at that moment. Every path this package gives it
 *   is absolute, so the `cwd` decides nothing.
 * - The process has memory of its own, which the host's heap does not show, until
 *   `clearPretenderCaches()` stops it.
 *
 * `typescript/sync`, `typescript/ast`, `typescript/fs` and `typescript/proto` are the public entry
 * points of the package. Their API is documented by the type declarations the package ships
 * (`dist/api/sync/api.d.ts`, `dist/ast/*.d.ts`) and by https://github.com/microsoft/typescript-go,
 * not by the package's README.
 */

import type { ScriptKind, SourceFile } from 'typescript/ast';

import { isFatalError } from '@markuplint/shared';
import { ScriptTarget } from 'typescript/ast';
import { serverFS } from 'typescript/fs';
import { API, JsxEmit } from 'typescript/sync';

/**
 * The compiler could not be started or did not answer. It is an environmental failure (tier 2 of
 * `@markuplint/shared`'s error tiers), so it is raised to the caller, never turned into "no result".
 */
export class TsApiError extends Error {
	override name = 'TsApiError';

	/**
	 * @param cause - What the API threw
	 * @param starting - Whether the process failed to start, which is what a missing platform package or
	 *   an unsupported runtime does; otherwise it stopped answering, and the next call starts a new one
	 */
	constructor(cause: unknown, starting = false) {
		const reason = cause instanceof Error ? cause.message : String(cause);
		super(
			starting
				? `The TypeScript compiler could not be started: ${reason}. ` +
						'@markuplint/pretenders runs the compiler as a child process, which needs the `typescript` package ' +
						'and its platform package `@typescript/typescript-<platform>` to be installed for this machine, ' +
						'and a runtime that can spawn it and talk to it synchronously.'
				: `The TypeScript compiler stopped answering: ${reason}. The next scan starts it again.`,
			{ cause },
		);
	}
}

let api: API | null = null;

const closeListeners = new Set<() => void>();

/**
 * In-memory content that the compiler reads in place of the file on disk while
 * {@link withVirtualSources} runs, keyed by `/`-delimited absolute path. It is module state because
 * the compiler asks the API's file system callbacks, which cannot take it as an argument, so
 * {@link withVirtualSources} has to stay synchronous.
 */
let virtualSources: ReadonlyMap<string, string> | undefined;

/**
 * The API instance, started on the first call.
 *
 * @returns The running API
 */
export function tsApi(): API {
	if (api) {
		return api;
	}
	try {
		api = startApi();
	} catch (error) {
		// No fatal-error guard: the constructor is third-party code that spawns the child, and a
		// `TypeError` there is the runtime that cannot drive the child, not a bug of this package
		// (see `isFatalError` of `@markuplint/shared`).
		throw new TsApiError(error, true);
	}
	return api;
}

/** The callbacks read the keys of {@link virtualSources} as the callers write them: `/`-delimited. */
const toKey = (fileName: string) => fileName.replaceAll('\\', '/');

function startApi(): API {
	return new API({
		fs: {
			readFile: fileName => virtualSources?.get(toKey(fileName)) ?? serverFS.useOS,
			fileExists: fileName => (virtualSources?.has(toKey(fileName)) ? true : serverFS.useOS),
			// `useOS` hands the call to the operating system's file system: the compiler reads the project as it is.
			directoryExists: serverFS.useOS,
			getAccessibleEntries: serverFS.useOS,
			realpath: serverFS.useOS,
			stat: serverFS.useOS,
			writeFile: serverFS.noop,
			removeFile: serverFS.noop,
		},
	});
}

/**
 * The API instance when one is running, without starting one.
 *
 * @returns The running API, or `null`
 */
export function peekTsApi(): API | null {
	return api;
}

/**
 * Calls `callback` with the API. A failure of the compiler process is a {@link TsApiError}, and the
 * instance is dropped, so that the next call starts a new process instead of failing the same way.
 *
 * An error that the process returns for one call (`MSG_ERROR` of `typescript/dist/api/syncChannel.js`)
 * looks the same as one of a process that has gone (a broken pipe, a callback that failed and left the
 * channel out of step): a plain `Error`. The process is asked again to tell them apart: while it
 * answers, the error is the call's own and is raised as it is, so that the caller can take it for a
 * source it cannot read, and the process is kept.
 *
 * @param callback - The work to do with the API
 * @returns What `callback` returns
 */
export function callTsApi<T>(callback: (api: API) => T): T {
	const running = tsApi();
	try {
		return callback(running);
	} catch (error) {
		if (isFatalError(error) || error instanceof TsApiError) {
			throw error;
		}
		if (api === running && answers(running)) {
			throw error;
		}
		closeTsApi();
		throw new TsApiError(error);
	}
}

/** Whether the process of `running` still answers a request. */
function answers(running: API) {
	try {
		running.parseConfigFileTextToJson('answers.json', '{}');
		return true;
	} catch (error) {
		// Fatal errors are re-thrown first, per the repository's catch policy; any other error means the
		// process does not answer.
		if (isFatalError(error)) {
			throw error;
		}
		return false;
	}
}

/**
 * Stops the child process. The next {@link tsApi} call starts a new one.
 */
export function closeTsApi() {
	const closing = api;
	api = null;
	if (!closing) {
		return;
	}
	try {
		for (const listener of closeListeners) {
			listener();
		}
	} finally {
		try {
			closing.close();
		} catch {
			// No fatal-error guard: `close()` is third-party code that asks a process which may have died,
			// and whatever it throws, the instance is dropped and the child, which is unref'd, goes
			// with the host.
		}
	}
}

/**
 * Registers `listener` to run when {@link closeTsApi} stops a running process, so a module that holds
 * handles of that process drops them.
 *
 * @param listener - Called before the process is stopped
 */
export function onTsApiClose(listener: () => void) {
	closeListeners.add(listener);
}

/**
 * Unregisters a listener of {@link onTsApiClose}.
 *
 * @param listener - The listener that was registered
 */
export function offTsApiClose(listener: () => void) {
	closeListeners.delete(listener);
}

/**
 * Runs `callback` with `sources` read in place of the files of the same path.
 *
 * @param sources - In-memory content, keyed by `/`-delimited absolute path
 * @param callback - The work to do; it must be synchronous (see {@link virtualSources})
 * @returns What `callback` returns
 */
export function withVirtualSources<T>(sources: ReadonlyMap<string, string> | undefined, callback: () => T): T {
	const previous = virtualSources;
	virtualSources = sources;
	try {
		return callback();
	} finally {
		virtualSources = previous;
	}
}

/**
 * Drops the parsed source files the API keeps, so the next program parses every file again.
 */
export function clearTsSourceFileCache() {
	api?.clearSourceFileCache();
}

/**
 * Parses `text` into a source file.
 *
 * @param fileName - The name of the file; with `scriptKind` it tells the parser how to read the text
 * @param text - The source text
 * @param scriptKind - How to read the text, when the file name does not tell
 * @returns The syntax tree, readable for as long as it is referenced
 */
export function parseSource(fileName: string, text: string, scriptKind?: ScriptKind): SourceFile {
	return callTsApi(api => {
		const retained = api.createSourceFile(fileName, text, scriptKind === undefined ? undefined : { scriptKind });
		const { sourceFile } = retained;
		retained.dispose();
		return sourceFile;
	});
}

/**
 * Whether the TypeScript parser finds a syntax error in `source`. The file name only tells it how to
 * read the source (`.tsx` for JSX, `.js` for JavaScript, where type annotations are errors); nothing
 * is resolved and no library is loaded. `transpileModule` reports the syntactic diagnostics alone,
 * so no program is needed.
 *
 * @param fileName - The name of the file the source is read as
 * @param source - The source text
 * @returns `true` when the parser reports a syntax error
 */
export function hasSyntaxError(fileName: string, source: string): boolean {
	const { diagnostics } = callTsApi(api =>
		api.transpileModule(source, {
			fileName,
			reportDiagnostics: true,
			compilerOptions: {
				allowJs: true,
				jsx: JsxEmit.Preserve,
				target: ScriptTarget.Latest,
				noLib: true,
				noResolve: true,
			},
		}),
	);
	return (diagnostics?.length ?? 0) > 0;
}
