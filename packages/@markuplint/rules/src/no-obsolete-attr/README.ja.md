---
id: no-obsolete-attr
description: HTML Living Standardが非準拠かつ廃止された機能としてマークしている属性がある場合に警告します。
---

# `no-obsolete-attr`

[HTML Living Standard](https://momdo.github.io/html/obsolete.html#non-conforming-features)が非準拠かつ廃止された機能としてマークしている属性がある場合に警告します。作者はこれを使用してはいけません。[SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html)が削除した属性（`xlink:type`、`baseProfile`、`<svg>`の`version`など）も、SVG要素で同様に警告します。

仕様からまだ削除されておらず、非推奨とマークされているだけの属性は[`no-deprecated-attr`](/docs/rules/no-deprecated-attr)の担当です。

❌ 間違ったコード例

```html
<link rel="alternate" href="/feed" charset="utf-8" />
```

✅ 正しいコード例

```html
<link rel="alternate" href="/feed" />
```
