# `no-redundant-accessible-name`

Detects elements with **multiple accessible name sources** where a higher-priority source overrides a lower-priority one according to the [Accessible Name and Description Computation (AccName)](https://w3c.github.io/accname/) algorithm.

When multiple naming mechanisms are present on a single element, only the highest-priority source is used. The overridden sources are dead code that may mislead developers into thinking they provide the element's accessible name.

For example, if a `<label>` says "Name" but an `aria-labelledby` attribute references a different element, sighted users see "Name" while screen reader users hear something else — a discrepancy that violates [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) and creates a confusing experience for assistive technology users.

Whether an element is hidden is judged along the accessibility tree, and the `label` that wraps a control is looked for in the tree of the control. The content of a `template` element is not rendered where it is written, and where it is inserted is not known from the markup, so an `aria-hidden` or a `hidden` outside of the `template` element does not hide the elements in its content, and a `label` outside of it is not a name source of a control in it (except a `label` of the host of a declarative shadow root whose `shadowrootreferencetarget` names the control, [whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal). The content of a declarative shadow root (`<template shadowrootmode>`) is rendered in its host, so what hides the host hides the elements in it.

Which branch of a conditional block (`{#if}` of Svelte, `<template x-if>` of Alpine.js, and the element that has `v-if`, `v-else-if`, `v-else` or `v-for` of Vue) is rendered is not known from the markup, so the text, the `legend` or the `caption` in any branch is a source that a higher-priority source overrides.

The `label` attribute is a source of an `option` and of an `optgroup`, as [HTML](https://html.spec.whatwg.org/multipage/form-elements.html#the-option-element) shows it. The content of an `option` that has one is its value and not a source, and a `legend` that is the first child of an `optgroup` overrides the attribute.

A `label` is a source for its [labeled control](https://html.spec.whatwg.org/multipage/forms.html#labeled-control) only, and only when it has a text. A second control in a `label`, a control in a `label` whose `for` names another element, and a control whose `label` is empty do not have that source.

The text of an element whose name the user agent gives (`install`, whose content is fallback content) is not a source.

> [!WARNING]
> Default severity is `warning`.

## Priority Order

The AccName algorithm resolves the accessible name in this priority order:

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

> **Note:** This table reflects the detection priority used by this rule. Sources at the same AccName step (e.g., `label`, `alt`, `legend`, and `caption` are all Step 2E) are ordered by their typical applicability scope, not by strict algorithm precedence. `aria-labelledby` counts as a source only when a referenced element gives a text that is known and not empty (see [`aria-labelledby` That Gives No Text](#aria-labelledby-that-gives-no-text)).

The `legend` source also applies to `<toolbar>`, an experimental proposal ([its explainer](https://open-ui.org/components/toolbar.explainer/#naming) names it by its first child `legend`): `<toolbar aria-label="Main"><legend>Main</legend>…</toolbar>`.

## Rule Details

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

When `aria-label` provides a different string from the visible text, it can violate [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html). This success criterion requires that the accessible name includes the visible label text. A redundant override with a mismatched string breaks this requirement.

This rule helps catch such mismatches by flagging the override itself.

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

When `true`, the `placeholder` attribute is included in the redundancy check. By default, `placeholder` is ignored because it is a last-resort fallback. It is read only on a `textarea` and on the types of `input` that it applies to.

```json
{
  "no-redundant-accessible-name": {
    "options": {
      "checkPlaceholderFallback": true
    }
  }
}
```

## Excluding Specific Elements

For legitimate patterns such as icon buttons where `aria-label` intentionally provides the name:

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

### Intentional Override with `aria-labelledby`

A common legitimate pattern is using `aria-labelledby` to combine a `<label>` with additional context:

```html
<label for="email" id="lbl">Email</label>
<input id="email" aria-labelledby="lbl hint" />
<span id="hint">(required)</span>
```

This rule reports this as a violation because `aria-labelledby` overrides `label`. To suppress the warning for this pattern:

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

### Self-Referencing `aria-labelledby`

When `aria-labelledby` includes the element's own `id`, the accessible name computation skips [step 2B](https://w3c.github.io/accname/#comp_labelledby) for that element and continues with its own `aria-label`, native sources, and content. `aria-labelledby` then only combines the element's own name with the other referenced elements, so this rule does not treat it as a naming source that overrides anything:

```html
<span id="file-name">Documentation.pdf</span>
<button id="delete-button" aria-label="Delete" aria-labelledby="delete-button file-name"></button>
```

The accessible name is "Delete Documentation.pdf" ([Example 5](https://w3c.github.io/accname/#comp_label) of the specification), so nothing is reported. Only `aria-labelledby` is left out of the check; the element's other sources are still ranked as usual. If the button above had text content, `aria-label` overriding that content would be reported, exactly as on a button without `aria-labelledby`.

### `aria-labelledby` That Gives No Text

[Step 2B](https://w3c.github.io/accname/#comp_labelledby) returns the text of the referenced elements only when it is not empty. Otherwise the computation goes on to the next step, so an `aria-labelledby` whose references give no text is not a naming source and overrides nothing:

> Return the accumulated text if it is not the empty string ("").

Cite: [Accessible Name and Description Computation – Computation steps](https://w3c.github.io/accname/#comp_labelledby)

```html
<span id="t"></span> <button aria-label="Save" aria-labelledby="t" type="button"></button>
```

The accessible name of the button is "Save", so nothing is reported.

## Known Limitations

- **CSS generated content**: Content from `::before` / `::after` pseudo-elements is not detectable by static analysis and is not included in the naming source check.
- **SVG `<title>`**: The `<title>` child element of SVG provides an accessible name for SVG elements, but this is distinct from the HTML `title` attribute and is not currently covered by this rule.
- **Self-referencing embedded controls**: [Step 2C (Embedded Control)](https://w3c.github.io/accname/#comp_embedded_control) is not modeled, so a self-referencing `aria-labelledby` on a `textbox`, `combobox`, `listbox` or range widget is treated like any other element.
- **Elements whose text is not known**: When a pretender does not tell what an element that the component renders by itself holds, whether an `aria-labelledby` that refers to the element gives a name is not known. The same holds for an element whose text is rendered later (for example, `<span id="t">{x}</span>` in JSX). Such a reference is not counted as a naming source.
- **`aria-describedby`**: This rule only checks accessible _name_ sources. The accessible _description_ (`aria-describedby`) is a separate concept and is not in scope.

## See Also

- [Issue #1478](https://github.com/markuplint/markuplint/issues/1478)
- [`require-accessible-name`](../require-accessible-name/README.md)
- [Accessible Name and Description Computation](https://w3c.github.io/accname/)
- [WCAG 2.5.3: Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)
