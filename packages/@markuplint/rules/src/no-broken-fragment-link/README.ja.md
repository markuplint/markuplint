---
id: no-broken-fragment-link
description: ハイパーリンクに指定されたフラグメントが、同じドキュメント内に存在するIDを参照しているかどうかを検査します。
---

# `no-broken-fragment-link`

ハイパーリンク（`<a href="#…">`または`<area href="#…">`）に指定されたフラグメントが、[HTML Living Standard § Scrolling to a fragment](https://momdo.github.io/html/browsing-the-web.html#scrolling-to-a-fragment)に従い、同じドキュメント内に存在するIDを参照しているかどうかを検査します。

旧`no-refer-to-non-existent-id`ルールから分割されました。HTML LSは、フラグメントリンクの参照先がないことを適合性違反として扱いません（参照先がなければスクロールしないだけです）。そのため、このルールのデフォルトの深刻度は[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)の`error`ではなく`warning`です。

`fragmentRefersNameAttr`オプションを指定すると、`id`だけでなく要素の`name`属性の値に一致するフラグメントも許可します。

ページの一部であるファイル（フレームワークのコンポーネントや、文書型宣言と`html`要素のないHTMLファイル）は、参照先が同じページの別のファイルにある可能性があるため検査しません。文書全体（`<!doctype html><html>`、または`parserOptions.documentMode`に`document`を指定したファイル）は検査します。

❌ 間違ったコード例

```html
<a href="#baz">Fragment link</a>
<section id="qux">...</section>
```

✅ 正しいコード例

```html
<a href="#baz">Fragment link</a>
<section id="baz">...</section>
```
