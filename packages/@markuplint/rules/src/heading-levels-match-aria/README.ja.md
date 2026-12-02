---
id: heading-levels-match-aria
description: HTMLの計算された見出しレベルとアクセシビリティの見出しレベルが異なる場合に警告します
---

# `heading-levels-match-aria`

`h1`–`h6`要素の[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#heading-levels-and-offsets)と、アクセシビリティに公開される見出しレベル（headingロールの`aria-level`）が異なる場合に警告します。

> 要素の見出しレベルは、要素の見出しオフセットをそのネイティブ見出しレベルに加算し、その結果を9でキャップして得られる数値です。

[HTML Living Standard — Heading levels and offsets](https://momdo.github.io/html/sections.html#heading-levels-and-offsets)より引用

現行の[HTML-AAMの`h1`–`h6`マッピング](https://w3c.github.io/html-aam/#el-h1-h6)では、暗黙の`aria-level`は依然としてタグ名の段位なので、`headingoffset` / `headingreset`によりアウトライン上のレベルとATに公開されるレベルが分かれ得ます。明示の`aria-level`でも同様です。HTMLはこの分離を許します。このルールは警告として表面化し、著者が判断できるようにします。

❌ このルールの**間違った**コード例

<!-- prettier-ignore -->
```html
<section headingoffset="1">
  <h1>Section</h1>
</section>
```

<!-- prettier-ignore -->
```html
<h1 aria-level="3">Title</h1>
```

✅ このルールの**正しい**コード例

```html
<h2>Section</h2>
```

```html
<div headingoffset="2">
  <h1 headingreset>Title</h1>
</div>
```

HTMLの`h1`–`h6`でない要素（例: `<div role="heading" aria-level="2">`）にはHTMLの計算された見出しレベルがないため、このルールは比較しません。
