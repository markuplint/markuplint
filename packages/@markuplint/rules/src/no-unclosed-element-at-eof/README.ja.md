---
id: no-unclosed-element-at-eof
description: 終了タグを必要とする要素が、ファイルの末尾で開いたままになることを禁止します。
---

# `no-unclosed-element-at-eof`

`dd`・`dt`・`li`・`optgroup`・`option`・`p`・`rb`・`rp`・`rt`・`rtc`・`tbody`・`td`・`tfoot`・`th`・`thead`・`tr`・`body`・`html`以外の要素が開いたままファイルの末尾に達すると、パースエラーになります（[HTML Living Standard §13.2.6.4.7 ("in body"挿入モード、"An end-of-file token")](https://momdo.github.io/html/parsing.html#parsing-main-inbody)）。

上に挙げた要素は、ファイルの末尾で開いたままでもパースエラーになりません。`<picture>`など、それ以外の要素には明示的な終了タグが必要です。

何も閉じない終了タグは、HTMLパーサーと同じく無視します。`<picture><img></span>`では、`picture`がファイルの末尾で開いたままです。

テンプレート言語では、終了タグが[条件の1つの分岐](/docs/guides/beyond-html#branches)にしかないことがあります（`<div><?php if ($a): ?></div><?php endif; ?>`）。この要素は、別の分岐がレンダリングされるとファイルの末尾で開いたままになるため、報告します。別の条件の中にもその要素の終了タグがある場合は、条件どうしを比較しないため、報告しません。

自己終了タグは、SVGとMathMLの要素（`<svg />`）を閉じます。JSX・Vue・Svelte・Astro・MDXでは、どの要素やコンポーネントも閉じます（`<Footer />`）。HTMLパーサーはHTML要素の`/`を無視するため、HTMLファイルの`<div />`は開いたままです。

❌ 間違ったコード例

<!-- prettier-ignore -->
```html
<picture><img src="photo.jpg" alt="" />
```

✅ 正しいコード例

```html
<picture><img src="photo.jpg" alt="" /></picture>
```
