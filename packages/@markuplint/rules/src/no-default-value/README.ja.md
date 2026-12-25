---
description: 属性にデフォルト値を指定したときに警告します。
---

# `no-default-value`

属性にデフォルト値を指定したときに警告します。

:::info

いずれのプリセットにも含まれません。属性のデフォルト値を明示的に書くことは冗長ですが、害はありません。これを報告の対象とするかどうかは、プロジェクトのスタイルの問題です。

:::

CSSプロパティが継承されるSVGのプレゼンテーション属性（`fill`や`color`など。アニメーション要素の`fill`はアニメーションの属性なので含まれません）は報告しません。この属性を省略した要素は、デフォルト値ではなく親の値を継承するため、デフォルト値を書いても冗長ではないからです。

大文字と小文字を区別して比較するかどうかは、属性の型によって決まります。`xml:space`の値は完全一致で比較するため、`xml:space="DEFAULT"`はデフォルト値の`default`とはみなしません。大文字と小文字を区別しないキーワードは、どちらで書かれていてもデフォルト値とみなします。

条件を満たさない要素の属性は、デフォルト値の種類にかかわらず報告しません（`<input type="checkbox" size="20">`）。そこでは属性が意味を持たず、比較するデフォルト値もないためです。このような属性は`no-disallowed-attr`が報告します。要素に対して効果がない属性（`shadowrootmode`のない`<template shadowrootslotassignment="named">`）も、`no-ineffective-attr`が報告するため、このルールでは報告しません。条件を満たすかどうかをソースコードから判別できない場合（動的な`type`、スプレッド属性）は、満たすものとして扱います。効果がないかどうかを判別できない場合は、効果があるものとして扱います。

列挙属性では、欠損値のデフォルト（missing value default）のキーワードもデフォルト値とみなします。`<input type="text">`、`<form method="get">`、`<img loading="eager">`、`<track kind="subtitles">`を報告し、自動修正はその属性を削除します。デフォルトと同じ状態を表すキーワードもデフォルト値とみなします（`<p autocorrect="">`は`on`と同じ状態です）。

欠損値のデフォルトが次のいずれかである属性は報告しません。

- キーワードを持たない状態。`<button type="submit">`のデフォルトはAuto状態で、`command`と`commandfor`がなく、親が`select`でないときだけ送信ボタンになる。`<img crossorigin="anonymous">`のデフォルトはNo CORS状態である
- 空文字列
- 値がまだ確定していない提案の属性（`button[priority]`、`time[datefields]`など）のキーワード（そのキーワードがデフォルトでなくなる可能性があるため）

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
<!-- デフォルトは`submit`ではなくAuto状態です。`command`があるときや`select`の直下では、送信ボタンになりません -->
<button type="submit">送信</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
