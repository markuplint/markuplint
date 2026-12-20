---
id: itemprop-requires-itemscope
description: Require every itemprop to belong to an item.
---

# `itemprop-requires-itemscope`

Warns about an `itemprop` attribute that does not contribute a property to any item.

> A document must not contain any elements that have an `itemprop` attribute that would not be found to be a property of any of the items in that document were their properties all to be determined.

Cite: [HTML Living Standard §5.2.5 — Associating names with items](https://html.spec.whatwg.org/multipage/microdata.html#associating-names-with-items). The `itemprop` attribute itself is defined in [§5.2.3 — Names: the itemprop attribute](https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute).

An element belongs to an item if **either** of the following holds:

- it has an ancestor element with an `itemscope` attribute, or
- its `id` is referenced by some `itemscope` element's `itemref` token list.

An `itemref` that the markup does not tell (a value known only when it is rendered, a prop that a framework component written with a bare `as` attribute may take for itself, one that a spread attribute may override, or one that is not written but a spread attribute may set on an element that may be an item) may refer to any element of its tree that has an `id`, so such an element is not reported. An element whose `id` the markup does not tell is not reported when an `itemref` in its tree lists an ID, as it may be the element that the ID refers to.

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

<!-- Reachable via itemref -->
<div itemscope itemref="ref-name"></div>
<span id="ref-name" itemprop="name">Reachable via itemref</span>
```
