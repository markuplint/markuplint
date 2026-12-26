---
description: 特別なナビゲーションキーワード（`_blank`、`_self`、`_parent`、`_top`）の書き間違いとみられるターゲット名（`blank`など）に対して警告します。
---

# `no-ambiguous-navigable-target-names`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

特別なナビゲーションキーワード（`_blank`、`_self`、`_parent`、`_top`）の書き間違いとみられるターゲット名（`blank`など）に対して警告します。ブラウザはこのような名前を通常のターゲット名として扱うため、リンクなどのナビゲーションが意図したとおりに動作しません。

<!-- prettier-ignore-end -->

❌ 間違ったコード例

```html
<a href="path/to" target="blank">Link</a>

<iframe src="path/to" name="top"></iframe>
```

✅ 正しいコード例

```html
<a href="path/to" target="_blank">Link</a>
<a href="path/to" target="another-keyword">Link</a>

<iframe src="path/to" name="another-keyword"></iframe>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
