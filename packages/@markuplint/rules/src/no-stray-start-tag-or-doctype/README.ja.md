---
id: no-stray-start-tag-or-doctype
description: 書かれた場所のためにHTMLパーサーが無視する開始タグとDOCTYPEを禁止します。
---

# `no-stray-start-tag-or-doctype`

HTMLパーサーは、書かれた場所によってタグを無視することがあります。無視されたタグからは要素ができません。ソースにはあるように見えても、要素も属性も文書にはありません。どれも[パースエラー](https://momdo.github.io/html/parsing.html#parse-errors)です。

このルールは次のものを報告します。

- その場所では許可されない開始タグ。[「in body」挿入モード](https://momdo.github.io/html/parsing.html#parsing-main-inbody)と、表の挿入モードが定めています。`table`の外の`<td>`、`<tr>`、`<caption>`など表の部品、`form`の中の`form`、`body`の中の`head`や`frameset`が当たります。2つ目の`<html>`は、1つ目にない属性だけが残ります。
- 文書の先頭にないDOCTYPE。
- ファイルの終わりまで`>`がない開始タグ。多くは、属性の引用符の閉じ忘れです（[`eof-in-tag`](https://momdo.github.io/html/parsing.html#parse-error-eof-in-tag)）。それより後ろはすべて失われます。

2つ目の`<body>`は[`no-stray-head-or-body-tag`](/docs/rules/no-stray-head-or-body-tag)が、何も閉じない終了タグは[`no-orphaned-end-tag`](/docs/rules/no-orphaned-end-tag)が報告します。

❌ このルールに適合しない**誤った**コードの例

<!-- prettier-ignore -->
```html
<div>
  <td>Price</td>
</div>
```

<!-- prettier-ignore -->
```html
<form action="/search">
  <form action="/login"></form>
</form>
```

<!-- prettier-ignore -->
```html
<p>text</p>
<div class="note>text</div>
```

✅ このルールに適合する**正しい**コードの例

```html
<table>
  <tr>
    <td>Price</td>
  </tr>
</table>
```

```html
<form action="/search"></form>
<form action="/login"></form>
```

---

## 詳細

### 断片

文書全体ではないファイルは、どこに置かれるかわかりません。そのため、そのようなファイルの最上位にある表の部品（`<tr>`から始まるファイルなど）は報告しません。`<frame>`と`<frameset>`も同じです。

### テンプレート言語

何が描画されるかはテンプレート言語が決めるので、ソースからはわかりません。次のどちらかがあるときは、そのタグを報告しません。その終了タグも、`no-orphaned-end-tag`は報告しません。

- 同じ親の中で、そのタグより前にある、テンプレート言語のブロック。`form`の中の`form`では、2つの間のどこにあっても当たります。コメントと、Markuplintが[読む](/docs/guides/beyond-html#branches)条件や繰り返しのタグは当たりません。
- 同じ親の中でそのタグより前にあるか、そのタグを囲んでいる、HTMLにない名前の要素（`<cfset>`）。カスタム要素は除きます。テンプレート言語のタグかもしれないためです。

<!-- prettier-ignore -->
```php
<div>
  <?php table_start(); ?>
  <tr><td>text</td></tr>
  <?php table_end(); ?>
</div>
```

[条件の分岐](/docs/guides/beyond-html#branches)は1つずつ読むので、別の分岐にあるタグのために迷子のタグとみなすことはありません。

<!-- prettier-ignore -->
```php
<?php if ($search): ?>
  <form action="/search">
<?php else: ?>
  <form action="/login">
<?php endif; ?>
  </form>
```

`>`がない開始タグは、どの場合も報告します。

### ほかの構文

HTMLパーサーのとおりに読まない構文（Vue、Svelte、Pug、JSXなど）では、このようなタグも要素になり、[`permitted-contents`](/docs/rules/permitted-contents)が報告します。

### フロントマター

[`parserOptions.ignoreFrontMatter`](/docs/configuration/properties#ignorefrontmatter)を設定していないと、フロントマターは文書のテキストとして読まれるので、その後ろのDOCTYPE、`<html>`、`<head>`を報告します。フロントマターのあるファイルには、このオプションを設定してください。
