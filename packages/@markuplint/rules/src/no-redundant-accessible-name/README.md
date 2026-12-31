---
id: no-redundant-accessible-name
description: Warns when an element has multiple accessible name sources and a higher-priority source overrides a lower-priority one.
---

# `no-redundant-accessible-name`

Detects elements that have **multiple accessible name sources**, where a higher-priority source overrides a lower-priority one according to the [Accessible Name and Description Computation (AccName)](https://w3c.github.io/accname/) algorithm.

When an element has multiple name sources, only the highest-priority one is used. The others have no effect, and may mislead developers into thinking that they provide the element's accessible name.

For example, if a `<label>` says "Name" but an `aria-labelledby` attribute references a different element, sighted users see "Name" while screen reader users hear something else. This violates [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) and confuses assistive technology users.

Text that is not shown, such as that of an element with `hidden` or of a closed `dialog`, is not a source: a name does not include it. A `label`, `legend` or `caption`, or an element referred to by `aria-labelledby`, is one even when it is hidden itself. [`require-accessible-name`](/docs/rules/require-accessible-name) lists what is not shown.

Whether an element is hidden is determined along the accessibility tree, and the `label` that wraps a control is looked up in the tree of the control. The content of a `template` element is not rendered where it is written, and it can't be determined from the source where it is inserted. An `aria-hidden` or a `hidden` outside the `template` element therefore doesn't hide the elements in its content, and a `label` outside it is not a name source of a control in its content. The exception is a declarative shadow root whose `shadowrootreferencetarget` refers to the control: a `label` of its host is a name source ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal). The content of a declarative shadow root (`<template shadowrootmode>`) is rendered in its host, so anything that hides the host also hides the elements in it.

It is unknown at lint time which branch of a conditional block is rendered: `{#if}` in Svelte, `<template x-if>` in Alpine.js, or an element with `v-if`, `v-else-if`, `v-else` or `v-for` in Vue. The text, the `legend` or the `caption` in any branch is therefore treated as a source that a higher-priority source overrides.

The `label` attribute is a source for an `option` and an `optgroup`, because [HTML](https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element) shows it as their label. The content of an `option` with this attribute is its value, not a source. In an `optgroup`, a `legend` that is the first child takes priority over the attribute.

A `label` is a source only for its [labeled control](https://html.spec.whatwg.org/multipage/forms.html#labeled-control), and only when it has text. It is not a source for a second control in the `label`, or for a control in a `label` whose `for` refers to another element. An empty `label` is not a source.

The accessible _description_ (`aria-describedby`) is a separate concept from the name, so this rule doesn't check it.

Text is not a source when the user agent provides the name of the element, as with `install`, whose content is fallback content. Nor is the text in a `video`, `audio`, `iframe`, `meter` or `progress`, or in an `object` that has a `data` attribute with a value, as it is not shown where the element is supported.

An element is checked even if it has an attribute whose value is unknown until it is rendered, as long as that attribute can't give it a name: `<button disabled={a} aria-label="Save">Save</button>` is reported. [`require-accessible-name`](/docs/rules/require-accessible-name) lists these attributes. This rule doesn't check an element when it is unknown whether something in its content is shown (`<b hidden={a}>`).

> [!WARNING]
> Default severity is `warning`.

## Priority order

The AccName algorithm resolves the accessible name in this order:

| Priority | Source             | AccName Step                                                  | Example                            |
| -------- | ------------------ | ------------------------------------------------------------- | ---------------------------------- |
| 1        | `aria-labelledby`  | [2B](https://w3c.github.io/accname/#comp_labelledby)          | `<input aria-labelledby="ref">`    |
| 2        | `aria-label`       | [2D](https://w3c.github.io/accname/#comp_label)               | `<input aria-label="Name">`        |
| 3        | `<label>`, `label` | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<label for="x">Name</label>`      |
| 4        | `alt`              | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<img alt="Photo">`                |
| 5        | Text content       | [2F](https://w3c.github.io/accname/#comp_name_from_content)   | `<button>Click</button>`           |
| 6        | `value`            | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<input type="submit" value="Go">` |
| 7        | `<legend>`         | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<fieldset><legend>Group</legend>` |
| 8        | `<caption>`        | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<table><caption>Title</caption>`  |
| 9\*      | `title`            | [2I](https://w3c.github.io/accname/#comp_tooltip)             | `<input title="Hint">`             |
| 10\*     | `placeholder`      | [2I](https://w3c.github.io/accname/#comp_tooltip)             | `<input placeholder="Hint">`       |

\* Only checked when the corresponding option is enabled.

> **Note:** This table shows the detection priority used by this rule. Sources at the same AccName step (e.g., `label`, `alt`, `legend`, and `caption` are all Step 2E) are ordered by where they typically apply, not by strict algorithm precedence. `aria-labelledby` counts as a source only when a referenced element has text that is known and not empty (see [`aria-labelledby` whose references have no text](#aria-labelledby-that-gives-no-text)).

The `legend` source also applies to `<toolbar>`, an experimental proposal. [Its explainer](https://open-ui.org/components/toolbar.explainer/#naming) takes the name from the first child `legend`: `<toolbar aria-label="Main"><legend>Main</legend>…</toolbar>`.

## Rule details

### :x: Incorrect

```html
<!-- aria-labelledby overrides label -->
<label for="name">Your name</label>
<span id="other-label">Different name</span>
<input id="name" type="text" aria-labelledby="other-label" />

<!-- aria-label overrides button text content -->
<button aria-label="Close dialog"><img src="x.svg" alt="" /> Close</button>

<!-- aria-label overrides alt -->
<img alt="Photo of sunset" aria-label="Decorative image" />

<!-- aria-label overrides legend -->
<fieldset aria-label="Overridden">
  <legend>Contact Information</legend>
</fieldset>
```

### :o: Correct

```html
<!-- Single source: label only -->
<label for="name">Your name</label>
<input id="name" type="text" />

<!-- Single source: content only -->
<button>Submit</button>

<!-- Single source: alt only -->
<img alt="Photo of sunset" />

<!-- Single source: aria-label only (no other source) -->
<input type="text" aria-label="Search" />
```

## WCAG 2.5.3: Label in Name

When the `aria-label` differs from the visible text, it can violate [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html). This success criterion requires that the accessible name includes the visible label text.

This rule reports the override itself, which helps you find such mismatches.

## Options

### `checkTitleFallback`

Type: `boolean`
Default: `false`

When `true`, the `title` attribute is included in the redundancy check. By default, `title` is ignored because it is a last-resort fallback in the AccName algorithm.

```json
{
  "no-redundant-accessible-name": {
    "options": {
      "checkTitleFallback": true
    }
  }
}
```

### `checkPlaceholderFallback`

Type: `boolean`
Default: `false`

When `true`, the `placeholder` attribute is included in the redundancy check. By default, `placeholder` is ignored because it is a last-resort fallback. Only the `placeholder` of a `textarea`, and of the `input` types that it applies to, is checked.

```json
{
  "no-redundant-accessible-name": {
    "options": {
      "checkPlaceholderFallback": true
    }
  }
}
```

## Excluding specific elements

If `aria-label` intentionally provides the name, as with an icon button, disable the rule for that element:

```json
{
  "nodeRules": [
    {
      "selector": "button:has(svg)",
      "rules": {
        "no-redundant-accessible-name": false
      }
    }
  ]
}
```

### Intentional override with `aria-labelledby`

It is common, and legitimate, to use `aria-labelledby` to combine a `<label>` with additional context:

```html
<label for="email" id="lbl">Email</label>
<input id="email" aria-labelledby="lbl hint" />
<span id="hint">(required)</span>
```

This rule reports it as a violation because `aria-labelledby` overrides `label`. To suppress the warning for this pattern:

```json
{
  "nodeRules": [
    {
      "selector": "input[aria-labelledby]",
      "rules": {
        "no-redundant-accessible-name": false
      }
    }
  ]
}
```

### Self-referencing `aria-labelledby`

When `aria-labelledby` includes the element's own `id`, the accessible name computation skips [step 2B](https://w3c.github.io/accname/#comp_labelledby) for that element and continues with its own `aria-label`, native sources, and content. Such an `aria-labelledby` only combines the element's own name with the other referenced elements, so this rule doesn't treat it as a source that overrides others:

```html
<span id="file-name">Documentation.pdf</span>
<button id="delete-button" aria-label="Delete" aria-labelledby="delete-button file-name"></button>
```

The accessible name is "Delete Documentation.pdf" ([Example 5](https://w3c.github.io/accname/#comp_label) of the specification), so nothing is reported. Only `aria-labelledby` is left out of the check. The element's other sources are still ranked as usual, so if the button above had text content, the rule would report that `aria-label` overrides it, as on a button without `aria-labelledby`.

### `aria-labelledby` whose references have no text {#aria-labelledby-that-gives-no-text}

[Step 2B](https://w3c.github.io/accname/#comp_labelledby) returns the text of the referenced elements only when it is not empty. Otherwise the computation goes on to the next step, so an `aria-labelledby` whose references have no text is not a name source and overrides nothing:

> Return the accumulated text if it is not the empty string ("").

Cite: [Accessible Name and Description Computation – Computation steps](https://w3c.github.io/accname/#comp_labelledby)

```html
<span id="t"></span> <button aria-label="Save" aria-labelledby="t" type="button"></button>
```

The accessible name of the button is "Save", so nothing is reported.

## Not supported yet

- SVG `<title>`: The `<title>` child element provides an accessible name for an SVG element, but this rule doesn't check it ([#5670](https://github.com/markuplint/markuplint/issues/5670)).

## What can't be detected

- CSS generated content: The source doesn't have the content of `::before` / `::after` pseudo-elements, so it is not included in the check.
- Elements whose text is unknown: A reference in `aria-labelledby` is not counted as a name source when the text of the element it refers to is unknown at lint time. This is the case when the pretender of a component doesn't specify the content of an element that the component itself renders, and when the text is rendered later (for example, `<span id="t">{x}</span>` in JSX).

## See also

- [Issue #1478](https://github.com/markuplint/markuplint/issues/1478)
- [`require-accessible-name`](../require-accessible-name/README.md)
- [Accessible Name and Description Computation](https://w3c.github.io/accname/)
- [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)
