---
description: ロールで非推奨とされているARIAプロパティやステートが使用された場合に警告します。
---

# `no-deprecated-aria-prop`

ロールで非推奨とされているARIAプロパティやステートが使用された場合に警告します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

次の場合、要素のロールはレンダリングされるまで確定しません。

- `role`属性の値が動的である（`role={props.role}`）
- `role`属性より後ろにスプレッド属性（`{...props}`）がある
- `role`属性がなく、スプレッド属性がある

スプレッド属性はロールを設定する可能性があります。このルールは、このような要素が暗黙のロールを持つとはみなさず、警告しません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="img" aria-disabled="true"></div>
```

✅ 正しいコード例

```html
<div role="button" aria-pressed="true"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
