---
description: アクティブな"tab"ロールの要素に対応する"tabpanel"ロールの要素がない場合に警告します。
---

# `tab-requires-tabpanel`

アクティブな`tab`ロールの要素（`aria-selected="true"`）に対応する`tabpanel`ロールの要素がない場合に警告します。

タブの`aria-controls`が`tabpanel`を参照しているか、`tabpanel`の`aria-labelledby`がタブの`id`を参照している場合に、両者が対応しているとみなします。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="tablist">
  <button role="tab" aria-selected="true">Tab</button>
</div>
```

✅ 正しいコード例

```html
<div role="tablist">
  <button role="tab" aria-selected="true" aria-controls="panel">Tab</button>
</div>
<div id="panel" role="tabpanel">Content</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
