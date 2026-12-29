import type { AnyMLRule, MLRule } from './ml-rule/index.js';
import type { Ruleset } from './ruleset/index.js';
import type { MLFabric, MLSchema } from './types.js';
import type { LocaleSet } from '@markuplint/i18n';
import type { MLASTDocument, MLASTParseErrorCode, MLParser, ParserOptions } from '@markuplint/ml-ast';
import type {
	ChildNodeRule,
	FixData,
	NodeRule,
	PlainData,
	Pretender,
	RuleAliasWarning,
	RuleCommonSettings,
	RuleConfigValue,
	Severity,
	SeverityOptions,
	TextEdit,
	Violation,
} from '@markuplint/ml-config';

import { ConfigParserError, ParserError } from '@markuplint/parser-utils';
import { InvalidSelectorError } from '@markuplint/selector';

import { log, enableDebug } from './debug.js';
import { applyFixes } from './fix-applier.js';
import { Document } from './ml-dom/index.js';
import { expandNamedNodeRules, expandNamedRules } from './virtual-rule.js';

const resultLog = log.extend('result');

/**
 * What a configuration error says, without the name of the configuration: the document, which does not know the file,
 * calls it `the configuration`.
 */
function faultOf(error: Readonly<ConfigParserError>) {
	return error.message.slice(0, error.message.lastIndexOf(` in ${error.filePath}`));
}

/**
 * `ruleId` of a genuinely broken config (unresolved rule reference, plugin
 * resolution failure, ...). Exported so consumers that need to recognize
 * config-level violations (e.g. the CLI's per-run dedupe and failed-file
 * counting in `packages/markuplint/src/cli/command.ts`) reference the same
 * literal `MLCore.verify()` emits, instead of duplicating the string.
 *
 * Two severities share it. `MLCore.verify()` emits `warning`: the rest of the
 * config is still usable, so the file is linted. `MLEngine` emits `error`,
 * as the file's only violation, when the config cannot be loaded at all
 * (`ConfigLoadError`): no rule has looked at the file, so it must not pass.
 * `MLCore.verify()` emits `error` too for a selector that is not valid in the value or the options of
 * a rule, as that rule has not looked at the file.
 */
export const CONFIG_ERROR_RULE_ID = 'config-error';

/**
 * `ruleId` of a deprecated-but-working rule name notice — see
 * {@link CONFIG_ERROR_RULE_ID} for why this is exported rather than a
 * private literal.
 */
export const RULE_DEPRECATION_RULE_ID = 'rule-deprecation';

/**
 * Summary of the multi-pass fix process.
 */
export type FixSummary = {
	/** Number of fix passes executed (i.e., the number of times applyFixes was called) */
	readonly passCount: number;
	/** Total fixes applied across all passes */
	readonly totalApplied: number;
	/** Total fixes skipped (overlap) across all passes */
	readonly totalSkipped: number;
	/** Whether the maximum pass count was reached */
	readonly reachedMaxPasses: boolean;
	/**
	 * Applied edits from the FIRST pass only.
	 * These reference the original source code offsets, making them suitable
	 * for cursor offset computation via {@link computeCursorOffset}.
	 * Note: `firstPassEdits.length` may differ from `totalApplied` when
	 * multiple passes are executed.
	 */
	readonly firstPassEdits: readonly TextEdit[];
	/**
	 * Violations remaining in the final fixed code, re-verified after the
	 * last fix pass.
	 *
	 * Unlike {@link VerifyResult.violations} (which reflects the first pass
	 * only), this list is accurate for `fixedCode`. Callers that report
	 * post-fix results should prefer `fixSummary.finalPassViolations ?? violations`.
	 * Entries may carry `fix` data whose offsets refer to `fixedCode`.
	 *
	 * `undefined` when no fixes remain applied (none were applied, or the
	 * applied pass was rolled back); the first-pass violations are then
	 * accurate as-is.
	 */
	readonly finalPassViolations?: readonly Violation[];
};

/**
 * Options for {@link MLCore.verify}.
 */
export type VerifyOptions = {
	readonly fix?: boolean;
};

/**
 * The result of running {@link MLCore.verify}.
 */
export type VerifyResult = {
	/** Violations found during verification */
	readonly violations: readonly Violation[];
	/** The source code after applying fixes. `undefined` when fix is not enabled. */
	readonly fixedCode: string | undefined;
	/** Fix process summary. Present when fix=true. */
	readonly fixSummary?: FixSummary;
};

/**
 * Parameters for constructing an {@link MLCore} instance.
 * Extends {@link MLFabric} with the source code, filename, and debug flag.
 */
export type MLCoreParams = {
	/** The markup source code to lint */
	readonly sourceCode: string;
	/** The filename associated with the source code */
	readonly filename: string;
	/** Whether to enable debug logging */
	readonly debug?: boolean;
} & MLFabric;

/**
 * The core linting engine for markuplint.
 *
 * Parses markup source code into an AST, constructs a DOM document,
 * and verifies it against configured rules to produce violations.
 */
export class MLCore {
	#ast: MLASTDocument | null = null;
	#document!: Document<RuleConfigValue, PlainData> | ParserError;
	#filename: string;
	#locale: LocaleSet;
	#parser: MLParser;
	#parserOptions: ParserOptions;
	#severity: SeverityOptions;
	#pretenders: Pretender[];
	#rules: Readonly<MLRule<RuleConfigValue, PlainData>>[];
	#ruleset: Ruleset;
	#schemas: MLSchema;
	#ruleCommonSettings: RuleCommonSettings;
	#sourceCode: string;
	/**
	 * Config-time errors (named-rule expansion, the `configErrors` fabric input).
	 * Set once per construction/`update()` and never mutated by re-parsing.
	 */
	#configErrors: Error[];
	/**
	 * Deprecated-rule-name notices, kept structured and separate from
	 * `#configErrors` so `verify()` can report them under their own
	 * `rule-deprecation` ruleId. Set once per construction/`update()`, same
	 * lifecycle as `#configErrors`.
	 */
	#ruleDeprecations: readonly RuleAliasWarning[];
	/**
	 * Rule-mapping errors for the CURRENT document. Reset (not accumulated) on
	 * every `#createDocument()` so repeated `setCode()` calls don't duplicate
	 * them. See https://github.com/markuplint/markuplint/issues/3900.
	 */
	#mappingErrors: Error[] = [];
	/**
	 * Pre-expansion nodeRules preserved for hot-reload.
	 * When `update()` is called without a new ruleset, these are used as the
	 * source for `expandNamedNodeRules()` instead of the already-transformed
	 * `#ruleset.nodeRules` (which has alias keys and no `name` property).
	 */
	#originalNodeRules: readonly NodeRule[];
	#originalChildNodeRules: readonly ChildNodeRule[];
	#disabledNamespaces: readonly string[];

	constructor({
		parser,
		sourceCode,
		ruleset,
		rules,
		locale,
		schemas,
		ruleCommonSettings,
		parserOptions,
		severity,
		pretenders,
		filename,
		debug,
		configErrors,
		ruleDeprecations,
	}: MLCoreParams) {
		if (debug) {
			enableDebug();
		}

		this.#parser = parser;
		this.#sourceCode = sourceCode;
		this.#parserOptions = parserOptions;
		this.#locale = locale;
		this.#schemas = schemas;
		this.#ruleCommonSettings = ruleCommonSettings;
		this.#filename = filename;
		this.#severity = severity;
		this.#pretenders = [...pretenders];
		this.#configErrors = [...(configErrors ?? [])];
		this.#ruleDeprecations = [...(ruleDeprecations ?? [])];

		// Preserve pre-expansion nodeRules for hot-reload
		this.#originalNodeRules = ruleset.nodeRules ?? [];
		this.#originalChildNodeRules = ruleset.childNodeRules ?? [];

		const namedRulesResult = expandNamedRules(ruleset.rules ?? {}, rules);

		const allRulesForExpansion = [...rules, ...namedRulesResult.virtualRules];
		const nodeRuleResult = expandNamedNodeRules(this.#originalNodeRules, allRulesForExpansion);
		const childNodeRuleResult = expandNamedNodeRules(this.#originalChildNodeRules, allRulesForExpansion);

		const resolvedRules = namedRulesResult.resolvedRules;
		this.#rules = [...allRulesForExpansion, ...nodeRuleResult.virtualRules, ...childNodeRuleResult.virtualRules];
		this.#ruleset = {
			rules: resolvedRules,
			nodeRules: nodeRuleResult.transformedNodeRules,
			childNodeRules: childNodeRuleResult.transformedNodeRules,
			baseRuleToVirtualNames: buildBaseRuleToVirtualNames(namedRulesResult.virtualRules),
			baseRuleToScopedVirtualNames: buildBaseRuleToVirtualNames([
				...nodeRuleResult.virtualRules,
				...childNodeRuleResult.virtualRules,
			]),
			knownNamedRuleGroupKeys: ruleset.knownNamedRuleGroupKeys ?? new Set(),
			mappingErrors: [],
		};
		this.#disabledNamespaces = extractDisabledNamespaces(resolvedRules);
		this.#configErrors.push(...namedRulesResult.errors, ...nodeRuleResult.errors, ...childNodeRuleResult.errors);

		this.#parse();
		this.#createDocument();
	}

	/**
	 * The parsed document, or a {@link ParserError} if parsing failed.
	 */
	get document() {
		return this.#document;
	}

	/**
	 * Replaces the source code and re-parses the document.
	 *
	 * `options.pretenders` is for a host that re-resolves pretenders from the
	 * new source (`pretenders.auto` and selector disambiguation both read the
	 * file's own imports, see #4064): they take effect in this same re-parse.
	 * Routing them through {@link update} instead would also reset
	 * `configErrors` / `ruleDeprecations` to whatever that call carries — and
	 * those are config-time values an edit of the source does not change.
	 *
	 * @param sourceCode - The new markup source code
	 * @param options - `pretenders` replaces the current pretenders; omitted, they are kept
	 */
	setCode(sourceCode: string, options?: { readonly pretenders?: readonly Pretender[] }) {
		this.#sourceCode = sourceCode;
		if (options?.pretenders) {
			this.#pretenders = [...options.pretenders];
		}
		this.#parse();
		this.#createDocument();
	}

	/**
	 * Updates the linting configuration and re-creates the document.
	 * Only re-parses if parser options have changed.
	 *
	 * @param fabric - Partial fabric with the properties to update
	 */
	update({
		parser,
		ruleset,
		rules,
		locale,
		schemas,
		parserOptions,
		pretenders,
		severity,
		configErrors,
		ruleDeprecations,
	}: Partial<MLFabric>) {
		this.#parser = parser ?? this.#parser;
		this.#locale = locale ?? this.#locale;
		this.#schemas = schemas ?? this.#schemas;
		this.#pretenders = pretenders ? [...pretenders] : this.#pretenders;
		this.#severity = severity ?? this.#severity;
		this.#configErrors = [...(configErrors ?? [])];
		this.#ruleDeprecations = [...(ruleDeprecations ?? [])];

		const baseRules = rules ? [...rules] : this.#rules.filter(r => !r.baseRuleId);

		const incomingNodeRules = ruleset?.nodeRules ?? this.#originalNodeRules;
		const incomingChildNodeRules = ruleset?.childNodeRules ?? this.#originalChildNodeRules;

		const incomingRules = ruleset?.rules ?? this.#ruleset.rules;
		const namedRulesResult = expandNamedRules(incomingRules, baseRules);

		const allRulesForExpansion = [...baseRules, ...namedRulesResult.virtualRules];
		const nodeRuleResult = expandNamedNodeRules(incomingNodeRules, allRulesForExpansion);
		const childNodeRuleResult = expandNamedNodeRules(incomingChildNodeRules, allRulesForExpansion);

		if (ruleset?.nodeRules) {
			this.#originalNodeRules = ruleset.nodeRules;
		}
		if (ruleset?.childNodeRules) {
			this.#originalChildNodeRules = ruleset.childNodeRules;
		}

		const resolvedRules = namedRulesResult.resolvedRules;
		this.#rules = [...allRulesForExpansion, ...nodeRuleResult.virtualRules, ...childNodeRuleResult.virtualRules];
		this.#ruleset = {
			rules: resolvedRules,
			nodeRules: nodeRuleResult.transformedNodeRules,
			childNodeRules: childNodeRuleResult.transformedNodeRules,
			baseRuleToVirtualNames: buildBaseRuleToVirtualNames(namedRulesResult.virtualRules),
			baseRuleToScopedVirtualNames: buildBaseRuleToVirtualNames([
				...nodeRuleResult.virtualRules,
				...childNodeRuleResult.virtualRules,
			]),
			knownNamedRuleGroupKeys: ruleset?.knownNamedRuleGroupKeys ?? this.#ruleset.knownNamedRuleGroupKeys,
			mappingErrors: [],
		};
		this.#disabledNamespaces = extractDisabledNamespaces(resolvedRules);
		this.#configErrors.push(...namedRulesResult.errors, ...nodeRuleResult.errors, ...childNodeRuleResult.errors);

		if (
			parserOptions &&
			(parserOptions.ignoreFrontMatter !== this.#parserOptions.ignoreFrontMatter ||
				parserOptions.authoredElementName !== this.#parserOptions.authoredElementName)
		) {
			this.#parse();
		}
		this.#createDocument();
	}

	/**
	 * Runs all configured rules against the parsed document and returns violations.
	 *
	 * If the document failed to parse, a single parse-error violation is returned
	 * (unless parse errors are suppressed via severity options).
	 *
	 * When `fix` is true, fix callbacks are executed and the resulting TextEdits
	 * are applied via a multi-pass loop to produce `fixedCode`.
	 *
	 * **Important**: `violations` reflects the *first* pass only, while `fixedCode`
	 * may be the result of multiple fix passes. This means some violations in the
	 * array may already be resolved in `fixedCode`, and new violations introduced
	 * during later passes are not included in the array. Callers needing an accurate
	 * violation list for the fixed code should use `fixSummary.finalPassViolations`,
	 * which is re-verified against the final code whenever at least one fix was
	 * applied.
	 *
	 * @param fixOrOptions - Whether to attempt auto-fixing violations, or an options object
	 * @returns Violations from the initial analysis and the (possibly fixed) source code
	 */
	async verify(fix?: boolean): Promise<VerifyResult>;
	async verify(options?: VerifyOptions): Promise<VerifyResult>;
	async verify(fixOrOptions?: boolean | VerifyOptions): Promise<VerifyResult> {
		const options: VerifyOptions = typeof fixOrOptions === 'boolean' ? { fix: fixOrOptions } : (fixOrOptions ?? {});
		const fix = options.fix ?? false;

		const logEnabled = log.enabled;
		if (logEnabled) {
			log('verify: start');
		}
		const violations: Violation[] = [];
		if (this.#document instanceof ParserError) {
			const parseError = this.#createParseError(
				this.#document.message,
				this.#document.line,
				this.#document.col,
				this.#document.raw,
			);

			if (parseError) {
				violations.push(parseError);
			}
			// A selector that stops the document is not told twice
			const reported = parseError && this.#document instanceof ConfigParserError ? faultOf(this.#document) : null;
			violations.push(...this.#getConfigViolations(reported));
			if (logEnabled) {
				log('verify: error %o', this.#document.message);
			}
			return { violations, fixedCode: fix ? this.#sourceCode : undefined };
		}

		this.#pushNonFatalParseErrors(violations);

		// They are independent of the source code, so they are also included in `finalPassViolations`.
		const configViolations = this.#getConfigViolations();
		violations.push(...configViolations);

		const ruleViolations = await this.#runAllRules(fix);
		violations.push(...ruleViolations);

		if (resultLog.enabled) {
			// eslint-disable-next-line unicorn/no-array-reduce
			const { e, w, i } = violations.reduce(
				(c, v) => {
					if (v.severity === 'error') c.e += 1;
					if (v.severity === 'warning') c.w += 1;
					if (v.severity === 'info') c.i += 1;
					return c;
				},
				{ e: 0, w: 0, i: 0 },
			);
			resultLog('Error: %d', e);
			resultLog('Warning: %d', w);
			resultLog('Info: %d', i);
		}

		let fixedCode: string | undefined;
		let fixSummary: FixSummary | undefined;
		if (fix) {
			const hasFixes = violations.some(v => v.fix);
			if (hasFixes) {
				const originalSourceCode = this.#sourceCode;
				const originalAst = this.#ast;
				const originalDocument = this.#document;
				const originalMappingErrors = this.#mappingErrors;

				try {
					const fixResult = await this.#multiPassFix(violations);
					fixedCode = fixResult.code;
					fixSummary = fixResult.summary;
					if (configViolations.length > 0 && fixSummary.finalPassViolations) {
						// Config-level violations persist regardless of fixing;
						// keep them visible in the post-fix violation list.
						fixSummary = {
							...fixSummary,
							finalPassViolations: [...configViolations, ...fixSummary.finalPassViolations],
						};
					}
				} finally {
					// Restore original state - verify() must be non-mutating.
					// The fix loop re-parses, and each #createDocument resets
					// #mappingErrors; restore it to the pre-fix document's.
					this.#sourceCode = originalSourceCode;
					this.#ast = originalAst;
					this.#document = originalDocument;
					this.#mappingErrors = originalMappingErrors;
				}
			} else {
				fixedCode = this.#sourceCode;
				fixSummary = {
					passCount: 0,
					totalApplied: 0,
					totalSkipped: 0,
					reachedMaxPasses: false,
					firstPassEdits: [],
				};
			}
		}

		if (logEnabled) {
			log('verify: end');
		}
		return { violations, fixedCode, fixSummary };
	}

	#createDocument() {
		// Reset up front: mapping errors belong to the document being (re)built,
		// so a failed parse or build must not leave a previous document's errors
		// behind. Repopulated below only on a successful build. See #3900.
		this.#mappingErrors = [];
		if (!this.#ast) {
			return;
		}
		try {
			this.#document = new Document(this.#ast, this.#ruleset, this.#schemas, this.#ruleCommonSettings, {
				filename: this.#filename,
				endTag: this.#parser.endTag,
				booleanish: this.#parser.booleanish,
				attrExpressionLanguage: this.#parser.attrExpressionLanguage,
				literalValues: this.#parser.literalValues,
				templateContent: this.#parser.templateContent,
				slotElement: this.#parser.slotElement,
				hasChildrenProp: this.#parser.hasChildrenProp,
				tagNameCaseSensitive: this.#parser.tagNameCaseSensitive,
				componentNameVariants: this.#parser.componentNameVariants,
				// The parser's own rule, called on the parser: a method of a class that reads its own state
				isComponentName: this.#parser.isComponentName?.bind(this.#parser),
				isNativeTag: this.#parser.isNativeTag?.bind(this.#parser),
				isPassThroughComponent: this.#parser.isPassThroughComponent?.bind(this.#parser),
				attrNameCaseSensitive: this.#parser.attrNameCaseSensitive,
				attrNameRoute: this.#parser.attrNameRoute,
				duplicateAttrPrecedence: this.#parser.duplicateAttrPrecedence,
				componentDuplicateAttrPrecedence: this.#parser.componentDuplicateAttrPrecedence,
				attrValueDecoding: this.#parser.attrValueDecoding,
				componentAttrValueDecoding: this.#parser.componentAttrValueDecoding,
				textReading: this.#parser.textReading,
				integrationPoints: this.#parser.integrationPoints,
				markupInCode: this.#parser.markupInCode,
				pretenders: this.#pretenders,
			});
			// Collect errors from rule mapping (e.g., invalid wildcard usage).
			// Reset rather than append: the Document constructor regenerates
			// `mappingErrors` on every call, so accumulating them would duplicate
			// the same errors on each re-parse (e.g. via setCode). See #3900.
			this.#mappingErrors = [...this.#ruleset.mappingErrors];
			this.#ruleset.mappingErrors.length = 0;
		} catch (error) {
			if (error instanceof ParserError) {
				this.#document = error;
			} else {
				throw error;
			}
		}
	}

	/**
	 * Surfaces non-fatal parser conformance errors collected by the underlying
	 * parser (e.g., parse5's `onParseError` events on `MLASTDocument.parseErrors`)
	 * via the same `parse-error` violation channel as fatal `ParserError`s.
	 *
	 * Order contract (relied on by every rule spec under
	 * `@markuplint/rules/src/**`): each `parseErrors` entry is pushed in the
	 * order the parser emitted it, *before* any rule iteration runs. Tests
	 * that match on `toStrictEqual([...])` depend on this position.
	 *
	 * Severity resolution:
	 *
	 * - `severity.parseError` is a `Partial<Record<MLASTParseErrorCode, …>>` →
	 *   each entry's `code` looks up its own severity; codes absent from the
	 *   record default to `'off'` (suppressed).
	 * - `severity.parseError` is a single severity string/boolean → applied
	 *   uniformly to every entry.
	 * - `severity.parseError` is unset → **all non-fatal codes are off**.
	 *   Users must opt in explicitly.
	 *
	 * @param violations The verify-time violations array to mutate.
	 */
	#pushNonFatalParseErrors(violations: Violation[]): void {
		const parseErrors = this.#ast?.parseErrors;
		if (!parseErrors) {
			return;
		}

		// Build the Set of parse5 codes that an active ml rule has claimed
		// responsibility for via `meta.mirrorsParseErrorCodes`. The user's
		// ruleset decides whether each rule's declaration is in scope:
		//
		// - Rule **set** in the ruleset (config !== undefined) — whatever the
		//   value (`true`, `false`, severity, object) — the user has expressed
		//   intent about this check. Honour the mirror declaration:
		//   - active: the rule itself will report violations for those codes
		//   - disabled (`false`): the user explicitly opted out, so the channel
		//     stays silent too — no surprise re-surfacing
		// - Rule **not mentioned** (config === undefined) — pure default. The
		//   parse-error channel remains the channel of record for those codes
		//   and surfaces them when the user has opted in via `severity.parseError`.
		//
		// This keeps the responsibility clean: rule packages declare what they
		// cover (static metadata); ml-core honours the user's ruleset choice;
		// no per-node logic, no hard-coded code→rule map.
		const mirroredCodes = new Set<string>();
		for (const rule of this.#rules) {
			if (rule.mirrorsParseErrorCodes.length === 0) {
				continue;
			}
			// The rule is "mentioned in the ruleset" if **either** the alias
			// name OR the base rule name has an entry. Two entry styles exist:
			//
			// - Direct user configs use base rule names: `rules.attr-duplication`
			// - Preset named nodeRules use alias names: `rules['html-standard/attr-duplication']`
			//
			// `MLRule` for a preset-aliased entry has `rule.name = 'html-standard/...'`
			// and `rule.baseRuleId = 'attr-duplication'`; for a direct entry,
			// `rule.name = 'attr-duplication'` and `baseRuleId` is undefined.
			// Checking both names covers both styles.
			const aliasConfig = this.#ruleset.rules[rule.name];
			const baseConfig = rule.baseRuleId === undefined ? undefined : this.#ruleset.rules[rule.baseRuleId];
			if (aliasConfig === undefined && baseConfig === undefined) {
				continue;
			}
			for (const code of rule.mirrorsParseErrorCodes) {
				mirroredCodes.add(code);
			}
		}

		for (const parserError of parseErrors) {
			if (mirroredCodes.has(parserError.code)) {
				continue;
			}
			const violation = this.#createParseError(
				`Parser conformance error: ${parserError.code}`,
				parserError.startLine,
				parserError.startCol,
				parserError.raw,
				parserError.code,
			);
			if (violation) {
				violations.push(violation);
			}
		}
	}

	/**
	 * What is wrong with the configuration. It does not depend on the source code, so a file that cannot be parsed has
	 * it too: the severity of that very error may be what is misspelled.
	 *
	 * @param reported - The fault ({@link faultOf}) that is reported already
	 */
	#getConfigViolations(reported: string | null = null): readonly Violation[] {
		const definedRuleName = new Set(this.#rules.map(rule => rule.name));

		const setRuleNames = new Set([
			...Object.keys(this.#ruleset.rules),
			...this.#ruleset.nodeRules.flatMap(nodeRule => Object.keys(nodeRule.rules ?? {})),
			...this.#ruleset.childNodeRules.flatMap(childNodeRule => Object.keys(childNodeRule.rules ?? {})),
		]);

		const configViolations: Violation[] = [];

		for (const setRuleName of setRuleNames) {
			// Skip wildcard patterns (e.g., "a11y/*") — they are namespace disable entries, not rule references
			if (setRuleName.endsWith('/*')) {
				continue;
			}
			// Skip a named rule group disabled via top-level `rules` (e.g. "html-standard/foo": false).
			// `expandNamedRules` intentionally doesn't instantiate a virtual rule when the merged value
			// already resolved to `false` (there's nothing to run), so it never appears in `definedRuleName`.
			// `knownNamedRuleGroupKeys` (threaded from config merge — see its JSDoc) tells a genuine
			// named-group disable apart from a typo'd/nonexistent rule name that also happens to be
			// set to `false` with a `/` in its key; only the former is exempt from this check.
			if (this.#ruleset.rules[setRuleName] === false && this.#ruleset.knownNamedRuleGroupKeys.has(setRuleName)) {
				continue;
			}
			if (!definedRuleName.has(setRuleName)) {
				configViolations.push({
					ruleId: CONFIG_ERROR_RULE_ID,
					severity: 'warning',
					message: `Rule not found: ${setRuleName}`,
					col: 1,
					line: 1,
					raw: '',
				});
			}
		}

		for (const error of [...this.#configErrors, ...this.#mappingErrors]) {
			if (reported != null && error instanceof ConfigParserError && faultOf(error) === reported) {
				continue;
			}
			configViolations.push({
				ruleId: CONFIG_ERROR_RULE_ID,
				severity: 'warning',
				message: error.message,
				col: 1,
				line: 1,
				raw: '',
			});
		}

		const deprecationSeverity = this.#resolveDeprecationSeverity();
		if (deprecationSeverity != null) {
			for (const { deprecatedName, replacedBy } of this.#ruleDeprecations) {
				configViolations.push({
					ruleId: RULE_DEPRECATION_RULE_ID,
					severity: deprecationSeverity,
					message: `Rule "${deprecatedName}" is deprecated and will be removed in v6. Use ${replacedBy.join(', ')} instead.`,
					col: 1,
					line: 1,
					raw: '',
				});
			}
		}

		return configViolations;
	}

	/**
	 * Resolves `severity.deprecation`, honouring its single-value form only
	 * (unlike `severity.parseError`, there's no fixed enum of deprecated rule
	 * names to key a per-code `Record` on).
	 *
	 * Unlike `#createParseError`'s parse-error channel, this defaults to
	 * `'warning'` (not off/suppressed) when unset — the deprecation channel
	 * is being carved out of the always-on `config-error` channel, not
	 * introduced cold, so leaving the option unset must not silence a notice
	 * users already see today.
	 *
	 * @returns the resolved severity, or `null` if suppressed.
	 */
	#resolveDeprecationSeverity(): Violation['severity'] | null {
		return resolveUniformSeverity(this.#severity.deprecation, 'warning');
	}

	/**
	 * Builds a `ruleId: 'parse-error'` violation, honouring
	 * `severity.parseError`.
	 *
	 * If `code` is supplied (non-fatal `parseErrors` entry) and the option is
	 * a `Partial<Record<code, severity>>`, the per-code value is used (absent
	 * codes default to `'off'`). If the option is unset, non-fatal entries
	 * are suppressed (opt-in only) while fatal errors (no `code`) still
	 * default to `'error'`.
	 *
	 * @returns the violation, or `null` if suppressed.
	 */
	#createParseError(
		message: string,
		line: number,
		col: number,
		raw: string,
		code?: MLASTParseErrorCode,
	): Violation | null {
		const cfg = this.#severity.parseError;

		// Fatal ParserErrors (no `code`) can't be targeted by the per-code
		// Record form, so they fall back to `'error'` there; under the
		// uniform form they default to `'error'` too, while non-fatal entries
		// default to suppressed when unset — see `resolveUniformSeverity`.
		const severity =
			typeof cfg === 'object'
				? code == null
					? 'error'
					: resolveUniformSeverity(cfg[code], null)
				: resolveUniformSeverity(cfg, code == null ? 'error' : null);

		if (severity == null) {
			return null;
		}

		return {
			ruleId: 'parse-error',
			severity,
			message,
			line,
			col,
			raw,
		};
	}

	/**
	 * ESLint-style multi-pass fix loop (modeled after SourceCodeFixer).
	 *
	 * **Callers must save/restore `#sourceCode`, `#ast`, and `#document`** because
	 * this method mutates them during intermediate re-parse steps.
	 */
	async #multiPassFix(initialViolations: readonly Violation[]): Promise<{ code: string; summary: FixSummary }> {
		// Same safety cap as ESLint's SourceCodeFixer (10 passes).
		const MAX_FIX_PASSES = 10;
		const logEnabled = log.enabled;
		let currentCode = this.#sourceCode;
		let fixes = extractFixes(initialViolations);

		let totalApplied = 0;
		let totalSkipped = 0;
		let firstPassEdits: readonly TextEdit[] = [];

		// The input code of each pass, keyed by code string, for N-pass cycle
		// detection (A → B → A as well as longer cycles such as A → B → C → A).
		const codeHistory = new Map<string, number>([[currentCode, 0]]);

		// Violations from the latest #runAllRules call, valid for `currentCode`.
		// Reused by the final verification below to avoid a redundant re-run
		// when the loop already re-verified the final code.
		let latestViolations: readonly Violation[] | undefined;

		// The most recent code that is known to parse successfully. Used to roll
		// back a pass whose output fails to parse.
		let lastParsableCode = currentCode;

		let pass = 0;
		for (; pass < MAX_FIX_PASSES; pass++) {
			if (logEnabled) {
				log('fix pass %d: %d fixes', pass, fixes.length);
			}
			const result = applyFixes(currentCode, fixes);

			totalApplied += result.applied.length;
			totalSkipped += result.skipped.length;
			if (pass === 0) {
				firstPassEdits = result.appliedEdits;
			}

			if (result.applied.length === 0) {
				if (logEnabled) {
					log('fix pass %d: no fixes applied, stopping', pass);
				}
				break;
			}

			if (result.output === currentCode) {
				if (logEnabled) {
					log('fix pass %d: output unchanged, stopping', pass);
				}
				break;
			}

			// Cycle detection: if the output matches the input of any earlier pass,
			// fixes are oscillating (A → B → A, A → B → C → A, ...) and will never converge.
			const cycleStart = codeHistory.get(result.output);
			if (cycleStart !== undefined) {
				if (logEnabled) {
					log(
						'fix pass %d: cycle detected (output matches the input of pass %d, cycle length %d), stopping',
						pass,
						cycleStart,
						pass + 1 - cycleStart,
					);
				}
				currentCode = result.output;
				latestViolations = undefined;
				break;
			}

			currentCode = result.output;
			codeHistory.set(currentCode, pass + 1);
			latestViolations = undefined;

			// Parse the output immediately — for the next pass or for the final
			// verification — so an unparsable output is always rolled back
			// instead of being returned (and written to disk) broken.
			this.#sourceCode = currentCode;
			this.#parse();
			this.#createDocument();

			if (this.#document instanceof ParserError) {
				if (logEnabled) {
					log('fix pass %d: produced unparsable code, reverting to the previous parsable code', pass);
				}
				currentCode = lastParsableCode;
				totalApplied -= result.applied.length;
				if (pass === 0) {
					firstPassEdits = [];
				}
				break;
			}
			lastParsableCode = currentCode;

			if (result.skipped.length === 0) {
				if (logEnabled) {
					log('fix pass %d: all fixes applied, stopping', pass);
				}
				break;
			}

			// --- Multi-pass path (only when overlapping fixes exist) ---
			if (logEnabled) {
				log('fix pass %d: %d skipped, re-running rules for next pass', pass, result.skipped.length);
			}

			const newViolations = await this.#runAllRules(true);
			latestViolations = newViolations;
			fixes = extractFixes(newViolations);
			if (fixes.length === 0) {
				if (logEnabled) {
					log('fix pass %d: no more fixable violations, stopping', pass);
				}
				break;
			}
		}

		const reachedMaxPasses = pass === MAX_FIX_PASSES;
		if (reachedMaxPasses && logEnabled) {
			log('fix: reached maximum number of passes (%d), some fixes may not have been applied', MAX_FIX_PASSES);
		}

		// Final verification (#3890): compute the violations that remain in the
		// final code. When the loop already re-verified `currentCode`, reuse that
		// result; otherwise re-run rules once (re-parsing first unless the parsed
		// state already corresponds to `currentCode`).
		let finalPassViolations: readonly Violation[] | undefined;
		if (totalApplied > 0) {
			if (latestViolations === undefined) {
				if (this.#sourceCode !== currentCode) {
					this.#sourceCode = currentCode;
					this.#parse();
					this.#createDocument();
				}
				if (!(this.#document instanceof ParserError)) {
					latestViolations = await this.#runAllRules(true);
				}
			}
			if (latestViolations !== undefined) {
				const collected: Violation[] = [];
				this.#pushNonFatalParseErrors(collected);
				collected.push(...latestViolations);
				finalPassViolations = collected;
			}
		}

		return {
			code: currentCode,
			summary: {
				passCount: Math.min(pass + 1, MAX_FIX_PASSES),
				totalApplied,
				totalSkipped,
				reachedMaxPasses,
				firstPassEdits,
				finalPassViolations,
			},
		};
	}

	/**
	 * Runs every rule. A selector of `nodeRules` or `childNodeRules` that the markup does not decide for an element (a
	 * condition on a value known only when it is rendered, on an attribute that a spread attribute may set) maps the
	 * rules as if it were not met; the rules are then run again as if it were met, and a violation is kept only when both
	 * runs report it, identically (the same rule, position, message and severity, and the same fix, which is dropped
	 * when it differs): the markup does not tell which configuration the element has. A document that has such a selector
	 * runs every rule twice.
	 */
	async #runAllRules(fix: boolean): Promise<Violation[]> {
		const violations = await this.#runRulesOnce(fix);
		if (this.#document instanceof ParserError || !this.#document.hasUndecidedRuleSelector) {
			return violations;
		}
		const restore = this.#document.applyUndecidedRuleSelectors();
		let others: Violation[];
		try {
			others = await this.#runRulesOnce(fix);
		} finally {
			restore();
		}
		const key = (v: Violation) => JSON.stringify([v.ruleId, v.name, v.severity, v.line, v.col, v.message, v.raw]);
		const otherByKey = new Map(others.map(v => [key(v), v]));
		return violations.flatMap(v => {
			const other = otherByKey.get(key(v));
			if (!other) {
				return [];
			}
			if (JSON.stringify(v.fix) === JSON.stringify(other.fix)) {
				return [v];
			}
			return [{ ...v, fix: undefined }];
		});
	}

	async #runRulesOnce(fix: boolean): Promise<Violation[]> {
		const logEnabled = log.enabled;
		const violations: Violation[] = [];
		if (this.#document instanceof ParserError) {
			return violations;
		}
		for (const rule of this.#rules) {
			// For virtual rules, check disable conditions:
			// 1. Exact name match: rules["alias/name"]: false
			// 2. Group disable: rules["groupName"]: false (multi-entry named nodeRules)
			// 3. Namespace wildcard: rules["scope/*"]: false
			// Note: base rule name disable (rules["baseRuleName"]: false) is handled
			// during expandNamedRules for named rule groups in the rules section.
			if (
				rule.baseRuleId &&
				(this.#ruleset.rules[rule.name] === false ||
					(rule.groupName && this.#ruleset.rules[rule.groupName] === false) ||
					this.#disabledNamespaces.some(ns => rule.name.startsWith(ns)))
			) {
				continue;
			}

			const ruleInfo = rule.getRuleInfo(this.#ruleset, rule.name);
			if (ruleInfo.disabled && ruleInfo.nodeRules.length === 0 && ruleInfo.childNodeRules.length === 0) {
				continue;
			}

			if (logEnabled) {
				log('%s Rule: verify', rule.name);
			}
			const results = await rule.verify(this.#document, this.#locale, fix).catch(error => {
				if (error instanceof ParserError || error instanceof InvalidSelectorError) {
					return error;
				}
				throw error;
			});

			if (results instanceof ParserError) {
				const parseError = this.#createParseError(results.message, results.line, results.col, results.raw);
				if (parseError) {
					if (logEnabled) {
						log('%s Rule: verify error %o', rule.name, results.message);
					}
					violations.push(parseError);
				}
			} else if (results instanceof InvalidSelectorError) {
				// A selector in the options of the rule (`require-element`), which the check of the configuration does not
				// know: only the rule tells which of its options is a selector. It is no parse error, which
				// `severity.parseError` turns off
				violations.push({
					ruleId: CONFIG_ERROR_RULE_ID,
					severity: 'error',
					message: `${results.message} in the "${rule.name}" rule`,
					line: 1,
					col: 1,
					raw: '',
				});
			} else {
				violations.push(...results);
			}
			if (logEnabled) {
				log('%s Rule: verify end', rule.name);
			}
		}
		return violations;
	}

	#parse() {
		try {
			this.#ast = this.#parser.parse(this.#sourceCode, this.#parserOptions);
		} catch (error) {
			if (log.enabled) {
				log('Caught the parse error: %O', error);
			}
			this.#ast = null;
			if (error instanceof ParserError) {
				this.#document = error;
			} else {
				throw error;
			}
		}
	}
}

/**
 * Normalizes a single-value `Severity | 'off' | boolean | undefined` option
 * (the shape `severity.deprecation` and `severity.parseError`'s uniform/
 * per-code leaf values share) to a resolved severity or `null` (suppressed).
 *
 * Shared so the same three-way rule — `false`/`'off'` → suppressed, `true` →
 * `'error'`, unset → `defaultWhenUnset` — isn't reimplemented at each call
 * site as channels using this shape are added.
 */
function resolveUniformSeverity(
	cfg: Severity | 'off' | boolean | undefined,
	defaultWhenUnset: Violation['severity'] | null,
): Violation['severity'] | null {
	if (cfg === false || cfg === 'off') {
		return null;
	}
	if (cfg == null) {
		return defaultWhenUnset;
	}
	return cfg === true ? 'error' : cfg;
}

function extractDisabledNamespaces(rules: { readonly [key: string]: unknown }): readonly string[] {
	return Object.entries(rules)
		.filter(([key, value]) => key.endsWith('/*') && value === false)
		.map(([key]) => key.slice(0, -1)); // "a11y/*" → "a11y/"
}

/**
 * Used by nodeRules/childNodeRules to propagate settings (especially `false`)
 * to virtual rules created by NamedRuleGroups.
 */
function buildBaseRuleToVirtualNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	virtualRules: readonly AnyMLRule[],
): ReadonlyMap<string, readonly string[]> {
	const map = new Map<string, string[]>();
	for (const vRule of virtualRules) {
		if (!vRule.baseRuleId) {
			continue;
		}
		const list = map.get(vRule.baseRuleId);
		if (list) {
			list.push(vRule.name);
		} else {
			map.set(vRule.baseRuleId, [vRule.name]);
		}
	}
	return map;
}

function extractFixes(violations: readonly Violation[]): FixData[] {
	const fixes: FixData[] = [];
	for (const v of violations) {
		if (v.fix) {
			fixes.push(v.fix);
		}
	}
	return fixes;
}
