import type { APIOptions, MLEngineEventMap } from './types.js';
import type { PositionedNode } from '../suppressions/compute-scope.js';
import type { MLResultInfo } from '../types.js';
import type { AccessibilityAt, RustDocumentView, RustInspectBinding, SearchedPosition } from './rust-document.js';
import type { WatchSubscription } from './shared-watcher.js';
import type { ConfigSet, MLFile, PretenderResolver, Target } from '@markuplint/file-resolver';
import type {
	OriginalNode,
	PlainData,
	Pretender,
	PretenderContent,
	RuleAliasWarning,
	RuleCommonSettings,
	Violation,
} from '@markuplint/ml-config';
import type { Ruleset, Document, RuleConfigValue, MLFabric, FixSummary } from '@markuplint/ml-core';
import type { ARIAVersion } from '@markuplint/ml-spec';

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

import { applyRuleAliasesToConfig, mergeConfig } from '@markuplint/ml-config';
import {
	CONFIG_ERROR_RULE_ID,
	Document as MLDocument,
	MLCore,
	convertRuleset,
	getBooleanAttrNames,
	createRuleDeprecationViolations,
	createConfigViolationsOf,
	multiPassFix,
} from '@markuplint/ml-core';
import { schemaToSpec } from '@markuplint/ml-spec';
import { ParserError, isComponentName as isComponentNameByDefault } from '@markuplint/parser-utils';
import { resolveBrowserSupportForRust, ruleAliasTable } from '@markuplint/rules';
import {
	ConfigLoadError,
	ConfigParserError,
	InvalidRegexLiteralError,
	isFatalError,
	regexParser,
} from '@markuplint/shared';
import { Emitter } from 'strict-event-emitter';

import { log as coreLog, verbosely } from '../debug.js';
import { i18n } from '../i18n.js';

import { createHtmlDocumentView } from './rust-document.js';
import { mlastForRust, renderAttrs } from './rust-mlast.js';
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
	 * (merge/validate) instead of redoing that work once per file. See #3997.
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

/**
 * A {@link ConfigSet} widened with deprecated-rule-name notices found while
 * applying {@link applyRuleAliasesToConfig}. Kept structured (not folded
 * into `errs` as generic `Error`s) so `MLCore` can report them under their
 * own `rule-deprecation` ruleId instead of `config-error` — see
 * `packages/@markuplint/ml-core/src/ml-core.ts`'s `verify()`. The Rust path
 * has no `verify()`, so `#tryExecRustPath` builds the same violations with
 * `createRuleDeprecationViolations`.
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
	/** The resolved parser module name. Updated by #provide() on every exec(). */
	#parserModName = '@markuplint/html-parser';
	/**
	 * The resolver of the latest config resolution, kept so `setCode()` can
	 * re-resolve the pretenders that depend on the source without re-reading
	 * the ones that depend on the config and the filesystem only. See #4064.
	 */
	#pretenderResolver: PretenderResolver | null = null;
	/**
	 * What the latest lint of the Rust path can show of the document it linted, without a TS
	 * `MLCore` (see {@link RustDocumentView}). `null` before the first lint, and when the latest
	 * lint ran on the TS engine, where {@link document} is the document.
	 */
	#rustView: RustDocumentView | null = null;
	/** Whether a lint went through, whatever it found in the file ({@link linted}). */
	#linted = false;
	/** What {@link #tellFallback} wrote to stderr. */
	readonly #toldFallbacks = new Set<string>();
	/**
	 * Counts `setCode()` calls so that, when they overlap, only the latest one
	 * reaches the file and the core — `setCode()` awaits the pretender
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

		// Dropped in v7, with the other reports of what the plugin mechanism left (`removedPluginError()`
		// of `@markuplint/file-resolver`). An option that is not read would lint with the built-in rules
		// alone, with no word that the rule the caller passed does not run.
		for (const option of ['rules', 'importPresetRules']) {
			if (options && option in options) {
				throw new TypeError(
					`The option "${option}" was removed in v6 (https://markuplint.dev/docs/migration/v5-to-v6/plugins#api)`,
				);
			}
		}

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
	 *
	 * It is the document of the TS engine, so it is `null` while the Rust engine
	 * (`experimentalRustCore`) lints: that one never builds it. What a consumer reads of the
	 * document goes through {@link positionedNodes}, {@link searchNodes} and the `debug` payload of
	 * the `lint` event, which both engines answer.
	 */
	get document(): Document<RuleConfigValue, PlainData> | null {
		if (this.#core?.document instanceof Error) {
			return null;
		}
		return this.#core?.document ?? null;
	}

	/**
	 * The nodes of the document the latest {@link exec} linted, in document order, with what the
	 * scope of a suppression reads of each (`PositionedNode`); `null` when there is none (it did
	 * not parse, or nothing was linted yet). It is the code that was linted: `exec()` with `fix`
	 * leaves it on the document before the fix.
	 *
	 * The Rust engine has no `Document`, so the nodes are described on request, not by every
	 * lint: a run that reads none pays nothing for them.
	 *
	 * @internal Read by the CLI for scoped suppressions.
	 */
	positionedNodes(): readonly PositionedNode[] | null {
		if (this.#rustView) {
			return this.#rustView.nodes();
		}
		const document = this.document;
		// `MLNode` structurally satisfies `PositionedNode` (startLine, startCol, endLine, endCol,
		// localName, id, classList, parentElement, children, and closeTag on an element, are all
		// present). The double cast is needed because TypeScript can't verify structural
		// compatibility between the generic `MLNode<T, O>` and the plain interface at compile time.
		return document ? (document.nodeList as unknown as readonly PositionedNode[]) : null;
	}

	/**
	 * Where the elements of the document the latest {@link exec} linted that `selector` matches
	 * start, in every tree of the document (the content of a `template` element too) and in the
	 * order of the markup (TS `Document#deepQuerySelectorAll`); none when there is no document (it
	 * did not parse, or nothing was linted yet). It throws for a selector that cannot be read.
	 *
	 * @internal Read by `markuplint --search`.
	 */
	searchNodes(selector: string): readonly SearchedPosition[] {
		if (this.#rustView) {
			return this.#rustView.search(selector);
		}
		return searchDocument(this.document, selector);
	}

	/**
	 * The element of the document the latest {@link exec} linted at a position, and what the
	 * accessibility tree has of it (TS `Document#searchNodeByLocation` and
	 * `Document#getAccessibilityProp`): the hover of the language server. `null` when there is no
	 * element there, or no document (it did not parse, or nothing was linted yet).
	 *
	 * @param line - The 1-based line
	 * @param col - The column as `Document#searchNodeByLocation` reads it (the one of the start tag is 1)
	 * @param ariaVersion - The ARIA specification version
	 * @internal Read by the language server.
	 */
	accessibilityAt(line: number, col: number, ariaVersion: ARIAVersion): AccessibilityAt | null {
		if (this.#rustView) {
			return this.#rustView.accessibility(line, col, ariaVersion);
		}
		return accessibilityOfDocument(this.document, line, col, ariaVersion);
	}

	/**
	 * Whether a lint went through, so that {@link positionedNodes}, {@link searchNodes} and
	 * {@link accessibilityAt} answer for the file: `false` before the first {@link exec} through, and
	 * after a config that no longer loads dropped the core. A file that did not parse is linted: it
	 * has no document to read, and another lint would find the same.
	 *
	 * @internal Read by the language server, which lints before it answers a hover that comes first.
	 */
	get linted(): boolean {
		return this.#linted;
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

		// Rust path: resolve fabric first, then decide whether to use Rust or TS
		if (this.#options?.experimentalRustCore) {
			const fabric = await this.#provideFabric();
			if (!fabric) {
				this.#rustView = null;
				this.#linted = false;
				// A config that cannot be loaded fails the file, as it does on the TS path below.
				if (this.#configFailure) {
					log('exec: config cannot be loaded');
					return this.#reportConfigFailure(this.#configFailure);
				}
				log('exec: cancel (unsetuped yet)');
				return null;
			}

			const rustResult = await this.#tryExecRustPath(fabric);
			if (rustResult) {
				log('exec: end (rust path)');
				return rustResult;
			}

			// Fall through to TS path — core will be created below
			const core = await this.#createCore(fabric);
			this.#core = core;
			return this.#execWithCore(core);
		}

		// TS path (default)
		const core = await this.#setup();

		if (!core) {
			if (this.#configFailure) {
				log('exec: config cannot be loaded');
				return this.#reportConfigFailure(this.#configFailure);
			}
			log('exec: cancel (unsetuped yet)');
			return null;
		}

		return this.#execWithCore(core);
	}

	/**
	 * Executes linting using MLCore (TypeScript engine).
	 */
	async #execWithCore(core: MLCore): Promise<MLResultInfo> {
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
		this.#linted = true;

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
	 * Tells that a lint left the Rust engine: on stderr, for the CLI, and as a `log` event of the
	 * phase `experimental-rust-core:fallback`, for a consumer that has no stderr to read (the language
	 * server). The phase is a contract of that consumer, which matches it as a string because it also
	 * loads versions of this package that do not export it.
	 */
	#tellFallback(message: string) {
		// An engine that lints again (a watched file, the language server at every edit) has the same
		// reason every time: stderr hears it once, and the `log` event every time, for a consumer to keep
		// or drop as it needs.
		if (!this.#toldFallbacks.has(message)) {
			this.#toldFallbacks.add(message);
			process.stderr.write(message);
		}
		this.emit('log', 'experimental-rust-core:fallback', message.trim());
	}

	/**
	 * Attempts to execute linting via the Rust NAPI engine.
	 * Returns `null` if the native addon is missing, in which case the caller should fall back to the TS
	 * engine.
	 */
	async #tryExecRustPath(fabric: MLFabric): Promise<MLResultInfo | null> {
		const fix = this.#options?.fix ?? false;
		// Until this lint is through, there is no document of the Rust path to show: a fallback to
		// the TS engine below leaves the document to `MLCore`.
		this.#rustView = null;

		// Load NAPI binding
		let napi: NapiBinding;
		try {
			napi = await loadNapiBinding();
		} catch (error) {
			if (isFatalError(error)) {
				throw error;
			}
			this.#tellFallback(
				'⚠ [experimental-rust-core] NAPI binary not found — falling back to TypeScript engine.\n',
			);
			return null;
		}

		const sourceCode = await this.#file.getCode();

		// The extended specs of a framework are merged here, as the TS document does with them.
		const spec = schemaToSpec(fabric.schemas);
		// Build config JSON for Rust
		const browserSupport = await resolveBrowserSupport(fabric.ruleset, this.#file.path);
		const isHtmlParser = this.#parserModName === '@markuplint/html-parser';
		const configJson = buildRustConfigJson(
			fabric.ruleset,
			fabric.ruleCommonSettings,
			fabric.pretenders,
			browserSupport,
			this.#file.path,
			fabric.locale.locale,
			{
				parser: fabric.parser,
				isTsParser: !isHtmlParser,
				spec,
				documentMode: fabric.parserOptions.documentMode,
				parseErrorSeverity: fabric.severity.parseError,
			},
		);
		const specJson = JSON.stringify(spec);

		// The HTML parser is the Rust one; every other parser runs in TS, and its MLAST goes over.
		const tsParser = {
			parser: fabric.parser,
			parserOptions: fabric.parserOptions,
			severity: fabric.severity,
			spec,
			schemas: fabric.schemas,
			ruleCommonSettings: fabric.ruleCommonSettings,
			pretenders: fabric.pretenders,
			filename: this.#file.path,
		};
		const view = isHtmlParser
			? createHtmlDocumentView(napi, sourceCode, configJson, specJson)
			: createTsDocumentView(tsParser, sourceCode);
		const lintHtml = isHtmlParser
			? napi.lintHtml
			: (code: string, config: string, specJson: string) =>
					lintWithTsParser(napi, tsParser, code, config, specJson);

		log('exec: rust path lint');

		let napiViolations: NapiViolation[];
		try {
			napiViolations = lintHtml(sourceCode, configJson, specJson);
		} catch (error) {
			if (isFatalError(error)) {
				throw error;
			}
			// NAPI errors (config/spec parse failures) — report as lint error
			const message = error instanceof Error ? error.message : String(error);
			this.emit('lint-error', this.#file.path, sourceCode, new Error(message));
			// It went through, with no document to read, as the TS engine's lint that fails does: not the
			// document of a lint before it either.
			this.#rustView = NO_DOCUMENT_VIEW;
			this.#linted = true;
			return {
				violations: [
					{
						severity: 'error',
						message,
						ruleId: '@markuplint/core',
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

		// The document that was linted, for whoever asks for its nodes afterward. It is the code before
		// a fix, as the TS engine's document is. One that the configuration failed is none to read.
		const configFailure = readConfigFailure(napiViolations, fabric);
		this.#rustView = configFailure ? NO_DOCUMENT_VIEW : view;
		this.#linted = true;
		if (configFailure instanceof ConfigParserError) {
			napiViolations = fatalParseErrorViolations(configFailure, fabric.severity);
		} else if (configFailure) {
			return this.#reportConfigFailure(configFailure);
		}

		// What `MLCore.verify()` puts ahead of the rule violations; it does not run on this path.
		const configViolations = createConfigViolationsOf(fabric.ruleset, fabric.rules, fabric.configErrors ?? []);
		const deprecations = createRuleDeprecationViolations(fabric.ruleDeprecations ?? [], fabric.severity);
		// `MLCore.verify()` returns a document that did not parse as the one `parse-error`, without them.
		// The Rust engine reports the errors of mapping the node rules onto the document itself, as
		// `config-error`; they come after the errors of the config and before the deprecations.
		const configViolationsWith = (raw: readonly NapiViolation[]) =>
			isUnparsable(raw)
				? []
				: [
						...configViolations,
						...toViolations(
							raw.filter(v => v.ruleId === CONFIG_ERROR_RULE_ID),
							false,
						),
						...deprecations,
					];
		// The errors that the parser found in a document it did build come before the ones of the config.
		const violations = [
			...toViolations(
				napiViolations.filter(v => v.ruleId === PARSE_ERROR_RULE_ID),
				false,
			),
			...configViolationsWith(napiViolations),
			...toViolations(
				napiViolations.filter(v => v.ruleId !== PARSE_ERROR_RULE_ID && v.ruleId !== CONFIG_ERROR_RULE_ID),
				fix,
			),
		];

		let fixedCode = sourceCode;
		let fixSummary: FixSummary | undefined;
		if (fix) {
			if (violations.some(v => v.fix)) {
				// The fix loop lints the fixed code again; a pass that no longer parses is
				// the Rust engine's lone `parse-error` violation.
				let latest: readonly Violation[] = [];
				const result = await multiPassFix(sourceCode, violations, {
					load: code => {
						let parsed: boolean;
						try {
							const raw = lintHtml(code, configJson, specJson);
							// `MLCore.verify()` puts the violations of the config first in this list
							latest = [
								...configViolationsWith(raw),
								...toViolations(
									raw.filter(v => v.ruleId !== CONFIG_ERROR_RULE_ID),
									true,
								),
							];
							// Read off what the engine returned, not off `latest`: a `parse-error` the
							// config turns off is not reported but is still a document that did not parse.
							parsed = !isUnparsable(raw);
						} catch (error) {
							if (isFatalError(error)) {
								throw error;
							}
							// What the engine cannot lint is as good as unparsable: the loop goes
							// back to the last code it could, as it does with the TS engine.
							log('exec: rust path failed on fixed code: %O', error);
							latest = [];
							return Promise.resolve(false);
						}
						return Promise.resolve(parsed);
					},
					lint: () => Promise.resolve(latest),
				});
				fixedCode = result.code;
				fixSummary = result.summary;
			} else {
				fixSummary = {
					passCount: 0,
					totalApplied: 0,
					totalSkipped: 0,
					reachedMaxPasses: false,
					firstPassEdits: [],
				};
			}
		}

		// Built only when the dump is read: `debug` is on and a listener is there to read it.
		const debugMap = this.#options?.debug && this.listenerCount('lint') > 0 ? view.debugMap() : null;
		this.emit('lint', this.#file.path, sourceCode, violations, fixedCode, debugMap, fixSummary ?? null);
		return {
			violations,
			filePath: this.#file.path,
			sourceCode,
			fixedCode,
			status: 'processed',
			fixSummary,
		};
	}

	/**
	 * Resolves fabric and emits config-errors, but does NOT create MLCore.
	 * Used by the Rust path to get config/specs without the overhead of TS DOM construction.
	 */
	async #provideFabric(): Promise<MLFabric | null> {
		const fabric = await this.#provide();
		if (!fabric) {
			return null;
		}
		if (fabric.configErrors) {
			this.emit('config-errors', this.#file.path, fabric.configErrors);
		}
		return fabric;
	}

	/**
	 * Updates the source code and re-parses the document without re-resolving
	 * configuration.
	 *
	 * The pretenders that depend on the source — `pretenders.auto`, which walks
	 * the file's own imports, and the disambiguation of same-selector entries,
	 * which reads them too — are re-resolved from the new code; the ones that
	 * depend on the config and the filesystem only are kept from the latest
	 * config resolution (see #4064 and {@link PretenderResolver}).
	 *
	 * When calls overlap, only the latest one takes effect, and every call
	 * settles only once that latest one has — so a host that runs
	 * {@link exec} right after awaiting any of them (the VS Code extension
	 * does) lints the document the file now holds, never the previous
	 * document against the newer file. For the same reason a superseded call
	 * rejects when the latest one fails: resolving would tell its caller the
	 * latest code is in place when it is not.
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
	 * The body of one {@link setCode} call. Two checks against the sequence
	 * number: the one after setup spares a superseded call its resolution;
	 * the one after resolution keeps a superseded call that was already
	 * resolving from overwriting the newer result.
	 */
	async #applyCode(code: string, seq: number) {
		// The Rust path has no core to move onto the new code. The next `exec()` lints what the file
		// holds, and resolves the pretenders that depend on it (`#provide()` does, on every call).
		if (this.#options?.experimentalRustCore) {
			if (seq === this.#setCodeSeq) {
				this.#file.setCode(code);
			}
			return;
		}

		const core = await this.#setup();

		if (!core || seq !== this.#setCodeSeq) {
			return;
		}

		this.#file.setCode(code);
		const { pretenders, dependencies } = await this.#resolvePretendersForCurrentCode();

		if (seq !== this.#setCodeSeq) {
			return;
		}

		core.setCode(code, { pretenders });
		await this.#watchPretenderDependencies(dependencies);
	}

	/**
	 * Enables or disables watch mode. When enabled, the engine watches the
	 * files its result depends on — config files, and the component files
	 * `pretenders.scan` and `pretenders.auto` read — and re-lints automatically
	 * when one changes, is created, or is removed. Changes that arrive together
	 * are one re-lint, and the lint target itself is not watched: it may be
	 * watched and managed by a language server or text editor, which tells the
	 * engine through {@link setCode}.
	 *
	 * Not watched, so a change to them is picked up only by the next
	 * config-triggered re-lint: files that do not exist yet (a component that
	 * has not been created, a `scan` glob's new match), `node_modules`,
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
				this.#rustView = null;
				this.#linted = false;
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

		// The Rust path builds no core: `#exec()` resolves the config again (it is cached by now), and
		// a fallback to the TS engine builds the core it needs from what the file holds.
		if (!this.#options?.experimentalRustCore) {
			this.emit('log', 'update:core', this.#file.path);
			if (this.#core) {
				this.#core.update(fabric);
			} else {
				// No core yet — the config did not load until now. `#exec()` would
				// resolve once more through `#setup()`, for the fabric just resolved.
				await this.#createCore(fabric);
			}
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
	 * The other `errs` (a removed property, an invalid
	 * selector, a circular `extends`) leave the rest of the config usable, so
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
		const { parser, parserOptions, matched, parserModName } = resolvedParser;
		this.#parserModName = parserModName;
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

		const severity = {
			...configSet.config.severity,
			...this.#options?.severity,
		};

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

		const noRules = this.#options?.noRules ?? false;
		const rules = noRules ? [] : await this.#resolveRules();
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
			configErrors: configSet.errs,
			ruleDeprecations: noRules ? [] : configSet.ruleDeprecations,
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
				this.#configProvider.set(mergeConfig(this.#options.config), undefined, this.#options.config);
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
				: {
						...resolvedConfigSet,
						config: aliasedConfig,
						ruleDeprecations: ruleAliasWarnings,
					};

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
		if (!cache) {
			// A cache-busting re-resolve (e.g. watch mode after a file change) must also
			// invalidate `@markuplint/pretenders`' own module-level resolution caches —
			// otherwise a renamed export or a newly valid tsconfig `paths` alias keeps
			// resolving as it did before the change for the rest of the process's lifetime.
			await invalidatePretenderResolutionCaches();
		}
		// One resolver per config resolution: this is the only place the
		// pretenders that depend on the config and the filesystem (files /
		// imports / data / scan) are read. `setCode()` reuses it.
		this.#pretenderResolver = createPretenderResolver(configSet.config.pretenders);
		const { pretenders, dependencies } = await this.#resolvePretendersForCurrentCode();
		await this.#watchPretenderDependencies(dependencies);
		return pretenders;
	}

	/**
	 * Disambiguation runs here, on every call, and not only at config
	 * resolution: it reads the target's import statements, so it is as
	 * source-dependent as `auto` is.
	 *
	 * @returns The pretenders, and the files they were resolved from, which the
	 *   caller watches once it has adopted this resolution (a superseded one is dropped).
	 */
	async #resolvePretendersForCurrentCode(): Promise<{
		readonly pretenders: readonly Pretender[];
		readonly dependencies: ReadonlySet<string>;
	}> {
		const resolver = this.#pretenderResolver;
		const dependencies = new Set<string>();
		if (!resolver) {
			return { pretenders: [], dependencies };
		}
		const sourceCode = await this.#file.getCode();
		const pretenders = await resolver.resolve({ filePath: this.#file.path, sourceCode }, { dependencies });
		const disambiguated = await disambiguatePretendersForFile(this.#file.path, sourceCode, pretenders, {
			dependencies,
		});
		fileLog('Resolved pretenders: %O', disambiguated);
		return { pretenders: disambiguated, dependencies };
	}

	async #resolveRules() {
		const rules = await resolveRules();
		this.emit('rules', this.#file.path, rules);
		return rules;
	}

	#resolveRuleset(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		configSet: ConfigSet,
	) {
		// With no rule to evaluate, the rules the config sets are not read: none is reported as not found.
		const ruleset = convertRuleset(this.#options?.noRules ? {} : configSet.config);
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

// --- Rust NAPI helpers (module-level) ---

type NapiViolation = {
	ruleId: string;
	name?: string;
	severity: string;
	message: string;
	line: number;
	col: number;
	raw: string;
	/** The `reason` of the rule config, unless `reasonOnly` made it the message. */
	reason?: string;
	/** What the named rule group or named node rule the violation came from declares. */
	specConformance?: Violation['specConformance'];
	/** UTF-16 offsets, like `FixData` (napi objects have no tuple type, so a range is `[start, end]` as an array). */
	fix?: { edits: { range: number[]; text: string }[] };
	/**
	 * Set on the lone violation of code that no document can be built from: a `parse-error`, or a `config-error`
	 * when what cannot be read is in the configuration ({@link readConfigFailure}).
	 */
	isFatal?: boolean;
};

/**
 * `ruleId` of the violation for code that no document can be built from ({@link isUnparsable}), and of each error
 * that the parser found in a document it did build, which `severity.parseError` turns on.
 */
const PARSE_ERROR_RULE_ID = 'parse-error';

/** Whether the engine could not build a document: no rule ran, and the one violation says so. */
function isUnparsable(napiViolations: readonly NapiViolation[]): boolean {
	return napiViolations.some(v => v.isFatal);
}

/**
 * Converts what the Rust engine returned to {@link Violation}s. `fix` is kept only when asked
 * for, as the TS engine computes it only then.
 */
function toViolations(napiViolations: readonly NapiViolation[], withFix: boolean): Violation[] {
	return napiViolations
		.filter(v => v.severity !== SUPPRESSED_SEVERITY)
		.map(v => ({
			ruleId: v.ruleId,
			// The TS engine has no `name` key on a violation of a rule outside a named group.
			...(v.name ? { name: v.name } : {}),
			severity: v.severity as Violation['severity'],
			message: v.message,
			line: v.line,
			col: v.col,
			raw: v.raw,
			...(v.reason ? { reason: v.reason } : {}),
			// The TS engine has no `specConformance` key on a violation of a rule that declares none.
			...(v.specConformance ? { specConformance: v.specConformance } : {}),
			...(withFix &&
				v.fix && {
					fix: {
						edits: v.fix.edits.map(edit => ({
							range: [edit.range[0]!, edit.range[1]!] as const,
							text: edit.text,
						})),
					},
				}),
		}));
}

/**
 * What `MLCore` reports for a document its parser threw a {@link ParserError} for: the one
 * `parse-error` violation, `error` unless `severity.parseError` says otherwise. A fatal error has
 * no code, so the per-code form of the option cannot name it and it stays `error` there.
 */
function fatalParseErrorViolations(error: ParserError, { parseError }: MLFabric['severity']): NapiViolation[] {
	const severity =
		typeof parseError === 'object'
			? 'error'
			: parseError === false || parseError === 'off'
				? null
				: parseError == null || parseError === true
					? 'error'
					: parseError;
	// Kept when `severity.parseError` turns it off, so that the fix loop still knows the document
	// did not parse; `toViolations` leaves it out of what is reported.
	return [
		{
			ruleId: PARSE_ERROR_RULE_ID,
			severity: severity ?? SUPPRESSED_SEVERITY,
			message: error.message,
			line: error.line,
			col: error.col,
			raw: error.raw,
			isFatal: true,
		},
	];
}

/**
 * The error that the TS engine reports when an element comes to a selector (`nodeRules`, `childNodeRules`, a pretender)
 * or a regular expression (`regexSelector`) of the configuration that cannot be read. The Rust engine tells which one it
 * is, in the `raw` of a fatal `config-error`; the text of the error is that of the parser that rejects it in TS.
 *
 * - A selector: `MLDocument` matches it while it is built, and the `InvalidSelectorError` becomes the `parse-error` of a
 *   `ConfigParserError` that names the configuration, or the file that a pretender made by a scan or a file names.
 *   `ConfigProvider` creates every selector, so the config already holds an error with the text of the selector parser.
 *   Its message ends with the file it was found in, and with its position when it has one: what the parser said is what
 *   comes before.
 * - A regular expression: it fails the file as a config that cannot be loaded does.
 */
function readConfigFailure(napiViolations: readonly NapiViolation[], fabric: MLFabric): Error | null {
	const failure = napiViolations.find(v => v.isFatal && v.ruleId === CONFIG_ERROR_RULE_ID);
	if (!failure) {
		return null;
	}
	const { raw } = failure;
	const isSelector = [
		...(fabric.ruleset.nodeRules ?? []),
		...(fabric.ruleset.childNodeRules ?? []),
		...fabric.pretenders,
	].some(({ selector }) => selector === raw);
	if (!isSelector) {
		return readRegexLiteralError(raw) ?? new Error(failure.message);
	}
	const error = fabric.configErrors?.find(
		(candidate): candidate is ConfigParserError => candidate instanceof ConfigParserError && candidate.raw === raw,
	);
	const at = error?.message.lastIndexOf(` in ${error.filePath}`) ?? -1;
	const message = error ? (at === -1 ? error.message : error.message.slice(0, at)) : failure.message;
	// The pretenders are applied before the node rules are mapped, so the first of them with the selector is what failed
	const filePath = fabric.pretenders.find(({ selector }) => selector === raw)?.filePath;
	return new ConfigParserError(message, filePath ? { filePath, raw } : { filePath: 'the configuration' });
}

/** What `regexParser` throws for the literal, or `null` when it reads it. */
function readRegexLiteralError(literal: string): InvalidRegexLiteralError | null {
	try {
		regexParser(literal);
		return null;
	} catch (error) {
		if (error instanceof InvalidRegexLiteralError) {
			return error;
		}
		throw error;
	}
}

/** What a violation that is kept but not reported is given for a severity. */
const SUPPRESSED_SEVERITY = 'off';

/**
 * Lints a file of a parser that runs in TS: the parser builds the AST, and the Rust engine
 * evaluates it. A document the parser cannot build is the one `parse-error` violation, as the TS
 * engine reports it.
 */
function lintWithTsParser(
	napi: NapiBinding,
	tsParser: TsParserInput,
	code: string,
	configJson: string,
	specJson: string,
): NapiViolation[] {
	const { parser, parserOptions, severity, spec } = tsParser;
	let ast;
	try {
		ast = parser.parse(code, parserOptions);
	} catch (error) {
		if (isFatalError(error)) {
			throw error;
		}
		if (error instanceof ParserError) {
			return fatalParseErrorViolations(error, severity);
		}
		throw error;
	}
	// The values that the framework renders are read from the TS `Document`. It is built without the pretenders, which the
	// Rust engine applies itself: what an attribute written on a component renders as does not depend on them.
	const document = createRenderingDocument(ast, { ...tsParser, pretenders: [] });
	return napi.lint(mlastForRust(ast, { spec, parser, renderings: renderAttrs(document) }), configJson, specJson);
}

/** What the Rust engine needs of a parser that runs in TS, to lint a file of it and to describe the document. */
type TsParserInput = {
	readonly parser: MLFabric['parser'];
	readonly parserOptions: MLFabric['parserOptions'];
	readonly severity: MLFabric['severity'];
	readonly spec: Parameters<typeof mlastForRust>[1]['spec'];
	readonly schemas: MLFabric['schemas'];
	readonly ruleCommonSettings: MLFabric['ruleCommonSettings'];
	readonly pretenders: MLFabric['pretenders'];
	readonly filename: string;
};

/**
 * A TS `Document` built as `MLCore` builds it, for the values that the framework renders and for
 * the nodes of the file. Neither depends on the rules, so the ruleset is empty.
 */
function createRenderingDocument(
	ast: ReturnType<TsParserInput['parser']['parse']>,
	{ parser, schemas, ruleCommonSettings, pretenders, filename }: TsParserInput,
) {
	return new MLDocument(ast, convertRuleset(), schemas, ruleCommonSettings, {
		filename,
		endTag: parser.endTag,
		booleanish: parser.booleanish,
		attrExpressionLanguage: parser.attrExpressionLanguage,
		literalValues: parser.literalValues,
		tagNameCaseSensitive: parser.tagNameCaseSensitive,
		componentNameVariants: parser.componentNameVariants,
		isComponentName: parser.isComponentName?.bind(parser),
		isNativeTag: parser.isNativeTag?.bind(parser),
		attrNameCaseSensitive: parser.attrNameCaseSensitive,
		attrNameRoute: parser.attrNameRoute,
		templateContent: parser.templateContent,
		slotElement: parser.slotElement,
		isPassThroughComponent: parser.isPassThroughComponent?.bind(parser),
		// As `MLCore` builds its `Document`: which of two attributes of one name the element has, and how a
		// value is decoded, decide what an attribute renders as
		duplicateAttrPrecedence: parser.duplicateAttrPrecedence,
		componentDuplicateAttrPrecedence: parser.componentDuplicateAttrPrecedence,
		attrValueDecoding: parser.attrValueDecoding,
		componentAttrValueDecoding: parser.componentAttrValueDecoding,
		integrationPoints: parser.integrationPoints,
		pretenders,
	});
}

/** What a consumer reads of a document that could not be built: TS has `document === null` then. */
const NO_DOCUMENT_VIEW: RustDocumentView = {
	nodes: () => null,
	debugMap: () => null,
	search: () => [],
	accessibility: () => null,
};

/**
 * The view of a document that a parser running in TS built. The Rust engine evaluates its AST and
 * has no document of its own to describe, so it is the TS `Document` itself, built again from the
 * code when a consumer asks, exactly as the TS engine would have built it.
 */
function createTsDocumentView(tsParser: TsParserInput, code: string): RustDocumentView {
	let document: ReturnType<typeof createRenderingDocument> | null | undefined;
	const read = () => {
		if (document === undefined) {
			try {
				document = createRenderingDocument(tsParser.parser.parse(code, tsParser.parserOptions), tsParser);
			} catch (error) {
				// A file the parser cannot build has no document, as `MLCore#document` is an error then.
				if (isFatalError(error) || !(error instanceof ParserError)) {
					throw error;
				}
				document = null;
			}
		}
		return document;
	};
	return {
		// `MLNode` satisfies `PositionedNode` structurally; see `MLEngine#positionedNodes`.
		nodes: () => (read()?.nodeList ?? null) as readonly PositionedNode[] | null,
		debugMap: () => read()?.debugMap() ?? null,
		search: selector => searchDocument(read(), selector),
		accessibility: (line, col, ariaVersion) => accessibilityOfDocument(read(), line, col, ariaVersion),
	};
}

/**
 * TS `Document#deepQuerySelectorAll` as the position of each element it finds: the search of
 * `markuplint --search`. A document that is `null` did not parse and has none.
 */
function searchDocument(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: {
		readonly deepQuerySelectorAll: (
			selectors: string,
		) => readonly { readonly startLine: number; readonly startCol: number }[];
	} | null,
	selector: string,
): readonly SearchedPosition[] {
	return (document?.deepQuerySelectorAll(selector) ?? []).map(node => ({
		line: node.startLine,
		col: node.startCol,
	}));
}

/**
 * TS `Document#searchNodeByLocation` and `Document#getAccessibilityProp`: what the hover of the
 * language server reads. A document that is `null` did not parse and has none.
 */
function accessibilityOfDocument<O extends PlainData = undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<RuleConfigValue, O> | null,
	line: number,
	col: number,
	ariaVersion: ARIAVersion,
): AccessibilityAt | null {
	const node = document?.searchNodeByLocation(line, col);
	if (!document || !node?.is(node.ELEMENT_NODE)) {
		return null;
	}
	const aria = document.getAccessibilityProp(node, ariaVersion);
	return aria ? { node: node.localName, aria } : null;
}

type NapiBinding = RustInspectBinding & {
	lintHtml: (html: string, configJson: string, specJson: string) => NapiViolation[];
	lint: (mlastJson: string, configJson: string, specJson: string) => NapiViolation[];
	/** Undefined when the loaded module does not export it (a test double). */
	setPatternValidator?: (validator: ((value: string) => boolean) | undefined) => void;
	patternValidatorRegistered?: () => boolean;
};

let cachedNapi: NapiBinding | undefined;

async function loadNapiBinding(): Promise<NapiBinding> {
	if (cachedNapi) {
		return cachedNapi;
	}
	const mod = (await import('@markuplint/core')) as NapiBinding;
	// Node.js decides whether the value of a `pattern` attribute is a regular expression: the reader that the Rust
	// engine has may know another version of Unicode (`\p{…}`). A module without the setter is left alone (a test
	// double throws on a member it does not define, so `in` asks without reading it).
	if ('setPatternValidator' in mod) {
		mod.setPatternValidator?.(isValidPatternAttributeValue);
	}
	cachedNapi = mod;
	return cachedNapi;
}

/**
 * Whether the value of a `pattern` attribute compiles, as the HTML Standard compiles it: as a
 * JavaScript regular expression with the `v` flag, alone and then wrapped as `^(?:value)$`.
 * It is the `Pattern` type of `@markuplint/types` (`defs.ts`), which the TS engine runs, so
 * that both engines agree: keep them equal.
 *
 * @see https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression
 */
function isValidPatternAttributeValue(value: string): boolean {
	try {
		new RegExp(value, 'v');
		new RegExp(`^(?:${value})$`, 'v');
		return true;
	} catch {
		// Only the author's text can be at fault here, and a `SyntaxError` from it is the answer
		// "not a regular expression", not a broken invariant of markuplint: no `isFatalError()`
		// guard, as with the `Pattern` type.
		return false;
	}
}

const BROWSER_FEATURES_RULE = 'no-unsupported-browser-features';

/**
 * The browser support input of `no-unsupported-browser-features`, which the Rust engine cannot
 * resolve itself (browserslist) or read (the user's installed browser-compat-data). The targets
 * come from the global options of the rule and the file name, as in the TS rule, so they are
 * resolved once per file; nothing is resolved when the rule is not enabled.
 */
function resolveBrowserSupport(ruleset: Partial<Readonly<Ruleset>>, filename: string) {
	if (!enablesRule(ruleset, BROWSER_FEATURES_RULE)) {
		return;
	}
	const entry = Object.entries(ruleset.rules ?? {}).find(
		([id]) => id.split('/').pop() === BROWSER_FEATURES_RULE,
	)?.[1];
	const options =
		typeof entry === 'object' && entry !== null && 'options' in entry && typeof entry.options === 'object'
			? (entry.options as Parameters<typeof resolveBrowserSupportForRust>[1])
			: {};
	return resolveBrowserSupportForRust(filename, options ?? {});
}

/**
 * Whether `ruleset` turns the rule `ruleId` on, globally or for some nodes.
 *
 * The id is compared without its namespace prefix, as the Rust engine looks rules up
 * (`html-standard/no-duplicate-attr` and `no-duplicate-attr` are the same rule).
 */
function enablesRule(ruleset: Partial<Readonly<Ruleset>>, ruleId: string): boolean {
	const isOn = (config: unknown): boolean => {
		if (config === undefined || config === false) {
			return false;
		}
		if (typeof config === 'object' && config !== null) {
			const { value, disabled } = config as {
				value?: unknown;
				disabled?: unknown;
			};
			return value !== false && disabled !== true;
		}
		return true;
	};
	const hasRule = (rules: Readonly<Record<string, unknown>> | undefined): boolean =>
		Object.entries(rules ?? {}).some(([id, config]) => id.split('/').pop() === ruleId && isOn(config));

	return (
		hasRule(ruleset.rules) ||
		[...(ruleset.nodeRules ?? []), ...(ruleset.childNodeRules ?? [])].some(node => hasRule(node.rules))
	);
}

/**
 * Converts the TS Ruleset into a JSON string that the Rust LintConfig can deserialize.
 *
 * Rust LintConfig expects:
 * `{ rules: {...}, node_rules: [...], child_node_rules: [...], rule_common_settings: {...}, pretenders: [...] }`
 *
 * `pretenders` is the already-resolved list for this file: scanning the project, reading the
 * `files` and following `auto` stay in TS, and the Rust engine only applies the result.
 *
 * The names of the rules, those of the named groups and the named node rules included (`html-standard/no-duplicate-attr`),
 * are passed through as they are: what a name stands for is told in `crates/markuplint-rules/src/ruleset.rs`.
 *
 * `ruleCommonSettings` carries settings that several rules read but that belong to no
 * rule's own options (`ariaVersion`, which the ARIA rules fall back to when a rule has no
 * `ariaVersion` option of its own). Dropping it would make the Rust engine ignore the version
 * the TS engine applies.
 */
function buildRustConfigJson(
	ruleset: Partial<Readonly<Ruleset>>,
	ruleCommonSettings: Readonly<RuleCommonSettings>,
	pretenders: readonly Pretender[],
	browserSupport: Awaited<ReturnType<typeof resolveBrowserSupport>> | undefined,
	filename: string,
	locale: string,
	{
		parser,
		isTsParser,
		spec,
		documentMode,
		parseErrorSeverity,
	}: {
		/** The parser of the document, for its rules that are functions and its `literalValues`. */
		readonly parser: MLFabric['parser'];
		/** Whether the parser runs in TS, not in Rust. */
		readonly isTsParser: boolean;
		/** The merged spec of the document. */
		readonly spec: Parameters<typeof getBooleanAttrNames>[0];
		/** `parserOptions.documentMode`. */
		readonly documentMode: MLFabric['parserOptions']['documentMode'];
		/** `severity.parseError`, for the errors that do not keep the document from being built. */
		readonly parseErrorSeverity: MLFabric['severity']['parseError'];
	},
): string {
	return JSON.stringify({
		// The Rust HTML parser parses the source by it as `HtmlParser#tokenize` does (whether the document is a part of
		// a page decides what an id reference can tell: `hasElementOfUnknownId` of `@markuplint/ml-spec`). A parser
		// that runs in TS has read it already, and its MLAST says what it decided (`isFragment`).
		...(documentMode && { document_mode: documentMode }),
		severity: { parseError: parseErrorSeverity },
		rules: ruleset.rules ?? {},
		node_rules: ruleset.nodeRules ?? [],
		child_node_rules: ruleset.childNodeRules ?? [],
		// `browserSupport` belongs to no rule's own options (a node rule replaces them) and is
		// resolved per file, so it travels with the settings that every rule of the run shares.
		// `filename` is the document's path, which `no-mismatched-aspect-ratio` resolves a relative
		// `src` against; it is not a setting the user can give. Neither is `locale`: the name that
		// `i18n()` resolved (`en` or `ja`, `en` when there is no dictionary), which the Rust `t()`
		// reads its embedded copy of `@markuplint/i18n/locales/<locale>.json` by.
		rule_common_settings: {
			...ruleCommonSettings,
			...(browserSupport ? { browserSupport } : {}),
			filename,
			locale,
		},
		pretenders: pretenders.map(pretender => withComponentFlags(pretender, parser)),
		// What renders a literal as `MLAttr` does: one that a pretender writes as code (`{ expression }`), and one that is
		// written on a component, which becomes an attribute of the element that the component stands for. The `as`
		// attribute makes a component stand for an element without a pretender, so a document of a framework needs it always
		...((pretenders.length > 0 || isTsParser) && {
			literalRendering: {
				specLiteralValues: spec.literalValues,
				parserLiteralValues: parser.literalValues,
				booleanAttrNames: [...getBooleanAttrNames(spec)],
			},
		}),
	});
}

/**
 * Tells the Rust engine which name that a pretender gives is a component's. The rule is the parser's
 * (`MLParser#isComponentName`: a function, so it cannot go over JSON), and decides the type of the
 * element that the pretender makes (`authored` or `html`) and the namespace it is in. The answer goes
 * next to each name: `asIsComponent` for a string `as`, and `isComponent` on an `OriginalNode`, a slot
 * and an element of `contents`. So does that of `MLParser#isPassThroughComponent`, which tells whether what a
 * component of the slots and the contents renders is known.
 */
function withComponentFlags(pretender: Pretender, parser: MLFabric['parser']) {
	const isComponentName = (name: string) => parser.isComponentName?.(name) ?? isComponentNameByDefault(name);
	// The type requires `as`, but a pretender of an unchecked JSON file may have none, and then the
	// element is what its `as` attribute names, which `MLElement#pretending` and the Rust engine decide.
	const as: Pretender['as'] | null | undefined = pretender.as;
	if (as == null) {
		return pretender;
	}
	if (typeof as === 'string') {
		return { ...pretender, asIsComponent: isComponentName(as) };
	}
	const flags = (name: string) => ({
		isComponent: isComponentName(name),
		isPassThroughComponent: parser.isPassThroughComponent?.(name),
	});
	const flagContents = (contents: readonly PretenderContent[] | undefined) =>
		contents?.map(entry => ('element' in entry ? { ...entry, ...flags(entry.element) } : entry));
	const flagNode = (node: Omit<OriginalNode, 'slots'>) => ({
		...node,
		...flags(node.element),
		...(node.contents && { contents: flagContents(node.contents) }),
	});
	const { slots } = as;
	return {
		...pretender,
		as: {
			...flagNode(as),
			...(Array.isArray(slots) && {
				slots: slots.map(slot => flagNode(slot)),
			}),
		},
	};
}
