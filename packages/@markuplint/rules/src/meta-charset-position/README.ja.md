---
id: meta-charset-position
description: 文字エンコーディング宣言がドキュメント先頭1024バイト以内にシリアライズされているかを検証します。
---

# `meta-charset-position`

[HTML Living Standard §4.2.5.4 (Specifying the document's character encoding)](https://momdo.github.io/html/semantics.html#charset)によれば、文字エンコーディング宣言を含む要素（`charset`属性を持つ`meta`要素、または`http-equiv`属性がEncoding declaration状態にある`meta`要素）は、ドキュメントの先頭1024バイト以内に完全にシリアライズされていなければなりません。

この上限は文字数ではなくバイト数です。宣言より前のコンテンツはUTF-8でエンコードしたバイト数で計測するため、マルチバイト文字はエンコード後のサイズでカウントします。

❌ 間違ったコード例

```html
<!doctype html>
<!-- 1024バイトを超えるコメントやその他のコンテンツ -->
<meta charset="utf-8" />
```

✅ 正しいコード例

```html
<!doctype html> <meta charset="utf-8" />
```
