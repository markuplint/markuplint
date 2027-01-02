---
description: HTML要素のコンテンツモデルと構造的な制約を検証します。
---

# `permitted-contents`

[HTML Living Standard](https://momdo.github.io/html/)に基づき、HTML要素のコンテンツモデルと構造的な制約を検証します。コンテンツモデルの定義は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

`@markuplint/html-spec`が定義しているMathMLの要素は、[MathML 4のスキーマ](https://github.com/w3c/mathml-schema/tree/main/mathml4/rnc)と、[HTML Standardがその中で許可しているHTML要素](https://momdo.github.io/html/embedded-content-other.html#mathml)に基づいて検証します。

以下の場合に警告します。

- 親要素のコンテンツモデルで許可されていない子要素やテキストノードが存在する
- テキストが必要な要素が空、または空白だけである（例: `<title>`）

HTMLのパーサーは`<image>`を`img`にしますが、`<image>`と書くこと自体が構文エラーなので、`image`として報告します。`<img>`と書いてください。

カスタム要素や、Vueなどのテンプレートエンジンのコンポーネントについて、独自のコンテンツモデルを定義することもできます。HTML、SVG、MathMLの要素については、[中身をさらに制限](#limiting-the-contents-of-a-standard-element)できます。

関連する次の制約は、別のルールが検査します。

- [`no-disallowed-ancestor`](/docs/rules/no-disallowed-ancestor): 禁止された祖先要素の中に要素がある、またはコンテンツモデルが許可する祖先要素以外を祖先に持つ（例: `<address>`内の`<address>`、`<section>`内の`<main>`）
- [`require-ancestor`](/docs/rules/require-ancestor): 必須の祖先要素がない（例: `<map>`外の`<area>`）
- [`no-duplicate-sibling-attr`](/docs/rules/no-duplicate-sibling-attr): 兄弟要素間で一意でなければならない属性が、同じ種類の要素で重複している（例: 複数の`<track default>`）

要素に対する設定は、その要素の中身に適用されます。報告された子要素を許可するには、子要素ではなく、その親（`<ul><p></p></ul>`の`p`なら`ul`）に対してルールを無効にします。`<a>`や`<video>`のように、特定の要素をどの深さでも許可しない要素もあります。その場合は、許可していない要素（`<a href="/"><div><button></button></div></a>`の`button`なら`a`）に対して無効にします。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

<!-- prettier-ignore-start -->
```html
<ul>
	<div>許可されていないdiv要素</div>
</ul>
<ul>許可されていないテキストノード</ul>

<table>
	<thead><tr><th>ヘッダセル<th></tr></thead>
	<tfoot><tr><td>許可されていない順番のtfoot要素<td></tr></tfoot>
	<tbody><tr><td>ボディセル<td></tr></tbody>
</table>

<!-- headerのコンテンツモデルは、入れ子になったheaderを深さに関係なく許可しない -->
<header>
	<div>
		<header>許可されていないネストされたheader</header>
	</div>
</header>

<!-- button要素はインタラクティブコンテンツの子孫を許可しない。a[href]は、
     a要素自体がtransparentなコンテンツモデルであってもインタラクティブコンテンツになる -->
<button>
	<a href="/path"><span>許可されていないインタラクティブコンテンツ</span></a>
</button>
```
<!-- prettier-ignore-end -->

✅ 正しいコード例

<!-- prettier-ignore-start -->
```html
<ul>
	<li>リストアイテム</li>
	<li>リストアイテム</li>
</ul>

<table>
	<thead><tr><th>ヘッダセル<th></tr></thead>
	<tbody><tr><td>ボディセル<td></tr></tbody>
	<tfoot><tr><td>フッタセル<td></tr></tfoot>
</table>

<header>
	<nav>ナビゲーション</nav>
</header>

<button>
	<a>href属性がないため、インタラクティブコンテンツにならない</a>
</button>
```
<!-- prettier-ignore-end -->

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

---

## 詳細

### 値の設定

- 型: `Array`
- 省略可
- 初期値: `[]`

ルールを設定したい要素を配列で指定します。次の例では、カスタム要素の`x-container`と`x-item`にそれぞれルールを指定しています。

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": []
      },
      {
        "tag": "x-item",
        "contents": []
      }
    ]
  }
}
```

#### `tag`

- 型: `string`
- 省略不可

対象の要素（タグ）名を指定します。同じ名前のルールが複数ある場合は、最初のものを使います。

- HTMLと、HTMLを記述するテンプレート言語（Pug、EJS、PHPなど）では、大文字・小文字を区別しません。
- JSX、MDX、Vue、Svelte、Astroでは区別します。`Button`はコンポーネントの`<Button>`を表し、`<button>`は表しません。Vueのテンプレートでは、コンポーネントをどの表記でも参照できるため、`FooBar`は`<foo-bar>`や`<fooBar>`も表します。
- SVGやMathMLの要素は、名前（`g`）か、接頭辞をつけた名前（`svg:g`、`mml:mi`）で指定します。HTMLに同じ名前の要素がある場合、接頭辞のない名前はHTMLの要素を表します。`a`はHTMLの`<a>`、`svg:a`はSVGの`<a>`です。

これは`tag`だけの書き方です。`contents`に書く名前は[セレクタ](/docs/guides/selectors)です。`svg:path`ではなく、`path`や`svg|a`と書きます。カスタム要素とコンポーネントの名前は、ソースコードのとおりに書きます。それ以外の文字を含む名前は、エスケープしてください（`<motion.h1>`なら`motion\\.h1`）。

#### `contents`

許可する要素を配列で指定します。配列の順番は**許可するコンテンツの順番**を意味します。配列に含まれないコンテンツは**許可されません**。配列の代わりに`true`を指定するとすべてのコンテンツを許可し、`false`を指定するとどのコンテンツも許可しません。

各項目は、`require`、`optional`、`oneOrMore`、`zeroOrMore`、`choice`、`transparent`の6つのキーワードのいずれかを使って定義します。

そのうち`require`、`optional`、`oneOrMore`、`zeroOrMore`は要素の個数を表します。キーワードをキーにして、タグ名（テキストノードの場合は`#text`）を指定します。値には、タグ名の配列（いずれかを許可）や、項目の配列（まとめて繰り返すグループ）も指定できます。1つの項目に複数のキーワードは指定できません。

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [
          { "require": "x-item" },
          { "optional": "y-item" },
          { "oneOrMore": "z-item" },
          { "zeroOrMore": "#text" },
          // ❌ キーワードの同時の指定はできない
          {
            "require": "x-item",
            "optional": "y-item"
          }
        ]
      }
    ]
  }
}
```

| キーワード   | 意味          |
| ------------ | ------------- |
| `require`    | 必ず1個必要   |
| `optional`   | 0個か1個      |
| `oneOrMore`  | 1個かそれ以上 |
| `zeroOrMore` | 0個かそれ以上 |

個数の上限を`max`キーで指定できます。`require`を指定するときは、下限も`min`キーで指定できます。

組み合わせによっては同じ意味になります。次の2つは同じ意味です。

```json
{ "optional": "tag", "max": 5 }
{ "zeroOrMore": "tag", "max": 5 }
```

---

`choice`キーワードは、指定した配列に対して次の意味を持ちます。

| キーワード | 意味        |
| ---------- | ----------- |
| `choice`   | いずれか1つ |

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [
          {
            "choice": [{ "oneOrMore": "x-item" }, { "oneOrMore": "y-item" }]
          }
        ]
      }
    ]
  }
}
```

選択肢には、項目を1つ、または順番に並べた項目の配列を指定します（例: `{ "choice": [[{ "require": "x-title" }, { "require": "x-item" }], { "oneOrMore": "y-item" }] }`）。

---

`transparent`キーワードを指定すると、HTMLの`<a>`や`<ins>`と同じように、要素が[トランスペアレント](https://momdo.github.io/html/dom.html#transparent-content-models)になります。ほかの項目に当てはまらない子は、その外側の要素の子としても検査します。値には、それらの子が一致しなければならないセレクタを指定します。すべて許可する場合は`*`を指定します。

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [{ "zeroOrMore": "x-header" }, { "transparent": ":not(b)" }]
      }
    ]
  }
}
```

`choice`の中では、ほかの選択肢がすべての子に当てはまらない場合だけ、要素をトランスペアレントとして扱います。

次の場合、`transparent`の項目は検査せず、どの子も許可します。繰り返せるグループの中にある場合（`{ "oneOrMore": [{ "transparent": ":not(b)" }] }`）と、`transparent`を含む`choice`の組み合わせが64通りを超える場合です。

#### `conditional`

- 型: `Array`
- 省略可

セレクタに一致する要素だけ、`contents`を変えます。セレクタは`condition`に指定します。`condition`が最初に一致した項目の`contents`を、タグルールの`contents`の代わりに使います。

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-list",
        "contents": [{ "oneOrMore": "x-item" }],
        "conditional": [{ "condition": "[empty]", "contents": [{ "require": "x-message" }] }]
      }
    ]
  }
}
```

要素が`condition`に一致するかどうかをソースコードから判別できない場合（[静的に判定できないセレクタ](/docs/guides/selectors#selectors-that-the-markup-does-not-decide)）は、どちらの場合にも許可されないコンテンツだけを報告します。

### 標準の要素の中身を制限する {#limiting-the-contents-of-a-standard-element}

HTML、SVG、MathMLの要素に対するタグルールは、仕様のコンテンツモデルに加えて検査します。できるのは、中身をさらに制限することだけです。仕様が許可しないものを許可することはできません。許可するには、その要素に対してこのルールを無効にします。その場合、タグルールも無効になります。

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "header",
        "contents": [{ "require": "h1" }, { "zeroOrMore": ["p", "nav"] }]
      }
    ]
  }
}
```

この設定では、`<header>`は`<h1>`で始まらなければならず、そのあとには`<p>`と`<nav>`だけを置けます。

- HTMLでは、タグを省略した要素をパーサーが補うため、その要素も検査の対象です。`<table><tr>…</tr></table>`の`<table>`の子は、`<tr>`ではなく`<tbody>`です。JSX、Vue、Svelte、Astro、Pugでは`<tr>`です。
- `<template shadowrootmode>`は子として扱いません。その中身は要素のシャドウツリーです。`contents`に`template`と書いたルールだけが検査します。
- `<ins>`のようなトランスペアレントな要素を許可するには、その要素も指定します。その場合、中にあるものも検査します。`{ "zeroOrMore": ["h1", "ins"] }`なら、`<header><ins><h1></h1></ins></header>`は許可され、`<ins>`の中の`<p>`は許可されません。中にある要素は、必須の要素としては数えません。
- `transparent`の項目があると、その外側の要素に対するタグルールがあれば、そのルールで中身も検査します。仕様による検査では、トランスペアレントな要素とはみなしません。
- 対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントは、ほかのタグルールと同じく、名前で検査します。レンダリングするまで名前がわからない要素（Vueの`<component :is="tag">`など）も同じです。要素に置けるものの名前も指定してください。
- `<script>`と`<style>`の中身は、SVGのものを除いて検査しません。

### [`pretenders`](/docs/guides/beyond-html#pretenders)オプションと併用したタグルール {#tag-rules-with-the-pretenders-option}

[`pretenders`](/docs/guides/beyond-html#pretenders)設定によって要素がHTML要素にマッピングされている場合（たとえばJSXコンポーネントの`<Breadcrumbs>`を`<nav>`として扱う場合）、このルールは要素を次の2通りで検査します。

1. HTML要素としての検査。マッピング先の要素（例: `<nav>`）のHTMLコンテンツモデルに基づいて検査します。ほかのルールも、すべてこの方法で要素を扱います。`nav`に対するタグルールがある場合は、そのルールでも検査します。タグルールの中では、子のコンポーネントはどちらの名前でも一致します。たとえば`BreadcrumbList`も`ol`も`<BreadcrumbList>`に一致します。ただし、プリテンダーのあるコンポーネントの名前に対するルール（2つ目の検査）は除きます。
2. コンポーネント名による検査。コンポーネントの元の名前（ソースコードに書かれている名前）に対するタグルールがある場合は、そのルールでも検査します。このとき子要素もコンポーネント名で照合します。たとえば`BreadcrumbList`は、マッピング先の`<ol>`ではなく`<BreadcrumbList>`に一致します。`condition`も、ソースコードに書かれているコンポーネントについて判定します。`[title]`が一致するのは、コンポーネントに`title`属性が書かれているときだけです。プリテンダーだけが加える属性には一致しません。コンポーネントの中にある要素は、`condition`ではどちらの名前でも一致します。中に`<BreadcrumbList>`があれば、`:has(ol)`も`:has(BreadcrumbList)`も一致します。

2つ目の検査は、次の条件を**両方**満たすときだけ実行されます。

- 要素がHTML要素にマッピングされている（`pretenders`設定または`as`属性による）
- `permitted-contents`設定に、`tag`がソースコードに書かれているコンポーネント名と一致する項目がある

コンポーネント名に対するタグルールがない場合は、1つ目の検査だけを実行します。

```json class=config
{
  "pretenders": [
    { "selector": "Breadcrumbs", "as": "nav" },
    { "selector": "BreadcrumbsLabel", "as": "span" },
    { "selector": "BreadcrumbList", "as": "ol" },
    { "selector": "BreadcrumbItem", "as": "li" },
    { "selector": "BreadcrumbLink", "as": "a" }
  ],
  "rules": {
    "permitted-contents": [
      {
        "tag": "Breadcrumbs",
        "contents": [{ "optional": "BreadcrumbsLabel" }, { "require": "BreadcrumbList" }]
      },
      { "tag": "BreadcrumbList", "contents": [{ "oneOrMore": "BreadcrumbItem" }] },
      { "tag": "BreadcrumbItem", "contents": [{ "require": "BreadcrumbLink" }] },
      { "tag": "BreadcrumbLink", "contents": [{ "require": "#text" }] }
    ]
  }
}
```

この設定では、コンポーネントの構造と、マッピング先のHTMLコンテンツモデル（`<nav>`、`<ol>`など）の両方を検査します。2つの検査は独立に違反を報告するため、両方に違反する子ノードには複数の違反が報告されます（メッセージが同じ場合は1つです）。これは、それぞれの問題を個別に確認できるようにするための仕様です。

### `ignoreHasMutableChildren`オプションの設定

- 型: `boolean`
- 初期値: `true`

Pugのようなプリプロセッサ言語や、Vueのようなコンポーネントライブラリで、ミュータブルな子要素を含む要素を無視します。（PugとVueには、それぞれ[@markuplint/pug-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/pug-parser)と[@markuplint/vue-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/vue-parser)が必要です）

```pug
html
	// 本来であればhead要素にtitle要素が含まれないため警告されますが、includeのようなミュータブルな要素を含むため、無視されます。
	head
		include path/to/meta-list.pug
	body
		p lorem...
```

JSXの`<Meta />`のように、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントは、何をレンダリングするかが不明で、必須の要素をレンダリングする可能性があります。対応するプリテンダーがあるコンポーネントは、マッピング先の要素として検査します。

対応するプリテンダーがないコンポーネントを子に持つ要素も検査します。コンポーネントを除いた残りを検査し、子要素の不足と順序については、コンポーネントが不足分をレンダリングする可能性があるため報告しません。コンポーネントが何をレンダリングしても解消されない違反は報告します。コンテンツモデルがまったく許可しない要素（`<ul><Item /><div></div></ul>`の`<div>`）と、コンテンツモデルが許可する数を超える要素です。

一方、タグルールは、このようなコンポーネントをソースコードに書かれている名前で検査します。コンポーネント自身のタグルールに`transparent`の項目がある場合、その中身はどちらの検査でも対象になります。子の子孫がレンダリングするものはその要素の子ではないため、その要素をミュータブルとはみなしません。

### 条件付きの子ノード

デフォルトでは、テンプレート言語のブロック（Svelteの`{#if}`、Pugの`if`と`case`）の分岐と、`<template v-if>`の内容にある違反を、どうレンダリングされても避けられない場合だけ報告します。`evaluateConditionalChildNodes`を`true`にすると、レンダリングされうるすべての場合を検査します。1つの分岐にあるノードは一緒にレンダリングされます。`else`（または`default`）で終わる連鎖では、分岐のいずれか1つがレンダリングされます。次の`if`からは別の連鎖です。Vueの`<template v-for>`は分岐ではありません。その内容は、`{#each}`ブロックの内容と同じく、上の要素の子です。

深さに関係なく要素が許可しないコンテンツは、どの分岐でも許可されません。そのため、オプションが無効のときも`<template v-if>`の中を検査して報告します。`<button><template v-if="a"><a href="/">b</a></template></button>`の`a`がその例です。

タグをコンテンツと並べて書くテンプレート言語（EJSの`<% if (a) { %>`、PHPの`<?php if ($a): ?>`）には、このオプションは影響しません。[条件の分岐](/docs/guides/beyond-html#branches)を常に検査し、いずれかの分岐にある許可されない子を報告します。

オプションが無効のとき、ブロックの分岐や`<template v-if>`の中にある許可されない子は、分岐がどうレンダリングされてもそのような子がある場合だけ報告します。`<ul>{#if a}<p>a</p>{:else}<p>b</p>{/if}</ul>`では、両方の`<p>`を報告します。正しくなる場合が1つでもあるときと、子の中の分岐のレンダリングされ方が64通りを超えるときは報告しません。許可される子でも、数が多すぎる場合が1つでもあれば報告します。`<figure>{#if a}<figcaption>a</figcaption>{/if}<img /><figcaption>b</figcaption></figure>`の2つ目の`<figcaption>`がその例です。

必須の子も同じように、どの分岐がレンダリングされてもない場合だけ、不足を報告します（分岐のレンダリングされ方が64通りを超えるときは、どの分岐にもその子がない場合だけです）。オプションが有効のときは、レンダリングされうる場合のうち1つでもその子がなければ報告します。ループは繰り返しのたびに別の分岐をレンダリングする可能性があるため、いずれかの分岐にある子は不足とみなしません。`{xs.map(x => (x.a ? <dt /> : <dd />))}`には両方があります。

ループは、中身を1回以上レンダリングするものとして扱います。書かれたままの要素数をコンテンツモデルが受け付けなくても、繰り返しの回数によって受け付ける数になる場合は報告しません。スクリプトを2つ1組で受け付ける`<mmultiscripts>`では、`<mi>x</mi>{xs.map(x => <mn>{x}</mn>)}`は報告せず、`<mi>x</mi><mn>1</mn>{xs.map(x => (<><mn>{x}</mn><mn>{x}</mn></>))}`は報告します。

テキストだけを許可する要素（`title`、`textarea`）の中にテンプレート言語が出力するものは、テキストです。隣のテキストと合わせて1つのコンテンツとみなします（`<title>{page} - Site</title>`）。

式の値は、いずれか1つだけがレンダリングされます。そのため、JSXとAstroの`{a ? <img /> : <img />}`は、2つの画像とはみなしません。配列の項目（`{[<img />, <img />]}`）は一緒にレンダリングされます。

`v-if`・`v-else-if`・`v-else`の連鎖にある要素は、オプションの設定に関係なく、いずれか1つだけがレンダリングされるものとして扱います。そのため、`<caption v-if>`と`<caption v-else>`は2つの`caption`とはみなしません。間にコメントや空白があっても、連鎖は途切れません。親要素の中に`v-if`と`v-else`の組が7組以上ある場合、7組目以降の連鎖の要素は、すべてレンダリングされるものとして扱います。そのため、その組の両方の要素が報告されることがあります。

対応するプリテンダーがあるコンポーネントのデフォルトスロットに渡した内容（`<template #default>`、`<template v-slot>`）は、コンポーネントの子です。名前付きスロットや動的な名前のスロットの位置はコンポーネントが決定するため、ソースコードからは判別できません。

### 条件分岐つき透過的要素の検出上限

`{#if}`/`{:else}`のような条件分岐を持つ透過的要素（`<a>`、`<ins>`、`<del>`など）が兄弟として多数並ぶ場合、このルールは分岐のすべての組み合わせを検査します。組み合わせの数は指数的に増えるため、`2^10 = 1024`通りを上限としています。親要素の直下にある分岐と、入れ子になった透過的要素の中の分岐も、この数に含まれます。上限を超えると（目安は**条件分岐を持つ透過的要素の兄弟が11個以上**）、すべての分岐をまとめて検査します。この場合に誤検出は起きませんが、その構造にある実際の違反を見落とす可能性があります。

実際のマークアップがこの上限に達することはまれです。ドキュメントが上限に達したかどうかを確認するには、デバッグロガーを有効にして実行してください。

```shell
DEBUG=ml-rules:content-model npx markuplint target.html
```

上限を超えた要素ごとに`Transparent pattern cap exceeded`の行が出力されます。
