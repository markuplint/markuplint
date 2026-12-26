---
description: aria-hiddenで非表示にされたサブツリー内に、フォーカス可能なインタラクティブ要素がある場合に警告します。
---

# `no-focusable-in-aria-hidden`

`aria-hidden`で非表示にされたサブツリー内に、フォーカス可能なインタラクティブ要素がある場合に警告します。

`aria-hidden`を持つ祖先は、アクセシビリティツリーに沿って検索します。`template`要素の内容は書かれた場所ではレンダリングされず、どこに挿入されるかもソースコードから判別できません。そのため、`template`要素の外にある`aria-hidden`は、その内容の要素には適用しません。宣言的シャドウルート（`<template shadowrootmode>`）の内容はホストの中にレンダリングされるため、ホストとその祖先の`aria-hidden`を適用します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div aria-hidden="true"><button>click</button></div>
```

✅ 正しいコード例

```html
<div aria-hidden="true"><span>text</span></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
