---
id: no-duplicate-aria-owns
description: Disallows referring to an element from the `aria-owns` of more than one element.
---

# `no-duplicate-aria-owns`

Disallows referring to an element from the `aria-owns` of more than one element.

> Authors MUST ensure that an element's ID is not specified in more than one other element's aria-owns attribute at any time. In other words, an element can have only one explicit owner.

Cite: [WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)

When several `aria-owns` attributes list the same ID, every one after the first in document order is reported. An ID is resolved in the tree of the element that has the `aria-owns`. The content of a `template` element and a declarative shadow root are separate trees.

The first `aria-owns` may also belong to an element that a component renders: an element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents`, or a slot wrapper. These elements are in the same tree as the component.

An `aria-owns` that can't be determined from the source is not reported, and it doesn't count as the first one. This is the case when:

- its value is only known at render time
- a spread attribute after it may override it
- it belongs to a framework component that has an `as` attribute but no matching pretender, so the component may use the prop itself

An ID is not checked if it refers to an element whose `id` can't be determined from the source. A document that contains a template language block is not checked at all.

An ID that no element has is reported by [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id), and an element that lists its own ID by [`no-circular-aria-owns`](/docs/rules/no-circular-aria-owns).

❌ Examples of **incorrect** code for this rule

```html
<div role="listbox" aria-owns="option1"></div>
<div role="listbox" aria-owns="option1"></div>
<div id="option1" role="option">Apple</div>
```

✅ Examples of **correct** code for this rule

```html
<div role="listbox" aria-owns="option1"></div>
<div role="listbox" aria-owns="option2"></div>
<div id="option1" role="option">Apple</div>
<div id="option2" role="option">Orange</div>
```
