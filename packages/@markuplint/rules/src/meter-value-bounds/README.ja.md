---
id: meter-value-bounds
description: meter要素の属性 (min, max, value, low, high, optimum) 間の HTML LS 仕様で定められた不等式関係を検証します。
---

# `meter-value-bounds`

[HTML Living Standard §4.10.14 (the meter element)](https://momdo.github.io/html/form-elements.html#the-meter-element) が定める不等式を検証します。

- `min ≤ value ≤ max`
- `min ≤ low ≤ max`（`low` 指定時）
- `min ≤ high ≤ max`（`high` 指定時）
- `min ≤ optimum ≤ max`（`optimum` 指定時）
- `low ≤ high`（両方が指定されたとき）

`min` 省略時は `0`、`max` 省略時は `1`、`value` 省略時は `min` を既定値として用います。省略した属性でもコード(スプレッド属性や、`as`属性だけを書いたフレームワークのコンポーネント)が設定する可能性があるものには既定値を用いず、その属性が関わる比較は行いません。これらの属性の値がマークアップから分からない要素(描画されるまで値が分からないもの、`as`属性だけを書いたフレームワークのコンポーネントが自分で受け取る可能性があるもの、スプレッド属性で上書きされる可能性があるもの)は判定しません。属性値そのものがパースできない場合は [`no-invalid-attr-value`](../no-invalid-attr-value/) ルールが扱うため、本ルールは検査をスキップします。

❌ このルールに適合しない**誤った**コードの例

```html
<meter value="10" max="5">10 out of 5</meter>
<meter value="5" min="3" optimum="1">5</meter>
<meter value="5" low="8" high="3">5</meter>
```

✅ このルールに適合する**正しい**コードの例

```html
<meter value="0.5">half</meter> <meter value="5" min="0" max="10" low="3" high="7" optimum="6">5</meter>
```
