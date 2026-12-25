---
id: no-deprecated-attr
description: 非推奨と定義されている属性がある場合に警告します。
---

# `no-deprecated-attr`

非推奨と定義されている属性がある場合に警告します。

このルールは[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)の仕様データの`deprecated`フラグを参照します。対象は、仕様が非推奨としているもの（[HTML Living Standardが適合としつつ警告の対象としている機能](https://momdo.github.io/html/obsolete.html#obsolete-but-conforming-features)、SVG、MathML）と、[@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data)でブラウザベンダーが非推奨としているものです。HTML Living Standardには、一部の要素でだけ非推奨になる機能があります。`type`が`number`の`<input>`の`maxlength`と`size`、空またはJavaScript MIME type essence matchである`<script>`の`type`です。仕様データはこれをセレクタ（`deprecatedWhen`）で表し、要素がこれに一致した場合にだけ報告します。

HTML Living Standardが非準拠かつ廃止された機能としている属性は、[`no-obsolete-attr`](/docs/rules/no-obsolete-attr)が報告します。

❌ 間違ったコード例

```html
<a name="top">Top</a>
```

✅ 正しいコード例

```html
<a id="top">Top</a>
```
