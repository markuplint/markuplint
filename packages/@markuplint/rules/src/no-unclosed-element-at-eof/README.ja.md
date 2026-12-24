---
id: no-unclosed-element-at-eof
description: 終了タグを必要とする要素が、ファイル末尾まで開いたままになっていないかを検証します。
---

# `no-unclosed-element-at-eof`

[HTML Living Standard §13.2.6.4.7 ("in body" 挿入モード、"An end-of-file token")](https://momdo.github.io/html/parsing.html#parsing-main-inbody) により、`dd`・`dt`・`li`・`optgroup`・`option`・`p`・`rb`・`rp`・`rt`・`rtc`・`tbody`・`td`・`tfoot`・`th`・`thead`・`tr`・`body`・`html` 以外の要素が開いたままファイル末尾に達すると、パースエラーになります。

この例外リストに含まれる要素名はいずれも仕様の別の箇所でタグ省略が認められているため、ファイル末尾で開いたままでも正当なマークアップです。それ以外の要素（`<picture>` はその代表例で、対応する省略規則がありません）は明示的な終了タグが必要です。

何も閉じない終了タグは、HTMLパーサーと同じく無視します。`<picture><img></span>`では、`picture`がファイル末尾まで開いたままです。

テンプレート言語では、終了タグが[条件の1つの分岐](/docs/guides/beyond-html#branches)にしかない要素（`<div><?php if ($a): ?></div><?php endif; ?>`）は、別の分岐が描画されるとファイル末尾まで開いたままなので、報告します。別の条件の中にもその要素の終了タグがあるときは報告しません。条件どうしは比べないからです。

自己終了タグは、SVGとMathMLの要素（`<svg />`）を閉じます。JSX・Vue・Svelte・Astro・MDXでは、どの要素やコンポーネントも閉じます（`<Footer />`）。HTMLパーサーはHTML要素の`/`を無視するため、HTMLファイルの`<div />`は開いたままです。

❌ このルールに適合しない**誤った**コードの例

<!-- prettier-ignore -->
```html
<picture><img src="photo.jpg" alt="" />
```

✅ このルールに適合する**正しい**コードの例

```html
<picture><img src="photo.jpg" alt="" /></picture>
```
