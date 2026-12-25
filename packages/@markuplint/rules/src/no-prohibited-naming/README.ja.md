---
id: no-prohibited-naming
description: 命名が禁止されている（naming-prohibited）要素に、aria-label、aria-labelledby、aria-braillelabelが使われている場合に警告します。
---

# `no-prohibited-naming`

[ARIA in HTML](https://www.w3.org/TR/html-aria/#dfn-naming-prohibited)が命名を禁止している要素に、`aria-label`、`aria-labelledby`、`aria-braillelabel`が使われている場合に警告します。暗黙のロールを持たない要素（`<cite>`、`<abbr>`、`<figcaption>`など）と自律カスタム要素（`<my-widget>`など）には、命名をサポートするロールを明示的に指定した場合を除き、これらの属性を使えません。カスタマイズされた組み込み要素（`<button is="x-y">`）は、ホスト要素の仕様データを継承し、ホスト要素と同じように検査します。

次の要素のロールは、ソースコードから判別できません。`role`属性の値が式である要素（`role={props.role}`）、`role`属性より後ろにスプレッド属性（`{...props}`）がある要素、`role`属性がなくスプレッド属性がある要素です。スプレッド属性がロールを設定する可能性があるためです。命名をサポートするロールである可能性があるため、このような要素を「ロールのない要素」としては警告しません。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字・小文字を区別しない場合（HTML要素など）、`ARIA-LABEL`と`aria-label`は同じ属性です。区別する場合（JSXの`<svg>`要素など）は別の属性です。

旧`wai-aria-disallowed-props`ルールから、[`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop)、[`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop)とともに分割されました。

❌ 間違ったコード例

```html
<cite aria-label="x">y</cite> <my-widget aria-label="x">y</my-widget>
```

✅ 正しいコード例

```html
<cite role="button" aria-label="x">y</cite> <my-widget role="button" aria-label="x">y</my-widget>
```
