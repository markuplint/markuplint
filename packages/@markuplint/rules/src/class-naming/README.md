---
id: class-naming
description: Warns if a class name doesn't conform to the specified rules.
---

# `class-naming`

Warns if a class name doesn't conform to the specified rules.

:::info

Not included in any preset: this rule has no default pattern (`class-naming: true` alone reports nothing), so you need to configure one.

:::

❌ Examples of **incorrect** code for this rule

```html
<!-- "class-naming": "/[a-z]+(?:__[a-z]+(?:--[a-z]+))?/" -->
<div class="Block"></div>
```

✅ Examples of **correct** code for this rule

```html
<!-- "class-naming": "/[a-z]+(?:__[a-z]+(?:--[a-z]+))?/" -->
<div class="block"></div>
```

In Svelte, the classes that are written beside an expression are checked, and those that an expression is a part of are not: `class="card {x} b-{c}"` is checked for `card` only.

---

## Configuration example

A BEM-like CSS structure:

```json class=config
{
  "rules": {
    // Enable the class-naming rule for childNodeRules.
    "class-naming": "/.+/"
  },
  "childNodeRules": [
    {
      "regexSelector": {
        // Match the class attribute only.
        "attrName": "class",
        // Set the pattern of the class name
        // and capture the block name.
        // Groups can be captured by number or by name.
        // Here, it is captured as `BlockName`.
        "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
      },
      "rules": {
        "class-naming": {
          "value": [
            // Allow the elements that belong to the block.
            // `{{BlockName}}` is replaced with the captured group.
            "/^{{BlockName}}__[a-z][a-z0-9-]+$/",
            // Allow other blocks.
            "/^([A-Z][a-z0-9]+)$/"
          ]
        }
      }
    }
  ]
}
```

```html
<section class="Card">
  <div class="Card__header">
    <div class="Heading"><h3 class="Heading__lv3">Title</h3></div>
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

<section class="Card">
  <div class="Card__header">
    <!-- ❌ This is in the "Card" scope. Don't use an element that belongs to "Heading" -->
    <h3 class="Heading__lv3">Title</h3>
  </div>
  <div class="Card__body">
    <div class="Card__body-el">...</div>
    <!-- ❌ This is in the "Card" scope. Don't use an element that belongs to "List" -->
    <ul class="List__group">
      <li>...</li>
      <li>...</li>
      <li>...</li>
    </ul>
    <div class="List">
      <!-- ❌ This is in the "List" scope, not the "Card" scope -->
      <ul class="Card__list">
        <li>...</li>
        <li>...</li>
        <li>...</li>
      </ul>
    </div>
  </div>
</section>
```
