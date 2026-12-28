---
id: require-parent-role
description: Warns when an element with an explicit role is placed outside its required parent context.
---

# `require-parent-role`

Warns when an element with an explicit role is placed outside its required parent context.

The rule searches for the parent on the accessibility tree:

- The content of a `template` element is not rendered where it is written, and it can't be determined from the source where it is inserted. An element at the top of the content has no parent to check, so it is not reported.
- The content of a declarative shadow root (`<template shadowrootmode>`) is rendered in its host, so the parent of an element at the top of the content is the host.
- A `slot` is not in the accessibility tree. The parent of an element in the fallback content of a `slot`, or of a light DOM child that a `slot` takes, is the parent of the `slot`. A light DOM child that no `slot` takes is not rendered, so it has no parent to check and is not reported. When the assignment is unknown (manual slot assignment, or a `slot` of a framework component), the parent is the host.
- A fragment (`<>` in JSX, `<Fragment>` in Astro) and a `template` that the framework doesn't output as an element (Vue's `<template v-if>`, `v-else-if`, `v-else`, `v-for` and `v-slot`) are not in the accessibility tree either. The parent of an element in them is the parent of the fragment or the `template`. A `template` that Vue outputs as an element (one without a directive, or with `v-show`) is an ordinary element.

An element that an `aria-owns` refers to is a child of the element with the `aria-owns`, not of its DOM parent. The following references have no effect:

- An `aria-owns` on a hidden element: the element or an ancestor has `aria-hidden="true"` or `hidden`, or is hidden by its `style` attribute or, in SVG, by its `display` or `visibility` attribute. A closed `dialog`, `popover` or `details` doesn't count as hidden, as it can be opened
- A reference to an element that is hidden from all users (the same conditions except `aria-hidden`)
- A reference to an element that an earlier `aria-owns` already lists
- A reference that is part of a cycle

An element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents` or as a slot wrapper is rendered in the tree of the component, so an `aria-owns` can refer to it, and it can have an `aria-owns` itself.

An element whose own role is unknown until it is rendered (`<li role={props.role}>`, `<li role="listitem" {...props}>`) is not checked.

An ancestor whose role is unknown until it is rendered (`<div role={props.role}>`, `<div role="group" {...props}>`, or `<div {...props}>`) may be the required parent, or an ancestor that is transparent to the context (`presentation`, `none`, and `generic` in ARIA 1.3). As long as the ancestors may satisfy the requirement, the element is not reported. This also applies when the required parent is a chain (`menu > group` in ARIA 1.3), because the unknown ancestor may be the `menu`.

❌ Examples of **incorrect** code for this rule

```html
<div role="option">item</div>
```

✅ Examples of **correct** code for this rule

```html
<div role="listbox"><div role="option">item</div></div>
```
