---
id: usemap-references-map
description: '`img`要素の`usemap`属性が、`map`要素への有効なハッシュ名参照であるかを検証します。'
---

# `usemap-references-map`

[HTML Living Standard](https://momdo.github.io/html/image-maps.html#attr-hyperlink-usemap)によれば、`<img>`要素の`usemap`属性は「`map`要素への有効な[ハッシュ名参照](https://momdo.github.io/html/common-microsyntaxes.html#valid-hash-name-reference)でなければならない」とされています。これは、`#`の後に、同じツリー内にある`<map>`要素の`name`属性の値と完全に一致する文字列が続くものです。

参照は`id`ではなく`name`属性で照合します。[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/)は`id`の参照だけを検査するため、`usemap`の参照先がない場合や、名前が誤っている場合は報告しません。このルールがそれを検査します。

ページの一部であるファイル（フレームワークのコンポーネントや、DOCTYPEと`html`要素のないHTMLファイル）は、別のファイルと組み合わされてページになり、そのファイルに参照先がある可能性があるため検査しません。文書全体（`<!doctype html><html>`、または`parserOptions.documentMode`で`document`と宣言したファイル）は検査します。

❌ 間違ったコード例

```html
<img src="shapes.png" alt="" usemap="#nonexistent" />
```

✅ 正しいコード例

```html
<img src="shapes.png" alt="" usemap="#shapes" />
<map name="shapes">
  <area shape="rect" coords="25,25,125,125" href="red.html" alt="Red box." />
</map>
```
