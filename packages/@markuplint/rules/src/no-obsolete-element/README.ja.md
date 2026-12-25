---
id: no-obsolete-element
description: HTML Living Standardで非準拠かつ廃止された機能とされている要素や、SVG 2とそのモジュールで定義されていないSVG要素がある場合に警告します。
---

# `no-obsolete-element`

[HTML Living Standard](https://momdo.github.io/html/obsolete.html#non-conforming-features)で、非準拠かつ廃止された機能とされている要素がある場合に警告します。このような要素は使ってはいけません。

[SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html)と[SVG Animations](https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11)で削除されたSVG 1.1の要素（`tref`、`font-face`、`cursor`、`animateColor`など）も報告します。`discard`も同様です。SVG 2でSVG Animationsへ[移されました](https://w3c.github.io/svgwg/svg2-draft/changes.html#structure)が、そのモジュールでは定義されておらず、定義があるのはSVG Tiny 1.2だけです。

このルールは、Markuplintにバンドルされた仕様データの`obsolete`フラグを、HTML・SVG・MathMLの要素について参照します。現在、このフラグを持つMathMLの要素はありません。

仕様からまだ削除されておらず、非推奨とされているだけの要素は、[`no-deprecated-element`](/docs/rules/no-deprecated-element)が警告します。

❌ 間違ったコード例

```html
<font></font>
<big></big>
<marquee></marquee>
<svg>
  <text><tref xlink:href="#t" /></text>
</svg>
```

✅ 正しいコード例

```html
<span style="font-size: larger"></span>
```
