---
description: 指定された要素がドキュメントまたは要素にない場合に警告します。
---

# `require-element`

指定された要素がドキュメントまたは要素にない場合に警告します。要素はセレクタで指定します。

これは、要素を必須にするための汎用的なルールです。ドキュメントまたは要素のツリーを検索します。`template`要素の内容と宣言的シャドウルートは独立したツリーのため、その中に要素があっても必須の要素とはみなしません。

:::info

h1要素を必須にするには、[`require-h1`](../require-h1/)ルールを使ってください。ランドマーク要素の構造を検査するには、[`no-nested-top-level-landmark`](../no-nested-top-level-landmark/)ルールを使ってください。HTML標準に準拠しているかどうかを確認するには、[`permitted-contents`](../permitted-contents)ルールを使ってください。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <title>Page title</title>
</head>
```

✅ 正しいコード例

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <meta charset="UTF-8" />
  <title>Page title</title>
</head>
```

---

## 設定例

`rules`に指定すると、ドキュメント全体から要素を検索します。

```json class=config
{
  "rules": {
    "require-element": ["meta[charset=\"UTF-8\"]"]
  }
}
```

`nodeRules`または`childNodeRules`に指定すると、対象の要素の子要素から検索します。

```json class=config
{
  "nodeRules": [
    {
      "selector": "head",
      "rules": {
        "require-element": ["meta[charset=\"UTF-8\"]"]
      }
    }
  ]
}
```

### `ignoreHasMutableContents`オプションの設定 {#setting-ignore-has-mutable-contents}

- 型: `boolean`
- 初期値: `true`

不明な内容が必須の要素をレンダリングする可能性がある場合に、検査を省略します。何を不明な内容とみなすかは、ルールを設定する場所によって異なります。

- 要素に対する設定では、Pugの`include`のようなプリプロセッサ言語のブロック、`<slot>`、JSXの`<Meta />`のように対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントのいずれかが、子にある場合です。要素をレンダリングする可能性がある式（JSXの`{children}`、Svelteの`{@html text}`）が子にある場合と、属性が内容を与える場合（`v-html`）も含みます。子の子孫がレンダリングするものはその要素の子ではないため、検査を省略しません。
- ドキュメント全体に対する設定では、これらがドキュメントのどこかにある場合です。

文字だけを出力するコード（Svelteの`{text}`、Vueの`{{ text }}`、EJSの`<%= text %>`）は、要素をレンダリングしないため、不明な内容とはみなしません。

対応するプリテンダーがあるコンポーネントは、マッピング先の要素として検査します。

条件の分岐（`{#if}`、`<template v-if>`）の中にある子は、レンダリングされる可能性があるため、必須の要素とみなします。

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <meta />
</head>
```

子をソースコードに書かれたとおりに検査するには、`ignoreHasMutableContents`を`false`に設定してください。

### `ignoreOmittedElements`オプションの設定 {#setting-ignore-omitted-elements}

HTMLでは特定のタグ（例: `<tbody>`）を省略できます。HTMLパーサーは、省略されたタグの要素を暗黙的に生成します。デフォルトでは、このルールは暗黙的に生成された要素を**無視**し、ソースコードに書かれた要素だけを必須の要素とみなします。省略された要素も必須の要素とみなすには、`ignoreOmittedElements`を`false`に設定してください。

```json class=config
{
  "nodeRules": [
    {
      "selector": "table",
      "rules": {
        "require-element": {
          "value": ["tbody"],
          "options": {
            "ignoreOmittedElements": false
          }
        }
      }
    }
  ]
}
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
