---
sidebar_position: 5
title: 'parse-error'
---

# `parse-error`

`parse-error`はルールではなく、改名もされていません。v4では、致命的な`ParserError`だけを報告していました。v5では、致命的でないエラーも2種類報告できます。

- HTML LSのトークン化とツリー構築のエラー（parse5の`onParseError`）
- コンパイラーが受け付けないマークアップに対して、フレームワークのパーサーが報告するエラー

これらはデフォルトでは無効です。有効にするには、次のように設定します。

```json
{
  "severity": {
    "parseError": "error"
  }
}
```

深刻度はエラーコードごとにも設定できます（コードは`@markuplint/ml-ast`の`MLASTParseErrorCode`にあります）。

```json
{
  "severity": {
    "parseError": {
      "duplicate-attribute": "error",
      "nested-comment": "warning"
    }
  }
}
```

指定しなかったコードは無効のままです。設定に`severity.parseError`がない場合、v4と同じく、致命的でないエラーは報告されません。

フレームワークのパーサーは、parse5にない独自のコードを報告することもあります。

| コード                        | パーサー                 | 意味                                                                                                                                                                                  |
| ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-ignored-side-effect-tag` | `@markuplint/vue-parser` | テンプレート内の`<style>`または`<script>`。Vueが除去する（"Tags with side effect (`<script>` and `<style>`) are ignored in client component templates."）ため、どのルールも検査しない |

ファイルがドキュメント全体なのか断片なのかは、デフォルト（`'auto'`）では自動で判定します。この判定を上書きするには、`parserOptions.documentMode`に`'document'`または`'fragment'`を指定します。たとえば、`<head>`で始まるSSRの部分テンプレートや、`missing-doctype`を有効にしてDOCTYPEのないページ全体を検査する場合に必要です。
