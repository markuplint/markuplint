# ![markuplint](https://cdn.jsdelivr.net/gh/markuplint/markuplint@main/media/logo-v.svg)

[![npm version](https://img.shields.io/npm/v/markuplint.svg)](https://www.npmjs.com/package/markuplint)
[![Downloads](https://img.shields.io/npm/dm/markuplint.svg)](https://www.npmjs.com/package/markuplint)
[![Test](https://github.com/markuplint/markuplint/workflows/Test/badge.svg?branch=main)](https://github.com/markuplint/markuplint/actions?query=workflow%3ATest)
[![Coverage Status](https://coveralls.io/repos/github/markuplint/markuplint/badge.svg?branch=main)](https://coveralls.io/github/markuplint/markuplint?branch=main)
[![GitHub Stars](https://img.shields.io/github/stars/markuplint.svg)](https://github.com/markuplint/markuplint)
[![Follow us on Twitter](https://img.shields.io/twitter/follow/markuplint?label=Follow)](https://twitter.com/intent/user?screen_name=markuplint)

**Peace of mind in your markup** - An HTML linter for all markup developers.

## Features

- Conformance checking according to _HTML Standard_, _WAI-ARIA_, _ARIA in HTML_, etc.
- Supports _CSS_ and _SVG_ values.
- Supports _React_, _Vue_, _Svelte_, _Alpine.js_, _HTMX_, _Pug_, _PHP_, and more.
- Possible to specify the rule for each element if you use _CSS Selector_.

![Screenshot: Violation Report CLI output](https://raw.githubusercontent.com/markuplint/markuplint/main/packages/markuplint/media/screenshot01.png)

## Instant using

```
$ npx markuplint target.html
```

Supported for _Node.js_ `v24.0.0` or later.

## Usage

### Initialization

Create a [configuration](https://markuplint.dev/configuration) file and install dependencies.

```
$ npx markuplint --init
# or
$ yarn run markuplint --init
```

Answer questions interactively.
By doing this, needed modules are installed, including `markuplint`.

Add a command to the `scripts` option on `package.json`:

```json
{
  "scripts": {
    "lint:html": "markuplint **/*.html"
  }
}
```

If you want to change the target path, you can change it for your project.

Execute the script:

```
$ npm run lint:html
# or
$ yarn lint:html
```

### Command line options

```
$ npx markuplint --help

Usage
	$ markuplint <HTML file paths (glob format)>
	$ <stdout> | markuplint                Read the source from the standard input when the output is a terminal. Not with --search, --fix or the suppressions options.
	$ <stdout> | markuplint -              Read the source from the standard input. Not with file paths, --search, --fix or the suppressions options.

Options
	--config,                -c FILE_PATH  A configuration file path.
	--fix,                                 Fix HTML.
	--fix-dry-run                          Show what --fix would change without writing files.
	--format,                -f FORMAT     Output format. Support "JSON", "Simple", "GitHub" and "Standard". Default: "Standard".
	--no-search-config                     No search a configure file automatically.
	--ignore-ext                           Evaluate files that are received even though the type of extension.
	--locale                               Locale of the message of violation. Default is an OS setting.
	--no-color,                            Output no color.
	--problem-only,          -p            Output only problems, without passeds.
	--no-allow-warnings                    Return status code 1 even if there are warnings.
	--allow-empty-input                    Return status code 1 even if there are no input files.
	--show-config                          Output computed configuration of the target file. Supports "details" and empty. Default: empty.
	--verbose                              Output with detailed information.
	--include-node-modules                 Include files in node_modules directory. Default: false.
	--severity-parse-error                 Severity for the built-in parse-error channel. Supports "error", "warning", and "off". Unset by default: fatal ParserErrors emit at "error" and non-fatal parse5 and framework parser events are off (opt-in per code via config).
	--severity-deprecation                 Severity for the built-in rule-deprecation channel (deprecated rule names). Supports "error", "warning", and "off". Default: "warning".
	--max-count                            Limit the number of violations shown, not the exit code. Default: 0 (no limit).
	--max-warnings                         Number of warnings to trigger nonzero exit code. Default: -1 (no limit).
	--no-progressive-output                Wait until every file is processed before outputting results. Default: false (output progressively).

	--experimental-rust-core                [Experimental] Use the Rust linting engine for built-in rules.

	--suppress                             [Experimental] Generate/update suppressions file for all current errors.
	--suppress-rule RULE_ID                [Experimental] Suppress only the specified rule.
	--prune-suppressions                   [Experimental] Remove stale entries from the suppressions file.
	--suppressions-location PATH           [Experimental] Custom path for the suppressions file. Default: "markuplint-suppressions.json".

	--init                                 Initialize settings interactively.
	--search                               Search lines of codes that include the target element by selectors.

	--help,                  -h            Show help.
	--version,               -v            Show version.

Examples
	$ markuplint verifyee.html --config path/to/.markuplintrc
	$ cat verifyee.html | markuplint
	$ cat verifyee.html | markuplint - --format JSON | jq
```

### Bulk Suppressions (Experimental)

> **This feature is experimental and may change in future releases.**

When introducing new rules to an existing project, you can suppress current violations and enforce rules only on new code.

**Typical workflow:**

```bash
# 1. Enable new rules in your config, then suppress all current errors
$ markuplint --suppress "src/**/*.html"

# 2. Commit the generated suppressions file to your repository
$ git add markuplint-suppressions.json

# 3. From now on, only new violations are reported
$ markuplint "src/**/*.html"

# 4. As you fix existing violations, clean up stale entries
$ markuplint --prune-suppressions "src/**/*.html"
```

- Only `error`-severity violations are suppressed; `warning` and `info` always pass through.
- If the number of violations for a file+rule pair **exceeds** the suppressed count, **all** violations for that pair are reported.
- `--suppress` always exits with code 0 (success).
- Running `--suppress` again keeps the entries it does not record, scope included, and gives the ones it records the newly computed scope.
- When a DOM tree is available, each suppression entry includes a **scope selector** (computed via LCA) to narrow suppression to a specific subtree. Entries without `scope` apply to the entire file.

```json
{
  "src/index.html": {
    "no-duplicate-attr": { "count": 3, "scope": "#main-nav > ul" }
  }
}
```

See [ESLint's Bulk Suppressions](https://eslint.org/docs/latest/use/suppressions) for the reference design. Tracking issues: [#3503](https://github.com/markuplint/markuplint/issues/3503), [#3509](https://github.com/markuplint/markuplint/issues/3509).

### Rust Linting Engine (Experimental)

> **This feature is experimental and may change in future releases.**

Use the `--experimental-rust-core` flag to run built-in rules through the Rust-based linting engine, which provides significant performance improvements.

```bash
$ markuplint "src/**/*.html" --experimental-rust-core
```

**Requirements:**

- The `@markuplint/core` NAPI binary must be built locally (`yarn workspace @markuplint/core run build:napi`). Pre-built binaries are not yet distributed.

**Known limitations:**

- **Framework parsers still run in TypeScript** — a file of a framework parser (Vue, JSX, Svelte, etc.) is parsed by that parser as before, and the Rust engine evaluates the result, so only the rules get faster for it.
- **Some positions and tags differ from the TypeScript engine** — `severity.parseError` works in both engines, but after a character outside the Basic Multilingual Plane (most emoji) `no-unescaped-char` gives the column as editors count it, and an end tag or a doctype that the HTML parser drops may be reported by another rule.
- **Input of a specification that cannot be read does not fail the file** — when a selector or a regular expression in the data of a package of `specs` cannot be read, the Rust engine reports one `config-error` warning, does not judge what depends on it, and goes on. The TypeScript engine reports an error and runs no rule. One in your own configuration fails the file in both; so does, in the Rust engine only, a regular expression with some 250 groups in one another.
- **Known bugs of the TypeScript engine are not reproduced** — for example, `:has()` with several selectors, a rule that `nodeRules` turns off for the element it reports, and `<time>Jan 5</time>` in `require-datetime`, on which the TypeScript engine throws. The Rust engine gives the intended result, so the two may report differently until the TypeScript engine is fixed.
- **The HTML parser makes a prefix a part of the name** — `<svg:rect>` in HTML is an element named `svg:rect`, where the TypeScript engine takes it for a `rect` ([#5395](https://github.com/markuplint/markuplint/issues/5395)). A selector for it is `svg\:rect` (`"svg\\:rect"` in JSON), and it is judged as an unknown element. The same goes for Svelte, Astro and the template engines (PHP, ERB, etc.), for JSX and Vue outside an `<svg>` or a `<math>`, and for a name that the `elementFromAttr` of a pretender reads (`as="svg:rect"`).

Fallback is automatic and per-file: eligible files use Rust, ineligible files use TypeScript, and a warning is printed for a fallback (a missing native addon). An engine that lints the same file again (`--watch`, the language server) prints it once, and emits it every time as a `log` event of the phase `experimental-rust-core:fallback` for a caller that does not read stderr. Tracking issue: [#3566](https://github.com/markuplint/markuplint/issues/3566).

**The testing API:** `mlTest`, `mlRuleTest` and `mlTestFile` lint with the Rust engine while the environment variable `MARKUPLINT_EXPERIMENTAL_RUST_CORE` is exactly `1` or `true` (set it in the shell or in the configuration of the test runner; any other value is off). `mlRuleTest` takes a rule seed of the registry of `@markuplint/rules` (the same object that `markuplint` loads, not a copy from another module instance or a spread copy) and runs it on the Rust engine by its registered name; any other value throws a `TypeError`. The signatures are `mlTest(sourceCode, config, locale?, fix?)` and `mlTestFile(target, config?, locale?, fix?)`.

**Language server:** it lints with the Rust engine when the client sets the `experimentalRustCore` option (the VS Code extension's `markuplint.experimentalRustCore` setting), and answers the hover from the Rust engine too. It logs a fallback once while the document is open.

## Documentation

- [Getting Started](https://markuplint.dev/getting-started)
- [Rules](https://markuplint.dev/rules)
- [Configuration](https://markuplint.dev/configuration)
- [API](https://markuplint.dev/api-docs)

## Playground

- [Playground](https://playground.markuplint.dev/)

## Editor Extensions

- [Visual Studio Code](https://marketplace.visualstudio.com/items?itemName=markuplint.markuplint-vscode)

## License

[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2Fmarkuplint%2Fmarkuplint.svg?type=large)](https://app.fossa.com/projects/git%2Bgithub.com%2Fmarkuplint%2Fmarkuplint?ref=badge_large)

## Sponsors

### Corporate Sponsors

[<img width="140" src="https://avatars.githubusercontent.com/u/1551649" alt="Velc" />](https://www.velc.co.jp/)

### Personal Supporters

[<img width="36" src="https://avatars.githubusercontent.com/u/91733847" alt="Tokitake" />](https://github.com/Tokitake)
[<img width="36" src="https://avatars.githubusercontent.com/u/111797" alt="Yasuo Fukuda" />](https://github.com/sigwyg)
[<img width="36" src="https://avatars.githubusercontent.com/u/91047157" alt="shamokit" />](https://github.com/shamokit)

Need [Sponsors❤️‍🔥](https://github.com/sponsors/markuplint)

## Thanks

This linter is inspired by:

- [HTMLHint](http://htmlhint.com/)
- [ESLint](https://eslint.org/)
- [Stylelint](https://stylelint.io/)
- [textlint](https://textlint.github.io/)
