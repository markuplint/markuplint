---
description: 明示的なロールを持つ要素が必須の親コンテキストの外に配置された場合に警告します。
---

# `require-parent-role`

明示的なロールを持つ要素が必須の親コンテキストの外に配置された場合に警告します。

親は、アクセシビリティツリーに基づいて検索します。

- `template`要素の内容は、書かれた場所にはレンダリングされず、どこに挿入されるかをソースコードから判別できません。内容の最上位にある要素には検査する親がないため、報告しません。
- 宣言的シャドウルート（`<template shadowrootmode>`）の内容はホストの中にレンダリングされるため、内容の最上位にある要素の親はホストです。
- `slot`はアクセシビリティツリーに含まれません。`slot`のフォールバックコンテンツにある要素と、`slot`に割り当てられたライトDOMの子の親は、`slot`の親です。どの`slot`にも割り当てられないライトDOMの子はレンダリングされず、検査する親がないため、報告しません。割り当てが不明な場合（手動の割り当て、フレームワークのコンポーネントの`slot`）、親はホストです。
- フラグメント（JSXの`<>`、Astroの`<Fragment>`）と、フレームワークが要素として出力しない`template`（Vueの`<template v-if>`・`v-else-if`・`v-else`・`v-for`・`v-slot`）も、アクセシビリティツリーに含まれません。その中にある要素の親は、フラグメントや`template`の親です。Vueが要素として出力する`template`（ディレクティブのないもの、`v-show`を持つもの）は通常の要素です。

`aria-owns`属性が参照する要素は、DOMの親ではなく、`aria-owns`属性を持つ要素の子とみなします。次の参照は無効とみなします。

- 非表示の要素の`aria-owns`属性。その要素か祖先が、`aria-hidden="true"`や`hidden`を持つ場合と、`style`属性や、SVGの`display`属性・`visibility`属性で非表示になっている場合が該当します。閉じた`dialog`、`popover`、`details`はあとから開けるので、非表示とはみなしません
- すべてのユーザーに対して非表示の要素への参照（`aria-hidden`を除く、上と同じ条件）
- 先にある`aria-owns`属性がすでに挙げている要素への参照
- 循環の一部になる参照

[プリテンダー](/docs/guides/beyond-html#pretenders)が`contents`またはスロットのラッパー要素として宣言した要素は、コンポーネントのツリーにレンダリングされます。そのため、`aria-owns`属性で参照でき、その要素自身が`aria-owns`属性を持つこともできます。

要素自身のロールがレンダリングされるまで確定しない場合（`<li role={props.role}>`、`<li role="listitem" {...props}>`）は検査しません。

ロールがレンダリングされるまで確定しない祖先（`<div role={props.role}>`、`<div role="group" {...props}>`、`<div {...props}>`）は、必須の親の可能性も、コンテキストに影響しない祖先（`presentation`、`none`、ARIA 1.3では`generic`）の可能性もあります。祖先が要件を満たす可能性がある限り、その要素は報告しません。必須の親が連鎖（ARIA 1.3の`menu > group`）である場合も、不明な祖先が`menu`の可能性があるため、同じように扱います。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="option">item</div>
```

✅ 正しいコード例

```html
<div role="listbox"><div role="option">item</div></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
