---
sidebar_position: 2
title: 'required-element'
---

# `required-element`

`required-element`は`require-element`に改名されました。旧名は、v6までエイリアスとして使えます。[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照してください。

## `ignoreOmittedElements`のデフォルト {#ignoreomittedelements-default}

v4のデフォルトは`false`でした。ソースコードで省略され、パーサーが補った要素（`<tbody>`など）も要件を満たしました。

v5のデフォルトは`true`です。ソースコードに書かれた要素だけが要件を満たします。

```html
<table>
  <tr>
    <td>Text</td>
  </tr>
</table>
```

`table`に対して`["tbody"]`を必須にしている場合、v4はこのマークアップで何も報告しませんでしたが、v5は違反を報告します。

v4の動作に戻すには、次のように設定します。

```json
{
  "nodeRules": [
    {
      "selector": "table",
      "rules": {
        "require-element": {
          "value": ["tbody"],
          "options": { "ignoreOmittedElements": false }
        }
      }
    }
  ]
}
```
