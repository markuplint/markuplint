---
sidebar_position: 3
title: 'Configuration'
---

# Configuration

Most of the additions are opt-in. The changes to how `extends` merges settings are breaking.

| Change                                                | Who is affected                              |
| ----------------------------------------------------- | -------------------------------------------- |
| `ruleCommonSettings`                                  | Shared ARIA version                          |
| Named nodeRules                                       | Preset users/authors                         |
| `specConformance` metadata                            | Preset authors, display of violations        |
| Named `nodeRules` / `childNodeRules` dedupe by `name` | `extends`                                    |
| Rule array values override (no concatenation)         | `extends` with array rule values             |
| Rule `options` shallow-merge                          | `extends` with nested option objects         |
| Pretender `data` appends                              | `extends` with pretenders                    |
| Pretenders ignored on standard HTML/SVG tags          | Configs with pretenders for built-in tags    |
| `--config` loads only the given file                  | CLI; see [CLI](/docs/migration/v4-to-v5/cli) |
| `:closest()` deprecated                               | Selectors in nodeRules                       |
| Multiple `overrides` globs matching one file          | Config authors using `overrides`             |

## `ruleCommonSettings` {#rulecommonsettings}

The only setting is currently `ariaVersion`.

```json
{
  "ruleCommonSettings": {
    "ariaVersion": "1.2"
  }
}
```

The ARIA version is taken from the first of these that is set:

1. `options.ariaVersion` on `require-accessible-name` or `no-refer-to-non-existent-id`
2. `ruleCommonSettings.ariaVersion`
3. The built-in recommended version (`1.3` in v5)

The 21 rules that replace `wai-aria` have no equivalent of its v4 option `options.version`.

A custom rule that needs the version can get it like this:

```ts
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

const ariaVersion =
  el.rule.options?.ariaVersion ?? document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
```

`document.ruleCommonSettings` is available in `verify()`.

## Named nodeRules

Presets attach a `name` (for example `a11y/html-lang`) to a `nodeRules` entry so that you can disable that check or change its severity without turning off the base rule:

```json
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/html-lang": false,
    "a11y/*": false
  }
}
```

A violation has a `ruleId` (the base rule) and a `name` (the group). `specConformance` (`normative` / `non-normative`) is only metadata and does not change the severity.

To disable a check everywhere, you don't have to list every named group that contains it. Set the
base rule name to `false` (e.g. `"no-broken-fragment-link": false`). This disables the rule both on
its own and inside every named group. See
[Disabling by base rule name](/docs/configuration/properties#disable-by-base-rule-name).

## Merge behavior

- Named `nodeRules` / `childNodeRules`: an entry in the child config replaces the parent's entry with the same `name`. Entries without a name are still concatenated.
- Array rule values: the child's array replaces the parent's (v4 concatenated them). Example: `no-restricted-element` (formerly `disallowed-element`).
- Rule `options`: only the top level is merged. Nested objects are replaced, not deep-merged.
- Pretender `data`: concatenated (v4 replaced it). `files` / `imports` still override.

## `nodeRules` selectors match HTML attribute names case-insensitively

HTML LS and Selectors Level 4 define attribute names as ASCII case-insensitive on elements in the HTML namespace. v4 compared them case-sensitively. v5 ignores case on HTML elements, so `[charset]` now also matches `<meta CHARSET="utf-8">`. Your own `nodeRules` selectors may match more elements than before, or fewer if you relied on the old mismatch to exclude something. SVG and MathML elements are unaffected: attribute names there stay case-sensitive (`[viewBox]` does not match `viewbox`).

## Pretenders on standard tags {#pretenders-no-longer-apply-to-standard-html-tags}

A pretender whose selector is a standard HTML, SVG or MathML element is ignored ([issue #3740](https://github.com/markuplint/markuplint/issues/3740)). To silence a rule on a built-in tag, disable the rule or change its severity. In a Vue document, a tag that is not in Vue's list of native tags (`<marquee>`, `<search>`) is a component, so a pretender applies to it.

## `overrides` with multiple matching globs

This didn't change in v5, but check it while you are editing your config. If more than one
[`overrides`](/docs/configuration/properties#overrides) glob matches the same file, the entries are
not merged under the default `overrideMode: 'reset'`: the last matching entry replaces all earlier
ones. See
[When more than one glob matches the same file](/docs/configuration/properties#when-more-than-one-glob-matches-the-same-file).

Run `--show-config=details` (see [CLI](/docs/migration/v4-to-v5/cli#diagnosing-config-drift-with---show-configdetails))
to see which globs matched a file, and in what order, before you suspect a regression in v5.

## `:closest()` deprecated

`:closest()` will be removed in v6. Replace it with `:is(… *)`:

| Before             | After           |
| ------------------ | --------------- |
| `:closest(nav)`    | `:is(nav *)`    |
| `div:closest(nav)` | `div:is(nav *)` |
