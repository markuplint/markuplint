---
id: require-owned-elements
description: Warns when a role does not contain its required child roles.
---

# `require-owned-elements`

Warns when a role does not contain its required child roles.

An element whose role is unknown until it is rendered (`<ul role={props.role}>`, `<ul role="list" {...props}>`, or `<ul {...props}>`) is not checked. A child whose role is unknown may be an owned element, so its parent is not reported either.

The rule searches for owned elements on the accessibility tree:

- The content of a `template` element is not rendered where it is written, so it is not owned.
- A fragment (`<>` in JSX, `<Fragment>` in Astro) and a `template` that the framework doesn't output as an element are not in the accessibility tree. What is written in them is owned as if it were written in their place. This applies to Vue's `<template v-for>` and the `<template v-slot>` of the default slot. The rule reports nothing when the component determines where they are placed (a `<template v-slot>` with another name).
- The host of a declarative shadow root (`<template shadowrootmode>`) owns the elements of its shadow root, which is rendered in place of its light DOM children.
- A `slot` of that shadow root renders the light DOM children assigned to it by name (the `slot` attribute), or its own children when none are assigned. They are owned as if they were written in its place. A light DOM child that no `slot` takes is not rendered. The rule reports nothing when the assignment is unknown: a `slot` outside a shadow root or in a framework component, manual slot assignment, or, among the light DOM children, template syntax that may render an element.

An element also owns the elements that its `aria-owns` refers to, after its children. It doesn't own a child that the `aria-owns` of another element refers to. An `aria-owns` whose value is unknown until it is rendered may own anything, so the element is not reported. The following references have no effect:

- An `aria-owns` on a hidden element: the element or an ancestor has `aria-hidden="true"` or `hidden`, or is hidden by its `style` attribute or, in SVG, by its `display` or `visibility` attribute. A closed `dialog`, `popover` or `details` doesn't count as hidden, as it can be opened
- A reference to an element that is hidden from all users (the same conditions except `aria-hidden`)
- A reference to an element that an earlier `aria-owns` already lists
- A reference that is part of a cycle

An element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents` or as a slot wrapper is rendered in the tree of the component, so an `aria-owns` can refer to it, and it can have an `aria-owns` itself.

The branches of a condition (`{#if}` in Svelte, `<template v-if>` in Vue) are owned as they are written, too. The element is reported only when none of them has the owned element: `<ul>{#if a}<p>…</p>{:else}<p>…</p>{/if}</ul>`. It isn't reported when a branch, or anything else that the element may own, can't be determined from the source.

The body of a loop (`{#each}` in Svelte, `v-for` in Vue) is owned as it is written. Whether a loop renders anything is known only at run time. The rule therefore doesn't report a list whose items are all in a loop, although the list is empty when the loop has no items. It reports only what is a problem whatever the loop renders.

❌ Examples of **incorrect** code for this rule

```html
<div role="list"><div>not a listitem</div></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="list"><div role="listitem">item</div></div>
```
