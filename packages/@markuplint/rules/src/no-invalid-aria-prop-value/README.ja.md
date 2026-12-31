---
description: ARIAプロパティやステートの値が、定められた型に適合しない場合に警告します。
---

# `no-invalid-aria-prop-value`

ARIAプロパティやステートの値が、定められた型に適合しない場合に警告します。

値は、型に応じて次のように検査します。

- キーワード（`true`、`mixed`、`aria-live`のトークンなど）は、ブラウザと同じくASCIIの大文字・小文字を区別せずに比較します。前後の空白は認めません。`" true "`は`true`ではありません。
- 数値は、値全体が1つの数値である必要があります。前後のASCII空白は無視します。
- ID参照は、空白を含まない1つのIDである必要があります。

空の値は、属性がない場合と同じ扱いになるため警告しません。ただし、明示的なロールのために作者が書く必要のあるプロパティ（`<div role="checkbox">`の`aria-checked`など）は警告します。要素が自分で与えるものは警告しません。暗黙のロール（書いてあってもなくても）のプロパティ（`<h1 role="heading">`）、ネイティブ属性が代わりになるプロパティ（`<input type="range">`の`value`属性）、チェックボックスとラジオボタンの`input`の`aria-checked`（`checked`がなければ未チェック）です。

> Authors MAY specify a zero-length string ("") for any supported (but not required) state or property.

[WAI-ARIA — State and Property Attribute Processing](https://w3c.github.io/aria/#state_property_processing)より引用

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字・小文字を区別しない場合（HTML要素など）、`ARIA-LABEL`と`aria-label`は同じ属性です。区別する場合（JSXの`<svg>`要素など）は別の属性です。

次の要素のロールは、ソースコードから判別できません。`role`属性の値が式である要素（`role={props.role}`）、`role`属性より後ろにスプレッド属性（`{...props}`）がある要素、`role`属性がなくスプレッド属性がある要素です。スプレッド属性がロールを設定する可能性があるためです。ロールによって許可される値が異なるプロパティ（`aria-checked`の`mixed`など）について、このような要素の値は、どのロールでも許可されない場合だけ警告します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="button" aria-pressed="hoge"></div>
```

✅ 正しいコード例

```html
<div role="button" aria-pressed="true"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
