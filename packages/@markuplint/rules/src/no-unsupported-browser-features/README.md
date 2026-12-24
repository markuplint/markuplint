---
id: no-unsupported-browser-features
description: Warns when using HTML elements or attributes not supported by target browsers.
---

# `no-unsupported-browser-features`

Warns when using HTML elements or attributes that are **not supported** by the project's target browsers, via [browserslist](https://github.com/browserslist/browserslist).

This rule uses [@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data) for the browser support check.

:::info

Split from the former `no-unsupported-features` rule (#3989), which also covered experimental and non-standard features. Use the [`no-experimental-features`](../no-experimental-features/) rule for experimental elements/attributes, or the [`no-nonstandard-features`](../no-nonstandard-features/) rule for non-standard ones.

:::

> **Note:** If your project does not have a browserslist configuration, this rule is a no-op (it does nothing).

## Default Severity

`warning`

## How It Works

Reads the project's browserslist configuration and checks whether each HTML element and attribute is supported in all target browsers. Features that were once supported but later removed from a browser are also reported (e.g., "removed in 50").

## Options

| Option               | Type                 | Default | Description                                           |
| -------------------- | -------------------- | ------- | ----------------------------------------------------- |
| `browserslist`       | `string \| string[]` | -       | Override the browserslist query.                      |
| `browserslistConfig` | `string`             | -       | Explicit path to a browserslist configuration file.   |
| `browserslistEnv`    | `string`             | -       | Browserslist environment name (e.g., `"production"`). |
| `ignoreFeatures`     | `string[]`           | `[]`    | Features to ignore.                                   |

In `nodeRules` and `childNodeRules`, the options apply to the elements that the selector matches, the `browserslist*` ones too.

### `ignoreFeatures` Format

A key names a feature, not a node, so it is not a selector: it is the name of an element (`dialog`), or an attribute of an element (`input[list]`). A value that looks like a selector, such as `input[type=text]`, `.foo` or `a b`, names no feature and is an error: the rule reports it as an error of the file instead of ignoring it silently. Write `input[type]` for the `type` attribute on `<input>` (not `input[type=text]`), or, to turn the rule off for the nodes that a selector picks, use `nodeRules`.

Uses exact string matching (no glob or wildcard patterns), except for a family of attribute names (below) and the case of letters. The element part is compared as the tag names of the language are: case-sensitively where the parser tells the case of a tag name apart (JSX, Svelte, Astro, MDX), and without regard to ASCII case otherwise. The attribute part is compared as the DOM compares the name of that attribute (see [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case)).

- `"dialog"` — Ignores the `<dialog>` element. The element name is compared as the document compares tag names: without regard to ASCII case in HTML, and exactly in a syntax that tells tag names apart (JSX, Svelte), where `DIALOG` is not `<dialog>`.
- `"input[list]"` — Ignores the `list` attribute on `<input>` elements. The attribute name is compared as the DOM compares it with the attribute that is checked: `LIST` is the same attribute in HTML, and on an HTML element in JSX or Svelte, but on an `<svg>` element that JSX sets, only the same spelling is.
- `"p[msg-*]"` — A key whose attribute part ends with `-*` after a lowercase prefix names a family of attribute names, as the HTML Standard writes `data-*`: it ignores every attribute of the family on `<p>` (`msg-name`, `msg-count`).

## Examples

Configuration:

```json
{
  "rules": {
    "no-unsupported-browser-features": {
      "options": {
        "browserslist": "ie 11"
      }
    }
  }
}
```

❌ Examples of **incorrect** code for this rule

```html
<dialog>This is a dialog</dialog>
```

✅ Examples of **correct** code for this rule

```html
<div>This is a div</div>
```
