---
id: no-disallowed-ancestor
description: 要素が、コンテンツモデルで禁止されている祖先要素の子孫である場合、またはコンテンツモデルで許可されていない祖先要素を持つ場合に警告します。
---

# `no-disallowed-ancestor`

[HTML Living Standard](https://html.spec.whatwg.org/)に基づき、要素が、コンテンツモデルで明示的に禁止されている祖先要素（`forbiddenAncestors`）の子孫である場合、またはコンテンツモデルで許可されている祖先要素（`permittedAncestors`）以外を祖先に持つ場合に警告します。設定は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

親要素のコンテンツモデルが子要素を許可しているかどうかは、[`permitted-contents`](/docs/rules/permitted-contents)が検査します。このルールが対象とするのは、直接の子かどうかにかかわらず、特定の祖先要素の中のどこにも配置できない要素です。

`main`要素の祖先は、仕様が挙げる要素に限られます。

> 階層的に正しいmain要素は、祖先要素がhtml、body、div、アクセシブルな名前のないform、および自律カスタム要素に限定されるものである。各main要素は、階層的に正しいmain要素でなければならない。

[HTML Living Standard: main要素](https://momdo.github.io/html/grouping-content.html#the-main-element)より引用

コンポーネントは、カスタム要素として扱います。対応する[プリテンダー](/docs/guides/beyond-html#pretenders)があるコンポーネントは、プリテンダーで指定した要素として検査します。

`form`のアクセシブルな名前は、推奨のARIAバージョンに基づいて計算します。`form`が名前を持つかどうかをソースコードから判別できない場合、その中の`main`要素は報告しません。次の場合が該当します。

- `aria-label`や`title`の値が動的である（式やテンプレートタグ）
- `aria-labelledby`の参照先を特定できない（値が`aria-labelledby={id}`のように動的である、または`id`が動的な要素`<p id={id}>`を含むツリーで、どの要素にも一致しないトークンがある）
- `aria-labelledby`が、テキストを判別できない要素（プリテンダーで宣言した要素や、内容を判別できない要素）を参照している
- `aria-label`、`title`、`aria-labelledby`を、後ろにあるスプレッド属性が上書きする可能性がある。または、書かれていない`aria-labelledby`をスプレッド属性が設定する可能性がある
- `aria-label`、`title`、`aria-labelledby`が、`as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントのpropsで、コンポーネント自身が使用する可能性がある

コンポーネント自身がレンダリングする要素も、コンポーネントを使っている位置で検査し、その位置で報告します。たとえば、`Layout`が`<main>`をレンダリングする場合は、`<article><Layout /></article>`を報告します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

`template`要素の内容は、別のドキュメントフラグメントに属します。その中の要素はフラグメントの外に祖先を持たないため、検査は`template`要素で終了します。テンプレートエンジンやフレームワークが要素として出力しない`template`要素（Alpine.jsの`x-if`のように、内容をレンダリングするディレクティブを持つもの、またはVueの`<template v-if>`、`v-else-if`、`v-else`、`v-for`、`v-slot`）は、HTMLの`template`要素ではないため、無視してその祖先の検査を続けます。ReactとVueでは、それ以外の`template`要素（ディレクティブのないもの、またはVueの`v-show`を持つもの）は、子要素が文書の中にある通常の要素です。ほかの要素と同じように、さらに上の祖先まで検査します。

宣言的シャドウルート（`<template shadowrootmode>`）の内容も同様に、その中の要素だけを検査し、ホストやホストの祖先は対象にしません。コンテンツモデルの「祖先要素」は、DOMではシャドウツリーのホストを含みません（含むのは[シャドウを含む祖先](https://dom.spec.whatwg.org/#concept-shadow-including-ancestor)です）。そのため、`<article><div><template shadowrootmode="open"><main></main></template></div></article>`は報告しません。[`require-parent-role`](/docs/rules/require-parent-role)など、アクセシビリティツリーに関するルールは、そのツリーがフラットツリーから構築されるため、ホストも対象にします。

❌ 間違ったコード例

```html
<address>
  <div>
    <address>Nested address</address>
  </div>
</address>
```

```html
<section>
  <main>Main content</main>
</section>
```

```html
<form aria-label="Search">
  <main>Main content</main>
</form>
```

✅ 正しいコード例

```html
<address>Contact information</address>
```

```html
<body>
  <div>
    <main>Main content</main>
  </div>
</body>
```

```html
<x-layout>
  <main>Main content</main>
</x-layout>
```
