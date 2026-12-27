---
description: 子がプレゼンテーショナルになるロールの子孫要素にARIA属性が指定された場合に警告します。
---

# `no-aria-on-presentational-children`

子がプレゼンテーショナルになるロール（Children Presentational）の子孫要素にARIA属性が指定された場合に警告します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

子孫要素はアクセシビリティツリーから除外されますが、そのテキストは除外されません。

> However, the text content of any excluded descendants is included.

[WAI-ARIA §7.1 Excluding Elements from the Accessibility Tree](https://w3c.github.io/aria/#tree_exclusion)より引用

このテキストは、内容から名前や説明を計算するときに使われます。対象になるのは、内容から名前を得るロール（`button`、`checkbox`、`option`、`radio`、`switch`、`tab`など）を持つ祖先のアクセシブルな名前と、ロールに関係なく`aria-labelledby`や`aria-describedby`が参照する祖先のテキストです。次の属性は、子孫要素がこのテキストに提供する内容を変えるものであれば警告しません。

- `aria-hidden="true"`（`hidden`属性ですでに非表示になっている子孫要素を除く）
- 空でない`aria-label`（子孫要素が非表示の場合と、テキストフィールドなどの埋め込みコントロールの場合を除く。埋め込みコントロールの`aria-label`は計算で無視される）
- 要素を参照する`aria-labelledby`（そのテキスト自体を`aria-labelledby`のために収集している間を除く）
- `<img>`の`alt`や`<svg>`の`<title>`など、子孫要素の代替テキストを取り除く`role="none"`または`role="presentation"`

計算の対象に子孫要素が含まれない場合は警告します。祖先、または祖先との間にある要素が非表示の場合と、それらの要素に`aria-label`など、内容より優先される方法で名前が付けられている場合です。`video`や`iframe`など、中に書かれた内容をレンダリングしない要素の中にある場合も同じです。

ここでの祖先は、アクセシビリティツリー上の祖先です。`template`要素の内容は書かれた場所ではレンダリングされず、どこに挿入されるかをソースコードから判別できません。そのため、`template`要素の外にある要素は、その内容の要素の祖先とはみなしません。外側の要素のロールによって内容の要素が除外されることはなく、内容の要素のテキストが外側の要素の名前や説明に使われることもありません。宣言的シャドウルート（`<template shadowrootmode>`）の内容はホストの中にレンダリングされるため、ホストとその祖先が、内容の要素の祖先になります。

レンダリングされるまでロールが確定しない祖先（`<button role={props.role}>`、`<button role="button" {...props}>`、`<button {...props}>`）は、子がプレゼンテーショナルになるロールを持つとはみなさず、さらに上の祖先を確認します。

❌ 間違ったコード例

このボタンは`aria-label`から名前を得るので、その内容とアイコンの`aria-hidden`は名前に影響しません。

```html
<div role="img"><span aria-label="text"></span></div>
<button type="button" aria-label="Save"><svg aria-hidden="true"></svg></button>
```

✅ 正しいコード例

```html
<div role="img"><span>text</span></div>
<button type="button"><svg aria-hidden="true" focusable="false"></svg>Save</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
