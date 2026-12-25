---
id: no-unsupported-browser-features
description: Warns when using HTML elements or attributes not supported by target browsers.
---

# `no-unsupported-browser-features`

Warns when using HTML elements or attributes that are **not supported** by the project's target browsers, as defined by [browserslist](https://github.com/browserslist/browserslist).

This rule uses [@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data) for the browser support check.

:::info

Split from the former `no-unsupported-features` rule (#3989), which also covered experimental and non-standard features. Use the [`no-experimental-features`](../no-experimental-features/) rule for experimental elements/attributes, or the [`no-nonstandard-features`](../no-nonstandard-features/) rule for non-standard ones.

:::

> **Note:** If your project has no browserslist configuration, this rule does nothing.

## Default severity

`warning`

## How it works

Reads the project's browserslist configuration and checks whether each HTML element and attribute is supported in all target browsers. Features that were once supported but later removed from a browser are also reported (e.g., "removed in 50").

## Options

| Option               | Type                 | Default | Description                                           |
| -------------------- | -------------------- | ------- | ----------------------------------------------------- |
| `browserslist`       | `string \| string[]` | -       | Override the browserslist query.                      |
| `browserslistConfig` | `string`             | -       | Explicit path to a browserslist configuration file.   |
| `browserslistEnv`    | `string`             | -       | Browserslist environment name (e.g., `"production"`). |
| `ignoreFeatures`     | `string[]`           | `[]`    | Features to ignore.                                   |

Options set in `nodeRules` and `childNodeRules`, including the `browserslist*` ones, apply to the elements that the selector matches.

### `ignoreFeatures` format

A key is the name of a feature, not a selector: the name of an element (`dialog`), or an attribute of an element (`input[list]`). A value that looks like a selector, such as `input[type=text]`, `.foo` or `a b`, is not a feature name, so the rule reports it as an error of the file. For the `type` attribute on `<input>`, write `input[type]` (not `input[type=text]`). To disable the rule for the nodes that a selector matches, use `nodeRules`.

Keys are matched exactly, with no glob or wildcard patterns, except for the prefix form below. Letter case is handled as follows:

- The element part is compared in the same way as tag names in the language. It is case-sensitive where the parser distinguishes the case of tag names (JSX, Svelte, Astro, MDX), and ASCII case-insensitive otherwise.
- The attribute part is compared in the same way as the DOM compares the name of that attribute (see [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case)).

Examples:

- `"dialog"` ignores the `<dialog>` element. `DIALOG` also matches it in HTML, but not in JSX or Svelte.
- `"input[list]"` ignores the `list` attribute on `<input>` elements. `LIST` is the same attribute in HTML, and on an HTML element in JSX or Svelte. For an attribute that JSX sets on an `<svg>` element, only the same spelling matches.
- `"p[msg-*]"` ignores every attribute on `<p>` that starts with `msg-` (`msg-name`, `msg-count`). An attribute part that ends with `-*` after a lowercase prefix means every attribute with that prefix, like `data-*` in the HTML Standard.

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
