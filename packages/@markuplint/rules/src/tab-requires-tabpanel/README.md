---
id: tab-requires-tabpanel
description: Warns when an active "tab" role element has no corresponding "tabpanel" role element.
---

# `tab-requires-tabpanel`

Warns when an active `tab` role element (`aria-selected="true"`) has no corresponding `tabpanel` role element.

A tab corresponds to a `tabpanel` when the `aria-controls` of the tab refers to the `tabpanel`, or when the `aria-labelledby` of the `tabpanel` refers to the `id` of the tab.

❌ Examples of **incorrect** code for this rule

```html
<div role="tablist">
  <button role="tab" aria-selected="true">Tab</button>
</div>
```

✅ Examples of **correct** code for this rule

```html
<div role="tablist">
  <button role="tab" aria-selected="true" aria-controls="panel">Tab</button>
</div>
<div id="panel" role="tabpanel">Content</div>
```
