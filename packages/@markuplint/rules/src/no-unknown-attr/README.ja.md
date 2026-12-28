---
id: no-unknown-attr
description: 属性がその要素の仕様（あるいはカスタムルール）で定義されていない場合に警告します。
---

# `no-unknown-attr`

属性がその要素の仕様（あるいはカスタムルール）で定義されていない場合に警告します。

このルールは[HTML Living Standard](https://html.spec.whatwg.org/)に基づいています。属性の定義は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

未知の属性名がその要素の有効な属性名に似ている場合は、メッセージに「もしかして...?」という提案を含めます。

このルールは、名前が既知かどうかだけを検査します。定義済みの属性がその文脈で許可されていない場合（`noUse`、満たされていない`condition`、自律カスタム要素の`is`）は[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)が、既知の属性の値が不正な場合は[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)が報告します。

❌ 間違ったコード例

```html
<div unexist-attr></div>
```

✅ 正しいコード例

```html
<div></div>
```

---

## 詳細

### 属性名の大文字・小文字 {#attribute-name-case}

2つの綴りが同じ属性かどうかは、DOMでの扱いによって決まります。扱いは、名前がどのようにDOMに設定されるかによって異なります。

- HTML構文では、属性名はASCIIの大文字・小文字を区別しません。`DATA-VALUE`は`data-value`であり、`<svg VIEWBOX>`は`viewBox`です。
- コードがDOM APIを通して名前を設定する場合（JSX、MDX、Vue、Svelteの動的な属性）、HTML要素では名前が小文字に変換されるため、`<div DATA-VALUE>`は`data-value`です。SVG要素とMathML要素では書かれたままの名前になるため、`<svg ROLE>`は`role`ではなく、未知の属性として報告します。
- コンポーネントのpropsは小文字に変換されません。Vueでは`my-label`と`myLabel`は同じpropです。

オプション（`allowAttrs`、`ignoreAttrNamePrefix`）の名前と接頭辞も、同じ方法で比較します。DOMで同じ属性として扱われる名前どうしが一致します。フレームワークのディレクティブには、書かれたとおりの名前も一致します。たとえばVueの`:title`には、`title`も`:title`も一致します。

### `allowAttrs`オプションの設定 {#setting-allow-attrs-option}

配列には**文字列**と**オブジェクト**の両方を含められます。

文字列には、許可する属性名を指定します。この場合、属性値は制限しません。オブジェクトには`name`と`value`の両方のプロパティを指定します。値の型は[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)が属性値の検証に使用するため、両方のルールに同じ`allowAttrs`を設定してください。

```json
{
  "no-unknown-attr": {
    "options": {
      "allowAttrs": [
        "x-attr",
        {
          "name": "x-attr2",
          "value": "Int"
        },
        {
          "name": "x-attr3",
          "value": {
            "enum": ["apple", "orange"]
          }
        },
        {
          "name": "x-attr4",
          "value": {
            "pattern": "/^[a-z]+$/"
          }
        }
      ]
    }
  }
}
```

`value`プロパティには[タイプAPI](/docs/api/types)で定義されている型を使えます。また、`enum`プロパティで許可する値を列挙したり、`pattern`プロパティで正規表現によるパターンを定義したりすることもできます。

:::caution
配列内で属性名が重複する場合、後に指定したものが優先されます。
:::

### `ignoreAttrNamePrefix`オプションの設定

```json
{
  "no-unknown-attr": {
    "options": {
      "ignoreAttrNamePrefix": [
        // Angularの場合
        "app",
        "*ng"
      ]
    }
  }
}
```

パーサーによっては、特定の属性をディレクティブとして検出し、あらかじめ除外します。たとえば[vue-parser](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/vue-parser)は、`v-`から始まるディレクティブを除外します。[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)にも同じ`ignoreAttrNamePrefix`を設定してください。

## 設定例

[The Open Graph protocol](https://ogp.me/)と[RDFa](https://rdfa.info/)は、HTML Standardとは別の仕様です。これらの属性が必要な場合は、次のように指定してください。

### The Open Graph protocol {#the-open-graph-protocol}

```json class=config
{
  "nodeRules": [
    {
      "selector": "meta[property]",
      "rules": {
        "no-unknown-attr": {
          "options": {
            "allowAttrs": ["property", "content"]
          }
        }
      }
    }
  ]
}
```

### RDFa (RDFa lite)

```json class=config
{
  "rules": {
    "no-unknown-attr": {
      "options": {
        "allowAttrs": [
          {
            "name": "vocab",
            "value": "URL"
          },
          "typeof",
          "property",
          "resource",
          "prefix"
        ]
      }
    }
  }
}
```

構造化データが必要な場合は、RDFaの代わりに[Microdata](https://developer.mozilla.org/ja/docs/Web/HTML/Microdata)を使うことを推奨します。
