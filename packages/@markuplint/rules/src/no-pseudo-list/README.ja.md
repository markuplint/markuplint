---
description: テキストノードの先頭にビュレット（箇条書き）文字がある場合に、リスト要素を使うように促します。
---

# `no-pseudo-list`

テキストノードの先頭にビュレット（箇条書き）文字がある場合に、リスト要素を使うように促します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div>
  •Apple<br />
  •Banana<br />
  •Citrus
</div>
```

✅ 正しいコード例

```html
<ul>
  <li>Apple</li>
  <li>Banana</li>
  <li>Citrus</li>
</ul>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
