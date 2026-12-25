# Architected CSS

Use this configuration when your CSS class names follow a defined convention such as BEM.

## Rule

Suppose you define the following rules:

- A block name must start with an uppercase letter, followed by lowercase letters or numbers.
- An element name must be the name of its block, two underscores, and then lowercase letters or numbers.
- **An element must not be a child of a block or an element that it does not belong to.**

```html
<!-- ✅ Correct -->
<section class="Card">
  <div class="Card__header">
    <div class="Heading">
      <h3 class="Heading__lv3">Title</h3>
    </div>
  </div>
  <div class="Card__body">
    <div class="List">
      <ul class="List__group">
        <li>...</li>
        <li>...</li>
        <li>...</li>
      </ul>
    </div>
  </div>
</section>

<!-- ❌ Incorrect -->
<section class="Card">
  <div class="Card__header">
    <!-- ❌ An element is nested in the element belonging to another block -->
    <h3 class="Heading__lv3">Title</h3>
  </div>
  <div class="Card__body">
    <!-- ❌ An element is nested in the element belonging to another block -->
    <ul class="List__group">
      <li>...</li>
      <li>...</li>
      <li>...</li>
    </ul>
  </div>
</section>
```

## Configuration

Use the [`class-naming`](/docs/rules/class-naming) rule with [`regexSelector`](/docs/configuration/properties#regexselector).

<!-- prettier-ignore -->
```json class=config
{
  "rules": {
    "class-naming": "/^[A-Z][a-z0-9]+$/"
  },
  "childNodeRules": [
    {
      "regexSelector": {
        "attrName": "class",
        "attrValue":
          // Capture a block name
          "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
      },
      "rules": {
        "class-naming": {
          "value": [
            // Expand the block name in the Mustache format
            "/^{{BlockName}}__[a-z][a-z0-9-]+$/",
            "/^([A-Z][a-z0-9]+)$/"
          ]
        }
      }
    }
  ]
}
```
