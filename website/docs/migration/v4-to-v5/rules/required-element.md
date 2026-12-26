---
sidebar_position: 2
title: 'required-element'
---

# `required-element`

`required-element` is renamed to `require-element`. The old name works as an alias until v6. See [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names).

## `ignoreOmittedElements` default

v4 default: `false`. Elements that are omitted from the source and inserted by the parser (for example `<tbody>`) satisfied the requirement.

v5 default: `true`. Only elements written in the source satisfy it.

```html
<table>
  <tr>
    <td>Text</td>
  </tr>
</table>
```

If `table` requires `["tbody"]`, v4 reported nothing for this markup, but v5 reports a violation.

To restore the v4 behavior:

```json
{
  "nodeRules": [
    {
      "selector": "table",
      "rules": {
        "require-element": {
          "value": ["tbody"],
          "options": { "ignoreOmittedElements": false }
        }
      }
    }
  ]
}
```
