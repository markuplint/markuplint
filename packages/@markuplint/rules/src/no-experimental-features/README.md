---
id: no-experimental-features
description: Warns when using HTML, SVG or MathML elements, attributes or attribute values marked as experimental.
---

# `no-experimental-features`

Warns about elements, attributes and attribute values of HTML, SVG and MathML marked as **experimental** in the specification data bundled with markuplint.

A keyword that a proposal adds to an attribute that is not experimental itself (such as `messages` of `rel` of `<link>`) is marked by itself, and the rule reports that value, or that token of a space-separated list such as `rel`, compared without regard to ASCII case, where it is written. A literal of a framework (`rel={"messages"}`) is judged by the value it gives and reported at the whole literal; a value written as code that is not a literal (`rel={x}`) is not judged. The attribute's key in `ignoreFeatures` (`link[rel]`) ignores its values too.

:::info

Split from the former `no-unsupported-features` rule's `checkExperimental` option (#3989). Enabling this rule is equivalent to the old `checkExperimental: true`. See the [`no-unsupported-browser-features`](../no-unsupported-browser-features/) rule for the browserslist-based support check, or the [`no-nonstandard-features`](../no-nonstandard-features/) rule for non-standard features.

Not included in any preset: `checkExperimental` defaulted to `false`, so this check never ran unless a config asked for it, and enabling the rule stays that same explicit opt-in. Its two siblings are both in `markuplint:compat`.

:::

> **Note:** Whether an element, attribute or value is experimental depends on the specification data bundled with markuplint. If a feature is no longer marked as experimental, this rule will not report it.

## Default Severity

`warning`

## Options

| Option           | Type       | Default | Description         |
| ---------------- | ---------- | ------- | ------------------- |
| `ignoreFeatures` | `string[]` | `[]`    | Features to ignore. |

### `ignoreFeatures` Format

A key names a feature, not a node, so it is not a selector: it is the name of an element (`dialog`), or an attribute of an element (`input[list]`). A value that looks like a selector, such as `input[type=text]`, `.foo` or `a b`, names no feature and is an error: the rule reports it as an error of the file instead of ignoring it silently. Write `input[type]` for the `type` attribute on `<input>` (not `input[type=text]`), or, to turn the rule off for the nodes that a selector picks, use `nodeRules`.

Uses exact string matching (no glob or wildcard patterns), except for a family of attribute names (below) and the case of letters. The element part is compared as the tag names of the language are: case-sensitively where the parser tells the case of a tag name apart (JSX, Svelte, Astro, MDX), and without regard to ASCII case otherwise. The attribute part is compared as the DOM compares the name of that attribute (see [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case)).

- `"dialog"` — Ignores the `<dialog>` element. The element name is compared as the document compares tag names: without regard to ASCII case in HTML, and exactly in a syntax that tells tag names apart (JSX, Svelte), where `DIALOG` is not `<dialog>`.
- `"input[list]"` — Ignores the `list` attribute on `<input>` elements. The attribute name is compared as the DOM compares it with the attribute that is checked: `LIST` is the same attribute in HTML, and on an HTML element in JSX or Svelte, but on an `<svg>` element that JSX sets, only the same spelling is.
- `"p[msg-*]"` — A key whose attribute part ends with `-*` after a lowercase prefix names a family of attribute names, as the HTML Standard writes `data-*`: it ignores every attribute of the family on `<p>` (`msg-name`, `msg-count`).
- `"textPath[side]"` — The element part is the local name, with no namespace: it names the element of that name in HTML, SVG and MathML alike. `"a[interestfor]"` ignores the attribute on the HTML `<a>` and on the SVG `<a>`.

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
