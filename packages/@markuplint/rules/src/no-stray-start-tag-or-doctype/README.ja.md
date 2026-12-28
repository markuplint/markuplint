---
id: no-stray-start-tag-or-doctype
description: HTMLパーサーが位置を理由に無視する開始タグとDOCTYPEを禁止します。
---

# `no-stray-start-tag-or-doctype`

HTMLパーサーは、書かれた場所によってタグを無視することがあります。無視されたタグからは要素が生成されません。ソースコードには書かれていても、要素も属性も文書には存在しないことになります。いずれも[パースエラー](https://momdo.github.io/html/parsing.html#parse-errors)です。

このルールは次のものを報告します。

- その場所では許可されない開始タグ。[「in body」挿入モード](https://momdo.github.io/html/parsing.html#parsing-main-inbody)と、表の挿入モードで定められています。`table`の外の`<td>`、`<tr>`、`<caption>`などの表の部品、`form`の中の`form`、`body`の中の`head`や`frameset`が該当します。2つ目の`<html>`は、1つ目にない属性だけが残ります。
- 文書の先頭にないDOCTYPE。
- ファイルの終わりまで`>`がない開始タグ。多くは、属性の引用符の閉じ忘れです（[`eof-in-tag`](https://momdo.github.io/html/parsing.html#parse-error-eof-in-tag)）。それより後ろはすべて失われます。

2つ目の`<body>`は[`no-stray-head-or-body-tag`](/docs/rules/no-stray-head-or-body-tag)が、何も閉じない終了タグは[`no-orphaned-end-tag`](/docs/rules/no-orphaned-end-tag)が報告します。

❌ 間違ったコード例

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

✅ 正しいコード例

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

文書全体ではないファイルは、どこに挿入されるかを判別できません。そのため、そのようなファイルの最上位にある表の部品（`<tr>`から始まるファイルなど）は報告しません。`<frame>`と`<frameset>`も同じです。

### テンプレート言語

テンプレート言語では、何がレンダリングされるかをソースコードから判別できないことがあります。次のどちらかに当てはまるタグは報告しません。その終了タグも、`no-orphaned-end-tag`は報告しません。

- 同じ親の中で、そのタグより前にテンプレート言語のブロックがある。`form`の中の`form`の場合は、2つの間のどこにあっても当てはまります。コメントと、Markuplintが[認識する](/docs/guides/beyond-html#branches)条件や繰り返しのタグは、このブロックに含めません。
- HTMLにない名前の要素（`<cfset>`）が、同じ親の中でそのタグより前にあるか、そのタグを囲んでいる。テンプレート言語のタグの可能性があるためです。カスタム要素は含めません。その要素に対応する[プリテンダー](/docs/guides/beyond-html#pretenders)があれば、レンダリングされる要素で判断します。`div`になる要素の中の`<tr>`は報告し、`table`になる要素の中の`<tr>`は報告しません。

<!-- prettier-ignore -->
```php
<div>
  <?php table_start(); ?>
  <tr><td>text</td></tr>
  <?php table_end(); ?>
</div>
```

[条件の分岐](/docs/guides/beyond-html#branches)は1つずつ検査するため、別の分岐にあるタグが原因で違反になることはありません。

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

HTMLパーサーの規則に従わない構文（Vue、Svelte、Pug、JSXなど）では、このようなタグからも要素が生成され、[`permitted-contents`](/docs/rules/permitted-contents)が報告します。

### フロントマター

[`parserOptions.ignoreFrontMatter`](/docs/configuration/properties#ignorefrontmatter)を設定していない場合、フロントマターは文書のテキストとして扱われます。そのため、その後ろにあるDOCTYPE、`<html>`、`<head>`が報告されます。フロントマターがあるファイルには、このオプションを設定してください。
