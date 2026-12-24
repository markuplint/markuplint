---
description: 連続する`<br>`の使用に対して警告します
---

# `no-consecutive-br`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

連続する`<br>`の使用に対して警告します。

2つの`<br>`の間にある空白(改行しない空白を含む)とコメントは、間を区切るものとみなしません。式と、どの[プリテンダー](/docs/guides/beyond-html#pretenders)にも解決されなかったコンポーネントは、そこに何かをレンダリングするかもしれないため、区切るものとみなします。条件の別々の分岐にある2つの`<br>`は、連続しているとはみなしません。コンポーネント自身がレンダリングする`<br>`は、コンポーネントの位置に報告します。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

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
