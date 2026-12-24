---
id: no-unescaped-char
description: 'テキストノードや属性値でリテラルの小なり記号（strictモードでは大なり記号、二重引用符、素のアンパサンドも）が文字参照でエスケープされていない場合に警告します。'
---

# `no-unescaped-char`

テキストノードや属性値でリテラルの`<`が未エスケープのまま出現する場合に警告します。[HTML Living Standard §13.1.4–4](https://momdo.github.io/html/syntax.html#syntax-charref)が作者にエスケープを要求しているのはリテラルの`<`と「あいまいなアンパサンド」のみで、それ以外(`>`、`"`、参照の形をしていない素の`&`)はそのままでも仕様に準拠しています。

`&name;`の形をしていて名前が未知(不正)なものは[`no-malformed-character-reference`](/docs/rules/no-malformed-character-reference)の担当であり、このルールの対象ではありません — parse5自身の検出をミラーしています。

文字参照が働かない要素（`script`、`style`、`xmp`、`iframe`、`noembed`、`noframes`、`plaintext`）のテキストは、`&lt;`と書くとそのまま表示されるため、検査しません。`title`と`textarea`のテキストには`<`を書けるので（[エスケープ可能な生テキスト要素](https://momdo.github.io/html/syntax.html#escapable-raw-text-elements)）、`<`はstrictモードのときだけ報告します。これらと同じ名前のSVGとMathMLの要素は、ほかの要素と同じように検査します。ただし、[CDATAセクション](https://momdo.github.io/html/syntax.html#cdata-sections)（`<![CDATA[a < b]]>`）の中は、エスケープが要らないので検査しません。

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

`true`を指定すると、`>`、`"`、および素の`&`(`&amp;`のような実体参照の形をしたものはどちらのモードでも除外)と、`title`と`textarea`のテキストの`<`もすべて検出対象にします。デフォルトは無効です。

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
