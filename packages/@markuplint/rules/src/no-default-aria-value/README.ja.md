---
description: ARIAプロパティに仕様で定義されたデフォルト値が明示的に指定された場合に警告します。
---

# `no-default-aria-value`

ARIAプロパティに仕様で定義されたデフォルト値が明示的に指定された場合に警告します。

属性の値を、その属性がないときに要素が持つ値と比較します。ロールに暗黙の値がある場合はその値（[WAI-ARIA](https://w3c.github.io/aria/#implictValueForRole)の「Implicit Value for Role」を参照。たとえば`alert`の`aria-live`は`assertive`）、ない場合はプロパティのデフォルト値と比較します。ネイティブ属性（`min`、`max`、`checked`）で値が決まる場合は、[`no-redundant-aria-prop`](/docs/rules/no-redundant-aria-prop)が比較します。レンダリングされるまでロールが確定しない要素では、いずれかのロールで暗黙の値を持つプロパティは検証しません。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="button" aria-expanded="undefined"></div>
<div role="alert" aria-live="assertive"></div>
```

✅ 正しいコード例

```html
<div role="button" aria-expanded="true"></div>
<div role="alert" aria-live="off"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
