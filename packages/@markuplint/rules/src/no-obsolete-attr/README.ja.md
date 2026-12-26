---
id: no-obsolete-attr
description: HTML Living Standardで非準拠かつ廃止された機能とされている属性がある場合に警告します。
---

# `no-obsolete-attr`

[HTML Living Standard](https://momdo.github.io/html/obsolete.html#non-conforming-features)で、非準拠かつ廃止された機能とされている属性がある場合に警告します。このような属性は使ってはいけません。[SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html)で削除された属性（`xlink:type`、`baseProfile`、`<svg>`の`version`など）も、SVG要素で同様に警告します。

仕様からまだ削除されておらず、非推奨とされているだけの属性は、[`no-deprecated-attr`](/docs/rules/no-deprecated-attr)が警告します。

❌ 間違ったコード例

```html
<link rel="alternate" href="/feed" charset="utf-8" />
```

✅ 正しいコード例

```html
<link rel="alternate" href="/feed" />
```
