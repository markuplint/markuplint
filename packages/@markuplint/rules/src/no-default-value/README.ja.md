---
description: 属性にデフォルト値を指定したときに警告します。
---

# `no-default-value`

属性にデフォルト値を指定したときに警告します。

:::info

いずれのプリセットにも含まれません。属性のデフォルト値を明示的に書くことは冗長ですが害はないため、これを指摘するのは純粋にプロジェクトのスタイル選好です。

:::

CSS プロパティが継承される SVG のプレゼンテーション属性（`fill` や `color` など。アニメーション要素の `fill` はアニメーションの属性であり、これには含まれません）の値は指摘しません。この属性を省略した要素は、デフォルト値ではなく親の値を取るため、デフォルト値を書くことは冗長ではないからです。

値とデフォルト値は、その属性の型が値を比べるときの大文字・小文字の扱いで比べます。`xml:space` の値は完全一致で比べるため、`xml:space="DEFAULT"` はデフォルト値の `default` ではありません。大文字・小文字を区別しないキーワードは、どの書き方でもデフォルト値です。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<canvas width="300" height="150"></canvas>
```

✅ 正しいコード例

```html
<canvas></canvas>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
