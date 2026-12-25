---
description: 指定された要素がドキュメントまたは要素に存在している場合に警告します。
---

# `no-restricted-element`

指定された要素がドキュメントまたは要素に存在している場合に警告します。要素はセレクタで指定します。

これは不要な要素を検索するための汎用的なルールです。

HTML標準に準拠しているかどうかを確認するには、[`permitted-contents`](../permitted-contents)ルールを使ってください。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<!-- "no-restricted-element": ["hgroup"] -->
<div>
  <hgroup><h1>Heading</h1></hgroup>
</div>
```

✅ 正しいコード例

```html
<!-- "no-restricted-element": ["hgroup"] -->
<div>
  <h1>Heading</h1>
</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

---

## 設定例

`rules`に指定すると、ドキュメント全体から要素を検索します。`template`要素の内容と宣言的シャドウルートも対象です。ReactとVueでは、ディレクティブのない`template`要素の子要素はもともとドキュメントに含まれます。

```json class=config
{
  "rules": {
    "no-restricted-element": ["hgroup"]
  }
}
```

`nodeRules`または`childNodeRules`に指定すると、対象の要素の子要素から検索します。その下にある`template`要素の内容と宣言的シャドウルートも対象です。

1つの要素は、1つのセレクタにつき1回だけ報告します。複数の設定がその要素を禁止している場合、深刻度と理由には、設定が適用されている最も内側の要素のものを使います。特定の要素を報告の対象から外すには、その要素に対してルールを`false`に設定します（`{ "selector": "small.legal", "rules": { "no-restricted-element": false } }`）。

```json class=config
{
  "nodeRules": [
    {
      "selector": "h1, h2, h3, h4, h5, h6",
      "rules": {
        "no-restricted-element": ["small"]
      }
    }
  ]
}
```

デフォルトでは、メッセージにセレクタがそのまま含まれます（例: `The "small" element is disallowed`）。[`reason`](/docs/configuration/properties#rules)を設定すると、メッセージに説明を追加できます。`reasonOnly: true`も設定すると、メッセージが`reason`の内容だけになります。

```json class=config
{
  "nodeRules": [
    {
      "selector": "h1, h2, h3, h4, h5, h6",
      "rules": {
        "no-restricted-element": {
          "value": ["small"],
          "reason": "small要素を見出しの補足として使用してはいけません。",
          "reasonOnly": true
        }
      }
    }
  ]
}
```
