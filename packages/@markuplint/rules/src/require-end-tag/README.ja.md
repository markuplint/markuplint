---
description: 終了タグがない場合は警告します。
---

# `require-end-tag`

終了タグがない場合は警告します。終了タグを必要としない自己終了タグと、空要素については警告しません。

:::note

現在、このルールは終了タグが省略可能かどうかを考慮しません。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div>
  <span>There is not an end tag.
</div>
```

✅ 正しいコード例

```html
<div>
  <span>There is an end tag.</span>
</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
