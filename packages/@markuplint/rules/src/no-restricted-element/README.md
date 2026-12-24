---
id: no-restricted-element
description: Warns if specified elements appear on a document or an element.
---

# `no-restricted-element`

Warns if specified elements appear on a document or an element. Use the selector to specify.

This is a generic rule for searching the disallowed element.

Use [`permitted-contents`](../permitted-contents) rule if you expect to check conformance according to HTML Standard.

❌ Examples of **incorrect** code for this rule

```html
<!-- "no-restricted-element": ["hgroup"] -->
<div>
  <hgroup><h1>Heading</h1></hgroup>
</div>
```

✅ Examples of **correct** code for this rule

```html
<!-- "no-restricted-element": ["hgroup"] -->
<div>
  <h1>Heading</h1>
</div>
```

---

## Configuration Example

If specified to `rules`, It searches the element from a document, including the content of a `template` element and a declarative shadow root. In React and Vue, the children of a `template` element without a directive are in the document anyway.

```json class=config
{
  "rules": {
    "no-restricted-element": ["hgroup"]
  }
}
```

If specified to `nodeRules` or `childNodeRules`, It searches the element from child elements of the target element, including the content of a `template` element and a declarative shadow root under it.

An element is reported once for each selector. When more than one setting disallows it, the severity and the reason are those of the innermost element that has such a setting. `false` for the element that is found (`{ "selector": "small.legal", "rules": { "no-restricted-element": false } }`) stops the report on it.

```json class=config
{
  "nodeRules": [
    {
      "selector": "h1, h2, h3, h4, h5, h6",
      "rules": {
        "no-restricted-element": ["small"]
      }
    }
  ]
}
```

The reported message embeds the raw selector by default (e.g. `The "small" element is disallowed`). Set [`reason`](/docs/configuration/properties#rules) to append a human-readable explanation, or add `reasonOnly: true` to replace the message with `reason` entirely instead of appending it:

```json class=config
{
  "nodeRules": [
    {
      "selector": "h1, h2, h3, h4, h5, h6",
      "rules": {
        "no-restricted-element": {
          "value": ["small"],
          "reason": "The small element must not be used for subheadings.",
          "reasonOnly": true
        }
      }
    }
  ]
}
```
