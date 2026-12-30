# Command line interface

## Usage

```shell
$ markuplint target.html
$ markuplint target.html target2.html
$ markuplint "**/*.html"
```

Pass the target HTML files as arguments. Glob patterns are also accepted. The path of an existing file is always that file, even when it has characters of a pattern, as in `app/[id]/page.html`. In a pattern, write `[[]` for each `[` of a name: `"app/[[]id]/*.html"`.

Pass `-` to read the source from standard input. It works whether or not the output is piped. You can't combine it with file paths, `--search`, `--fix`, `--suppress`, `--suppress-rule` or `--prune-suppressions`, because there is no file to write the fixed source to or to record suppressions for. Markuplint waits for the end of the input (Ctrl-D in a terminal). Empty input is linted as an empty source. To lint a file named `-`, write `./-`.

Without any arguments, standard input is read only when the output is a terminal (for example, `cat target.html | markuplint`). If the output is piped too, use `-`. The options that can't be combined with `-` can't be used in this case either.

```shell
$ cat target.html | markuplint - --format JSON | jq
```

The exit code is `1` when an error is found, when warnings are found with `--no-allow-warnings`, or when warnings exceed `--max-warnings`. Otherwise it is `0`: violations of the severity `info` never change it. The exit code doesn't depend on `--format`, including `JSON`.

With `--fix`, the exit code is based on the violations that remain in the fixed output, so it is `0` when every violation has been fixed. With `--fix-dry-run`, files are not modified, so the exit code is based on the file on disk.

## Options

| Long option                | Short option | Argument                                 | Default                        | Description                                                                                                                                                               |
| -------------------------- | ------------ | ---------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--config`                 | `-c`         | File path                                | none                           | A configuration file path. Disables the automatic search.                                                                                                                 |
| `--fix`                    | none         | none                                     | false                          | Fix target files if the rule supports it.                                                                                                                                 |
| `--fix-dry-run`            | none         | none                                     | false                          | Preview what `--fix` would change without modifying files.                                                                                                                |
| `--format`                 | `-f`         | `JSON`, `Simple`, `GitHub` or `Standard` | `Standard`                     | Select output format.                                                                                                                                                     |
| `--no-search-config`       | none         | none                                     | false                          | Skip automatic configuration file search.                                                                                                                                 |
| `--ignore-ext`             | none         | none                                     | false                          | Evaluate files regardless of their extension.                                                                                                                             |
| `--no-import-preset-rules` | none         | none                                     | false                          | Do not import preset rules.                                                                                                                                               |
| `--locale`                 | none         | Language code (example: `en`)            | OS setting                     | Locale for violation messages.                                                                                                                                            |
| `--no-color`               | none         | none                                     | false                          | Disable colored output.                                                                                                                                                   |
| `--problem-only`           | `-p`         | none                                     | false                          | Output only violations.                                                                                                                                                   |
| `--allow-warnings`         | none         | none                                     | true                           | Return status code 0 even if there are warnings.                                                                                                                          |
| `--no-allow-empty-input`   | none         | none                                     | false                          | Return status code 1 even if there are no input files.                                                                                                                    |
| `--show-config`            | none         | empty, `details`                         | none                           | Output the computed configuration of the target file.                                                                                                                     |
| `--verbose`                | none         | none                                     | false                          | Output with detailed information.                                                                                                                                         |
| `--include-node-modules`   | none         | none                                     | false                          | Include files in the `node_modules` directory.                                                                                                                            |
| `--severity-parse-error`   | none         | `error`, `warning`, `info` or `off`      | none                           | Specify the severity level of parse errors. By default, fatal errors are `error` and non-fatal errors are off. See [`severity`](/docs/configuration/properties#severity). |
| `--severity-deprecation`   | none         | `error`, `warning`, `info` or `off`      | `warning`                      | Specify the severity level of notices about deprecated rule names. See [`severity`](/docs/configuration/properties#severity).                                             |
| `--max-count`              | none         | Number                                   | `0`                            | Limit the number of violations shown, not the exit code. `0` means no limit.                                                                                              |
| `--max-warnings`           | none         | Number                                   | `-1`                           | Maximum number of warnings before the exit code is nonzero. `-1` means no limit.                                                                                          |
| `--no-progressive-output`  | none         | none                                     | false                          | Wait until every file is processed before outputting results.                                                                                                             |
| `--suppress`               | none         | none                                     | false                          | [Experimental] Generate/update suppressions file for all current errors.                                                                                                  |
| `--suppress-rule`          | none         | Rule ID                                  | none                           | [Experimental] Suppress only the specified rule.                                                                                                                          |
| `--prune-suppressions`     | none         | none                                     | false                          | [Experimental] Remove stale entries from the suppressions file.                                                                                                           |
| `--suppressions-location`  | none         | File path                                | `markuplint-suppressions.json` | [Experimental] Custom path for the suppressions file.                                                                                                                     |

A value that `--format`, `--severity-parse-error`, `--severity-deprecation`, `--show-config`, `--max-count` or `--max-warnings` doesn't accept, such as a misspelled one, is ignored. For example, a misspelled number for `--max-warnings` sets no limit. A warning on standard error names the option and what it accepts, but the warning doesn't change the exit code.

## Option details {#particular-run}

### `--help`

Show help. (Short option: `-h`)

### `--version`

Show the installed version. (Short option: `-v`)

### `--init`

Create a [configuration](/docs/configuration) file and install dependencies interactively.

```shell
$ npx markuplint --init
```

Answer the questions, and the required modules are installed automatically.

### `--max-count`

Limit the number of violations shown in the output. When the limit is reached, the violations of the remaining files are not shown, and those files are marked as "skipped" in the output. They are still checked, so their violations count toward the exit code. This option is useful when you introduce Markuplint to an existing project with many violations.

```shell
# Show only the first 10 violations
$ markuplint "**/*.html" --max-count=10

# Show only the first violation
$ markuplint index.html --max-count=1

# No limit (default behavior)
$ markuplint index.html --max-count=0
```

- When files are skipped, a message at the end of the output shows how many (in the standard and simple formats).
- The limit works with all output formats (`--format=json`, `--format=simple`, etc.).
- With `--fix` or `--fix-dry-run`, the limit is ignored so that everything can be fixed.
- The limit changes what is shown, not the exit code. Every file is still checked, and all violations count, including those that are not shown and those in files marked as "skipped".
- Violations suppressed by a [suppressions](#suppress) file do not count toward the limit. `--suppress` and `--prune-suppressions` ignore the limit, so the file is updated based on all the violations found in the run.

To fix violations gradually:

1. Count the current violations with `markuplint "**/*.html" --format JSON | jq length`.
2. Set a limit in your CI, such as `markuplint "**/*.html" --max-count=50`.
3. Fix violations and lower the limit over time.
4. Remove the limit when all violations are fixed.

The limit does not make a run with violations pass. To let CI pass with the existing violations, use [`--suppress`](#suppress) or [`--max-warnings`](#--max-warnings).

### `--max-warnings`

Set a limit on the number of warnings. If the number of warnings exceeds the limit, Markuplint exits with a non-zero exit code. This option is useful in CI when you adopt Markuplint gradually in an existing project.

```shell
# Allow up to 10 warnings
$ markuplint "**/*.html" --max-warnings=10

# No warnings allowed (strict mode)
$ markuplint index.html --max-warnings=0

# No limit (default behavior)
$ markuplint index.html --max-warnings=-1
```

- Warnings are counted across all processed files.
- Errors always cause a non-zero exit code, regardless of the limit.

To reduce warnings gradually:

1. Check the current warnings with `markuplint "**/*.html" --allow-warnings`.
2. Set an initial limit in your CI, such as `markuplint "**/*.html" --max-warnings=50`.
3. Fix warnings and lower the limit over time.
4. When no warnings are left, set `--max-warnings=0`.

### `--no-progressive-output`

By default, the CLI outputs the results of each file as soon as the file is processed, so you can see the progress when there are many files. Pass `--no-progressive-output` to output all the results at once after every file is processed, as earlier versions did.

```shell
# Output results progressively as each file is processed (default)
$ markuplint "**/*.html"

# Wait until every file is processed before outputting results
$ markuplint "**/*.html" --no-progressive-output
```

- JSON is always output at once, regardless of this setting.
- When `--max-count` is set, the results are also output at once, because the limit applies to the whole run, not to each file.
- This option only changes when the results are output. It does not affect performance.

Use `--no-progressive-output` when:

- a script parses the summary that is output at once
- you need the same output order as v4

### `--suppress` / `--suppress-rule` {#suppress}

:::caution[Experimental]
This feature is experimental and may change in future releases.
:::

Record existing violations in a suppressions file so that rules are enforced only on new code. See [Bulk Suppressions](./ignoring-code.md#bulk-suppressions) for the full guide.

```shell
# Suppress all current error violations
$ markuplint "**/*.html" --suppress

# Suppress only a specific rule
$ markuplint "**/*.html" --suppress-rule no-duplicate-attr

# Use a custom suppressions file path
$ markuplint "**/*.html" --suppress --suppressions-location .config/suppressions.json
```

### `--prune-suppressions` {#prune-suppressions}

:::caution[Experimental]
This feature is experimental and may change in future releases.
:::

Remove stale entries from the suppressions file after fixing violations.

```shell
$ markuplint "**/*.html" --prune-suppressions
```

## Next steps

- [Ignoring code](/docs/guides/ignoring-code): suppress violations and disable rules for specific elements or files
- [Configuration](/docs/configuration): configuration file formats and properties
- [FAQ](/docs/guides/faq): common questions and troubleshooting
