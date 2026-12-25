---
id: no-ineffective-attr
description: Warns when a specified attribute has no effect on the element.
---

# `no-ineffective-attr`

Warns when a specified attribute has no effect on the element.

:::info

This rule isn't included in any preset. `markuplint:html-standard` contains only rules for requirements that the HTML Living Standard states as MUST, and no normative requirement covers an attribute that is ineffective but not disallowed.

:::

❌ Examples of **incorrect** code for this rule

```html
<script type="module" src="/path/to/script.js" defer></script>

<script defer>
  const code = 'It is inline';
</script>

<script type="module" defer>
  export const code = 'It is inline module';
</script>

<script async>
  const code = 'It is inline';
</script>

<svg>
  <animate attributeName="opacity" from="0" to="1" dur="media" />
</svg>
```

✅ Examples of **correct** code for this rule

```html
<script type="module" src="/path/to/script.js"></script>

<script>
  const code = 'It is inline';
</script>

<script type="module" async>
  export const code = 'It is inline module';
</script>

<script>
  const code = 'It is inline';
</script>

<svg>
  <animate attributeName="opacity" from="0" to="1" dur="1s" />
</svg>
```
