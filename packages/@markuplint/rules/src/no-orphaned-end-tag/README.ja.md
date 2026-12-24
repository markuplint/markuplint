---
description: 対応する開始タグなしに終了タグが現れた場合に警告します。これはHTML標準における内部的なパースエラーに該当します。
---

# `no-orphaned-end-tag`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

対応する開始タグなしに終了タグが現れた場合に警告します。これはHTML標準における内部的なパースエラーに該当します。

一部特殊な振る舞いをするタグ（例: `</br>`）が存在しますが、このルールでは例外なく一律に警告します。

開始タグの省略がHTML標準で認められている要素の終了タグ（例: 省略した `<body>` に対する `</body>`）は、パーサーが挿入した要素を閉じるため、警告しません。

ファイルの終わりまで`>`がない終了タグ（`<div>text</div`、`<p>text</`）は、閉じられていない終了タグとして報告します。足りないのは`>`なので、自動修正で取り除くことはしません。

開始タグがソースにあって同じく無視されているとき（`<div><td>text</td></div>`）と、終了タグより前に要素が閉じられているとき（`<h1>text<h2>text</h2></h1>`の`</h1>`、`<head><p>text</p></head>`の`</head>`）は、開始タグだけが残ってしまうので、自動修正をしません。タグを取り除くと前後のテキストがつながってマークアップになるとき（`<</b>img src="a">`）も同じです。

何が描画されるかをテンプレート言語が決めるために[`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype)が報告しない開始タグについては、その終了タグも報告しません。

<!-- prettier-ignore-end -->

❌ 間違ったコード例

```html
<div>
  段落</br>と改行</p>
</div>
```

✅ 正しいコード例

```html
<div>
  <p>段落<br />と改行</p>
</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
