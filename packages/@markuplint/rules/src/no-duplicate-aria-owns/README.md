---
id: no-duplicate-aria-owns
description: Disallows referring to an element from the `aria-owns` of more than one element.
---

# `no-duplicate-aria-owns`

Disallows referring to an element from the `aria-owns` of more than one element.

> Authors MUST ensure that an element's ID is not specified in more than one other element's aria-owns attribute at any time. In other words, an element can have only one explicit owner.

Cite: [WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)

Every `aria-owns` after the first one in document order that lists an ID is reported. The first one is the first that the markup tells: an `aria-owns` that the markup does not tell is not known to make its element an owner, so it does not count as the first one. An ID is looked for in the tree of the `aria-owns`: the content of a `template` element and a declarative shadow root are trees of their own. An ID that no element has is reported by [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id), and an element that lists its own ID by [`no-circular-aria-owns`](/docs/rules/no-circular-aria-owns). A document with a block of template syntax is not judged. Nor is an `aria-owns` that the markup does not tell: one whose value is not known until it is rendered, one that a framework component written with a bare `as` attribute may take for itself, or one that a spread attribute after it may override. An ID that refers to an element whose `id` the markup does not tell is not judged either. The earlier `aria-owns` may be one of an element that a component renders (an element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents`, or a slot wrapper), which is in the tree of the component.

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
