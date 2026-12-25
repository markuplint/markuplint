---
id: valid-importmap
description: '`<script type="importmap">`要素の本文を、インポートマップの仕様に基づき検証します。'
---

# `valid-importmap`

`<script type="importmap">`要素の本文を、[HTML Living Standard § Parse an import map string](https://momdo.github.io/html/webappapis.html#parse-an-import-map-string)に従って検証します。`type`属性は、ユーザーエージェントがスクリプトのMIMEタイプを判定するときと同じく、ASCIIの大文字・小文字を区別せずに照合します。

旧`script-content`ルールから、`type="speculationrules"`を担う[`valid-speculation-rules`](/docs/rules/valid-speculation-rules)とともに分割されました。

インラインのインポートマップについて、以下を違反として報告します。

- 要素本文が空、またはJSONの空白（タブ・改行・復帰・スペース）のみ
- 本文をJSONとして解析できない
- トップレベルの値がJSONオブジェクトではない
- トップレベルに`imports`・`scopes`・`integrity`以外のキーがある
- `imports`または`scopes`がJSONオブジェクトではない
- 識別子マップ（`imports`または`scopes`内の値）に空のキーがある
- 識別子マップのアドレス（値側）が文字列ではない
- 識別子マップのアドレスがURL形式の識別子ではない（`/`・`./`・`../`で始まらず、絶対URLでもない）
- 識別子のキーが`/`で終わっているのに、アドレスが`/`で終わっていない
- `integrity`がJSONオブジェクトではない
- `integrity`のキーがURL形式の識別子ではない
- `integrity`の値が文字列ではない

JSXでは、要素がレンダリングするテキストを本文とします。JSXのテキスト（空白はJSXと同じように詰めます）と文字列リテラル（`{'{"imports":{}}'}`や、置換を含まないテンプレートリテラル）は、そのテキストとして検証します。レンダリングされるまで値が確定しないコード（`{JSON.stringify(map)}`）の本文は検査しません。

❌ 間違ったコード例

```html
<script type="importmap"></script>
<script type="importmap">
  {
    "forbidden": {}
  }
</script>
<script type="importmap">
  {
    "imports": {
      "dir/": "/path/to/dir"
    }
  }
</script>
```

✅ 正しいコード例

```html
<script type="importmap">
  {
    "imports": {
      "app": "/path/to/app.js",
      "dir/": "/path/to/dir/"
    },
    "scopes": {
      "/scope/": {
        "x": "./y.js"
      }
    }
  }
</script>
```
