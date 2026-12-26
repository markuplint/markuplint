---
id: no-experimental-features
description: Warns when using HTML, SVG or MathML elements, attributes or attribute values marked as experimental.
---

# `no-experimental-features`

Warns about elements, attributes and attribute values of HTML, SVG and MathML marked as **experimental** in the specification data bundled with Markuplint.

A proposal may add a keyword to an attribute that is not experimental itself, such as `messages` for the `rel` attribute of `<link>`. In that case only the keyword is marked as experimental. The rule reports the value where it is written, or the individual token in a space-separated list such as `rel`. The comparison is ASCII case-insensitive. A framework literal (`rel={"messages"}`) is checked by its value, and the whole literal is reported. Any other value written as code (`rel={x}`) is not checked. An `ignoreFeatures` entry for the attribute (`link[rel]`) also ignores its values.

:::info

This rule was split from the `checkExperimental` option of the former `no-unsupported-features` rule (#3989). Enabling it is equivalent to the old `checkExperimental: true`. To check browser support based on browserslist, see [`no-unsupported-browser-features`](../no-unsupported-browser-features/). For non-standard features, see [`no-nonstandard-features`](../no-nonstandard-features/).

This rule isn't included in any preset. `checkExperimental` was `false` by default, so the check ran only if you enabled it, and that is still the case. The two rules above are both in `markuplint:compat`.

:::

> **Note:** Whether an element, attribute or value is experimental depends on the specification data bundled with Markuplint. If a feature is no longer marked as experimental, this rule will not report it.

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
- `"textPath[side]"` uses the local name of the element, without a namespace. It matches the element of that name in HTML, SVG and MathML, so `"a[interestfor]"` ignores the attribute on both the HTML `<a>` and the SVG `<a>`.

## Examples

❌ Examples of **incorrect** code for this rule

```html
<iframe credentialless></iframe>
```

```html
<svg>
  <textPath href="#p" side="left"></textPath>
</svg>
```

✅ Examples of **correct** code for this rule

```html
<iframe></iframe>
```

```html
<svg>
  <textPath href="#p"></textPath>
</svg>
```
