# Ignoring code

## Ignoring files {#ignoring-file}

Use the [`excludeFiles`](/docs/configuration/properties#excludefiles) property in the configuration.

## Disable rules

### Disable by selector {#disable-by-selector}

Use the [`nodeRules`](/docs/configuration/properties#noderules) or [`childNodeRules`](/docs/configuration/properties#childnoderules) property in the configuration.
See [Applying rules to specific elements](./applying-rules/#applying-rules-to-specific-elements).

```json class=config
{
  "rules": {
    "[[target-rule-id]]": true
  },
  "nodeRules": [
    {
      "selector": ".ignore",
      "rules": {
        "[[target-rule-id]]": false
      }
    }
  ]
}
```

Replace `[[target-rule-id]]` with [the ID of the rule](/docs/rules) that you want to disable.

This also works for named rules. You can use base rule names or namespace wildcards:

```json class=config
{
  "extends": ["markuplint:recommended"],
  "nodeRules": [
    {
      "selector": ".legacy",
      "rules": {
        // Disable by base rule name (also disables a11y/wai-aria/non-existent-role)
        "no-unknown-role": false,

        // Disable all a11y/* named rules on this element
        "a11y/*": false
      }
    }
  ]
}
```

### Disable named rules {#disable-named-rules}

To disable a named rule defined by a preset, set it to `false` in the `rules` property. A namespace wildcard disables all the named rules in the namespace. A base rule name disables that rule in every named rule group. See [Disabling by base rule name](/docs/configuration/properties#disable-by-base-rule-name) for details.

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // Disable a specific named rule
    "a11y/html-lang": false,

    // Disable all named rules in a namespace
    "a11y/*": false,

    // Disable by base rule name (see properties reference for details)
    "no-duplicate-id": false
  }
}
```

All of these also work in `nodeRules` and `childNodeRules`. See the [nodeRules reference](/docs/configuration/properties#noderules) for details.

For the list of available named rules, see [Named rules in presets](/docs/guides/presets#named-rules).

### Overriding to disable rules

Use the [`overrides`](/docs/configuration/properties#overrides) property with [`overrideMode`](/docs/configuration/properties#overridemode) in the configuration.

```json class=config
{
  "rules": {
    "[[target-rule-id]]": true
  },
  "overrideMode": "merge",
  "overrides": {
    "./path/to/**/*": {
      "rules": {
        "[[target-rule-id]]": false
      }
    }
  }
}
```

Replace `[[target-rule-id]]` with [the ID of the rule](/docs/rules) that you want to disable.

## Bulk suppressions {#bulk-suppressions}

:::caution[Experimental]
This feature is experimental and may change in future releases.
:::

When introducing new rules to an existing project, you can suppress all current violations and enforce rules only on new code. This is useful when you can't fix all the existing violations at once.

### Workflow

```shell
# 1. Enable new rules in your config, then suppress all current errors
$ markuplint --suppress "src/**/*.html"

# 2. Commit the generated suppressions file to your repository
$ git add markuplint-suppressions.json

# 3. From now on, only new violations are reported
$ markuplint "src/**/*.html"

# 4. As you fix existing violations, clean up stale entries
$ markuplint --prune-suppressions "src/**/*.html"
```

### How it works

The `--suppress` option records the current `error` violations in a `markuplint-suppressions.json` file. On later runs, Markuplint reads this file and suppresses the recorded violations. If a file has more violations of a rule than the recorded count, all violations of that rule in the file are reported, so that new violations are not hidden.

An entry can have a scope selector (`scope`), which limits the suppression to a specific DOM subtree. The scope is computed automatically from the [lowest common ancestor (LCA)](https://en.wikipedia.org/wiki/Lowest_common_ancestor) of all the nodes with violations.

```json title="markuplint-suppressions.json"
{
  "src/index.html": {
    "no-duplicate-attr": { "count": 3, "scope": "#main-nav > ul" }
  }
}
```

### Behavior {#key-behaviors}

- Only `error` violations are suppressed. `warning` and `info` violations are always reported
- `--suppress` always exits with code 0 (success)
- Running `--suppress` again updates the file. An entry that is recorded again gets the newly computed scope. If the scope is unchanged, the entry keeps the higher of the two counts. If the scope changed, it gets the new count. Entries for rules and files that were not recorded this time are kept as they are, including their scopes
- If an earlier version dropped the scope of an entry, run `--suppress` once more on the same files to restore it. `--suppress-rule` restores it only for the entries of that rule
- `--suppress` and `--prune-suppressions` cannot be used together
- `--prune-suppressions` only prunes the entries of the files it checked. The entries of other files are kept as they are. Likewise, a normal run reports unused entries only for the files it checked
- If the suppressions file cannot be parsed or an entry cannot be applied, the run fails, regardless of the output format and options
- Commit the suppressions file to your repository

### CLI options

| Option                           | Description                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `--suppress`                     | Record all current error violations                                             |
| `--suppress-rule <rule>`         | Record only violations for the specified rule                                   |
| `--prune-suppressions`           | Remove entries for violations that have been fixed                              |
| `--suppressions-location <path>` | Custom path for the suppressions file (default: `markuplint-suppressions.json`) |

### Scope selector

The scope selector limits the suppression to a specific part of the document. It is generated automatically in one of the following forms, in order of priority:

1. `#id`: if the ancestor has an `id` attribute
2. `tag.class`: if the ancestor has CSS classes
3. `tag[role="..."]`: if the ancestor has a `role` attribute (or `type` for `<input>`)
4. `tag:nth-of-type(n)`: to distinguish siblings with the same tag name

Tag names, class names and `id`s are written as CSS identifiers, serialized in the same way as [`CSS.escape()`](https://drafts.csswg.org/cssom/#serialize-an-identifier), so that a name is never parsed as selector syntax. A character that is not a letter, a digit, `-`, `_` or a non-ASCII letter is preceded by a `\`. A digit at the start is written as a hex escape.

| Source               | Scope              |
| -------------------- | ------------------ |
| `<Tabs.Root>`        | `Tabs\.Root`       |
| `class="py-1.5"`     | `div.py-1\.5`      |
| `class="hover:bg-x"` | `div.hover\:bg-x`  |
| `id="a > b"`         | `#a\ \>\ b`        |
| `class="2xl:flex"`   | `div.\32 xl\:flex` |

Scopes are parsed with CSS escapes: a `\` is followed by 1 to 6 hex digits (and one whitespace that ends them) or by the character itself. A scope in the file that has no `\` is interpreted as it is written. A `role` or `type` value that contains a `"`, or a `>` with spaces around it, is not used for the scope.

If an element name has a prefix, the scope includes it (`th\:block` for `<th:block>`). A scope that an earlier version wrote without the prefix (`block`) no longer matches any element. Run `--suppress` again on those files to rewrite it.

If the scope cannot be narrowed (e.g., violations span the entire document, or a violation is reported at a position outside any element), the suppression applies to the whole file.

When a scope selector no longer matches any element (e.g., after refactoring), the entry stays in the file and is reported as unused. `--prune-suppressions` removes it if the file has no more errors of that rule. If errors remain, run `--suppress` again to record them with a new scope. A scope that matches nothing never hides new violations.

## Next steps

- [CLI](/docs/guides/cli): full list of CLI options, including `--suppress` and `--prune-suppressions`
- [Applying rules](/docs/guides/applying-rules): adjust rules instead of disabling them entirely
- [Configuration properties](/docs/configuration/properties): reference for `excludeFiles`, `nodeRules`, `childNodeRules`, and `overrides`
