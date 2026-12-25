---
id: require-accessible-name
description: Warn if the element has no accessible name.
---

# `require-accessible-name`

Warn if the element has no accessible name. It is according to its ARIA role whether name required.

A `label` names the control that its `for` refers to, or, without `for`, the first labelable element in it, so a second control in the same `label` has no name from it. A control is taken as named when the markup does not tell whether the `label` is its own (a `for` or an `id` whose value is known only when it is rendered, a component before the control). A `placeholder` or an `aria-placeholder` gives a name only to a `textarea` and to the types of `input` that `placeholder` applies to.

Whether an element is hidden is judged along the accessibility tree, and the `label` that wraps a control is looked for in the tree of the control. The content of a `template` element is not rendered where it is written, and where it is inserted is not known from the markup, so an `aria-hidden` or a `hidden` outside of the `template` element does not hide the elements in its content, and a `label` outside of it does not name a control in it (except a `label` of the host of a declarative shadow root whose `shadowrootreferencetarget` names the control, [whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal). That content is not the accessible name of an ancestor either. A declarative shadow root is rendered in its host when it is attached: the host can have one, and `shadowrootmode` is `open` or `closed`. Then what hides the host hides the elements in it, and the content is the host's name when the host takes its name from its content. A `template` that does not attach, such as one in a `button`, contributes nothing. When the markup does not say whether it attaches, the rule does not report the ancestor. A `slot` of that shadow root contributes the light children assigned to it by name (the `slot` attribute), or its own children when it has none; a light child that no `slot` takes is not part of the name. Where the assignment is not known (a `slot` outside of a shadow root or in a framework's component, manual slot assignment, or template syntax among the light children), the rule does not report.

Which branch of a conditional block (`{#if}` of Svelte, `<template x-if>` of Alpine.js, and the element that has `v-if`, `v-else-if`, `v-else` or `v-for` of Vue) is rendered is not known from the markup, so a name in any branch is a name, and the rule does not report an element whose name is in one. Unknown content in a branch, such as a component or an expression, is as unknown as one outside of the block. The rule reports when no branch gives a name.

A [`datalist`](https://html.spec.whatwg.org/multipage/form-elements.html#the-datalist-element) is not rendered, nor is what is in it: the browser shows its options as suggestions. Neither the `datalist` nor anything in it is checked, and its content is not the accessible name of an ancestor.

A `label` names its [labeled control](https://html.spec.whatwg.org/multipage/forms.html#labeled-control) only: the first element in tree order that has the ID in its `for`, or, when it has no `for`, the first labelable element in it. So a second control in a `label`, and a control in a `label` whose `for` names another element, are reported when nothing else names them. Where the markup does not tell which control that is, the rule does not report.

An `aria-labelledby` whose value is not known until it is rendered (`aria-labelledby={id}` in JSX) is not reported, as the element it refers to is not known. A token of `aria-labelledby` that refers to no element in the same tree is not reported either when the tree may hold an element whose `id` the markup does not tell (`<h2 id={x}>`, `<h2 {...props}>`, a component that no pretender resolves, content that is not known): it may be the one. See [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id) for what counts. A value of nothing but white space has no token, so it is judged as an empty one. A reference to an element that a component renders by itself gives the text that the [pretender](/docs/guides/beyond-html#pretenders) declares for it. When the pretender does not tell what the element holds, the name is not known and the rule does not report it.

A `placeholder` or an `aria-placeholder` names a `textarea` and an `input` that is a text field only. An `input` of another type, such as `checkbox`, needs another name.

❌ Examples of **incorrect** code for this rule

```html
<button>
  <span></span>
  <span></span>
  <span></span>
</button>
```

✅ Examples of **correct** code for this rule

```html
<button>
  <span class="visually-hidden">Menu</span>
  <span></span>
  <span></span>
  <span></span>
</button>
```
