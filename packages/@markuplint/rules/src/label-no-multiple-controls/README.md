---
id: label-no-multiple-controls
description: Restricts the controls inside a label element according to HTML LS §4.10.4.
---

# `label-no-multiple-controls`

Per [HTML Living Standard §4.10.4 (the label element)](https://html.spec.whatwg.org/multipage/forms.html#the-label-element), a `<label>`'s content model permits _"no descendant labelable elements unless it is the element's labeled control"_. This leads to two cases:

- When `for` refers to an external labelable element, that element is the labeled control, and the label must not contain any form controls.
- Otherwise, the label may contain at most one form control (`button`, `input` except when `type="hidden"`, `meter`, `output`, `progress`, `select`, `textarea`). The first one in tree order is the labeled control.

This rule checks both cases. If `for` references a non-labelable element, [`label-for-references-labelable`](../label-for-references-labelable/) reports it. If the ID does not exist, [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) reports it. [`label-has-control`](../label-has-control/) checks that every label is associated with a control, which is an accessibility heuristic.

When `for` references a host whose declarative shadow root has a `shadowrootreferencetarget` ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal), the labeled control is the element that the reference is forwarded to. If that element can't be determined from the source, the rule only checks that the label contains at most one form control.

Controls in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro) are never rendered together, so they are counted separately.

❌ Examples of **incorrect** code for this rule

```html
<label>Name: <input type="text" name="first" /> <input type="text" name="last" /></label>
```

```html
<input id="username" /> <label for="username"><input /></label>
```

✅ Examples of **correct** code for this rule

```html
<label>Name: <input type="text" name="full" /></label> <label for="meter1">Score:</label>
<meter id="meter1" value="3" max="10">3</meter>
```

```html
<input id="username" /> <label for="username">Username</label>
```
