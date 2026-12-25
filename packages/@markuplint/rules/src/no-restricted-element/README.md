---
id: no-restricted-element
description: Warns if specified elements appear in a document or an element.
---

# `no-restricted-element`

Warns if specified elements appear in a document or an element. Specify them with selectors.

This is a generic rule for finding elements that you want to disallow.

To check conformance to the HTML Standard, use the [`permitted-contents`](../permitted-contents) rule.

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

## Configuration example

If you specify it in `rules`, the rule searches the whole document, including the content of `template` elements and declarative shadow roots. In React and Vue, the children of a `template` element without a directive are already part of the document.

```json class=config
{
  "rules": {
    "no-restricted-element": ["hgroup"]
  }
}
```

If you specify it in `nodeRules` or `childNodeRules`, the rule searches the child elements of the target element, including the content of `template` elements and declarative shadow roots under it.

An element is reported once for each selector. When more than one setting disallows it, the severity and the reason come from the innermost element that has such a setting. To stop the report on a specific element, set the rule to `false` for that element (`{ "selector": "small.legal", "rules": { "no-restricted-element": false } }`).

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

By default, the message contains the selector as you wrote it (e.g. `The "small" element is disallowed`). Set [`reason`](/docs/configuration/properties#rules) to append an explanation. Add `reasonOnly: true` to show only the `reason` as the message:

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
