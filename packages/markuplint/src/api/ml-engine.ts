import type { APIOptions, MLEngineEventMap } from './types.js';
import type { MLResultInfo } from '../types.js';
import type { WatchSubscription } from './shared-watcher.js';
import type {
	ConfigSet,
	MLFile,
	PretenderStore,
	ResolvePretendersContext,
	ResolvePretendersOptions,
	Target,
} from '@markuplint/file-resolver';
import type { PlainData, Pretender, RuleAliasWarning, Violation } from '@markuplint/ml-config';
import type { Ruleset, Plugin, Document, RuleConfigValue, MLFabric } from '@markuplint/ml-core';

import {
	ConfigProvider,
	configLoadErrorFiles,
	createPretenderResolver,
	disambiguatePretendersForFile,
	invalidatePretenderResolutionCaches,
	resolveFiles,
	resolveParser,
	resolveRules,
	resolveSpecs,
} from '@markuplint/file-resolver';
import path from 'node:path';

import {
	applyRuleAliasesToConfig,
	mergeConfig,
	mergeSeverity,
	omitInvalidSeverityOptions,
} from '@markuplint/ml-config';
import { CONFIG_ERROR_RULE_ID, MLCore, convertRuleset } from '@markuplint/ml-core';
import { ruleAliasTable } from '@markuplint/rules';
import { ConfigLoadError, ConfigParserError, InvalidRegexLiteralError, isFatalError } from '@markuplint/shared';
import { Emitter } from 'strict-event-emitter';

import { log as coreLog, verbosely } from '../debug.js';
import { i18n } from '../i18n.js';

import { subscribe as subscribeToWatcher, toWatchKey } from './shared-watcher.js';

const log = coreLog.extend('ml-engine');
const fileLog = log.extend('file');
const configLog = log.extend('config');

type MLEngineOptions = {
	/**
	 * Enables verbose logging and populates the `debug` payload of the `lint` event.
	 */
	readonly debug?: boolean;
	readonly watch?: boolean;
	/**
	 * A pre-built {@link ConfigProvider} to resolve config through, instead of
	 * the one this instance would otherwise create for itself.
	 *
	 * `ConfigProvider` caches by the resolved config's `names` (file paths),
	 * not by target file — so a caller looping over many files (the CLI, or
	 * the `lint()` API) that constructs one `MLEngine` per file should share
	 * a single `ConfigProvider` across that loop; every file whose config
	 * resolves to the same `names` then reuses the same cached base config
	 * (merge/validate/plugin-resolution) instead of redoing that work once
	 * per file. See #3997.
	 *
	 * Optional and additive: omitted, each `MLEngine` still creates its own
	 * provider exactly as before.
	 *
	 * **Caveat — `watch: true`**: `resolveConfig()`'s cache-busting
	 * (`cache: false`, used internally on every watch-triggered re-resolve)
	 * calls `ConfigProvider#invalidate()`, which clears the *entire* shared
	 * provider, not anything scoped to one engine or file. `resolveConfig()`
	 * runs through `ConfigProvider#runExclusive()`, so an overlapping call
	 * from another engine can no longer interleave with — and corrupt — this
	 * one's in-flight resolve (see #4015); it can only run *before* or
	 * *after* it. Sharing one `configProvider` across multiple engines that
	 * also have `watch: true` still risks one engine's re-resolve evicting
	 * another's already-cached config, forcing an avoidable re-resolve on
	 * that engine's next lookup. Neither the CLI (which doesn't support
	 * `--watch`) nor `lint()` (which never sets `watch`) create this
	 * combination — it only arises if a direct API consumer builds it
	 * deliberately.
	 */
	readonly configProvider?: ConfigProvider;
	/**
	 * What reads the components of `pretenders.scan`, `pretenders.auto` and `pretenders.globalComponents`,
	 * instead of a reader of this engine alone.
	 *
	 * For a caller that makes an engine for each of many files, as with {@link configProvider}: given one store
	 * (`createPretenderStore()` of `@markuplint/file-resolver`), the components are read for the first file, and again
	 * only when the store has to. Without it, each engine reads all of them.
	 */
	readonly pretenderStore?: PretenderStore;
};

/**
 * The config passed to {@link ConfigProvider.set} when no config was
 * discovered, requested, or provided by the caller. A module-level constant
 * (not rebuilt per call) so its object identity is stable — letting
 * `ConfigProvider.set`'s auto-key cache (keyed by identity) recognize repeat
 * calls across every file in a run sharing one `ConfigProvider`, the same
 * way a stable `options.config`/`defaultConfig` reference does. See #3997.
 */
const RECOMMENDED_CONFIG = { extends: ['markuplint:recommended'] };

/**
 * How long watch events are gathered before the engine re-resolves, so that
 * a change of many files at once (a `git checkout`, a formatter run) is one
 * re-resolution. Rollup's `watch.buildDelay` is 25ms; tsc waits 250ms and
 * webpack 20ms. A re-resolution is not interrupted by events that arrive
 * during it (see `#watchRerun`), so the delay only has to be long enough to
 * gather the burst, not to outlast the work.
 */
const WATCH_DEBOUNCE_MS = 25;

/**
 * Options for creating an {@link MLEngine} from inline source code.
 */
export type FromCodeOptions = APIOptions &
	MLEngineOptions & {
		/** Optional filename for the inline source code */
		readonly name?: string;
		/** Optional working directory for config resolution */
		readonly dirname?: string;
	};

type ResolvePretendersFor = (
	context: ResolvePretendersContext,
	options?: ResolvePretendersOptions,
) => Promise<readonly Pretender[]>;

/**
 * A {@link ConfigSet} widened with deprecated-rule-name notices found while
 * applying {@link applyRuleAliasesToConfig}. Kept structured (not folded
 * into `errs` as generic `Error`s) so `MLCore` can report them under their
 * own `rule-deprecation` ruleId instead of `config-error` — see
 * `packages/@markuplint/ml-core/src/ml-core.ts`'s `verify()`.
 */
type ResolvedConfigSet = ConfigSet & {
	readonly ruleDeprecations: readonly RuleAliasWarning[];
};

/**
 * The main markuplint engine that orchestrates file resolution, configuration loading,
 * parsing, and linting. Supports both single-file and watch-mode operation.
 *
 * Emits events at each stage of the linting pipeline for monitoring and debugging.
 */
export class MLEngine extends Emitter<MLEngineEventMap> {
	/**
	 * Creates an MLEngine instance from inline source code.
	 *
	 * @param sourceCode - The markup source code to lint
	 * @param options - Options for configuration, naming, and behavior
	 * @returns A new MLEngine instance ready to lint the provided code
	 */
	static async fromCode(sourceCode: string, options?: FromCodeOptions) {
		if (options?.debug) {
			verbosely();
		}
		log('[fromCode] Creates: %O', options);

		const file = await MLEngine.toMLFile({
			sourceCode,
			name: options?.name,
			workspace: options?.dirname,
		});

		if (!file) {
			throw new Error('Never reach error');
		}

		log('[fromCode] Created file: %s', file.path);
		const engine = new MLEngine(file, options);
		return engine;
	}

	/**
	 * Converts a target (file path or inline source) into an MLFile instance.
	 *
	 * @param target - A file path string or inline source code target
	 * @returns The resolved MLFile, or `undefined` if resolution failed
	 */
	static async toMLFile(target: Target) {
		const files = await resolveFiles([target]);
		return files[0];
	}

	#configProvider: ConfigProvider;
	/**
	 * Why the latest config resolution left nothing to lint with: a config that
	 * cannot be loaded (Tier 2). `null` while the latest resolution succeeded.
	 *
	 * Set by `#provide` and reported by `#reportConfigFailure` as one
	 * error-severity `config-error` for the file. It is not folded into an empty
	 * config plus a warning: a file that no rule has looked at must not pass.
	 */
	#configFailure: Error | null = null;
	#core: MLCore | null = null;
	#file: Readonly<MLFile>;
	#options?: APIOptions & MLEngineOptions;
	/**
	 * Resolves the pretenders with the latest config, kept so `setCode()` can
	 * re-resolve the ones that depend on the source without re-reading
	 * the ones that depend on the config and the filesystem only. See #4064.
	 */
	#resolvePretendersFor: ResolvePretendersFor | null = null;
	/**
	 * Counts `setCode()` calls so that, when they overlap, only the latest one
	 * reaches the file and the core, both at once — `setCode()` awaits the pretender
	 * re-resolution, and an earlier call finishing later must not put its
	 * older code back.
	 */
	#setCodeSeq = 0;
	/**
	 * The latest `setCode()` call's application, so that a superseded call can
	 * resolve only after it has taken effect.
	 */
	#latestSetCode: Promise<void> = Promise.resolve();
	/**
	 * What is running, so that the next piece of work starts when it is over:
	 * {@link exec}, the application of {@link setCode}, and the re-resolution a
	 * watched file triggers share one queue. They all read and replace the same
	 * state — the pretender resolver, the core's document — and `verify()` with
	 * `fix` rewrites the document while it runs; run side by side, a lint could
	 * see another's half-done state, and the one that finished last would put
	 * its older pretenders over a newer resolution.
	 */
	#queue: Promise<unknown> = Promise.resolve();
	/**
	 * This engine's view of the process-wide watcher (see `./shared-watcher.ts`);
	 * `null` unless watching.
	 */
	#watch: WatchSubscription | null = null;
	/** The config files of the latest resolution, as {@link ConfigSet.files} names them. */
	#configFiles: ReadonlySet<string> = new Set();
	/**
	 * The files the latest pretenders resolution read (see
	 * `ResolvePretendersOptions#dependencies`). `setCode()` replaces them, as
	 * the `auto` ones follow the source's imports.
	 */
	#pretenderDependencies: ReadonlySet<string> = new Set();
	/** The pending gathering of watch events into one re-resolution. */
	#watchDebounce: ReturnType<typeof setTimeout> | undefined;
	/** Whether the loop of re-resolutions is running, one at a time. */
	#rerunning = false;
	/** Set by an event that arrives while a re-resolution is running: it ran on state older than the event. */
	#rerunAgain = false;

	constructor(file: Readonly<MLFile>, options?: APIOptions & MLEngineOptions) {
		super();

		if (options?.debug) {
			verbosely();
		}

		this.#file = file;
		this.#options = options;
		this.#configProvider = options?.configProvider ?? new ConfigProvider();
		this.watchMode(!!this.#options?.watch);

		log('[MLEngine] Initialized: %s', this.#file.path);
	}

	/**
	 * The parsed document, or `null` if not yet set up or if parsing failed.
	 */
	get document(): Document<RuleConfigValue, PlainData> | null {
		if (this.#core?.document instanceof Error) {
			return null;
		}
		return this.#core?.document ?? null;
	}

	/**
	 * Closes the engine, removing all event listeners and leaving the file
	 * watcher (the files no other engine watches are released with it).
	 */
	async close() {
		this.removeAllListeners();
		await this.#stopWatching();
	}

	/**
	 * Executes linting on the target file and returns the results.
	 *
	 * Sets up the engine on first call, then verifies the document against all rules.
	 *
	 * Runs after whatever the engine is already doing — an earlier `exec()`, a
	 * {@link setCode} call, a re-resolution a watched file triggered — and
	 * before whatever is asked for later. That also means that awaiting it from
	 * inside one of the engine's own event listeners waits on itself.
	 *
	 * @returns The lint result including violations and fixed code, or `null` if setup was skipped
	 */
	exec(): Promise<MLResultInfo | null> {
		return this.#enqueue(() => this.#exec());
	}

	async #exec(): Promise<MLResultInfo | null> {
		log('exec: start');
		const core = await this.#setup();

		if (!core) {
			if (this.#configFailure) {
				log('exec: config cannot be loaded');
				return this.#reportConfigFailure(this.#configFailure);
			}
			log('exec: cancel (unsetuped yet)');
			return null;
		}

		const verifyResult = await core.verify({ fix: this.#options?.fix ?? false }).catch(error => {
			if (isFatalError(error)) {
				throw error;
			}
			if (error instanceof Error) {
				return error;
			}
			throw error;
		});

		const sourceCode = await this.#file.getCode();

		if (verifyResult instanceof Error) {
			this.emit('lint-error', this.#file.path, sourceCode, verifyResult);
			// Accessing `.stack` can throw in Deno when source map resolution
			// encounters invalid mappings (e.g., negative column values).
			let errMessage: string;
			try {
				errMessage = verifyResult.stack ?? verifyResult.message;
			} catch {
				errMessage = verifyResult.message;
			}
			log('exec: error %O', errMessage);
			return {
				violations: [
					{
						severity: 'error',
						message: errMessage,
						ruleId: '@markuplint/ml-core',
						line: 0,
						col: 0,
						raw: '',
					},
				],
				filePath: this.#file.path,
				sourceCode,
				fixedCode: sourceCode,
				status: 'processed',
			};
		}

		const { violations, fixedCode, fixSummary } = verifyResult;
		// The AST mapping is a debugging aid: the language server listens to every
		// lint but only reads the payload when the user asked for debugging, so
		// a listener alone is no reason to walk the whole document.
		const debugMap =
			this.#options?.debug && this.listenerCount('lint') > 0 ? (this.document?.debugMap() ?? null) : null;

		const resolvedFixedCode = fixedCode ?? sourceCode;
		this.emit('lint', this.#file.path, sourceCode, violations, resolvedFixedCode, debugMap, fixSummary ?? null);
		log('exec: end');
		return {
			violations: [...violations],
			filePath: this.#file.path,
			sourceCode,
			fixedCode: resolvedFixedCode,
			status: 'processed',
			fixSummary,
		};
	}

	/**
	 * Updates the source code and re-parses the document without re-resolving
	 * configuration.
	 *
	 * The pretenders that depend on the source — `pretenders.auto`, which walks
	 * the file's own imports, `pretenders.globalComponents`, of which the file has
	 * those that its tags name, and the disambiguation of same-selector entries,
	 * which reads them too — are re-resolved from the new code; the ones that
	 * depend on the config and the filesystem only are kept from the latest
	 * config resolution (see #4064 and {@link PretenderResolver}).
	 *
	 * When calls overlap, only the latest one takes effect, and every call
	 * settles only once that latest one has — so a host that runs
	 * {@link exec} right after awaiting any of them (`@markuplint/language-server`
	 * does) lints the document the file now holds, never the previous
	 * document against the newer file. For the same reason a superseded call
	 * rejects when the latest one fails: resolving would tell its caller the
	 * latest code is in place when it is not.
	 *
	 * The code is kept when there is nothing to lint with (the config does not
	 * load or excludes the file, or its parser is not found): a later lint that
	 * has it, after a change of the config, lints this code.
	 *
	 * @param code - The new markup source code
	 */
	async setCode(code: string) {
		// Numbered when called, not when its turn in the queue comes: a call that
		// a later one has overtaken by then steps aside without resolving anything.
		const seq = ++this.#setCodeSeq;
		const applied = this.#enqueue(() => this.#applyCode(code, seq));
		this.#latestSetCode = applied;
		await applied;

		let awaited = applied;
		while (this.#latestSetCode !== awaited) {
			awaited = this.#latestSetCode;
			await awaited;
		}
	}

	/**
	 * The body of one {@link setCode} call. A superseded one steps aside at each
	 * check against the sequence number: before anything is done for it, after
	 * the setup, and after the resolution, as neither the file nor the core may
	 * get its older code.
	 *
	 * The file and the core get the code together, so that an {@link exec}
	 * between two calls does not tell the violations of one code with the other.
	 */
	async #applyCode(code: string, seq: number) {
		if (seq !== this.#setCodeSeq) {
			return;
		}

		let core: MLCore | null = null;
		try {
			core = await this.#setup();
		} finally {
			// Nothing to lint with: the core of a later setup is made from the file.
			if (!core && seq === this.#setCodeSeq && !this.#file.isReadonly) {
				this.#file.setCode(code);
			}
		}

		if (!core || seq !== this.#setCodeSeq) {
			return;
		}

		const { pretenders, dependencies } = await this.#resolvePretendersOfCode(code);

		if (seq !== this.#setCodeSeq) {
			return;
		}

		this.#file.setCode(code);
		core.setCode(code, { pretenders });
		await this.#watchPretenderDependencies(dependencies);
	}

	/**
	 * Enables or disables watch mode. When enabled, the engine watches the
	 * files its result depends on — config files, the files `pretenders.scan`,
	 * `pretenders.auto` and `pretenders.globalComponents` read, and the `tsconfig.json` and
	 * Vite config that say where their imports lead — and re-lints automatically
	 * when one changes, is created, or is removed. Changes that arrive together
	 * are one re-lint, and the lint target itself is not watched: it may be
	 * watched and managed by a language server or text editor, which tells the
	 * engine through {@link setCode}.
	 *
	 * Not watched, so a change to them is picked up only by the next
	 * config-triggered re-lint: files that do not exist yet (a component that
	 * has not been created, a `scan` glob's new match, a nearer
	 * `tsconfig.json` or Vite config), `node_modules`,
	 * `pretenders.files` and `pretenders.imports`. See
	 * `PretenderScanOptions#dependencies` in `@markuplint/ml-config`.
	 *
	 * @param enable - Whether to enable watch mode
	 */
	watchMode(enable: boolean) {
		this.#options = {
			...this.#options,
			watch: enable,
		};

		if (enable) {
			if (!this.#watch) {
				this.#watch = subscribeToWatcher(
					filePath => this.#watchOnChange(filePath),
					error => this.#emitWatchError(error),
				);
				// Whatever the engine already depends on; it resolves the rest as it goes.
				void this.#syncWatch();
			}
		} else {
			this.#stopWatching().catch((error: unknown) => {
				if (isFatalError(error)) {
					throw error;
				}
				this.#emitWatchError(error);
			});
		}
	}

	#emitWatchError(error: unknown) {
		this.emit('log', 'watch:error', error instanceof Error ? error.message : String(error));
	}

	async #createCore(fabric: MLFabric) {
		fileLog('Get source code');
		const sourceCode = await this.#file.getCode();
		if (fileLog.enabled) {
			fileLog('Source code path: %s', this.#file.path);
			fileLog('Source code size: %dbyte', sourceCode.length);
		}
		this.emit('code', this.#file.path, sourceCode);

		const core = new MLCore({
			sourceCode,
			filename: this.#file.path,
			debug: this.#options?.debug,
			...fabric,
		});

		this.#core = core;
		return core;
	}

	/**
	 * A watched file changed, was created, or was removed. Gathers the events
	 * of a burst, then asks for a re-resolution.
	 */
	#watchOnChange(filePath: string) {
		if (!this.#options?.watch) {
			return;
		}

		this.emit('log', 'watch:onChange', filePath);

		clearTimeout(this.#watchDebounce);
		this.#watchDebounce = setTimeout(() => {
			this.#watchDebounce = undefined;
			void this.#watchRerun();
		}, WATCH_DEBOUNCE_MS);
	}

	/**
	 * Re-resolves and lints, one at a time. An event that arrives while one is
	 * running means it ran on state older than the event, so it is followed by
	 * exactly one more — however many events came — rather than by one each,
	 * and never alongside it (the same way Rollup's watcher reruns, and webpack
	 * discards a compilation that a change has outdated).
	 */
	async #watchRerun() {
		if (this.#rerunning) {
			this.#rerunAgain = true;
			return;
		}

		this.#rerunning = true;
		try {
			do {
				this.#rerunAgain = false;
				try {
					await this.#enqueue(() => this.#resolveAgain());
				} catch (error: unknown) {
					if (isFatalError(error)) {
						throw error;
					}
					// Nobody awaits a re-resolution a file triggered; a failure of one (a
					// parser that cannot be found, say) must not become an unhandled
					// rejection, nor spare the event that arrived while it ran its rerun.
					this.#emitWatchError(error);
				}
			} while (this.#rerunAgain && this.#options?.watch);
		} finally {
			this.#rerunning = false;
			if (!this.#watchDebounce) {
				this.emit('log', 'watch:idle', this.#file.path);
			}
		}
	}

	/**
	 * A re-resolution is not only the config: it re-reads the files the pretenders
	 * depend on, which is what a change to one of them is for.
	 */
	async #resolveAgain() {
		if (!this.#options?.watch) {
			return;
		}

		const fabric = await this.#provide(false);

		if (!fabric) {
			if (this.#configFailure) {
				// The core holds the config that no longer loads. Dropping it makes the
				// next `exec()` / `setCode()` resolve again instead of linting on it.
				this.#core = null;
				if (this.#options?.watch) {
					await this.#reportConfigFailure(this.#configFailure);
				}
			}
			return;
		}

		if (!this.#options?.watch) {
			return;
		}

		if (fabric.configErrors) {
			this.emit('config-errors', this.#file.path, fabric.configErrors);
		}

		this.emit('log', 'update:core', this.#file.path);
		if (this.#core) {
			this.#core.update(fabric);
		} else {
			// No core yet — the config did not load until now. `#exec()` would
			// resolve once more through `#setup()`, for the fabric just resolved.
			await this.#createCore(fabric);
		}
		await this.#exec();
	}

	#enqueue<T>(task: () => Promise<T>): Promise<T> {
		const result = this.#queue.then(task, task);
		// The queue goes on whether this task succeeded or not; its failure is the
		// caller's, through `result`.
		this.#queue = result.then(
			() => {},
			() => {},
		);
		return result;
	}

	/**
	 * Leaves the process-wide watcher. A later `watchMode(true)` subscribes anew.
	 */
	async #stopWatching() {
		clearTimeout(this.#watchDebounce);
		this.#watchDebounce = undefined;
		this.#options = { ...this.#options, watch: false };
		const watch = this.#watch;
		this.#watch = null;
		await watch?.close();
	}

	/**
	 * Points the process-wide watcher at what this engine depends on now: its
	 * config files and the files its pretenders were resolved from. Resolves
	 * once they are being watched, so that a change made after an `exec()` or
	 * `setCode()` has resolved is not missed.
	 *
	 * Left out: relative names (`markuplint:recommended`, the keys of inline
	 * configs, `extends` of an npm module) that {@link ConfigSet.files} also
	 * lists, and the lint target itself.
	 *
	 * Never rejects: a watcher that cannot be updated costs the engine its
	 * re-linting, not the `exec()` / `setCode()` whose result is already in hand.
	 */
	async #syncWatch() {
		try {
			await this.#updateWatch();
		} catch (error: unknown) {
			if (isFatalError(error)) {
				throw error;
			}
			this.#emitWatchError(error);
		}
	}

	async #updateWatch() {
		const watch = this.#watch;
		if (!watch) {
			return;
		}

		const targetKey = toWatchKey(this.#file.path);
		const filePaths = new Set<string>();
		for (const filePath of [...this.#configFiles, ...this.#pretenderDependencies]) {
			if (path.isAbsolute(filePath) && toWatchKey(filePath) !== targetKey) {
				filePaths.add(filePath);
			}
		}

		await watch.update(filePaths);
	}

	async #watchPretenderDependencies(dependencies: ReadonlySet<string>) {
		this.#pretenderDependencies = dependencies;
		await this.#syncWatch();
	}

	/**
	 * Resolves everything a lint of the file needs and returns it, or `null`
	 * when there is nothing to lint with: the file is missing, excluded, or
	 * unmatched by the extension — or its config cannot be loaded, which
	 * `#configFailure` records.
	 *
	 * A config that cannot be loaded is a Tier 2 failure (see the module JSDoc
	 * of `@markuplint/shared`'s `errors/index.ts`): any non-fatal error thrown by
	 * the resolution, or a `ConfigLoadError` collected into the config set's
	 * `errs`, fails the file. Tier 1 errors — markuplint's own bugs
	 * (`isFatalError()`) — are not caught here.
	 *
	 * The pretenders that the config asks for are resolved here as well, and
	 * fail the file in the same way. `@markuplint/pretenders` is an optional
	 * peer, so a config that needs it fails with how to install it when it is
	 * missing; any other non-fatal failure of the resolution, a component that
	 * cannot be read for one, is reported as a `config-error` too, instead of
	 * rejecting {@link exec} and ending a run that has other files to lint.
	 *
	 * The other `errs` (a rule or a plugin that is not found, an invalid
	 * selector or severity, a circular `extends`) leave the rest of the config usable, so
	 * they stay `config-error` warnings that `MLCore.verify()` reports.
	 */
	async #provide(cache = true): Promise<MLFabric | null> {
		this.#configFailure = null;

		let configSet: ResolvedConfigSet;

		try {
			configSet = await this.resolveConfig(cache);
		} catch (error: unknown) {
			if (isFatalError(error) || !(error instanceof Error)) {
				throw error;
			}
			return this.#failConfig(error);
		}

		if (fileLog.enabled) {
			fileLog('Fetched Config files: %O', configSet.files);
			fileLog('Resolved Config: %O', configSet.config);
			fileLog('Resolved Plugins: %O', configSet.plugins);
			fileLog('Resolve Errors: %O', configSet.errs);
		}

		const loadError = configSet.errs.find(error => error instanceof ConfigLoadError);
		if (loadError) {
			return this.#failConfig(loadError);
		}

		if (!(await this.#isTargetFile())) {
			return null;
		}

		// Exclude
		const excludeFiles = configSet.config.excludeFiles ?? [];
		if (this.#file.ignored(excludeFiles)) {
			fileLog('Excludes the file: %s', this.#file.path);
			return null;
		}

		const resolvedParser = await this.#resolveParser(configSet).catch((error: unknown) =>
			this.#failOnInvalidRegexLiteral(error),
		);
		if (!resolvedParser) {
			return null;
		}
		const { parser, parserOptions, matched } = resolvedParser;
		const checkingExt = !this.#options?.ignoreExt;

		if (checkingExt && !matched) {
			this.emit(
				'log',
				'ext-unmatched',
				`Avoided linting because a file is unmatched by the extension: ${this.#file.path}`,
			);
			fileLog('Avoided linting because a file is unmatched by the extension: %s', this.#file.path);
			return null;
		}

		const severityOptions = omitInvalidSeverityOptions(this.#options?.severity);
		const severity = mergeSeverity(configSet.config.severity, severityOptions.options) ?? {};

		let pretenders: readonly Pretender[];
		try {
			pretenders = await this.#resolvePretenders(configSet, cache);
		} catch (error: unknown) {
			// What the configuration asks of pretenders cannot be resolved: `@markuplint/pretenders`, an optional
			// peer, is not installed, or a component it reads is unreadable. As with the config itself, that fails
			// this file, not the run.
			if (isFatalError(error) || !(error instanceof Error)) {
				throw error;
			}
			return this.#failConfig(error);
		}
		fileLog('Resolved pretenders: %O', pretenders);

		const ruleset = this.#resolveRuleset(configSet);
		fileLog('Resolved ruleset: %O', ruleset);

		const schemas = await this.#resolveSchemas(configSet).catch((error: unknown) =>
			this.#failOnInvalidRegexLiteral(error),
		);
		if (!schemas) {
			return null;
		}
		if (fileLog.enabled) {
			// The first is always `@markuplint/html-spec`, whatever the config says (`resolveSpecs` imports it and
			// returns it first): its data is too large to log
			const [, ...additionalSpecs] = schemas;
			fileLog('Resolved schemas: HTML Standard');
			for (const additionalSpec of additionalSpecs) {
				fileLog('Resolved schemas: %O', additionalSpec);
			}
		}

		const rules = await this.#resolveRules(configSet.plugins, ruleset);
		fileLog('Resolved rules: %O', rules);

		const locale = i18n(this.#options?.locale);

		const ruleCommonSettings = configSet.config.ruleCommonSettings ?? {};

		if (fileLog.enabled) {
			fileLog(
				'Loaded %d rules: %O',
				rules.length,
				rules.map(r => r.name),
			);
		}

		return {
			parser,
			parserOptions,
			severity,
			pretenders,
			ruleset,
			schemas,
			rules,
			locale,
			ruleCommonSettings,
			// A new array: that of the config set is in the cache of the provider, which other files read
			configErrors: [
				...configSet.errs,
				...severityOptions.invalid.map(
					({ message, raw }) => new ConfigParserError(message, { filePath: 'the options', raw }),
				),
			],
			ruleDeprecations: configSet.ruleDeprecations,
		};
	}

	/**
	 * Resolves the configuration set for the target file.
	 *
	 * Public — unlike the other resolution steps, which are private —
	 * because the CLI's `--show-config` needs the computed configuration
	 * without running a lint.
	 *
	 * Precedence contract (highest first): the inline `config` option,
	 * then the explicit `configFile` path, then auto-discovered config files
	 * (search is skipped when `noSearchConfig` or `configFile` is set),
	 * then `defaultConfig`. `markuplint:recommended` applies only when none
	 * of these are provided.
	 *
	 * @param cache - Whether to reuse previously loaded config files
	 * @returns The resolved configuration set
	 */
	async resolveConfig(cache: boolean): Promise<ResolvedConfigSet> {
		this.emit('log', 'resolveConfig', JSON.stringify(this.#configProvider, null, 2));
		configLog('configProvider: %s', this.#configProvider);

		// Runs the whole invalidate → set → search → resolve sequence as one
		// exclusive unit on the provider — an overlapping call on the same
		// (possibly shared, e.g. two watch-triggered re-resolves close
		// together) `ConfigProvider` must not interleave its own `invalidate()`
		// in the middle of this one's `set()`/`search()` calls, which would
		// wipe the keys just registered below before `resolve()` gets to use
		// them. See #4015.
		const resolvedConfigSet = await this.#runResolution(async () => {
			if (!cache) {
				// Must run before any `set()` call below — `ConfigProvider#resolve()`
				// no longer clears its own store on `cache: false`, so invalidating
				// after registering this call's inline config would discard it
				// again immediately. See #4015.
				this.#configProvider.invalidate();
			}

			const defaultConfigKey =
				this.#options?.defaultConfig &&
				this.#configProvider.set(
					mergeConfig(this.#options.defaultConfig),
					undefined,
					this.#options.defaultConfig,
					'the option "defaultConfig"',
				);
			configLog('defaultConfigKey: %s', defaultConfigKey ?? 'N/A');
			this.emit('log', 'defaultConfigKey', defaultConfigKey ?? 'N/A');

			// Skipped, not run and discarded: the search reads and parses every
			// config file it reaches, so a malformed one would still surface as a
			// `config-error` in a run that asked not to search. See #4409.
			let targetConfig: string | null = null;
			if (this.#options?.noSearchConfig || this.#options?.configFile) {
				this.emit('log', 'targetConfig', 'skipped (search is disabled)');
			} else {
				targetConfig = await this.#configProvider.search(this.#file);
				this.emit('log', 'targetConfig', targetConfig ?? 'N/A');
			}

			const configFilePathsFromTarget = targetConfig ?? defaultConfigKey ?? null;
			configLog('configFilePathsFromTarget: %s', configFilePathsFromTarget ?? 'N/A');
			this.emit('log', 'configFilePathsFromTarget', configFilePathsFromTarget ?? 'N/A');

			const configKey =
				this.#options?.config &&
				this.#configProvider.set(
					mergeConfig(this.#options.config),
					undefined,
					this.#options.config,
					'the option "config"',
				);
			configLog('option.config: %s', configKey ?? 'N/A');
			this.emit('log', 'option.config', configKey ?? 'N/A');

			let defaultRecommended: string | null = null;
			if (!defaultConfigKey && !configFilePathsFromTarget && !configKey && !this.#options?.configFile) {
				// No configured
				// Default: set recommended
				defaultRecommended = this.#configProvider.set(RECOMMENDED_CONFIG);
			}
			configLog('defaultRecommended: %s', defaultRecommended ?? 'N/A');
			this.emit('log', 'defaultRecommended', defaultRecommended ?? 'N/A');

			return this.#configProvider.resolve(
				this.#file,
				[configFilePathsFromTarget, this.#options?.configFile, configKey, defaultRecommended],
				cache,
			);
		});

		// Rewrite deprecated rule names (v5 rule-system redesign, #3989) to
		// their current replacement(s) so old configurations keep working.
		// Applied once, here, after `extends` is fully merged — everything
		// downstream (Ruleset, rule resolution, `--show-config`) sees only
		// current rule names. Covers all three places a rule name can appear:
		// the top-level `rules` map, and each `nodeRules`/`childNodeRules`
		// entry's own `rules`.
		const { config: aliasedConfig, warnings: ruleAliasWarnings } = applyRuleAliasesToConfig(
			resolvedConfigSet.config,
			ruleAliasTable,
		);
		// Kept structured (not folded into `errs` as generic `Error`s) so
		// `MLCore` can report these under their own `rule-deprecation` ruleId,
		// separate from genuine config-validation failures — see
		// `ResolvedConfigSet`'s doc comment.
		const configSet: ResolvedConfigSet =
			ruleAliasWarnings.length === 0
				? { ...resolvedConfigSet, ruleDeprecations: [] }
				: { ...resolvedConfigSet, config: aliasedConfig, ruleDeprecations: ruleAliasWarnings };

		this.emit('config', this.#file.path, configSet);

		// The main file is not watched (see `#syncWatch`): it may be watched and managed
		// by a language server or text editor or more.
		this.#configFiles = configSet.files;
		await this.#syncWatch();

		return configSet;
	}

	/**
	 * Runs `resolve` exclusively on the provider (see {@link resolveConfig}).
	 * When it throws a `ConfigLoadError` (a config file that the search found
	 * cannot be loaded, or a preset that is not found), the files whose change
	 * can fix it ({@link configLoadErrorFiles}: the file it names, and a
	 * `$import` target that does not exist yet) are added to the watched files
	 * before the error goes on: there is no config set to take
	 * {@link ConfigSet.files} from, and the files of the previous resolution
	 * alone would miss the fix of a file that was broken from the start. They
	 * stay watched, as the error names only the first thing that failed, not
	 * every file the config depends on. A directory that the search cannot
	 * examine is not among them, as the shared watcher takes file paths (see
	 * its module JSDoc in `shared-watcher.ts`).
	 *
	 * @param resolve - The resolution, which runs inside `runExclusive`
	 * @returns The config set that `resolve` returns
	 */
	async #runResolution(resolve: () => Promise<ConfigSet>) {
		try {
			return await this.#configProvider.runExclusive(resolve);
		} catch (error: unknown) {
			if (isFatalError(error)) {
				throw error;
			}
			if (error instanceof ConfigLoadError) {
				this.#configFiles = new Set([...this.#configFiles, ...configLoadErrorFiles(error)]);
				await this.#syncWatch();
			}
			throw error;
		}
	}

	async #resolveParser(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		configSet: ConfigSet,
	) {
		const parser = await resolveParser(this.#file, configSet.config.parser, configSet.config.parserOptions);
		this.emit('parser', this.#file.path, parser.parserModName);
		fileLog('Fetched Parser module: %s', parser.parserModName);
		return parser;
	}

	async #resolvePretenders(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		configSet: ConfigSet,
		cache: boolean,
	) {
		const { pretenders: config } = configSet.config;
		const store = this.#options?.pretenderStore;
		if (store) {
			// It asks the disk itself whether what it keeps still holds, so nothing is cleared for `cache`
			this.#resolvePretendersFor = (context, options) => store.resolve(config, context, options);
		} else {
			this.#resolvePretendersFor = await this.#createPretenderResolver(config, cache);
		}
		const { pretenders, dependencies } = await this.#resolvePretendersOfCode();
		await this.#watchPretenderDependencies(dependencies);
		return pretenders;
	}

	/**
	 * @param config - The pretenders section of the config
	 * @param cache - Whether what was read for an earlier resolution may be used
	 * @returns What resolves the pretenders for this engine alone
	 */
	async #createPretenderResolver(
		config: ConfigSet['config']['pretenders'],
		cache: boolean,
	): Promise<ResolvePretendersFor> {
		if (!cache) {
			// A cache-busting re-resolve (e.g. watch mode after a file change) must also
			// invalidate `@markuplint/pretenders`' own module-level resolution caches —
			// otherwise a renamed export or a newly valid alias (tsconfig `paths`, Vite
			// `resolve.alias`) keeps resolving as it did before the change for the rest of the process's lifetime.
			await invalidatePretenderResolutionCaches();
		}
		// One resolver per config resolution: this is the only place the
		// pretenders that depend on the config and the filesystem (files /
		// imports / data / scan) are read. `setCode()` reuses it.
		const resolver = createPretenderResolver(config);
		return async (context, options) =>
			disambiguatePretendersForFile(
				context.filePath,
				context.sourceCode,
				await resolver.resolve(context, options),
				options,
			);
	}

	/**
	 * Disambiguation runs here, on every call, and not only at config
	 * resolution: it reads the target's import statements, so it is as
	 * source-dependent as `auto` is.
	 *
	 * @param code - The code to resolve them for; that of the file when it is omitted
	 * @returns The pretenders, and the files they were resolved from, which the
	 *   caller watches once it has adopted this resolution (a superseded one is dropped).
	 */
	async #resolvePretendersOfCode(code?: string): Promise<{
		readonly pretenders: readonly Pretender[];
		readonly dependencies: ReadonlySet<string>;
	}> {
		const dependencies = new Set<string>();
		if (!this.#resolvePretendersFor) {
			return { pretenders: [], dependencies };
		}
		const sourceCode = code ?? (await this.#file.getCode());
		const pretenders = await this.#resolvePretendersFor(
			{ filePath: this.#file.path, sourceCode },
			{ dependencies },
		);
		fileLog('Resolved pretenders: %O', pretenders);
		return { pretenders, dependencies };
	}

	async #resolveRules(plugins: readonly Plugin[], ruleset: Ruleset) {
		const rules = await resolveRules(plugins, ruleset, this.#options?.importPresetRules ?? true);

		if (this.#options?.rules) {
			rules.push(...this.#options.rules);
		}
		this.emit('rules', this.#file.path, rules);
		return rules;
	}

	#resolveRuleset(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		configSet: ConfigSet,
	) {
		const ruleset = convertRuleset(configSet.config);
		this.emit('ruleset', this.#file.path, ruleset);
		return ruleset;
	}

	async #resolveSchemas(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		configSet: ConfigSet,
	) {
		const { schemas } = await resolveSpecs(this.#file.path, configSet.config.specs);
		this.emit('schemas', this.#file.path, schemas);
		return schemas;
	}

	async #isTargetFile() {
		if (await this.#file.isFile()) {
			return true;
		}
		this.emit('log', 'file-no-exists', `The file doesn't exist or it is not a file: ${this.#file.path}`);
		fileLog("The file doesn't exist or it is not a file: %s", this.#file.path);
		return false;
	}

	/**
	 * Records that the config cannot be loaded, unless the file is missing too,
	 * which is the more basic reason to skip it. Always resolves to `null`: the
	 * "nothing to lint with" answer of `#provide`.
	 */
	async #failConfig(error: Error) {
		fileLog('Config cannot be loaded: %O', error);
		if (await this.#isTargetFile()) {
			this.#configFailure = error;
		}
		return null;
	}

	/**
	 * Reports a config that cannot be loaded as the file's only violation, at
	 * error severity, so the run fails instead of passing a file no rule has
	 * checked.
	 *
	 * Emits `lint` as well as `lint-error`: an editor shows its diagnostics from
	 * `lint`, and a config that stops loading while it is being edited must show
	 * up there. See `#exec` for the `lint-error` conversion of a failed
	 * `verify()`, which has no violations to publish.
	 */
	async #reportConfigFailure(error: Readonly<Error>): Promise<MLResultInfo> {
		const sourceCode = await this.#file.getCode();
		const violations: Violation[] = [
			{
				ruleId: CONFIG_ERROR_RULE_ID,
				severity: 'error',
				message: error.message,
				line: 1,
				col: 1,
				raw: '',
			},
		];

		this.emit('lint-error', this.#file.path, sourceCode, error);
		this.emit('lint', this.#file.path, sourceCode, violations, sourceCode, null, null);

		return {
			violations,
			filePath: this.#file.path,
			sourceCode,
			fixedCode: sourceCode,
			status: 'processed',
		};
	}

	async #setup() {
		if (this.#core) {
			return this.#core;
		}
		const fabric = await this.#provide();

		if (!fabric) {
			return null;
		}

		if (fabric.configErrors) {
			this.emit('config-errors', this.#file.path, fabric.configErrors);
		}

		try {
			return await this.#createCore(fabric);
		} catch (error: unknown) {
			// The core reads the `regexSelector` of `nodeRules` and the patterns of the parser as it is made
			return this.#failOnInvalidRegexLiteral(error);
		}
	}

	/**
	 * A regular expression literal of the configuration that `RegExp` rejects (a `parser` or `specs` key,
	 * a `regexSelector`) is the fault of the configuration, as a config that cannot be loaded is: it
	 * fails this file as `config-error`, not the run. Any other error is re-thrown.
	 *
	 * `authoredElementName` is read while the parser parses, where `Parser#parseError` makes every
	 * error the file's `parse-error` violation; it does not reach here.
	 */
	async #failOnInvalidRegexLiteral(error: unknown): Promise<null> {
		if (error instanceof InvalidRegexLiteralError) {
			return await this.#failConfig(error);
		}
		throw error;
	}
}
