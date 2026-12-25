---
id: no-malformed-character-reference
description: 文字参照が不正な形式（未知の名前、セミコロンの欠落、NULL・サロゲート・制御文字・非文字・Unicode範囲外の数値参照）である場合に警告します。
---

# `no-malformed-character-reference`

`&...;`の形をした文字参照が不正な場合に警告します。名前が未知のもの、終端のセミコロンがないもの、数値参照がNULL・サロゲート・制御文字・非文字・Unicode範囲外のコードポイントを指すものが該当します。

> 他のセクションで説明するような特定の例において、テキストは文字参照と混合してもよい。これは、他の方法で合法的にテキストに含めることができない文字をエスケープするために使用できる。

引用: [HTML Living Standard 13.1.4 文字参照](https://momdo.github.io/html/syntax.html#syntax-charref)

このルールは、組み込みの`parseError`でも報告できるparse5トークナイザーのエラーを報告します。このルールの名前で報告するため、ほかのルールと同じように、有効・無効、深刻度（severity）、理由（reason）を設定できます。

リテラルの`<`と、`&...;`の形で書かれていないあいまいなアンパサンドは、このルールではなく[`no-unescaped-char`](/docs/rules/no-unescaped-char)が報告します。

未知の名前は、属性の値の中でも報告します（`<a href="?a=1&b;c">`）。HTMLパーサーはエラーにしませんが、構文としては許可されていないためです。テンプレート言語が出力する数値（`&#<%= code %>;`）は、値を判別できないため報告しません。

❌ 間違ったコード例

```html
<p>&xyz;</p>
<p>&amp text</p>
<p>&#;</p>
<p>&#x110000;</p>
<a href="?a=1&b;c">text</a>
```

✅ 正しいコード例

```html
<p>&amp; text</p>
<p>&#65;</p>
```
