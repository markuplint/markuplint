# Consistent image file naming

Use this configuration to keep the file names of an img element and its source elements consistent.

## Rule

Suppose you define the following rules:

- The file name of the img element is the base name.
- The file name of a source element is the base name followed by `@` and the resolution.
- If the img element has `logo.png`, a source element has a name such as `logo@2x.png`.
- Other formats, such as `logo-2x.png`, are not allowed.

```html
<picture>
  <!-- ✅ Correct -->
  <source srcset="logo@3x.png 3x" />
  <source srcset="logo@2x.png 2x" />

  <!-- ❌ Incorrect: Invalid format -->
  <source srcset="logo-3x.png 3x" />

  <!-- ❌ Incorrect: Different name -->
  <source srcset="symbol@2x.png 2x" />

  <!-- The base name -->
  <img src="logo.png" alt="logo" />
</picture>
```

## Configuration

Use the [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) rule with [`regexSelector`](/docs/configuration/properties#regexselector).

<!-- prettier-ignore -->
```json class=config
{
  "rules": {
    "no-invalid-attr-value": true
  },
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "img",
        "attrName": "src",
        "attrValue":
          // Capture the file name and its extension from the img element
          "/^(?<FileName>.+)\\.(?<Exp>png|jpg|webp|gif)$/",
        // Combine it with a combinator to select preceding-sibling source elements
        "combination": {
          "combinator": ":has(~)",
          "nodeName": "source"
        }
      },
      "rules": {
        "no-invalid-attr-value": {
          "options": {
            "allowAttrs": [
              {
                "name": "srcset",
                "value": {
                  // Expand the file name and its extension in the Mustache format
                  "enum": ["{{FileName}}@2x.{{Exp}} 2x", "{{FileName}}@3x.{{Exp}} 3x"]
                }
              }
            ]
          }
        }
      }
    }
  ]
}
```
