// Identifiers
export const ID = 'markuplint';
export const NAME = 'Markuplint';

// URI
export const WEBSITE_URL = 'https://markuplint.dev';
export const WEBSITE_URL_RULE_PAGE = `${WEBSITE_URL}/docs/rules/` as const;

// Messages

/**
 * Warning message shown when markuplint is not found in the workspace's node_modules.
 * Displayed in the status bar tooltip. Placeholder `{0}` is replaced with the bundled version number.
 */
export const NO_INSTALL_WARNING =
	'since markuplint could not be found in the node_modules of the workspace, this use the version (v{0}) installed with the language server';

/**
 * Warning message shown when the local markuplint (v4.0.0–4.9.x) fails to load on Node.js 22+
 * due to the removed `assert { type: 'json' }` syntax (import assertions).
 * Displayed as a popup via `warningToPopup`. Placeholder `{0}` is replaced with the bundled version number.
 *
 * @see https://github.com/markuplint/markuplint/issues/2837
 */
export const IMPORT_ASSERTION_COMPAT_WARNING =
	'your local markuplint is incompatible with Node.js 22+ due to import assertion syntax. The bundled version (v{0}) is used instead. To use your local version, upgrade to markuplint@4.10.0 or later. See: https://github.com/markuplint/markuplint/issues/2837';

/**
 * Error message shown when the parser a config requires cannot be loaded by a local markuplint.
 * `generalImport()` keeps a failed import until the server ends, hence the restart instruction.
 * Displayed as a popup via `errorToPopup`. `{0*}` is the parser package name, `{1*}` the language identifier.
 */
export const PARSER_NOT_FOUND_ERROR =
	'Parser not found. You probably need to install {0*} for documents of language {1*}, then restart the language server.';

/**
 * Error message shown when the bundled markuplint finds no parser of the name in the configuration.
 * `@markuplint/file-resolver` looks for it from the directory of the configuration, and then from itself, and passes over a package of
 * Markuplint of another major version. It tells to install markuplint as well, as that works for a configuration above the working
 * directory too: a markuplint of the working directory looks for the parser there.
 * The module cache is only cleared by a server restart, hence the restart instruction.
 * Displayed as a popup via `errorToPopup`. `{0}` is the bundled version, `{1*}` the parser package name,
 * `{2*}` the working directory.
 *
 * @see https://github.com/markuplint/markuplint/issues/4048
 */
export const BUNDLED_PARSER_LOAD_ERROR =
	'The markuplint bundled with the language server (v{0}) does not include {1*}, and found none of a compatible version from the directory of your configuration. Install markuplint and {1*} in {2*}, then restart the language server so that it can use the local installation.';

/**
 * Variant of {@link BUNDLED_PARSER_LOAD_ERROR} for when the local markuplint exists but was skipped
 * for the import assertion incompatibility ({@link IMPORT_ASSERTION_COMPAT_WARNING}): installing is
 * not the fix there, upgrading is.
 * Displayed as a popup via `errorToPopup`. `{0}` is the bundled version, `{1*}` the parser package name,
 * `{2*}` the working directory.
 */
export const BUNDLED_PARSER_LOAD_COMPAT_ERROR =
	'The markuplint bundled with the language server (v{0}) cannot load {1*} from {2*} because the markuplint installed there is incompatible with Node.js 22+. Upgrade it to markuplint@4.10.0 or later, then restart the language server.';

/**
 * Error message shown when the configuration needs `@markuplint/pretenders`
 * (`pretenders.scan`, `pretenders.auto`, `pretenders.globalComponents`,
 * or a pretender that has a `filePath`) and the markuplint bundled with the language server is the one in use.
 * markuplint does not install `@markuplint/pretenders` and the extension does not bundle it, and the bundled
 * `@markuplint/file-resolver` imports it relative to itself, so installing it in the workspace is not enough
 * until markuplint itself is installed there. The message of the error that markuplint raises tells to install
 * it in the project, which does not fix this case.
 * Displayed as a popup via `errorToPopup`. `{0}` is the bundled version, `{1*}` the working directory.
 */
export const BUNDLED_PRETENDERS_NOT_FOUND_ERROR =
	'The markuplint bundled with the language server (v{0}) does not include @markuplint/pretenders, which your configuration needs. Install markuplint and @markuplint/pretenders in {1*}, then restart the language server so that it can use the local installation.';
