---
id: heading-levels-match-aria
description: HTMLの計算された見出しレベルとアクセシビリティの見出しレベルが異なる場合に警告します
---

# `heading-levels-match-aria`

`h1`–`h6`要素の[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)と、アクセシビリティに公開される見出しレベル（headingロールの`aria-level`）が異なる場合に警告します。

> elementで指定された要素の計算された見出しオフセットの取得の結果による増分level。

> levelが9より大きい場合、9を返す。

[HTML Living Standard — Get an element's computed heading level](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)より引用

現行の[HTML-AAMの`h1`–`h6`マッピング](https://w3c.github.io/html-aam/#el-h1-h6)では、暗黙の`aria-level`は依然としてタグ名の段位なので、`headingoffset` / `headingreset`によりアウトライン上のレベルとATに公開されるレベルが分かれ得ます。明示の`aria-level`でも同様です。HTMLはこの分離を許します。このルールは警告として表面化し、著者が判断できるようにします。

`headingoffset`や`headingreset`の値が実行時にしか分からない場合（フレームワークの`headingoffset={n}`）、HTMLのレベルは複数の値を取りえます。そのどれもがアクセシビリティのレベルと異なるときだけ報告します。スプレッド属性（`{...props}`）やどのプリテンダーにも解決されなかったコンポーネントが与えるかもしれない offset、ページの一部であるファイル（コンポーネント、パーシャル、JSX ファイル、doctype や `html` 要素で始まらない HTML ファイル）や `template` 要素の中身の最上位より上にある使用側の offset も同じです。offset は足すだけなので、そのようなファイルの `<h2 aria-level="1">` は報告し、`<h2 aria-level="3">` は報告しません。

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
