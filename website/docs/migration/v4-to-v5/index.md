---
sidebar_position: 1
title: 'v4 to v5'
---

# Migrating from v4 to v5

This guide is for upgrading from the last stable v4 release (`v4.18.3`) to v5.

:::caution[Before you start]
Every Markuplint v5 package requires Node.js **v24.0.0 or later**, so update Node.js first. See [Node.js](/docs/migration/v4-to-v5/nodejs).
:::

:::danger[Changes that give you no deprecation warning]
Almost every renamed or split rule still works under its old name until v6 and gives you a deprecation warning. You get **no warning** for these changes:

- `permitted-contents`, `no-refer-to-non-existent-id` and `label-has-control` kept their names, but some of their checks moved to new rules. If you enable one of them in a config without a preset, the checks that moved no longer run. Two presets also lack one of those checks when you extend them alone: `html-standard` lacks `no-broken-fragment-link`, and `a11y` lacks `label-no-multiple-controls`.
- The default severity of three rules that check the table model changes from `warning` to `error`: `no-table-cell-overlap`, `no-table-span-overflow` and `no-empty-table-track`.

For details, see [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names#known-migration-gap).
:::

:::info[New checks in v5 (no config change needed, no deprecation warning)]
v5 is also stricter in several checks that are not about attribute values. (For attribute values, see [`invalid-attr`](/docs/migration/v4-to-v5/rules/invalid-attr#additional-patterns-not-covered-above).) They run without any change to your config. v4 had no equivalent, so there is no deprecation warning either.

- `no-prohibited-naming`: autonomous custom elements (`<x-y>`, no `is=`) without an explicit `role` can no longer have `aria-label`, `aria-labelledby` or `aria-braillelabel`. Add a role that supports naming, or remove the attribute.
- `element-supports-aria-prop`: three restrictions that depend on the element and its context ([#3735](https://github.com/markuplint/markuplint/issues/3735)). Elements whose html-spec entry sets `properties: false` (e.g. `<input type="hidden">`) can't have any `aria-*` attribute. `aria-expanded` is disallowed on `button[popovertarget]`, where the state is implicit, and on `summary` inside `details`.
- `permitted-contents`: MathML elements must have the exact number of children (e.g. `mfrac` requires two). A nested SVG `<a>` is an error (SVG2 §17.6). A `<div>` inside `<dl>` can contain only one group of `dt`+/`dd`+. If you have several groups, use one `<div>` per group directly under `<dl>`.
:::

## Procedure

1. Install Node.js v24 or later, and update your CI. See [Node.js](/docs/migration/v4-to-v5/nodejs).
2. Upgrade `markuplint` and every `@markuplint/*` package to the same v5 version.
3. If you use htmx or Alpine.js, change the packages as described in [Framework parsers](/docs/migration/v4-to-v5/framework).
4. Run Markuplint once. It reports what replaces each renamed or split rule:

   ```
   Rule "table-row-column-alignment" is deprecated and will be removed in v6.
   Use no-table-cell-overlap, no-table-span-overflow, no-empty-table-track, consistent-table-row-length instead.
   ```

   Rewrite your config according to those messages. They don't cover the changes without a warning listed above, so check [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names#known-migration-gap) by hand.

   If a rule doesn't behave the way you expect after that, run `markuplint --show-config=details` on the target file before you suspect a regression. See [CLI](/docs/migration/v4-to-v5/cli#diagnosing-config-drift-with---show-configdetails).

5. If your CI should fail on warnings as it did in v4, add `--no-allow-warnings`. See [CLI](/docs/migration/v4-to-v5/cli).
6. If you use `--config`, check that you don't depend on the merge with `.markuplintrc`. v5 no longer merges them.
7. If you use `extends` with array rule values or nested `options`, see [Config](/docs/migration/v4-to-v5/config).

:::tip[AI-assisted migration]
With [Claude Code](https://claude.com/claude-code):

```bash
npx skills add markuplint/markuplint@migrations/v4-v5
```

:::

## For users

| Area                                            | Summary                                                                                                                                                                                         | Who's affected         |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| [Node.js](/docs/migration/v4-to-v5/nodejs)      | Minimum version v24.0.0 (v4 documented v18.18.0). Supported platforms of the JSX parser. TypeScript target ES2022.                                                                              | Everyone               |
| [CLI](/docs/migration/v4-to-v5/cli)             | `--fix-dry-run`. Warnings allowed by default (`--no-allow-warnings` restores v4). `--config` does not merge. `--show-config=details` shows the resolved config.                                 | CLI, CI                |
| [Config](/docs/migration/v4-to-v5/config)       | `ruleCommonSettings`, named nodeRules, array values override, shallow merge of options, no pretenders on standard tags, `:closest()` deprecated, order of `overrides` when several globs match. | Config authors         |
| [ARIA](/docs/migration/v4-to-v5/aria)           | ARIA 1.3 by default. `wai-aria` expands to 21 rules, including some checks that were off or absent in v4.                                                                                       | Everyone               |
| [Framework](/docs/migration/v4-to-v5/framework) | `@markuplint/htmx-parser` removed. Alpine spec is `@markuplint/alpine-spec`.                                                                                                                    | htmx / Alpine.js       |
| [AST](/docs/migration/v4-to-v5/ast)             | Bundled parsers (html, vue, ejs, astro, mdx, jsx, svelte) now keep `/` in unquoted attribute values instead of splitting on it. `pug` is unaffected.                                            | Users of those parsers |

### Rules

| Page                                                                                    | Summary                                                                                                           | Who's affected                              |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names)                         | **Start here.** 12 renames, 10 splits, `wai-aria` → 21 rules, checks you must add yourself, severity and presets. | Everyone                                    |
| [invalid-attr](/docs/migration/v4-to-v5/rules/invalid-attr)                             | Four rules. `{ type: X }` wrapper removed.                                                                        | `allowAttrs` / `disallowAttrs`              |
| [required-element](/docs/migration/v4-to-v5/rules/required-element)                     | Renamed to `require-element`. Elements omitted from the source no longer count by default.                        | `required-element` users                    |
| [deprecated-element](/docs/migration/v4-to-v5/rules/deprecated-element)                 | `no-obsolete-element` (`error`) and `no-deprecated-element` (`warning`).                                          | `deprecated-element` users                  |
| [table-row-column-alignment](/docs/migration/v4-to-v5/rules/table-row-column-alignment) | Four rules; three escalate to `error`.                                                                            | Tables with `colspan` / `rowspan` / `<col>` |
| [parse-error](/docs/migration/v4-to-v5/rules/parse-error)                               | Non-fatal HTML parse errors via `severity.parseError`. Off by default.                                            | Opt-in parse linting                        |
| [textlint](/docs/migration/v4-to-v5/rules/textlint)                                     | `@markuplint/rule-textlint` removed.                                                                              | Former `textlint` rule users                |

## For developers

| Area                                                            | Summary                                                                   | Who's affected      |
| --------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------- |
| [Rule fix function](/docs/migration/v4-to-v5/rule-fix-function) | A `fix` for each violation. `--fix` did nothing for built-in rules in v4. | Custom rule authors |
| [API](/docs/migration/v4-to-v5/api)                             | Legacy `exec()` export removed. `FixSummary` added.                       | Node.js API         |
| [AST](/docs/migration/v4-to-v5/ast)                             | Token fields renamed. Parser types removed.                               | Parser plugins      |

:::tip
If you only use Markuplint through the CLI or CI, you can skip the developers section.
:::
