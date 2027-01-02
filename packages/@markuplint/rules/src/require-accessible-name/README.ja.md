---
description: 要素にアクセシブルな名前がなければ警告します。
---

# `require-accessible-name`

要素にアクセシブルな名前がなければ警告します。ARIAロールをもつ要素は、名前が必要かどうかがロールによって異なります。

`type`が`color`、`date`、`datetime-local`、`file`、`month`、`password`、`time`、`week`の`input`には、対応するARIAロールがありません。これらもフォーム部品なので名前が必要です（[WCAG 4.1.2](https://waic.jp/translations/WCAG22/#name-role-value)）。

`label`が名前を付けるのは、その[labeled control](https://momdo.github.io/html/forms.html#labeled-control)だけです。`for`がある場合は、そのIDを持つ、ツリー順で最初の要素です。`for`がない場合は、`label`の中にある最初のラベル付け可能な要素です。`label`の中の2つ目のコントロールと、`for`が別の要素を参照する`label`の中のコントロールは、ほかに名前がなければ報告します。`label`がどのコントロールに名前を付けるかをソースコードから判別できない場合は、名前があるものとして扱います。`for`や`id`の値がレンダリングされるまで確定しない場合や、コントロールの前にコンポーネントがある場合が該当します。

`placeholder`と`aria-placeholder`が名前になるのは、`textarea`と、`placeholder`が適用されるテキスト入力型の`input`だけです。`checkbox`などの型の`input`には、別の名前が必要です。

要素が非表示かどうかは、アクセシビリティツリーに基づいて判定します。コントロールを囲む`label`は、コントロールが属するツリーの中で検索します。

表示されないテキストは、アクセシブルな名前に含めません。次の要素の内容が該当します。

- `aria-hidden="true"`や`hidden`を持つ要素
- `style`属性で`display: none`、`content-visibility: hidden`、`visibility: hidden`、`visibility: collapse`のいずれかを指定した要素と、`display`属性や`visibility`属性に同じ値を指定したSVGの要素
- `noscript`、`script`、`style`、`rp`と、`defs`、`symbol`、`metadata`など、レンダリングされないSVGの要素
- `open`のない`dialog`、`popover`を持つ要素、`open`のない`details`（`summary`は除く）
- `video`、`audio`、`iframe`、`meter`、`progress`と、値のある`data`属性を持つ`object`。その内容は、要素に対応していないブラウザや、`object`のリソースを表示できない場合のためのものです。`canvas`の内容は、アクセシビリティツリーで要素の代わりになるため、名前に含めます

見えない要素の中で`visibility: visible`を指定した要素は、表示されます。`label`、`legend`、`caption`、`figcaption`と、`aria-labelledby`が参照する要素は、それ自体が非表示でもテキストを読みます。

`style`属性に`display: block`などの`display`があれば、`hidden`を持つ要素、閉じた`dialog`、`popover`は表示されます。`open={x}`や`v-show`のように、表示されるかどうかがソースコードから判断できない要素は、表示されるものとして扱います。

`dialog`、`popover`、`details`は、あとから開けます。そのため、その中の要素も、表示されているときの名前で検査します。ページのスタイルシートは読まないので、閉じた`dialog`をスタイルシートで表示していても、閉じているものとして扱います。

[`datalist`](https://momdo.github.io/html/form-elements.html#the-datalist-element)とその中身は、レンダリングされません。ブラウザは`option`を入力候補として表示します。そのため、`datalist`とその中の要素は検査せず、中身は祖先のアクセシブルな名前に含めません。

`template`要素の内容は、書かれた場所にはレンダリングされず、どこに挿入されるかをソースコードから判別できません。そのため、次のように扱います。

- `template`要素の外にある`aria-hidden`や`hidden`は、内容の要素を非表示にしない
- `template`要素の外にある`label`は、内容のコントロールの名前にならない。ただし、宣言的シャドウルートの`shadowrootreferencetarget`がそのコントロールを参照する場合、ホストの`label`は名前になる（提案段階の仕様、[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)）
- 内容は、祖先のアクセシブルな名前に含めない

宣言的シャドウルートは、ホストがシャドウルートを持つことができ、`shadowrootmode`が`open`か`closed`である場合にホストへ付与され、ホストの中にレンダリングされます。この場合、ホストが非表示ならシャドウルートの要素も非表示です。また、内容から名前を計算するホストでは、シャドウルートの内容がホストの名前になります。シャドウルートとして付与されない`template`（`button`の中にあるものなど）は、名前に影響しません。付与されるかどうかをソースコードから判別できない場合、祖先は報告しません。

そのシャドウルートの`slot`では、名前（`slot`属性）で割り当てられたライトDOMの子が名前に含まれます。割り当てがなければ、`slot`自身の子が含まれます。どの`slot`にも割り当てられないライトDOMの子は、名前に含まれません。割り当てが不明な場合は報告しません。シャドウルートの外やフレームワークのコンポーネントの中にある`slot`、手動の割り当て、ライトDOMの子の中のテンプレート構文が該当します。

条件ブロック（Svelteの`{#if}`、Alpine.jsの`<template x-if>`、Vueの`v-if`・`v-else-if`・`v-else`・`v-for`を持つ要素）のどの分岐がレンダリングされるかは、ソースコードから判別できません。そのため、いずれかの分岐に名前があれば、名前があるものとして扱います。分岐の中にあるコンポーネントや式などの不明な内容は、ブロックの外にある場合と同じように扱います。どの分岐にも名前がない場合は報告します。

値がレンダリングされるまで確定しない属性があっても、要素に名前を与える可能性がなければ報告します。

- どの値でも要素に名前を与えない属性があっても報告する。`disabled={a}`、`button`の`type={a}`、テキスト入力欄やチェックボックスの`value={a}`、`aria-expanded={a}`、`data-a={b}`、`onClick={a}`、`key`、`ref`、`class`、`style`などが該当する
- `href`の値が不明な`a`は、リンクとして扱う。リンクになるときは名前が必要なため。`hidden`、`aria-hidden`、`inert`、`popover`の値が不明な要素は、その要素自身でも内容の中の要素でも、表示されるものとして扱う。ただし、テンプレート言語の`hidden="{{ a }}"`は、どの値でも属性が出力されるため、非表示として扱う
- フォームコントロールの`id`の値が不明な場合は報告しない。別のファイルの`label`が参照する可能性があるため（`<input id={id}>`）。`button`の`id`の場合は、`button`に`role`があるときと、参照する`label`が同じファイルにある可能性があるときだけ報告しない。後者は、`for`に一致する要素がほかにない`label`、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネント、不明な内容のいずれかがファイルにあるとき
- 名前を与える可能性がある属性（`title={a}`、`aria-label={a}`、`<input type="submit">`の`value={a}`）、スプレッド属性、その要素の属性として知られていない属性（Vueの独自のディレクティブ`v-foo="a"`など）がある場合は報告しない

内容が名前にならない要素では、不明な内容があっても報告します（ほかに名前がない`<select>{options}</select>`など）。

`aria-labelledby`の値がレンダリングされるまで確定しない場合（JSXの`aria-labelledby={id}`）は、参照先が不明なため報告しません。`aria-labelledby`のIDを持つ要素が同じツリーになくても、そのIDを持つ可能性がある要素がツリーにあれば報告しません。`id`をソースコードから判別できない要素（`<h2 id={x}>`、`<h2 {...props}>`）、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネント、不明な内容が該当します。詳しくは[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)を参照してください。空白だけの値は、空の値と同じように扱います。

コンポーネント自身がレンダリングする要素を`aria-labelledby`が参照する場合は、プリテンダーがその要素に宣言したテキストが名前になります。その要素の内容をプリテンダーが宣言していない場合は、名前が不明なため報告しません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<button>
  <span></span>
  <span></span>
  <span></span>
</button>
```

✅ 正しいコード例

```html
<button>
  <span class="visually-hidden">Menu</span>
  <span></span>
  <span></span>
  <span></span>
</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
