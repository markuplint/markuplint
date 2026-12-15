---
id: no-obsolete-element
description: HTML Living Standardが非準拠かつ廃止された機能としてマークしている要素や、SVG 2とそのモジュールが定義していないSVG要素がある場合に警告します。
---

# `no-obsolete-element`

[HTML Living Standard](https://momdo.github.io/html/obsolete.html#non-conforming-features)が非準拠かつ廃止された機能としてマークしている要素がある場合に警告します。作者はこれを使用してはいけません。[SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html)と[SVG Animations](https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11)が削除したSVG 1.1の要素（`tref`・`font-face`・`cursor`・`animateColor`など）も同じように報告します。SVG 2がSVG Animationsへ[移した](https://w3c.github.io/svgwg/svg2-draft/changes.html#structure)ものの、そのモジュールが定義していない`discard`（SVG Tiny 1.2だけが定義しています）も同様です。

このルールは、markuplint にバンドルされた仕様データの `obsolete` フラグを、HTML・SVG・MathMLの要素について参照します。現在このフラグを持つMathMLの要素はありません。

仕様からまだ削除されておらず、非推奨とマークされているだけの要素は[`no-deprecated-element`](/docs/rules/no-deprecated-element)の担当です。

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
