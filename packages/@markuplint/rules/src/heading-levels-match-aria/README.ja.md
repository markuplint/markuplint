---
id: heading-levels-match-aria
description: HTMLの計算された見出しレベルとアクセシビリティの見出しレベルが異なる場合に警告します
---

# `heading-levels-match-aria`

`h1`–`h6`要素の[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)と、アクセシビリティに公開される見出しレベル（headingロールの`aria-level`）が異なる場合に警告します。

> elementで指定された要素の計算された見出しオフセットの取得の結果による増分level。

> levelが9より大きい場合、9を返す。

[HTML Living Standard — Get an element's computed heading level](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)より引用

現行の[HTML-AAMの`h1`–`h6`マッピング](https://w3c.github.io/html-aam/#el-h1-h6)では、暗黙の`aria-level`はタグ名が示すランクのままです。そのため、`headingoffset`や`headingreset`を使うと、アウトライン上のレベルと支援技術に公開されるレベルが食い違うことがあります。`aria-level`を明示した場合も同様です。HTMLはこの食い違いを許容しているため、このルールは警告にとどめています。対応するかどうかは開発者が判断してください。

`headingoffset`や`headingreset`の値が実行時まで確定しない場合（フレームワークの`headingoffset={n}`など）、HTMLの見出しレベルの候補は複数になります。このときは、どの候補もアクセシビリティのレベルと一致しない場合にだけ報告します。次のものがオフセットを指定している可能性がある場合も同様です。

- スプレッド属性（`{...props}`）や、対応するプリテンダーがないコンポーネント
- ファイルがページの一部である場合（コンポーネント、パーシャル、JSXファイル、doctypeや`html`要素で始まらないHTMLファイル）に、そのファイルを使う側のページやコンポーネント
- `template`要素の内容が挿入される場所

オフセットはレベルを増やすだけなので、このようなファイルの`<h2 aria-level="1">`は報告し、`<h2 aria-level="3">`は報告しません。

❌ 間違ったコード例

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

✅ 正しいコード例

```html
<h2>Section</h2>
```

```html
<div headingoffset="2">
  <h1 headingreset>Title</h1>
</div>
```

HTMLの`h1`–`h6`でない要素（例: `<div role="heading" aria-level="2">`）にはHTMLの計算された見出しレベルがないため、このルールは比較しません。
