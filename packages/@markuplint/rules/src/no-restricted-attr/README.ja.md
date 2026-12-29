---
id: no-restricted-attr
description: HTML仕様とは無関係に、プロジェクトのルールで禁止する特定の属性や属性値の組み合わせを禁止します。
---

# `no-restricted-attr`

HTML仕様とは無関係に、プロジェクトのルールで禁止する特定の属性や属性値の組み合わせを禁止します。[`no-unknown-attr`](/docs/rules/no-unknown-attr)、[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)、[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)とは異なり、このルールは仕様に基づいて検証しません。設定した`disallowAttrs`だけを検査します。

このルールは、デフォルトでは何も検査しません。使用するには`disallowAttrs`を設定してください。

❌ 間違ったコード例

```html
<div x-attr></div>
```

✅ 正しいコード例

```html
<div></div>
```

---

## 詳細

属性名は、DOMと同じ方法で比較します。比較の方法は構文と要素によって異なります。`"disallowAttrs": ["accesskey"]`と設定すると、HTML構文の`ACCESSKEY`も禁止されますが、JSXの`<svg ACCESSKEY>`は禁止されません。詳細は[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照してください。

### `disallowAttrs`オプションの設定 {#setting-disallow-attrs-option}

配列には**文字列**と**オブジェクト**の両方を含められます。

文字列には、禁止する属性名を指定します。オブジェクトには`name`と`value`の両方のプロパティを指定します。この場合、値が一致するときだけ属性を禁止します。

```json
{
  "no-restricted-attr": {
    "options": {
      "disallowAttrs": [
        // `x-attr`属性を禁止
        "x-attr",

        // 値が整数の場合、`x-attr2`属性を禁止
        // 値が整数でない場合、属性自体は許可される
        {
          "name": "x-attr2",
          "value": "Int"
        },

        // 値が"apple"または"orange"の場合、`x-attr3`属性を禁止
        // 値が"apple"と"orange"でない場合、属性自体は許可される
        {
          "name": "x-attr3",
          "value": {
            "enum": ["apple", "orange"]
          }
        },

        // 値がパターンに一致する場合、`x-attr4`属性を禁止
        // 値がパターンに一致しない場合、属性自体は許可される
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

`value`プロパティには[タイプAPI](/docs/api/types)で定義されている型を使えます。また、`enum`プロパティで禁止する値を列挙したり、`pattern`プロパティで正規表現によるパターンを定義したりできます。

ページの属性にならないディレクティブ（Vueの`@click`や`v-html`、htmxの`hx-on:click`）は、書かれたとおりの名前で禁止します。`onclick`を指定しても、`@click`は禁止されません。属性を設定するディレクティブ（Vueの`:title`）は、`:title`でも`title`でも禁止できます。

属性の値は、その言語の規則で文字参照を復号してから比較します。たとえば、`"enum": ["a&b"]`は`title="a&amp;b"`に一致します。

:::caution
配列内で属性名が重複する場合、後に指定したものが優先されます。
:::

## 設定例

### プロジェクト全体で`accesskey`を制限する {#restricting-accesskey}

```json class=config
{
  "rules": {
    "my-project/no-accesskey": {
      "rules": {
        "no-restricted-attr": {
          "options": {
            "disallowAttrs": ["accesskey"]
          }
        }
      }
    }
  }
}
```
