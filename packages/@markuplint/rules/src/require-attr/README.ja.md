---
description: 設定または仕様で必須とされている属性が要素にない場合に警告します。
---

# `require-attr`

設定または仕様で必須とされている属性が要素にない場合に警告します。

このルールは[HTML Living Standard](https://momdo.github.io/html/)に基づいています。必須属性の定義は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

属性によっては条件付きで必須となります。たとえば`<link rel="preload">`には`as`属性が必須ですが、`<link rel="modulepreload">`では省略できます。これらの条件は、要素ごとに[`@markuplint/html-spec/src/spec.<element>.jsonc`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)で定義されています。`"required":`で検索すると、どの属性がどの条件で必須となるかを確認できます。

複数の属性のいずれかが必須の場合（`"requiredEither":`。`<link>`の`href`、`imagesrcset`、`import`など）、指定できない場所にある属性は対象に含めません。`imagesrcset`を指定できるのは`<link rel="preload" as="image">`だけで、`import`（実験的な提案）を指定できるのはスタイルシートのリンクだけです。そのため、`href`のない`<link rel="icon">`は、`href`がないものとして報告します。

`<img>`要素の`src`属性は[HTML Living Standard](https://momdo.github.io/html/)では必須となります。

設定で属性を必須にした場合、フレームワークのディレクティブは、書かれたとおりの名前と、解決後の名前のどちらも満たします。たとえばVueの`:title`は、必須の`:title`も、必須の`title`も満たします。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<img />

<!-- "require-attr": "alt" -->
<img src="/path/to/image.png" />
```

✅ 正しいコード例

```html
<img src="/path/to/image.png" />

<!-- "require-attr": "alt" -->
<img src="/path/to/image.png" alt="alternative text" />
```

:::note

このルールは、**スプレッド属性**を持つ要素を検査しません。JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、属性の位置にあるテンプレート言語のブロック（`<?= $attrs ?>`）が該当します。次のコードでは、`img`要素に`src`属性があるかどうかを検査しません。スプレッド属性に`src`が含まれているかどうかを、Markuplintは判別できないためです。

```jsx
const Component = (props) => {
	return <img {...props}>;
}
```

:::

---

## 設定例

```json class=config
{
  "rules": {
    "require-attr": "alt"
  }
}
```

```json class=config
{
  "rules": {
    "require-attr": ["alt", "src"]
  }
}
```

```json class=config
{
  "rules": {
    "require-attr": [
      "alt",
      {
        "name": "src",
        "value": "/^\\/|^https:\\/\\//i"
      }
    ]
  }
}
```

必須属性は通常、要素の種類ごとに異なるため、`require-attr`ルールは`nodeRules`オプションで設定してください。

次の例では、`<img>`要素の`alt`属性を必須にしています。

```json class=config
{
  "rules": {
    "require-attr": true
  },
  "nodeRules": [
    {
      "selector": "img",
      "rules": {
        "require-attr": "alt"
      }
    }
  ]
}
```

### `ignoreAttrs`

`ignoreAttrs`オプションを使うと、ルールを無効にせずに、特定の属性を検査から除外できます。フレームワークが処理する属性や、意図的に省略する属性を無視したい場合に便利です。

名前は、DOMと同じ方法で比較します（[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照）。HTML構文では、`ALT`は必須の`alt`を満たし、`"ignoreAttrs": ["viewbox"]`は`<svg>`の必須の`viewBox`を無視します。JSXではSVG要素の名前が書かれたままになるため、無視しません。JSXとVueでは、オプションやルールの値にある、大文字を含む名前をフレームワークのpropとして扱い、書かれたとおりに比較します。仕様にある名前は小文字（`alt`）で書いてください。

```json class=config
{
  "nodeRules": [
    {
      "selector": "img",
      "rules": {
        "require-attr": {
          "options": {
            "ignoreAttrs": ["src", "srcset"]
          }
        }
      }
    }
  ]
}
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
