---
id: no-redundant-aria-prop
description: ARIAプロパティが、同等のネイティブHTML属性と同じ意味を重複して指定している場合に警告します。
---

# `no-redundant-aria-prop`

ARIAプロパティの値が、同等のネイティブHTML属性の値（属性がない場合は暗黙のデフォルト値）と同じ場合に警告します。[ARIA in HTML §4](https://www.w3.org/TR/html-aria/#docconformance)は、ネイティブ属性を優先することを推奨しています。値は、ネイティブ属性の値の型に応じて比較します。数値は数値として比較し（`max="10.0"`と`aria-valuemax="10"`は同じ値）、キーワードはASCIIの大文字・小文字を区別せずに比較します。それ以外の値は、書かれたとおりに比較します。ネイティブ属性の値が実行時にしかわからない場合（`disabled={a}`、`checked={a}`）は報告しません。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字・小文字を区別しない場合（HTML要素など）、`ARIA-LABEL`と`aria-label`は同じ属性です。区別する場合（JSXの`<svg>`要素など）は別の属性です。

旧`wai-aria-implicit-props`ルールから、[`no-contradictory-aria-prop`](/docs/rules/no-contradictory-aria-prop)とともに分割されました。このルールは`should`レベル（`warning`）で、`no-contradictory-aria-prop`は`must`レベル（`error`）です。

❌ 間違ったコード例

```html
<input type="checkbox" checked aria-checked="true" />
```

✅ 正しいコード例

```html
<input type="checkbox" checked />
```
