---
id: valid-importmap
description: '`<script type="importmap">` 要素の本文を、インポートマップの仕様に基づき検証します。'
---

# `valid-importmap`

`<script type="importmap">` 要素の本文を、[HTML Living Standard § Parse an import map string](https://momdo.github.io/html/webappapis.html#parse-an-import-map-string) に従って検証します。`type` 属性は ASCII 大文字小文字を区別せずに照合します（ユーザーエージェントの MIME タイプ判定に整合）。

旧`script-content`ルールから、`type="speculationrules"`を担う[`valid-speculation-rules`](/docs/rules/valid-speculation-rules)とともに分割されました。

インポートマップに対して以下を違反として報告します。

- 要素本文が空、またはJSONの空白（タブ・改行・復帰・スペース）のみ
- 本文が JSON としてパースできない
- トップレベル値が JSON オブジェクトではない
- トップレベルに `imports` / `scopes` / `integrity` 以外のキーが存在する
- `imports` または `scopes` が JSON オブジェクトではない
- 識別子マップ（`imports` または `scopes` 内の値）に空のキーが存在する
- 識別子マップのアドレス（値側）が文字列ではない
- 識別子マップのアドレスが URL-like 識別子ではない（`/`, `./`, `../` で始まらず、絶対 URL でもない）
- 識別子のキーが `/` で終わっているのに、アドレスが `/` で終わっていない
- `integrity` が JSON オブジェクトではない
- `integrity` のキーが URL-like 識別子ではない
- `integrity` の値が文字列ではない

JSXでは、要素が描画するテキストを本文とします。JSXのテキスト(空白はJSXと同じように詰めます)と文字列リテラル(`{'{"imports":{}}'}`や、置換を含まないテンプレートリテラル)は、そのテキストとして検証します。描画されるまで値が分からないコード(`{JSON.stringify(map)}`)の本文は判定しません。

❌ このルールに適合しない**誤った**コードの例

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

✅ このルールに適合する**正しい**コードの例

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
