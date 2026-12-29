---
description: すべての`itemprop`がアイテムに属していることを必須とします。
---

# `itemprop-requires-itemscope`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

どのアイテムのプロパティにもならない`itemprop`属性に対して警告します。

> A document must not contain any elements that have an itemprop attribute that would not be found to be a property of any of the items in that document were their properties all to be determined.

[HTML Living Standard §5.2.5 — Associating names with items](https://momdo.github.io/html/microdata.html#associating-names-with-items)より引用。`itemprop`属性自体の定義は[§5.2.3 — Names: the itemprop attribute](https://momdo.github.io/html/microdata.html#names:-the-itemprop-attribute)にあります。

要素がアイテムに属しているのは、次のいずれかを満たす場合です。

- 祖先要素が`itemscope`属性を持っている
- `id`が、いずれかの`itemscope`要素の`itemref`で参照されている

`itemref`の値をソースコードから判別できない場合、同じツリー内にある、`id`を持つどの要素も参照先になりうるため、それらの要素は報告しません。次の場合が該当します。

- 値が動的である
- スプレッド属性が値を上書きする可能性がある、またはアイテムになりうる要素にスプレッド属性が`itemref`を設定する可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントのpropsで、コンポーネント自身が使用する可能性がある

`id`をソースコードから判別できない要素も、同じツリー内の`itemref`にIDが指定されていれば、そのIDの参照先である可能性があるため報告しません。

フレームワークが別の場所にレンダリングする要素（Alpine.jsの`<template x-teleport>`の内容など）は、その内容の中に`itemscope`を持つ祖先がなくても、レンダリング先でアイテムの中に入る可能性があるため報告しません。

<!-- prettier-ignore-end -->

❌ 間違ったコード例

```html
<span itemprop="name">孤立したプロパティ</span>
```

✅ 正しいコード例

```html
<!-- itemscopeを持つ祖先がある -->
<div itemscope>
  <span itemprop="name">アイテム内</span>
</div>

<!-- itemrefで参照されている -->
<div itemscope itemref="ref-name"></div>
<span id="ref-name" itemprop="name">itemrefで参照</span>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
