---
description: Warns when an id attribute value is duplicated in the same tree.
id: no-duplicate-id
---

# `no-duplicate-id`

Warns when an **id** attribute value is duplicated in the same tree.

> When specified on HTML elements, the **id** attribute value must be unique amongst all the IDs in the element's tree and must contain at least one character. The value must not contain any ASCII whitespace.

Cite: [HTML Living Standard 3.2.6 Global attributes](https://html.spec.whatwg.org/multipage/dom.html#global-attributes:~:text=When%20specified%20on%20HTML%20elements%2C%20the%20id%20attribute%20value%20must%20be%20unique%20amongst%20all%20the%20IDs%20in%20the%20element%27s%20tree%20and%20must%20contain%20at%20least%20one%20character.%20The%20value%20must%20not%20contain%20any%20ASCII%20whitespace.)

The document is one tree. The content of a `template` element is a separate tree, and so is a declarative shadow root (a `template` element with the `shadowrootmode` attribute that is attached to its parent element). The same id can be used again in each of them. Character references are resolved before the ids are compared: `a&#x62;` is `ab`.

These ids are not counted:

- The id of a `template` element that attaches a declarative shadow root, because the element belongs to no tree.
- The id of a `template` element that may attach one: its parent is not in the file or is a component, or `shadowrootmode` is a dynamic value.
- One of the ids of an element that has two `id` attributes, because only the other one takes effect. In HTML the first one is counted (the HTML parser drops the second), and in JSX the last one. `no-duplicate-attr` reports the other.

In React and Vue, the children of a `template` element without a directive belong to the document tree, because these frameworks append them to the element itself. The content that a framework renders in another place of the page, such as that of a `<template x-teleport>` in Alpine.js, belongs to the document tree.

Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. Elements of two components in one file are not compared either, because each component is a separate tree. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

A component also renders the elements that its pretender declares in `contents`, and its slot wrappers. Their ids are counted in the tree that the component is in, in the order the component renders them, together with the children passed to the component. A declared element with a dynamic `id` is not counted. These elements are not in the source, so a duplicate id is reported on the start tag of the component.

❌ Examples of **incorrect** code for this rule

```html
<html>
  <body>
    <div id="a">
      <p id="a">lorem</p>
    </div>

    <div id="a"></div>
    <img id="a" src="path/to" />
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<html>
  <body>
    <div id="a">
      <p id="b">lorem</p>
    </div>

    <div id="c"></div>
    <img id="d" src="path/to" />
  </body>
</html>
```

```html
<div id="a"></div>
<template>
  <div id="a"></div>
</template>

<div id="b"></div>
<div>
  <template shadowrootmode="open">
    <div id="b"></div>
  </template>
</div>
```
