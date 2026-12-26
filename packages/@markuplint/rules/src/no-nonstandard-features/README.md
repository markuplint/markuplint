---
id: no-nonstandard-features
description: Warns when using HTML, SVG or MathML elements or attributes marked as non-standard.
---

# `no-nonstandard-features`

Warns about elements and attributes of HTML, SVG and MathML marked as **non-standard** in the specification data bundled with Markuplint.

:::info

This rule was split from the `checkNonStandard` option of the former `no-unsupported-features` rule (#3989). Enabling it is equivalent to the old `checkNonStandard: true`. To check browser support based on browserslist, see [`no-unsupported-browser-features`](../no-unsupported-browser-features/). For experimental features, see [`no-experimental-features`](../no-experimental-features/).

:::

## Default severity

`warning`

## Options

| Option           | Type       | Default | Description         |
| ---------------- | ---------- | ------- | ------------------- |
| `ignoreFeatures` | `string[]` | `[]`    | Features to ignore. |

### `ignoreFeatures` format

Each entry is the name of a feature, not a selector: the name of an element (`dialog`), or an attribute of an element (`input[list]`). For the `type` attribute on `<input>`, write `input[type]`, not `input[type=text]`. A value that looks like a selector, such as `input[type=text]`, `.foo` or `a b`, is not a feature name, so the rule reports it as an error in the file. To turn the rule off for the nodes that a selector matches, use `nodeRules`.

Names must match exactly. Glob and wildcard patterns are not supported, except `-*` at the end of an attribute name (see below).

Element names are case-sensitive in syntaxes where the parser distinguishes the case of tag names (JSX, Svelte, Astro, MDX). Otherwise they are ASCII case-insensitive. Attribute names are compared in the same way as in the DOM (see [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case)).

Examples:

- `"dialog"` ignores the `<dialog>` element. `DIALOG` is the same name in HTML, but not in JSX or Svelte.
- `"input[list]"` ignores the `list` attribute on `<input>` elements. `LIST` is the same attribute in HTML, and on an HTML element in JSX or Svelte. On an `<svg>` element in JSX, the case must match.
- `"p[msg-*]"` ignores every attribute on `<p>` whose name starts with `msg-` (`msg-name`, `msg-count`). This is the notation that the HTML Standard uses for `data-*`. The prefix before `-*` must be lowercase.
- `"image[fetchpriority]"` and `"mfenced"` use the local name of the element, without a namespace. It matches the element of that name in HTML, SVG and MathML, so `"a[interestfor]"` ignores the attribute on both the HTML `<a>` and the SVG `<a>`.

## Examples

❌ Examples of **incorrect** code for this rule

```html
<canvas moz-opaque></canvas>
```

```html
<svg>
  <image href="a.png" fetchpriority="high"></image>
</svg>
```

```html
<math>
  <mfenced></mfenced>
</math>
```

✅ Examples of **correct** code for this rule

```html
<canvas></canvas>
```

```html
<svg>
  <image href="a.png"></image>
</svg>
```

## Migration from `deprecated-element`

In v4.x, the `deprecated-element` rule detected deprecated, obsolete, and non-standard elements. In v5.x, this rule detects the non-standard ones.

```json
{
  "rules": {
    "no-nonstandard-features": true
  }
}
```

If you use the `recommended` preset, this rule is already enabled through the `compat` preset.
