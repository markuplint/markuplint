---
id: require-ancestor
description: Warns when an element is missing a required ancestor.
---

# `require-ancestor`

Warns when an element appears without a required ancestor that its content model specifies (`descendantOf`), according to the [HTML Living Standard](https://html.spec.whatwg.org/). The required ancestors are defined in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

The rule searches for the ancestor in the tree that the element belongs to. `template` elements are handled as follows:

- The content of a `template` element is a separate document fragment, and it can't be determined from the source where it is inserted. The search stops at the top of the content. An element whose search ends there is not reported, whether or not a matching ancestor exists outside the `template` element.
- The content of a declarative shadow root (`<template shadowrootmode>`) is a separate tree too, but an ancestor outside it doesn't count, so the element is reported.
- A `template` element that the template engine or the framework doesn't output as an element (one with a directive that renders its content, such as `x-if` of Alpine.js, or Vue's `<template v-if>`, `v-else-if`, `v-else`, `v-for` and `v-slot`) is not an HTML `template` element, so the search continues through it.
- The content of a `template` element that a framework renders in another place, such as one with `x-teleport` of Alpine.js, may be in the required ancestor there. An element whose search ends at the top of that content is not reported.
- In React and Vue, any other `template` element (one without a directive, or with Vue's `v-show`) is an ordinary element whose children are in the document, so the search continues through it like any other element.

A component without a matching [pretender](/docs/guides/beyond-html#pretenders) may render the required ancestor, because what it renders can't be determined from the file. An element that has such a component among its ancestors, up to the top of its tree, is not reported. This includes the built-in components of a framework (Vue's `Transition`, `component`). It doesn't include anything that renders its children in place, such as a fragment, a `template` element that is not output as an element, or a `slot`. A component with a matching pretender is treated as the element that the pretender specifies, and a web component is treated as the element that is written.

An element that has no parent node in the file is not reported. This applies to an element at the top of a partial or a component, because it can't be determined from the source where the file is inserted. A fragment in JSX, a template language block, and a `template` element that is not output as an element are not parent nodes, so an element in one of them at the top of the file is not reported either. The requirement applies to an element that has a parent node:

> An area element with a parent node must have a map element ancestor.

Cite: [HTML Living Standard: The area element](https://html.spec.whatwg.org/multipage/image-maps.html#the-area-element)

❌ Examples of **incorrect** code for this rule

```html
<div>
  <area href="/path" alt="Link" />
</div>
```

✅ Examples of **correct** code for this rule

```html
<map name="example">
  <area href="/path" alt="Link" />
</map>
```
