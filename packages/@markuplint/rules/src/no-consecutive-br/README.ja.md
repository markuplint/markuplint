---
description: 連続する`<br>`の使用に対して警告します
---

# `no-consecutive-br`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

連続する`<br>`の使用に対して警告します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある`<br>`は、同時にレンダリングされないため、連続しているとはみなしません。

2つの`<br>`の間にある空白（改行しない空白を含む）とコメントは無視します。間に式や、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントがある場合は、そこに何かがレンダリングされる可能性があるため、連続しているとはみなしません。`<slot>`がレンダリングする内容も確定しないため、その中の`<br>`は、同じ`<slot>`の中にあるものとだけ比較します。コンポーネント自身がレンダリングする`<br>`は、コンポーネントの位置で報告します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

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
