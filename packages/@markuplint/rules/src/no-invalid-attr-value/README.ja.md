---
id: no-invalid-attr-value
description: 属性の値が、仕様（あるいはカスタムルール）で定められた型やパターンに一致しない場合に警告します。
---

# `no-invalid-attr-value`

属性の値が、仕様（あるいはカスタムルール）で定められた型やパターンに一致しない場合に警告します。

このルールは[HTML Living Standard](https://html.spec.whatwg.org/)に基づいています。属性の定義は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

同じ要素の別の属性と同じ値でなければならない属性も検査します。HTML要素の`xml:lang`は、`lang`と同じ値でなければなりません。ASCIIの大文字・小文字は区別しません。

SVGのアニメーション要素では、`min`と`max`を比較します。どちらもクロック値の場合、`min`は`max`より大きくてはいけません（`min="5s" max="2s"`は`min`の位置に報告します）。不正な値と、クロック値でない値（`media`、`indefinite`）は比較しません。

> If both min and max attributes are specified then the max value must be greater than or equal to the min value. If this requirement is not fulfilled then both attributes are ignored.

[SMIL Animation](https://www.w3.org/TR/smil-animation/#MinMax)より引用

キーワードの値は、大文字・小文字を区別しません（`spreadMethod="PAD"`）。HTMLの列挙属性や、SVG属性の値に使われるCSSのキーワードと同じです。仕様が厳密な文字列として定めている値では区別します。`xml:space="preserve"`は有効ですが、`"PRESERVE"`は無効です。

このルールは、[`no-unknown-attr`](/docs/rules/no-unknown-attr)と[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)が許可する属性の値だけを検査します。属性名が既知かどうか、その要素に指定できるかどうかは、この2つのルールが検査します。

❌ 間違ったコード例

```html
<button tabindex="non-integer">The Button</button> <a href="/" referrerpolicy="invalid-value">The Anchor</a>
```

✅ 正しいコード例

```html
<button tabindex="0">The Button</button> <a href="/" referrerpolicy="no-referrer">The Anchor</a>
```

:::note

このルールは、特定の条件下で、**スプレッド属性**（JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置にあるテンプレート言語のブロック）を持つ要素を検査しません（[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)の同じ内容の注記を参照）。動的な（テンプレートで埋め込まれる）値は、リントの実行時に内容を判別できないため、不正な値として報告しません。コードとして書かれたリテラル（`type={"bogus"}`）は、フレームワークがレンダリングする値として検査します。フレームワークが出力しないリテラル（`null`、`false`）と、レンダリングされる値を判別できないリテラルは、動的な値と同じく対象外です。

特定の条件でだけ適用される属性は、条件が満たされるかどうかを判別できない場合も検査します。たとえば`<feComposite operator={op} k1="abc">`の`k1`は、`operator="arithmetic"`の場合だけ適用される属性で、`op`の値はレンダリング時まで確定しません。型が許可しない値は、属性が適用されるかどうかにかかわらず誤りです。

:::

---

## 詳細

属性名はDOMと同じ方法で比較します。この方法は構文と要素によって異なり、たとえばHTML構文では`TYPE`は`type`と同じです。詳しくは[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照してください。`allowAttrs`の名前も同じ方法で比較します。

### `pattern`属性 {#pattern-attribute}

`<input pattern>`の値は、`v`フラグ付きの正規表現としてコンパイルできる場合に有効です。HTML標準も同じ方法でコンパイルします。ブラウザは、コンパイルできない値が指定された属性を無視します。

> Let regexpCompletion be RegExpCreate(pattern, "v").

[HTML Standard](https://momdo.github.io/html/input.html#compiled-pattern-regular-expression)より引用

> Let anchoredPattern be the string "^(?:", followed by pattern, followed by ")$".

[HTML Standard](https://momdo.github.io/html/input.html#compiled-pattern-regular-expression)より引用

`v`フラグ付きの構文はフラグなしの構文より厳格なため、フラグなしでは有効なパターンが報告されることがあります。たとえば、文字クラスの末尾のハイフンはエスケープが必要です。`[\w.-]+`ではなく`[\w.\-]+`と書いてください。

### SVGのプレゼンテーション属性 {#svg-presentation-attributes}

SVGのプレゼンテーション属性（`fill`、`stroke-width`、`opacity`、`circle`の`r`など）には、その型の値に加えて、CSS全体キーワードの`inherit`、`initial`、`unset`、`revert`、`revert-layer`を指定できます。大文字・小文字は区別せず、前後に空白があってもかまいません。属性の値はCSSプロパティの値として解析され、どのCSSプロパティもこれらのキーワードを受け付けるためです。

> These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a value of that property.

[SVG 2](https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes)より引用

> As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.

[CSS Cascading and Inheritance Level 5](https://drafts.csswg.org/css-cascade-5/#defaulting-keywords)より引用

同じ名前でも、SVGがプレゼンテーション属性としていない属性には、これらのキーワードを指定できません。`text`と`pattern`の`x`、`radialGradient`の`r`、`animate`の`fill`（値が`freeze`または`remove`のアニメーション属性）が該当します。

### `allowAttrs`オプションの設定 {#setting-allow-attrs-option}

[`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)の同じ名前のオプションと同じ形式です。このルールは、`value`に指定された型やパターンで属性の値を検証します。両方のルールに同じ`allowAttrs`を設定してください。

## 設定例

### RDFa (RDFa lite)

`vocab`の値はURLです。[`no-unknown-attr`](/docs/rules/no-unknown-attr#the-open-graph-protocol)でこの属性を許可すると、このルールが値を検査します。

```json class=config
{
  "rules": {
    "no-invalid-attr-value": {
      "options": {
        "allowAttrs": [
          {
            "name": "vocab",
            "value": "URL"
          }
        ]
      }
    }
  }
}
```
