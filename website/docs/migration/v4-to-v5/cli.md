---
sidebar_position: 2
title: 'CLI'
---

# CLI

## `--fix-dry-run`

Prints what `--fix` would change as a unified diff, without writing to the files. If you pass both `--fix` and `--fix-dry-run`, the dry run takes precedence and a warning is printed to stderr.

```bash
markuplint --fix-dry-run index.html
```

## `--allow-warnings` default

v4: warnings caused a non-zero exit status unless you passed `--allow-warnings`.

v5: warnings are allowed by default. To restore the v4 behavior, pass `--no-allow-warnings`.

```bash
# v4 default
markuplint index.html

# v5 equivalent
markuplint --no-allow-warnings index.html
```

`--max-warnings=N` still limits the number of warnings.

## `--config` does not merge

v4: `--config file` loaded that file **and** auto-discovered `.markuplintrc`, then merged.

v5: `--config file` loads **only** that file.

If you relied on the merge, `extends` the project config from the file you pass to `--config`.

## Progressive output by default

v4: results were printed only after every file had been processed.

v5: the results of each file are printed as soon as it has been processed. To restore the v4 behavior, pass `--no-progressive-output`.

```bash
# v4 default
markuplint --no-progressive-output "**/*.html"

# v5 default (no flag needed)
markuplint "**/*.html"
```

JSON output (`--format json`) is unaffected. It is always printed after every file has been processed.

## Checking the resolved config with `--show-config=details` {#diagnosing-config-drift-with---show-configdetails}

If a rule doesn't report anything when you expect it to, or the alias of a renamed or split rule
doesn't seem to apply, run `--show-config=details` on the target file before you suspect a bug:

```bash
markuplint --show-config=details path/to/file.html
```

It prints the resolved configuration for that file as JSON, including:

- `computedConfig`: the final merged config used to lint the file.
- `configurationFile` / `dependencies`: every config file that contributed, in load order. Check
  these when the project has more than one `.markuplintrc` / `markuplint.config.*` and you don't
  know which of them apply to the file.
- `ruleDeprecations`: old rule names found in the resolved config and what they expanded to (see
  [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names)).
- `appliedOverrides`: the [`overrides`](/docs/configuration/properties#overrides) globs that
  matched the file, in the order they were applied. If there is more than one, the last one can
  replace everything before it. See
  [When more than one glob matches the same file](/docs/configuration/properties#when-more-than-one-glob-matches-the-same-file).

The option only resolves the config, not the rules. A `Rule not found` config error
doesn't appear here, even if linting with the same config would report one.
