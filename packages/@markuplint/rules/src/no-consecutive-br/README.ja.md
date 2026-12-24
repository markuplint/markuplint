---
description: 連続する`<br>`の使用に対して警告します
---

# `no-consecutive-br`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

連続する`<br>`の使用に対して警告します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある`<br>`は、同時に描画されないため、互いに比較しません。

2つの`<br>`の間にある空白とコメントは無視します。`<slot>`が何を描画するかはわからないため、その中の`<br>`は、同じ`<slot>`の中にあるものとだけ比較します。

❌ 間違ったコード例

```html
<p>
  A...<br />
  <br />
  B...
</p>
```

✅ 正しいコード例

```html
<p>A...</p>
<p>B...</p>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
