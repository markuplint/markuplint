---
id: no-deprecated-element
description: 非推奨と定義されている要素がある場合に警告します。
---

# `no-deprecated-element`

非推奨と定義されている要素がある場合に警告します。

このルールは[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)の仕様データの`deprecated`フラグを参照します。対象は、仕様が非推奨としているもの（[HTML Living Standardが適合としつつ警告の対象としている機能](https://momdo.github.io/html/obsolete.html#obsolete-but-conforming-features)、SVG、MathML）と、[@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data)でブラウザベンダーが非推奨としているものです。

HTML Living Standardが非準拠かつ廃止された機能としている要素は、[`no-obsolete-element`](/docs/rules/no-obsolete-element)が報告します。

:::note
このルールは、HTML・SVG・MathMLの要素を対象にします。現在の仕様データで、廃止（obsolete）ではなく非推奨（deprecated）とされている要素は3つです。ブラウザベンダーが非推奨としているHTMLの`<fencedframe>`（@mdn/browser-compat-data）と、MathMLの`<maction>`と`<mfenced>`で、現時点ではこの3つを報告します。SVGの要素は報告しません。仕様データの更新で非推奨になった要素があれば、その要素も報告します。
:::

❌ 間違ったコード例

```html
<fencedframe></fencedframe>

<math>
  <mfenced></mfenced>
</math>
```

✅ 正しいコード例

```html
<math>
  <mfrac>
    <mn>1</mn>
    <mn>2</mn>
  </mfrac>
</math>
```
