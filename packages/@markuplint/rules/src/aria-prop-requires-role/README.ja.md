---
description: 明示的なロールを持たない要素にグローバルでないARIAプロパティが指定された場合に警告します。
---

# `aria-prop-requires-role`

明示的なロールを持たない要素にグローバルでないARIAプロパティが指定された場合に警告します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div aria-pressed="true"></div>
```

✅ 正しいコード例

```html
<div aria-label="text"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
