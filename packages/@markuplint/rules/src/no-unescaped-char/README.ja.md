---
id: no-unescaped-char
description: 'テキストノードや属性値で、小なり記号（strictモードでは大なり記号、二重引用符、単独のアンパサンドも）が文字参照でエスケープされていない場合に警告します。'
---

# `no-unescaped-char`

テキストノードや属性値に、エスケープされていない`<`がある場合に警告します。[HTML Living Standard §13.1.4–4](https://momdo.github.io/html/syntax.html#syntax-charref)がエスケープを求めているのは、`<`と「あいまいなアンパサンド」だけです。それ以外（`>`、`"`、参照の形をしていない単独の`&`）は、そのままでも仕様に準拠しています。

`&name;`の形をしていて名前が未知のものは、このルールでは検査しません。[`no-malformed-character-reference`](/docs/rules/no-malformed-character-reference)が、parse5の検出結果に基づいて報告します。

文字参照が使えない要素（`script`、`style`、`xmp`、`iframe`、`noembed`、`noframes`、`plaintext`）のテキストは、`&lt;`と書くとそのまま表示されるため、検査しません。`title`と`textarea`のテキストには`<`を書けるため（[エスケープ可能な生テキスト要素](https://momdo.github.io/html/syntax.html#escapable-raw-text-elements)）、`<`はstrictモードのときだけ報告します。これらと同じ名前のSVGとMathMLの要素は、ほかの要素と同じように検査します。[CDATAセクション](https://momdo.github.io/html/syntax.html#cdata-sections)（`<![CDATA[a < b]]>`）の中は、エスケープが不要なため検査しません。

❌ 間違ったコード例

<!-- prettier-ignore-start -->
```html
<div id="a"> < </div>
```
<!-- prettier-ignore-end -->

✅ 正しいコード例

<!-- prettier-ignore-start -->
```html
<div id="a"> &lt; </div>
<div id="a"> > & " </div>
<img src="path/to?a=b&c=d">
```
<!-- prettier-ignore-end -->

---

## 詳細

### `strict`オプションの設定 {#setting-strict-option}

`true`を指定すると、`>`、`"`、単独の`&`と、`title`と`textarea`のテキストの`<`も報告します。`&amp;`のような実体参照の形をしたものは、どちらのモードでも報告しません。デフォルトは`false`です。

```json
{
  "no-unescaped-char": {
    "options": {
      "strict": true
    }
  }
}
```

❌ `strict: true`での間違ったコード例

<!-- prettier-ignore-start -->
```html
<div id="a"> > < & " </div>
<img src="path/to?a=b&c=d">
```
<!-- prettier-ignore-end -->
