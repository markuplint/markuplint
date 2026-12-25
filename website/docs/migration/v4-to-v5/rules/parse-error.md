---
sidebar_position: 5
title: 'parse-error'
---

# `parse-error`

`parse-error` is not a rule, and it was not renamed. In v4 it reported only fatal `ParserError`s. v5 can also report two kinds of non-fatal errors:

- the tokenizer and tree-construction errors of HTML LS (parse5 `onParseError`)
- the errors that a framework parser reports for markup its compiler does not accept

They are off by default. To turn them on:

```json
{
  "severity": {
    "parseError": "error"
  }
}
```

You can also set the severity for each code (`MLASTParseErrorCode` from `@markuplint/ml-ast`):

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

Codes that you don't list stay off. If your config has no `severity.parseError`, non-fatal errors are not reported, as in v4.

Framework parsers can also report their own codes, which parse5 does not have:

| Code                          | Parser                   | Meaning                                                                                                                                                                           |
| ----------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-ignored-side-effect-tag` | `@markuplint/vue-parser` | A `<style>` or a `<script>` in the template. Vue removes it ("Tags with side effect (`<script>` and `<style>`) are ignored in client component templates."), so no rule checks it |

By default (`'auto'`), Markuplint detects whether a file is a whole document or a fragment. To override the detection, set `parserOptions.documentMode` to `'document'` or `'fragment'`. You need this, for example, for an SSR partial that starts with `<head>`, or for a full page without a doctype when you enable `missing-doctype`.
