# ![markuplint](https://cdn.jsdelivr.net/gh/markuplint/markuplint@main/media/logo-v.svg)

[![npm version](https://img.shields.io/npm/v/markuplint.svg)](https://www.npmjs.com/package/markuplint)
[![Downloads](https://img.shields.io/npm/dm/markuplint.svg)](https://www.npmjs.com/package/markuplint)
[![Test](https://github.com/markuplint/markuplint/workflows/Test/badge.svg?branch=main)](https://github.com/markuplint/markuplint/actions?query=workflow%3ATest)
[![Coverage Status](https://coveralls.io/repos/github/markuplint/markuplint/badge.svg?branch=main)](https://coveralls.io/github/markuplint/markuplint?branch=main)
[![GitHub Stars](https://img.shields.io/github/stars/markuplint.svg)](https://github.com/markuplint/markuplint)
[![Follow us on Twitter](https://img.shields.io/twitter/follow/markuplint?label=Follow)](https://twitter.com/intent/user?screen_name=markuplint)

**Peace of mind in your markup** - An HTML linter for all markup developers.

## Features

- Checks conformance with the _HTML Standard_, _WAI-ARIA_, _ARIA in HTML_, etc.
- Supports _CSS_ and _SVG_ values.
- Supports _React_, _Vue_, _Svelte_, _Alpine.js_, _HTMX_, _Pug_, _PHP_, and more.
- You can set rules for specific elements with _CSS selectors_.
- You can create custom rules.

![Screenshot: Violation Report CLI output](https://raw.githubusercontent.com/markuplint/markuplint/main/packages/markuplint/media/screenshot01.png)

## Quick start

```
$ npx markuplint target.html
```

It requires _Node.js_ `v24.0.0` or later.

## Usage

### Initialization

Create a [configuration](https://markuplint.dev/configuration) file and install dependencies.

```
$ npx markuplint --init
# or
$ yarn run markuplint --init
```

Answer the questions, and the packages that you need are installed, including `markuplint`.

Add a command to `scripts` in `package.json`:

```json
{
  "scripts": {
    "lint:html": "markuplint **/*.html"
  }
}
```

Change the target path to suit your project.

Run the script:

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
	--no-import-preset-rules               No import preset rules.
	--locale                               Locale of the message of violation. Default is an OS setting.
	--no-color,                            Output no color.
	--problem-only,          -p            Output only problems, without passeds.
	--no-allow-warnings                    Return status code 1 even if there are warnings.
	--allow-empty-input                    Return status code 1 even if there are no input files.
	--show-config                          Output computed configuration of the target file. Supports "details" and empty. Default: empty.
	--verbose                              Output with detailed information.
	--include-node-modules                 Include files in node_modules directory. Default: false.
	--severity-parse-error                 Severity for the built-in parse-error channel. Supports "error", "warning", "info", and "off". Unset by default: fatal ParserErrors emit at "error" and non-fatal parse5 and framework parser events are off (opt-in per code via config).
	--severity-deprecation                 Severity for the built-in rule-deprecation channel (deprecated rule names). Supports "error", "warning", "info", and "off". Default: "warning".
	--max-count                            Limit the number of violations shown, not the exit code. Default: 0 (no limit).
	--max-warnings                         Number of warnings to trigger nonzero exit code. Default: -1 (no limit).
	--no-progressive-output                Wait until every file is processed before outputting results. Default: false (output progressively).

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

### Bulk suppressions (experimental)

> This feature is experimental and may change in future releases.

When you add new rules to an existing project, you can suppress the current violations and enforce the rules only on new code.

A typical workflow:

```bash
# 1. Enable new rules in your config, then suppress all current errors
$ markuplint --suppress "src/**/*.html"

# 2. Commit the generated suppressions file to your repository
$ git add markuplint-suppressions.json

# 3. From now on, only new violations are reported
$ markuplint "src/**/*.html"

# 4. As you fix existing violations, remove the entries that are no longer needed
$ markuplint --prune-suppressions "src/**/*.html"
```

- Only `error`-severity violations are suppressed; `warning` and `info` are always reported.
- If a file has more violations of a rule than the suppressed count, all violations of that rule in the file are reported.
- `--suppress` always exits with code 0 (success).
- When you run `--suppress` again, entries that it does not record this time are kept as they are, including their `scope`. The `scope` of the entries that it does record is computed again.
- When a DOM tree is available, each entry has a `scope`: a selector for the closest common ancestor of the violations. The entry suppresses violations only inside that element. Entries without `scope` apply to the entire file.

```json
{
  "src/index.html": {
    "no-duplicate-attr": { "count": 3, "scope": "#main-nav > ul" }
  }
}
```

The design is based on [ESLint's bulk suppressions](https://eslint.org/docs/latest/use/suppressions). Tracking issues: [#3503](https://github.com/markuplint/markuplint/issues/3503), [#3509](https://github.com/markuplint/markuplint/issues/3509).

## Documentation

- [Getting started](https://markuplint.dev/getting-started)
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

### Corporate sponsors

[<img width="140" src="https://avatars.githubusercontent.com/u/1551649" alt="Velc" />](https://www.velc.co.jp/)

### Personal supporters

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
