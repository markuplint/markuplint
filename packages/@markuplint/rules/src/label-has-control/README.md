---
id: label-has-control
description: Warns if the label element has no control.
---

# `label-has-control`

Warns if the label element has no control. Use this rule to find labels that aren't associated with a control and so don't serve their purpose.

:::note

Extra controls after the first one are checked by [`label-no-multiple-controls`](/docs/rules/label-no-multiple-controls), not by this rule. That rule also covers the case where `for` references an external labelable element.

An element rendered by one branch of a conditional block counts as a descendant of the label, just like a direct child. Any element counts, not only a labelable control. The block itself isn't an element. The rule reports nothing when an element in the label can't be determined from the source: one that an expression, a slot, or an attribute such as `v-html` may render. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

:::

❌ Examples of **incorrect** code for this rule

```html
<label>foo</label><input type="text" />

<h1><label>New</label> Release Note</h1>
```

✅ Examples of **correct** code for this rule

```html
<label for="bar">foo</label><input type="text" id="bar" />

<label>foo<input type="text" /></label>

<h1><span>New</span> Release Note</h1>
```
