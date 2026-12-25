---
description: 要素を自分自身の祖先にしてしまう`aria-owns`属性を禁止します。
---

# `no-circular-aria-owns`

要素を自分自身の祖先にしてしまう`aria-owns`属性を禁止します。

> Authors MUST NOT create circular references with aria-owns.

[WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)より引用

循環は、コンポーネントがレンダリングする要素（[プリテンダー](/docs/guides/beyond-html#pretenders)の`contents`で宣言した要素や、スロットのラッパー）を経由することもあります。このような要素は、コンポーネントのツリーの中で、`aria-owns`属性を持つことも、`aria-owns`属性から参照されることもあります。

参照先が要素自身かその祖先である場合、その参照は循環しています。祖先は、DOMと、すべての`aria-owns`属性（非表示の要素のものも含む）の両方をたどって判定します。循環を構成する参照はすべて警告します。別の循環を取り除いてはじめて循環になる参照も警告します。

次のものは検査しません。

- テンプレート構文のブロックがある文書
- 値をソースコードから判別できない`aria-owns`属性（値が動的なもの、後ろにあるスプレッド属性が上書きする可能性があるもの、`as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントのpropsで、コンポーネント自身が使用する可能性があるもの）
- `id`属性をソースコードから判別できない要素への参照
- ソースコードから判別できない`aria-owns`属性（スプレッド属性が設定する可能性があるものを含む）に所有される可能性がある要素を通る循環（その要素の親が確定しないため）

WAI-ARIA 1.1と1.2にはこの要件の記述がありませんが、ARIAのバージョンにかかわらず警告します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div id="tree" role="tree">
  <div role="treeitem" aria-owns="tree">Fruits</div>
</div>

<div id="a" role="group" aria-owns="b"></div>
<div id="b" role="group" aria-owns="a"></div>
```

✅ 正しいコード例

```html
<div role="tree" aria-owns="fruits"></div>
<div id="fruits" role="treeitem">Fruits</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
