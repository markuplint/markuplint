/**
 * Cross-cutting error classes and tier guards for markuplint.
 *
 * Every runtime error in markuplint belongs to one of three tiers, which
 * determine where it may be caught and how it surfaces to the user:
 *
 * - **Tier 1 (Fatal)** — markuplint's own invariants are broken
 *   (`TypeError`, `ReferenceError`, `RangeError`, `SyntaxError` raised by
 *   markuplint's own code, `UnexpectedCallError`, or non-`Error` throws).
 *   Continuing cannot produce trustworthy results, so these must never be
 *   caught, converted, or silenced; they propagate to the process boundary.
 * - **Tier 2 (Per-file recoverable)** — environmental or configuration
 *   failures scoped to one file (config unloadable, parser module not
 *   installed, file I/O failure, a regular expression literal of the config
 *   that `RegExp` rejects: `InvalidRegexLiteralError`). `MLEngine.exec()` (package `markuplint`)
 *   is the conversion boundary: it emits a `lint-error` event and returns a
 *   single error-severity violation for that file so other files keep
 *   processing. For a config that cannot be loaded (`ConfigLoadError`, or any
 *   other non-fatal error thrown while resolving it) the file is not linted
 *   and the violation's ruleId is `config-error`.
 * - **Tier 3 (Violation)** — the user's source code or config is at fault
 *   (`ParserError` family, `InvalidSelectorError`). `MLCore.verify()`
 *   (`@markuplint/ml-core`) is the conversion boundary: these become
 *   ordinary violations (`parse-error` / `config-error`) merged into lint
 *   results, because the user can fix them like any other violation.
 *   Deprecated-rule-name notices are a third synthetic ruleId on the same
 *   boundary (`rule-deprecation`) — kept structured end-to-end
 *   (`RuleAliasWarning[]` from `@markuplint/ml-config`'s `rule-aliases.ts`)
 *   rather than as generic `Error`s, so they never collapse into
 *   `config-error`.
 *
 * Rules for any new `catch` block in the monorepo:
 *
 * 1. Guard Tier 1 first — re-throw via {@link isFatalError} before any
 *    generic handling, so implementation bugs are never swallowed.
 * 2. Convert at the boundary that owns the tier (see above), not deeper.
 * 3. Never silently swallow — re-throw, convert to a visible result, or
 *    log via the `debug` logger. Empty `catch {}` blocks are prohibited.
 *
 * Known intentional exceptions to rule 1, documented at their call sites:
 * accessible-name computation (`accname.ts` in `@markuplint/ml-core`),
 * dynamic module import (`general-import.ts` in `@markuplint/file-resolver`),
 * the JSON-aware `import()` (`import-module.ts` there, whose `catch` wraps one `import()` alone
 * and turns to `require()` when the runtime reports a JSON module without the import attribute,
 * a `TypeError`, re-throwing any other failure as it is),
 * the module probe (`module-exists.ts` there, whose `catch` turns to `require.resolve()` after
 * `import()` fails),
 * the search for a package from a configuration (`resolve-module.ts` there, whose `catch` wraps the
 * resolution alone and takes a report with a code for a miss, as a name that is no specifier is
 * reported with a `TypeError`),
 * configuration file loading (`cosmiconfig.ts` in `@markuplint/file-resolver`),
 * the import of the component scanner of a parser (`getScanner` in `scanner-loader.ts` of
 * `@markuplint/pretenders`, whose `catch` wraps that `import()` alone and skips the language with a
 * warning, as the parser is the user's to install and runs its libraries as it loads),
 * the import of `@markuplint/pretenders` to clear its caches (`invalidatePretenderResolutionCaches`
 * in `@markuplint/file-resolver`, whose `catch` wraps that `import()` alone and goes on, logging a
 * failure other than the package being absent, as a module the package needs runs as it loads),
 * the literal reader of an expression, the check of a braced expression and the search for the
 * brace that closes a value (`parse-literal-expression.ts`, `is-braced-expression.ts` and
 * `find-closing-brace.ts` in `@markuplint/parser-utils`, whose `catch` wraps espree's reading of
 * the author's own code alone, and takes its `SyntaxError` for "not a literal", "not one
 * expression" and "no token here"; the last takes a `TypeError` as well, which espree throws at an
 * end tag of JSX that closes nothing),
 * the compiled pattern regular expression check (`Pattern` in `defs.ts` of `@markuplint/types`,
 * whose `catch` wraps the two `new RegExp` calls on the author's `pattern` value alone — the
 * author's input, not markuplint's code — and takes their `SyntaxError` for "no compiled pattern
 * regular expression" and re-throws any other error),
 * the regular expression literal reader (`regexParser` in `functions.ts` here, whose `catch` wraps
 * the one `new RegExp` call on the user's `/pattern/flags` alone and turns their `SyntaxError` into
 * the non-fatal `InvalidRegexLiteralError`, re-throwing any other error),
 * the taking of an edited text (`DocumentLint` in `document-lint.ts` of `@markuplint/language-server`,
 * whose `catch` wraps `MLEngine#setCode()` alone, of the markuplint and the parsers in the user's
 * project, and logs the failure, as the text is being written and the server has other documents to
 * lint),
 * the lexer and the parser of Pug (`syntax-error.ts` of `@markuplint/pug-parser`, whose `catch` wraps pug-lexer or
 * pug-parser alone, and throws again with a position: for some syntax errors of the author they throw a `TypeError`),
 * the loading of the native code (`load.ts` of `@markuplint/js-native`, whose `catch` wraps one question to the
 * runtime, which C library it runs on, or the loading of one package, native or of WebAssembly, with its download on
 * WebContainer: what is thrown for a file that cannot be loaded is the choice of the runtime, and becomes the reason in a
 * `NativeCodeError` when no other package loads),
 * a regular expression of a Vite config (`replace` in `index.ts` of `@markuplint/js-native`, whose `catch` wraps the one
 * `new RegExp` call on the `find` of an alias alone, takes its `SyntaxError` for "the alias does not match", and re-throws any other
 * error),
 * and the spec citation monitor (`fetch.ts`, `collect.ts` and `csstree.ts` under
 * `scripts/spec-citations`, whose `catch` wraps the runtime's `fetch`,
 * `new URL` or `decodeURIComponent` call, or the read of a definition of css-tree, alone), where Tier-1-shaped errors
 * can originate from the runtime environment, from third-party module code or
 * from the user's configuration rather than from markuplint itself — `fetch`
 * reports a network failure as a `TypeError`.
 *
 * Placement policy: tier-classified error classes are defined here rather
 * than in a dedicated `@markuplint/errors` package because most packages
 * already depend on `@markuplint/shared` — no new dependency edges and no
 * extra package to publish and maintain. Domain packages re-export the
 * classes that belong to their public API (`ParserError` family from
 * `@markuplint/parser-utils`, `InvalidSelectorError` from
 * `@markuplint/selector`); consumers should import from the domain package
 * when one exists. Package-local errors that are not part of the tier
 * classification intentionally stay in their own package: `CircularReferenceError`
 * in `@markuplint/file-resolver`, and `NativeCodeError` in `@markuplint/js-native`.
 * That one ends the run when a parser throws it, because the installation is at fault and
 * every file of that parser would fail alike. When the scan of components throws it, it is
 * the `config-error` of each file whose configuration asks for the scan, as a missing
 * `@markuplint/pretenders` is: the other files can be linted.
 */

export { ConfigLoadError } from './config-error.js';
export { isFatalError } from './guards.js';
export { isModuleNotFoundError, missingPackageOf } from './module-not-found.js';
export { ConfigParserError, ParserError, TargetParserError } from './parser-error.js';
export type { ParserErrorInfo } from './parser-error.js';
export { InvalidRegexLiteralError } from './regex-literal-error.js';
export { InvalidSelectorError } from './selector-error.js';
export { UnexpectedCallError } from './unexpected-call-error.js';
