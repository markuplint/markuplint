---
id: no-invalid-attr-value
description: 属性の値が仕様(あるいはカスタムルール)が要求する型やパターンに一致しない場合に警告します。
---

# `no-invalid-attr-value`

属性の値が仕様(あるいはカスタムルール)が要求する型やパターンに一致しない場合に警告します。

このルールは[HTML Living Standard](https://html.spec.whatwg.org/)に基づいています。設定は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

同じ要素の別の属性と同じ値でなければならない属性も検査します。HTML要素の`xml:lang`は`lang`と同じ値でなければなりません(ASCIIの大文字小文字を区別せずに比較します)。

SVGのアニメーション要素の`min`と`max`の大小も検査します。どちらもクロック値のとき、`min`は`max`より大きくてはいけません(`min="5s" max="2s"`は`min`に報告します)。クロック値でない値(`media`、`indefinite`)や不正な値は比較しません。

> If both min and max attributes are specified then the max value must be greater than or equal to the min value. If this requirement is not fulfilled then both attributes are ignored.

[SMIL Animation](https://www.w3.org/TR/smil-animation/#MinMax)より引用

キーワードの値は大文字・小文字を問わず一致します(`spreadMethod="PAD"`)。HTMLの列挙属性も、SVGが属性の記述に使うCSSの文法のキーワードもそうだからです。仕様が厳密な文字列として与える値は、その書き方でしか一致しません(`xml:space="preserve"`は可、`"PRESERVE"`は不可)。

属性名がそもそも既知で適用可能かどうかは[`no-unknown-attr`](/docs/rules/no-unknown-attr)と[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)の担当です。このルールは、それらが既に許可している属性の値のみを検査します。

❌ 間違ったコード例

```html
<button tabindex="non-integer">The Button</button> <a href="/" referrerpolicy="invalid-value">The Anchor</a>
```

✅ 正しいコード例

```html
<button tabindex="0">The Button</button> <a href="/" referrerpolicy="no-referrer">The Anchor</a>
```

:::note

このルールは、特定の条件下で**スプレッド属性**(JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置にあるテンプレート言語のブロック)を持つ要素を評価しません([`no-disallowed-attr`](/docs/rules/no-disallowed-attr)の同じ注記を参照)。また、動的な(テンプレートで埋め込まれる)値は、Lint実行時に内容が分からないため不正な値として報告されません。コードとして書かれたリテラル（`type={"bogus"}`）は、フレームワークが描画する値として判定されます。フレームワークが出力しないリテラル（`null`、`false`）や、描画結果が分からないリテラルは、動的な値と同じくスキップされます。

適用される条件がマークアップから決められない属性（`<feComposite operator={op} k1="abc">`: `k1`は`operator="arithmetic"`のための属性で、`op`は描画されるまで分かりません）も判定します。型が許さない値は、その属性が適用されるかどうかにかかわらず誤りだからです。

:::

---

## 詳細

属性名はDOMが比較するのと同じ方法で比較します。これは構文と要素によって変わり、HTML構文では`TYPE`は`type`です。詳細は[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照してください。`allowAttrs`の名前も同じ方法で比較します。

### `pattern`属性 {#pattern-attribute}

`<input pattern>`の値は、HTML標準と同じく`v`フラグで正規表現としてコンパイルできるときに限り受け入れられます。コンパイルできないとき、ブラウザーはこの属性を無視します。

> Let regexpCompletion be RegExpCreate(pattern, "v").

[HTML Standard](https://momdo.github.io/html/input.html#compiled-pattern-regular-expression)より引用

> Let anchoredPattern be the string "^(?:", followed by pattern, followed by ")$".

[HTML Standard](https://momdo.github.io/html/input.html#compiled-pattern-regular-expression)より引用

`v`フラグはフラグなしより厳格なため、フラグなしでは有効なパターンが報告されることがあります。たとえば、文字クラスの末尾のハイフンはエスケープが必要です。`[\w.-]+`ではなく`[\w.\-]+`と書いてください。

### SVGのプレゼンテーション属性 {#svg-presentation-attributes}

SVGのプレゼンテーション属性（`fill`、`stroke-width`、`opacity`、`circle`の`r`など）は、その型が許す値に加えて、CSS全体キーワードの`inherit`、`initial`、`unset`、`revert`、`revert-layer`を、大文字・小文字を問わず、前後の空白があっても受け入れます。値はCSSプロパティの値として解析され、どのCSSプロパティもこれらを受け入れるためです。

> These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a value of that property.

[SVG 2](https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes)より引用

> As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.

[CSS Cascading and Inheritance Level 5](https://drafts.csswg.org/css-cascade-5/#defaulting-keywords)より引用

SVGがプレゼンテーション属性としていない同名の属性は、これらを受け入れません。`text`と`pattern`の`x`、`radialGradient`の`r`、アニメーションの属性（`freeze`または`remove`）である`animate`の`fill`がその例です。

### `allowAttrs`オプションの設定 {#setting-allow-attrs-option}

[`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)が受け取る同名のオプションと同じ形式です。このルールは、そこで指定された`value`の型・パターンを使って属性値を検証します。両方のルールに同じ`allowAttrs`を設定してください。

## 設定例

### RDFa (RDFa lite)

`vocab`の値はURLなので、[`no-unknown-attr`](/docs/rules/no-unknown-attr#the-open-graph-protocol)がこの属性を許可した後、このルールによって検査されます:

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
