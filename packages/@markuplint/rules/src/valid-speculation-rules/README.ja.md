---
id: valid-speculation-rules
description: '`<script type="speculationrules">`要素の本文を、Speculation Rulesの仕様に基づき検証します。'
---

# `valid-speculation-rules`

`<script type="speculationrules">`要素の本文を、[HTML Living Standard § 7.6.1 Speculation rules](https://momdo.github.io/html/speculative-loading.html#speculation-rules)に従って検証します（元はWICGの`nav-speculation`ドラフトで、現在はHTML Standardにリダイレクトされます）。`type`属性は、ユーザーエージェントがスクリプトのMIMEタイプを判定するときと同じく、ASCIIの大文字・小文字を区別せずに照合します。

旧`script-content`ルールから、`type="importmap"`を担う[`valid-importmap`](/docs/rules/valid-importmap)とともに分割されました。

インラインのSpeculation Rulesについて、以下を違反として報告します。

- 要素本文が空、JSONの空白（タブ・改行・復帰・スペース）のみ、またはJSONとして解析できない
- トップレベルの値がJSONオブジェクトではない、または`prefetch`・`prerender`プロパティのどちらもない
- トップレベルに`tag`・`prefetch`・`prerender`以外のキーがある
- `prefetch`・`prerender`の値がJSON配列ではない、またはその中のルールがJSONオブジェクトではない
- ルールに`source`・`urls`・`where`・`relative_to`・`eagerness`・`referrer_policy`・`tag`・`requires`・`expects_no_vary_search`・`target_hint`以外のキーがある
- `source`が文字列ではない、または`list`・`document`以外の値である
- リストルール（明示されているか、`urls`から推論されるもの）に`urls`がない、または`where`がある
- ドキュメントルール（明示されているか、`where`から推論されるもの）に`where`がない、または`urls`がある
- ルールに`source`がなく、推論もできない（`urls`も`where`もない、または両方ある）
- `urls`がJSON配列ではない、空である、または文字列でない項目か空文字列の項目を含む
- `eagerness`が文字列ではない、または`immediate`・`eager`・`moderate`・`conservative`以外の値である
- `where`がJSONオブジェクトではない、または述語（`and`・`or`・`not`・`href_matches`・`selector_matches`）をちょうど1つ含んでいない
- `and`・`or`述語がJSON配列ではない、または空である
- `href_matches`・`selector_matches`のパターンが文字列でも文字列の配列でもない、空である、または空文字列の項目を含む

JSXでは、要素がレンダリングするテキストを本文とします。JSXのテキスト（空白はJSXと同じように詰めます）と文字列リテラル（`{'{"prefetch":[]}'}`や、置換を含まないテンプレートリテラル）は、そのテキストとして検証します。レンダリングされるまで値が確定しないコード（`{JSON.stringify(rules)}`）の本文は検査しません。

❌ 間違ったコード例

```html
<script type="speculationrules">
  {
    "prefetch": [{ "source": "list" }]
  }
</script>
<script type="speculationrules">
  {
    "prefetch": [{ "source": "document", "where": {} }]
  }
</script>
```

✅ 正しいコード例

```html
<script type="speculationrules">
  {
    "prefetch": [
      {
        "source": "document",
        "where": {
          "and": [{ "href_matches": "/*" }, { "not": { "selector_matches": ".no-prefetch" } }]
        },
        "eagerness": "moderate"
      }
    ],
    "prerender": [{ "source": "list", "urls": ["/next"] }]
  }
</script>
```
