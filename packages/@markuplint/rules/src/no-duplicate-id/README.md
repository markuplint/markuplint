---
description: Warns that id attribute value were duplicated in one tree.
id: no-duplicate-id
---

# `no-duplicate-id`

Warns that **id** attribute value were duplicated in one tree.

> When specified on HTML elements, the **id** attribute value must be unique amongst all the IDs in the element's tree and must contain at least one character. The value must not contain any ASCII whitespace.

Cite: [HTML Living Standard 3.2.6 Global attributes](https://html.spec.whatwg.org/multipage/dom.html#global-attributes:~:text=When%20specified%20on%20HTML%20elements%2C%20the%20id%20attribute%20value%20must%20be%20unique%20amongst%20all%20the%20IDs%20in%20the%20element%27s%20tree%20and%20must%20contain%20at%20least%20one%20character.%20The%20value%20must%20not%20contain%20any%20ASCII%20whitespace.)

The document is one tree. The content of a `template` element is a tree of its own, and so is a declarative shadow root (a `template` element with the `shadowrootmode` attribute that is attached to its parent element), so an id may be used again in each of them. A `template` element that a declarative shadow root is attached to is in no tree, and its own id is not counted; nor is that of a `template` element that may have a shadow root (its parent is not in the file or is a component, or `shadowrootmode` is a dynamic value), as markuplint does not count what it cannot tell. The ids are compared after the character references in the markup are resolved: `a&#x62;` is `ab`. Of two `id` attributes of one element, the element has one, which is the one counted: the first in HTML (the HTML parser drops the second), the last in JSX; the other is reported by `no-duplicate-attr`.

In React and Vue, the children of a `template` element without a directive are in the tree of the document, as these frameworks append them to the element, so they are the same tree.

Elements in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro) are never rendered together, so they are not compared with each other.

The elements that a pretender declares in `contents`, and its slot wrappers, are rendered by the component, so their ids count in the tree the component is in, in the order the component renders them (a declared id is compared with the children given to the component in that order). An id of a declared element that is a dynamic value is not counted. These elements are not in the source, so a repeated id is reported on the start tag of the component.

Two elements in different branches of a condition (`{a ? <p id="x" /> : <p id="x" />}`) are never rendered together, so they may have the same id. So may the elements of two components in one file, as each of them is a tree of its own. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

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
