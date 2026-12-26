---
description: 指定した属性が要素に影響しない（つまり意味がない）場合に警告します。
---

# `no-ineffective-attr`

指定した属性が要素に影響しない（つまり意味がない）場合に警告します。

:::info

このルールは、どのプリセットにも含まれていません。`markuplint:html-standard`に含まれるのは、HTML Living StandardがMUSTと定める要件のルールだけです。効果がないだけで禁止されていない属性については、規範的な要件がありません。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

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

✅ 正しいコード例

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

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
