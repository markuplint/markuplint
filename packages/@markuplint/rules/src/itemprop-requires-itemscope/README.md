---
id: itemprop-requires-itemscope
description: Requires every itemprop to belong to an item.
---

# `itemprop-requires-itemscope`

Warns about an `itemprop` attribute that doesn't add a property to any item.

> A document must not contain any elements that have an `itemprop` attribute that would not be found to be a property of any of the items in that document were their properties all to be determined.

Cite: [HTML Living Standard §5.2.5 — Associating names with items](https://html.spec.whatwg.org/multipage/microdata.html#associating-names-with-items). The `itemprop` attribute itself is defined in [§5.2.3 — Names: the itemprop attribute](https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute).

An element belongs to an item if either of the following is true:

- it has an ancestor element with an `itemscope` attribute, or
- its `id` is listed in the `itemref` of an `itemscope` element.

If the value of an `itemref` can't be determined from the source, it may refer to any element with an `id` in the same tree, so those elements are not reported. This happens when:

- the value is dynamic
- a spread attribute may override it, or may set it on an element that may be an item
- it is a prop of a framework component that has an `as` attribute but no pretender, because the component may use the prop itself

An element whose `id` can't be determined from the source is not reported either if an `itemref` in the same tree lists an ID, because the ID may refer to that element.

An element in content that a framework renders in another place, such as a `<template x-teleport>` in Alpine.js, is not reported, because it may be inside an item there.

<!-- prettier-ignore-end -->

❌ Examples of **incorrect** code for this rule

```html
<span itemprop="name">Orphan property</span>
```

✅ Examples of **correct** code for this rule

```html
<!-- An ancestor has itemscope -->
<div itemscope>
  <span itemprop="name">Inside an item</span>
</div>

<!-- Referenced by itemref -->
<div itemscope itemref="ref-name"></div>
<span id="ref-name" itemprop="name">Referenced by itemref</span>
```
