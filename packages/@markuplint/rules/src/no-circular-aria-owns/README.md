---
id: no-circular-aria-owns
description: Disallows an `aria-owns` that makes an element its own ancestor.
---

# `no-circular-aria-owns`

Disallows an `aria-owns` that makes an element its own ancestor.

> Authors MUST NOT create circular references with aria-owns.

Cite: [WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)

A cycle may go through an element that a component renders: an element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents`, or a slot wrapper. In the tree of the component, such an element can have an `aria-owns` and can be referenced by one.

A reference is circular when it refers to the element itself or to one of its ancestors. Ancestors are determined from both the DOM and every `aria-owns`, including the `aria-owns` of a hidden element. Every reference in a cycle is reported, including one that completes a cycle only after another cycle is removed.

The rule does not check:

- a document with a block of template syntax
- an `aria-owns` whose value can't be determined from the source: the value is dynamic, a spread attribute after it may override it, or it is a prop of a framework component that has an `as` attribute but no pretender and may use the prop itself
- a reference to an element whose `id` can't be determined from the source
- a cycle through an element that may be owned by an `aria-owns` that can't be determined from the source (including one that a spread attribute may set), because the parent of the element is unknown

The rule applies to every ARIA version, although WAI-ARIA 1.1 and 1.2 do not state this requirement.

❌ Examples of **incorrect** code for this rule

```html
<div id="tree" role="tree">
  <div role="treeitem" aria-owns="tree">Fruits</div>
</div>

<div id="a" role="group" aria-owns="b"></div>
<div id="b" role="group" aria-owns="a"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="tree" aria-owns="fruits"></div>
<div id="fruits" role="treeitem">Fruits</div>
```
