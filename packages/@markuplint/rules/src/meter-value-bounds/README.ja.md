---
id: meter-value-bounds
description: meter要素の属性（min、max、value、low、high、optimum）が、HTML Living Standardの定める大小関係を満たしているかを検証します。
---

# `meter-value-bounds`

[HTML Living Standard §4.10.14 (the meter element)](https://momdo.github.io/html/form-elements.html#the-meter-element)が定める不等式を検証します。

- `min ≤ value ≤ max`
- `min ≤ low ≤ max`（`low`指定時）
- `min ≤ high ≤ max`（`high`指定時）
- `min ≤ optimum ≤ max`（`optimum`指定時）
- `low ≤ high`（両方が指定されたとき）

`min`を省略した場合は`0`、`max`を省略した場合は`1`、`value`を省略した場合は`min`をデフォルト値とします。ただし、省略した属性をスプレッド属性が設定する可能性がある場合や、`as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントの場合は、デフォルト値を使用せず、その属性が関わる比較も行いません。

これらの属性のいずれかの値をソースコードから判別できない要素は検査しません。次の場合が該当します。

- 値が動的である
- スプレッド属性が値を上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントのpropsで、コンポーネント自身が使用する可能性がある

属性値を解析できない場合も検査しません。この場合は[`no-invalid-attr-value`](../no-invalid-attr-value/)ルールが報告します。

❌ 間違ったコード例

```html
<meter value="10" max="5">10 out of 5</meter>
<meter value="5" min="3" optimum="1">5</meter>
<meter value="5" low="8" high="3">5</meter>
```

✅ 正しいコード例

```html
<meter value="0.5">half</meter> <meter value="5" min="0" max="10" low="3" high="7" optimum="6">5</meter>
```
