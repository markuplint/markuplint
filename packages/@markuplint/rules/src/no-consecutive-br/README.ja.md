---
description: 連続する`<br>`の使用に対して警告します
---

# `no-consecutive-br`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

連続する`<br>`の使用に対して警告します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある`<br>`は、同時に描画されないため、互いに比較しません。

2つの`<br>`の間にある空白（改行しない空白を含む）とコメントは無視します。式と、どの[プリテンダー](/docs/guides/beyond-html#pretenders)にも解決されなかったコンポーネントは、そこに何かを描画するかもしれないため、2つの間を区切るものとみなします。`<slot>`が何を描画するかもわからないため、その中の`<br>`は、同じ`<slot>`の中にあるものとだけ比較します。コンポーネント自身が描画する`<br>`は、コンポーネントの位置に報告します。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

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
