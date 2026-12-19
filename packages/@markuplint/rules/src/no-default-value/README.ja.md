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

条件を満たさない要素上の属性は、デフォルトの種類によらず指摘しません（`<input type="checkbox" size="20">`）。そこでは属性が意味を持たず、同じになるべきデフォルトがないためで、`no-disallowed-attr` が指摘します。要素上で効果がない属性（`shadowrootmode` のない `<template shadowrootslotassignment="named">`）も指摘しません。`no-ineffective-attr` が指摘します。マークアップから決まらない条件（動的な `type`、スプレッド属性）は、満たすものとして扱い、決まらない「効果がない」は、効果がないものとして扱いません。

列挙属性の欠損値のデフォルト（missing value default）のキーワードも、デフォルト値です。`<input type="text">`、`<form method="get">`、`<img loading="eager">`、`<track kind="subtitles">` を指摘し、自動修正はその属性を取り除きます。デフォルトと同じ状態を表すキーワードもデフォルト値です（`<p autocorrect="">`。`on` と同じ状態です）。欠損値のデフォルトがキーワードを持たない状態の場合は指摘しません（`<button type="submit">`: Auto 状態は `command` と `commandfor` がなく、`select` の子でないときだけ送信ボタンになります。`<img crossorigin="anonymous">`: No CORS 状態にはキーワードがありません）。欠損値のデフォルトが空文字列の場合も指摘しません。値がまだ確定していない提案の属性（`button[priority]`、`time[datefields]` など）の欠損値のデフォルトは、デフォルトとされたキーワードがそうでなくなる可能性があるため読みません。

> これらの特殊な状態は、無効値のデフォルト、欠損値のデフォルト、および空の値のデフォルトである。

[HTML Living Standard: Keywords and enumerated attributes](https://momdo.github.io/html/common-microsyntaxes.html#enumerated-attribute)より引用

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<canvas width="300" height="150"></canvas>
<form method="get"></form>
```

✅ 正しいコード例

```html
<canvas></canvas>
<form></form>
<!-- Auto 状態は `submit` ではありません。`command` があるときや `select` の中では、送信ボタンになりません -->
<button type="submit">送信</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
