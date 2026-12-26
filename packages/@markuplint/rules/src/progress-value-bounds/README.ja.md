---
id: progress-value-bounds
description: progress要素のvalueが最大値を超えていないかを検証します（value ≤ max、max省略時はvalue ≤ 1）。
---

# `progress-value-bounds`

[HTML Living Standard §4.10.13 (the progress element)](https://momdo.github.io/html/form-elements.html#the-progress-element)が定める不等式を検証します。

- `value ≤ max`（両方指定されているとき）
- `value ≤ 1`（`max`が省略されているとき）

`value`や`max`の値をソースコードから判別できない要素は検査しません。レンダリングされるまで値が確定しない場合、スプレッド属性で上書きされる可能性がある場合、`as`属性だけを根拠に`progress`として扱われるフレームワークのコンポーネントが、値を自身のpropとして使用し要素に渡さない可能性がある場合が該当します。`max`を省略していても、コード（スプレッド属性や、このようなコンポーネント）が設定する可能性がある要素は、暗黙の最大値が適用されるとは限らないため検査しません。

値を解析できない場合、`max`が範囲外（`≤ 0`）の場合、`value`が負の値の場合も検査しません。同じ問題を重複して報告しないよう、[`no-invalid-attr-value`](../no-invalid-attr-value/)ルールが報告します。

❌ 間違ったコード例

```html
<progress value="10" max="5">10 of 5</progress> <progress value="1.5">150%</progress>
```

✅ 正しいコード例

```html
<progress value="0.5">50%</progress> <progress value="30" max="100">30%</progress>
```
