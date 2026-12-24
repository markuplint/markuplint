---
description: HTML要素のコンテンツモデルと構造的な制約を検証します。
---

# `permitted-contents`

[HTML Living Standard](https://momdo.github.io/html/)に基づき、HTML要素のコンテンツモデルと構造的な制約を検証します。[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)に設定値を持っています。

以下の場合に警告します:

- 親要素のコンテンツモデルで許可されていない子要素やテキストノードが存在する
- 非空テキストコンテンツが必要な要素が空またはホワイトスペースのみである（例: `<title>`、`label`属性のない`<option>`）

オプションに独自のルールを設けることができます。カスタム要素やVueなどのテンプレートエンジン上での要素関係を設定することで、構造を堅牢にできます。

関連するいくつかの構造的制約は別のルールに分かれています: 禁止された祖先要素の子孫として要素が出現する、またはコンテンツモデルが限定する祖先要素以外を祖先に持つのは[`no-disallowed-ancestor`](/docs/rules/no-disallowed-ancestor)の担当（例: `<address>`内の`<address>`、`<section>`内の`<main>`）、必須の祖先要素が存在しないのは[`require-ancestor`](/docs/rules/require-ancestor)の担当（例: `<map>`外の`<area>`）、兄弟要素間でユニークであるべき属性が重複しているのは[`no-duplicate-sibling-attr`](/docs/rules/no-duplicate-sibling-attr)の担当（例: 複数の`<track default>`）です。

要素に当てた設定は、その要素の中身についてのものです。報告された子要素を許すには、子要素ではなく、その親（`<ul><p></p></ul>`の`p`なら`ul`）に対してルールを無効にします。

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

<!-- 禁止された祖先: header要素はheaderやfooterの子孫として出現してはならない -->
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

ルールを設定したい対象の要素を配列で指定します。次の例はカスタム要素の`x-container`と`x-item`それぞれにルールを指定していることになります。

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

対象の要素（タグ）名を指定します。大文字小文字は区別しません。Vueのテンプレートでは、コンポーネントをどの表記でも参照できるため、`FooBar`は`<foo-bar>`や`<fooBar>`も表します。

#### `contents`

対象の許可する要素を配列で指定します。この配列の順番は**許可するコンテンツの順番**を意味します。（この配列に含まれないコンテンツは、すなわち**許可されないコンテンツ**になります）

`require`、`optional`、`oneOrMore`、`zeroOrMore`、`choice`の5つのいずれかのキーワードを使って定義します。

そのうち`require`、`optional`、`oneOrMore`、`zeroOrMore`は要素の個数を意味します。そのキーワードをキーとしてタグ名（もしくはテキストノードの場合 `#text`）を指定します。それぞれのキーワードを同時に指定できません。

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

任意個数の上限を `max` キーで指定できます。また、 `require` を指定するときには下限の `min` キーを設定できます。

組み合わせによっては、次の2つの指定は同じ意味となります。

```json
{ "optional": "tag", "max": 5 }
{ "zeroOrMore": "tag", "max": 5 }
```

---

`choice`キーワードは指定した配列に対して次の意味をもちます。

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

### [`pretenders`](/docs/guides/beyond-html#pretenders)オプションと併用したタグルール

[`pretenders`](/docs/guides/beyond-html#pretenders)設定によって要素がHTML要素にマッピングされている場合（たとえばJSXコンポーネント`<Breadcrumbs>`を`<nav>`として扱う場合）、このルールは要素を**2つの独立したパス**で検証します。

1. **Pretendedパス** — pretender先のHTMLコンテンツモデル（例: `<nav>`）に基づいて検証します。他のルールが要素を見るのと同じ方法で、従来の動作に一致します。
2. **Originパス** — コンポーネントの元の名前（ソースコードに現れる識別子）をキーにしたタグルールを宣言している場合、pretenderコンテキストを一時的に抑制した状態でそのルールを追加評価します。これにより子要素セレクターはコンポーネント名（例: `BreadcrumbList`）で一致し、pretender先の`<ol>`ではなく`<BreadcrumbList>`にマッチします。

Originパスは以下の**両方**の条件を満たすときのみ実行されます。

- 要素がpretenderマッピングを持つ（`pretenders`設定または`as`属性経由）**かつ**
- `permitted-contents`設定に`tag`がコンポーネントのソースレベル名と一致するエントリが存在する

ユーザーがコンポーネント名向けのタグルールを宣言していない場合、Originパスはスキップされ、ルールはこれまでと完全に同じ挙動を示します。既存の設定が影響を受けることはありません。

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

この設定により、ルールはコンポーネントレベルの構造（Originパス）**と**pretend先のHTMLコンテンツモデル（`<nav>`/`<ol>`/…）を同時に強制します。2つのパスは独立に違反を報告するため、両方のビューに違反する子ノードには複数の診断が付く場合があります。これは各視点からのエラーを作者が確認できるよう意図されたものです。

### `ignoreHasMutableChildren`オプションの設定

- 型: `boolean`
- 初期値: `true`

*Pug*のようなプリプロセッサ言語や*Vue*のようなコンポーネントライブラリにおけるミュータブルな子要素を含む場合、無視します。（_Pug_ も、*Vue*も、それぞれ[@markuplint/pug-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/pug-parser)や[@markuplint/vue-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/vue-parser)が必要です）

```pug
html
	// 本来であればhead要素にtitle要素が含まれないため警告されますが、includeのようなミュータブルな要素を含むため、無視されます。
	head
		include path/to/meta-list.pug
	body
		p lorem...
```

JSXの`<Meta />`のように、[pretender](/docs/guides/beyond-html#pretenders)が解決しなかったコンポーネントは、何を描画するのかがわからず、必須の要素を描画するかもしれません。pretenderが解決したコンポーネントは、それが表す要素として検査します。

解決されなかったコンポーネントを子に持つ要素を、ルールは丸ごと無視するわけではありません。コンポーネントを除いて残りを評価し、コンポーネントが描画するかもしれないもの（足りない子と、要素の順序）は報告しません。どのコンポーネントを描画しても正せない違反は報告します。コンテンツモデルのどの項目にも合わない要素（`<ul><Item /><div></div></ul>`の`<div>`）と、コンテンツモデルが許す数を超える要素です。

その要素にタグルールが書かれているときは、コンポーネントを書かれた名前で検査します。子の子孫が描画するものは、その要素の子ではないので、その要素をミュータブルにしません。

### 条件付きの子ノード

テンプレート言語のブロック(Svelteの`{#if}`、Pugの`if`と`case`)の分岐や`<template v-if>`の内容は、`evaluateConditionalChildNodes`が`true`でなければ、内容の分からない1つの子として扱います。有効にすると、それらが描画されうる場合をそれぞれ検査します。分岐の中身は一緒に描画され、`else`(または`default`)で終わる連鎖はいずれかの分岐を描画し、次の`if`は別の連鎖を始めます。Vueの`<template v-for>`は分岐ではありません。その本体は、`{#each}`ブロックの本体と同じく、上の要素の子です。

要素がどの深さにあっても許さないものは、どの分岐にも置けません。そのため、オプションが無効のときも`<template v-if>`の中のものを警告します。`<button><template v-if="a"><a href="/">b</a></template></button>`の`a`がその例です。

タグが中身と並んで書かれるテンプレート言語（EJSの`<% if (a) { %>`、`<?php if ($a): ?>`）には、このオプションは関係しません。[条件の分岐](/docs/guides/beyond-html#branches)はいつも読み、いずれかの分岐にある許されない子を報告します。

必須の子がないことは、オプションが無効のときは、どの分岐が描画されてもその子がない場合だけ警告します（子の中の条件が6個を超えるときは、どの分岐にもその子がない場合だけです）。有効のときは、その子がない描画のされ方が1つでもあれば警告します。ループは繰り返しのたびに別の分岐を描画しうるので、いずれかの分岐にある子は、あるものとみなします。`{xs.map(x => (x.a ? <dt /> : <dd />))}`には両方があります。

テキストだけを入れられる要素(`title`、`textarea`)の中にテンプレート言語が書き出すものはテキストなので、隣のテキストと合わせて1つの内容とみなします(`<title>{page} - Site</title>`)。

式の値も1つを選ぶものとして扱います。JSXとAstroの`{a ? <img /> : <img />}`は、2つの画像ではありません。配列の項目(`{[<img />, <img />]}`)は一緒に描画されます。

`v-if`・`v-else-if`・`v-else`の連鎖にある要素は、オプションの有無にかかわらず1つを選ぶものとして扱うため、`<caption v-if>`と`<caption v-else>`は2つのcaptionではありません。連鎖の間のコメントや空白は連鎖を終わらせません。連鎖が多い親(`v-if`と`v-else`の組が6組を超える)では、それ以降の連鎖の要素を書かれたとおり、すべて描画されるものとして読むため、その組の要素は両方が描画されるものとして警告されることがあります。

プリテンダーが解決したコンポーネントの既定のスロットに渡されるもの(`<template #default>`、`<template v-slot>`)は、コンポーネントの子です。名前のあるスロットや動的な名前のスロットは、コンポーネントが決めた位置に置かれ、マークアップからは分かりません。

### 条件分岐つき透過的要素の検出上限

`{#if}`/`{:else}` のような条件分岐を持つ透過的要素（`<a>`、`<ins>`、`<del>` など）が多数兄弟として並ぶ場合、このルールはそれらの分岐の直積を評価します。これが指数的に増えるのを防ぐため、直積にはキャップ（現在は `2^10 = 1024` パターン）が設けられています。このキャップを超えると—おおよそ**条件分岐つき透過的兄弟が11個以上**—すべての分岐をまとめる保守的な過剰近似にフォールバックします。これは誤検出（false positive）を生むことはありませんが、その構造に限り実際の違反を**見落とす**（false negative）可能性があります。

この上限は意図的なもので、実際のマークアップで到達することはまれです。ドキュメントが到達したかどうかを確認するには、デバッグロガーを有効にして実行してください。

```shell
DEBUG=ml-rules:content-model npx markuplint target.html
```

フォールバックが発動した要素ごとに `Transparent pattern cap exceeded` の行が出力されます。
