# HTML以外で使う

Markuplintは、パーサープラグインとスペックプラグインを使うことで、JSX、Vue、Svelte、Pug、PHPなど、HTML以外の構文もリントできます。

## プラグインのインストール

パッケージマネージャーで**パーサープラグイン**をインストールします。

```shell npm2yarn
npm install -D @markuplint/pug-parser
```

HTMLを含むタグ付きテンプレートリテラル（[lit-html](https://lit.dev/)など）を使う場合は、**タグ付きテンプレートリテラルパーサー**をインストールします。

```shell npm2yarn
npm install -D @markuplint/tagged-template-literal-parser
```

構文に独自の仕様がある場合は、パーサープラグインと一緒に**スペックプラグイン**をインストールする必要があります。

```shell npm2yarn
npm install -D @markuplint/jsx-parser @markuplint/react-spec
```

```shell npm2yarn
npm install -D @markuplint/vue-parser @markuplint/vue-spec
```

### サポートしている構文 {#supported-syntaxes}

| テンプレートエンジンまたは構文                                                             | バージョン                                                                                                          | パーサー                                     | スペック                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------- |
| [**JSX**](https://react.dev/learn/writing-markup-with-jsx)                                 | React 19（18以前は[`@markuplint/react-spec/react-18`](https://www.npmjs.com/package/@markuplint/react-spec)を使用） | `@markuplint/jsx-parser`                     | `@markuplint/react-spec`  |
| [**Vue**](https://vuejs.org/)                                                              | 3                                                                                                                   | `@markuplint/vue-parser`                     | `@markuplint/vue-spec`    |
| [**Svelte**](https://svelte.dev/)                                                          | 5（レガシーモードを含む）                                                                                           | `@markuplint/svelte-parser`                  | `@markuplint/svelte-spec` |
| [**SvelteKit**](https://kit.svelte.dev/)                                                   | 1、2、3                                                                                                             | `@markuplint/svelte-parser/kit`              | -                         |
| [**Astro**](https://astro.build/)                                                          | 7                                                                                                                   | `@markuplint/astro-parser`                   | -                         |
| [**Alpine.js**](https://alpinejs.dev)                                                      | 3                                                                                                                   | `@markuplint/alpine-parser`                  | `@markuplint/alpine-spec` |
| [**HTMX**](https://htmx.org)                                                               | 2                                                                                                                   | -                                            | `@markuplint/htmx-spec`   |
| [**タグ付きテンプレートリテラル**](https://lit.dev/)（lit-html等）                         | -                                                                                                                   | `@markuplint/tagged-template-literal-parser` | -                         |
| [**Markdown**](https://commonmark.org/)                                                    | -                                                                                                                   | `@markuplint/markdown-parser`                | -                         |
| [**MDX**](https://mdxjs.com/)                                                              | 2、3                                                                                                                | `@markuplint/mdx-parser`                     | `@markuplint/react-spec`  |
| [**Pug**](https://pugjs.org/)                                                              | 3                                                                                                                   | `@markuplint/pug-parser`                     | -                         |
| [**PHP**](https://www.php.net/)                                                            | -                                                                                                                   | `@markuplint/php-parser`                     | -                         |
| [**Smarty**](https://www.smarty.net/)                                                      | -                                                                                                                   | `@markuplint/smarty-parser`                  | -                         |
| [**eRuby**](https://docs.ruby-lang.org/en/master/ERB.html)                                 | -                                                                                                                   | `@markuplint/erb-parser`                     | -                         |
| [**EJS**](https://ejs.co/)                                                                 | -                                                                                                                   | `@markuplint/ejs-parser`                     | -                         |
| [**Mustache**](https://mustache.github.io/) or [**Handlebars**](https://handlebarsjs.com/) | -                                                                                                                   | `@markuplint/mustache-parser`                | -                         |
| [**Nunjucks**](https://mozilla.github.io/nunjucks/)                                        | -                                                                                                                   | `@markuplint/nunjucks-parser`                | -                         |
| [**Liquid**](https://liquidjs.com/)                                                        | -                                                                                                                   | `@markuplint/liquid-parser`                  | -                         |

表にないバージョンは、検査できるファイルがあっても[未対応](/community/support-policy#bugs-and-unsupported)です。`-`は、特定のバージョンを対象にしていない構文です。

JSXの構文には、Preact、SolidJS、QwikなどのJSXを使うどのフレームワークでも対応しています。属性やイベントの名前など、Reactと異なる部分は未対応です（[#5681](https://github.com/markuplint/markuplint/issues/5681)）。

:::note

`@markuplint/html-parser`というパッケージが存在しますが、コアパッケージに含まれており、インストールや設定ファイルへの指定は必要ありません。

:::

:::note

`@markuplint/jsx-parser`と`@markuplint/tagged-template-literal-parser`はネイティブコードで動作します。macOS、Windows、Linuxのx64とarm64のものが一緒にインストールされます。読み込めないときや、それ以外の環境については[FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)を参照してください。

:::

### テンプレート言語で検査できること {#template-languages}

PHP、Smarty、eRuby、EJS、Mustache、Handlebars、Nunjucks、Liquidのタグは、属性の一部、複数の要素、終了タグだけなど、どのようなものでも出力できます。何も出力しない場合があります。何を出力するかは値や別のファイルによって決まりますが、Markuplintはテンプレートを実行しません。ファイルに書かれているマークアップを解析し、タグの出力は、その場所にある不明な内容として扱います。

そのため、正しく検査できるのは、タグの出力がなくてもファイルの中のマークアップが完結しているテンプレートです。完結していない書き方には際限がなく、ソースコードだけではその意図を判別できません。以下は代表的な例です。Nunjucksで書いていますが、ほかの言語でも同じように扱われます。

#### ✅ 検査できるコード

| コード                                                                   | 扱い                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `<p class="a {{ b }}">`、`<p class={{ b }}>`                             | 属性の値を不明とみなします。                                             |
| `<p {{ attrs }}>`、`<p data-{{ name }}="a">`                             | 書かれていない属性を持つ可能性がある要素とみなします。                   |
| `<h{{ level }}>…</h{{ level }}>`、`<{{ tag }} {{ attrs }}>…</{{ tag }}>` | 要素の名前を不明とみなします。中の要素は検査します。                     |
| `<div>{{ content }}</div>`                                               | 要素の内容を不明とみなします。                                           |
| `{% if a %}<div class="b">{% else %}<div>{% endif %}…</div>`             | 分岐を1つずつ検査します。[条件と繰り返し](#branches)を参照してください。 |

#### ⚠️ 検査されないコード

次のコードは、問題があっても何も報告されません。1つ目はソースコードに答えがないため、[検出できないこと](/community/support-policy#bugs-and-unsupported)です。残りの1つは未対応です（[#5668](https://github.com/markuplint/markuplint/issues/5668)）。

| コード                                                                           | 理由                                                                                                         |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `</{{ tag }}>`のない`<{{ tag }} class="a">`                                      | テキストとして扱われます。同じ名前の終了タグがないと、文章の中の小なり記号（`a <{{ b }}`）と区別できません。 |
| `<{% if a %}a{% else %}span{% endif %}>…</{% if a %}a{% else %}span{% endif %}>` | 分岐がタグの名前を決めているため、テキストとして扱われます。代わりに、分岐ごとにタグ全体を書いてください。   |

#### ❌ 出力が正しくても報告されることがあるコード

次のコードも、答えがタグの出力や別のファイルにあるため、検出できないことです。最後の2つだけは未対応です（[#5668](https://github.com/markuplint/markuplint/issues/5668)）。

| コード                                                                             | 報告の内容                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<html lang="en">{{ head }}<p>…</p></body></html>`                                 | `{{ head }}`が`<head>…</head><body>`を出力する場合でも、`head`要素に`title`がないと報告されます。                                                                                                                      |
| `<body><main>`で終わるファイルと、それを閉じる別のファイル                         | 前者は要素が閉じられていないこと、後者は終了タグに対応する開始タグがないことが報告されます。                                                                                                                           |
| `<div>{{ open }}…</section></div>`                                                 | `{{ open }}`が`<section>`を出力する場合でも、`</section>`に対応する開始タグがないと報告されます。                                                                                                                      |
| `<p class="a{{ b }} id="c">`                                                       | `{{ b }}`が閉じる引用符を出力する場合でも、`c"`という属性はないと報告されます。                                                                                                                                        |
| `<ul {% if a %}class="b">{% else %}id="c">{% endif %}…</ul>`                       | もう一方の分岐の属性（`id="c"`）が、テキストを含められない`ul`の中のテキストとして報告されます。開始タグが最初の`>`で終わるためです。テキストを含められる要素では、何も報告されません。`>`は条件の後に書いてください。 |
| `<svg><text><![CDATA[a{% if b %}c]]>{% else %}<b>d</b>]]>{% endif %}</text></svg>` | `</text>`と`</svg>`に対応する開始タグがないと報告されます。CDATAセクションが最初の`]]>`で終わり、要素として扱われる`<b>`が`svg`を終わらせるためです。                                                                  |

できるだけ、開始タグと終了タグをタグの出力に頼らず、同じファイルの中で書いてください。それが難しい場合は、合わないルールを対象のファイルだけ無効にしてください。

```json class=config
{
  "overrideMode": "merge",
  "overrides": {
    "./partials/**/*": {
      "rules": {
        "no-orphaned-end-tag": false,
        "no-unclosed-element-at-eof": false
      }
    }
  }
}
```

このような書き方の例は、Issue [#240](https://github.com/markuplint/markuplint/issues/240)に集めています。

### テンプレート言語の条件と繰り返し {#branches}

PHP、Smarty、eRuby、EJS、Mustache、Handlebars、Nunjucks、Liquidでは、条件や繰り返しのタグを、対象のマークアップと並べて書きます。Markuplintは、ソースコードの各部分がどの分岐に属するかを解析し、レンダリング時と同じように、分岐を1つずつ検査します。

<!-- prettier-ignore -->
```php
<?php if ($wide): ?>
  <div id="main" class="wide">
<?php else: ?>
  <div id="main">
<?php endif; ?>
    <p <?php if ($note): ?> class="note" <?php endif; ?>>text</p>
  </div>
```

- 1つの文（`if`文など）の別々の分岐にあるものは、一緒にレンダリングされません。そのため、上の`id`は重複ではありません。
- 開始タグや終了タグを、分岐ごとに書けます。文の後に続くものは、最後の分岐の要素の中にあるものとして扱われます。
- 属性も分岐の中に書けます。条件のタグとの間には空白を入れてください。`<p <?php if ($note): ?>class="note"<?php endif; ?>>`は、属性を判別できない要素として扱われます。
- 開始タグと終了タグを、別々の文に書けます。条件の書き方が同じか、一方がもう一方の否定であれば、対になるタグとして扱われます。`<?php if ($a): ?><div><?php endif; ?>…<?php if ($a): ?></div><?php endif; ?>`がその例です。

次の2つの場合は、正しく扱えません。

- **未対応**（[#5669](https://github.com/markuplint/markuplint/issues/5669)）: 上の場合を除いて、条件どうしは比較されません。`<?php if ($a): ?>…<?php endif; ?><?php if (!$a): ?>…<?php endif; ?>`は、両方がレンダリングされる可能性のある2つの文とみなされます。`else`を使った1つの文で書いてください。例外はMustacheの`{{#a}}…{{/a}}{{^a}}…{{/a}}`で、この言語の`else`にあたるため、1つの文として扱われます。
- **検出できないこと**: 文として解析されるのは、そのタグがすべてファイルの中にあり、どれもMarkuplintが対応しているタグである場合だけです。それ以外の文（プロジェクト独自のタグやヘルパー、テンプレートを受け取る関数）の中身は、どこでレンダリングされるか、またはレンダリングされるかどうかを判別できません。中身は検査しますが、[文を囲む要素との関係は検査しません](#what-the-rules-read)。Handlebarsのヘルパーは、`{{else}}`があれば、分岐のある文として扱われます。

### コンポーネントの最上位にあるSVG {#svg-root}

コンポーネントのファイルからは、そのコンポーネントがどこで使われるかはわかりません。JSX、Vue、Svelte、Astroでは、SVGにしかない要素（`g`や`path`など）がコンポーネントの最上位にあるとき、SVGの要素として扱います。属性は`<svg>`の中と同じように検査されます。隣にHTMLの要素があるときは、HTMLの要素として扱います。

## プラグインの適用

[設定ファイル](/docs/configuration)の`parser`プロパティに適用するプラグインを指定します。また、スペックが存在する場合は`specs`プロパティにも追加します。`parser`プロパティのキーに対象ファイル名を特定できる正規表現を設定します。

```json class=config title="Reactで使う"
{
  "parser": {
    "\\.jsx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.jsx$": "@markuplint/react-spec"
  }
}
```

```json class=config title="Vueで使う"
{
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

```json class=config title="lit-htmlで使う"
{
  "parser": {
    "\\.ts$": "@markuplint/tagged-template-literal-parser"
  }
}
```

```json class=config title="Markdownで使う"
{
  "parser": {
    "\\.md$": "@markuplint/markdown-parser"
  }
}
```

```json class=config title="MDXで使う"
{
  "parser": {
    "\\.mdx$": "@markuplint/mdx-parser"
  },
  "specs": {
    "\\.mdx$": "@markuplint/react-spec"
  }
}
```

詳しくは、[`parser`](/docs/configuration/properties#parser)と[`specs`](/docs/configuration/properties#specs)の説明をご覧ください。

### なぜスペックプラグインが必要なのですか {#why-need-the-spec-plugins}

例えば、ネイティブのHTML要素には`key`属性は存在しませんが、ReactやVueではよく使われます。`@markuplint/react-spec`や`@markuplint/vue-spec`などのスペックプラグインは、こうしたフレームワーク固有の属性をMarkuplintに追加します。

```js
const Component = ({ list }) => {
  return (
    <ul>
      {list.map(item => (
        <li key={item.key}>{item.text}</li>
      ))}
    </ul>
  );
};
```

```html
<template>
  <ul>
    <li v-for="item in list" :key="item.key">{{ item.text }}</li>
  </ul>
</template>
```

スペックプラグインには、これ以外のフレームワーク固有の属性やディレクティブも定義されています。

## プリテンダー（偽装機能） {#pretenders}

ReactやVueなどのカスタムコンポーネントは、実際に何をレンダリングするかをMarkuplintが判別できないため、HTML要素として評価できません。これは、[`permitted-contents`](/docs/rules/permitted-contents)のようなコンテンツモデルにもとづくルールに影響します。例えば、`<button>`要素をレンダリングする`<Button>`コンポーネントは、未知の要素として扱われます。そのため、`<a><Button /></a>`（インタラクティブコンテンツの中にインタラクティブコンテンツ）のような不正なネストが検出されません。

:::note[適用範囲]
プリテンダーの対象は、カスタムコンポーネントだけです。Web Components、JSX・Vue・Svelteなどのコンポーネント、HTMLファイルに書かれた、仕様データにない名前の要素が該当します。標準のHTML要素、SVG要素、MathML要素（`<button>`、`<h1>`など）を指定しても適用されません。適用すると、非推奨、ARIA、ブラウザサポートについてのルールが、警告なしに元のタグを検査しなくなるためです。Vueのドキュメントでは、どのタグが標準かはVue自身のネイティブタグのリストで決まります。そのため、`<marquee>`や`<search>`は、同名のコンポーネントがインポートまたは登録されていればコンポーネントとして扱われます。
:::

<!-- prettier-ignore -->
```jsx
<List>{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
</List>
```

**プリテンダー**は、各コンポーネントがどの要素をレンダリングするかをMarkuplintに指定する機能です。これにより、コンポーネントをHTML要素として評価できます。

### 手動設定

コンポーネントにマッチする[セレクタ](./selectors)と、コンポーネントがレンダリングする要素を手動で指定できます。

```json class=config
{
  "pretenders": [
    {
      "selector": "List",
      "as": "ul"
    },
    {
      "selector": "Item",
      "as": "li"
    }
  ]
}
```

<!-- prettier-ignore -->
```jsx
<List>{/* <ul>として評価 */}
  <Item />{/* <li>として評価 */}
  <Item />{/* <li>として評価 */}
  <Item />{/* <li>として評価 */}
</List>
```

小規模なプロジェクトではこの方法で十分ですが、コンポーネントが増えると、リストを手動で管理するのは面倒になります。その場合は[動的スキャン](#pretenders-scan)を使ってください。

詳しくは、設定の[`pretenders`](/docs/configuration/properties#pretenders)プロパティを参照してください。

コンポーネントどうしの構造上の関係（たとえば`<Breadcrumbs>`の中に必ず`<BreadcrumbList>`を置くなど）を検証するには、`pretenders`を[`permitted-contents`](/docs/rules/permitted-contents)ルールと組み合わせてください。このルールに指定したタグの条件は、プリテンダーで指定した要素のコンテンツモデルに加えて、ソースコード上のコンポーネント名に対しても評価されます。そのため、元のHTMLと併せてコンポーネントの構造も検証できます。プリテンダーで指定した要素（例: `nav`）に対する条件も、コンポーネントに適用されます。

### コンポーネントと条件分岐の扱い {#what-the-rules-read}

ルールは、レンダリングされるページを、ソースコードから判別できる範囲で検査します。

- コンポーネント自身がレンダリングする要素とテキスト（プリテンダーが[宣言した](/docs/configuration/properties#pretenders/as-contents)もの）は、ページの一部です。見出し、`<main>`、表のセルなどの数に含めます。コンポーネントを使う側には書かれていないため、違反はコンポーネントの位置に報告されます。1つのコンポーネントの中の要素どうしの問題は、原則として、そのコンポーネントのファイルでだけ報告されます。
- プリテンダーがあっても、ソースコードの読み方は変わりません。終了タグ、無視されるタグ、エスケープが必要な文字についてのルールは、書かれているタグで判断します。プリテンダーが`input`でも、`<x-field>`には終了タグが必要です。
- コンポーネントに渡した内容（子要素やスロット）は、コンポーネントがそれをレンダリングする要素の中にあるものとして扱われます。`Card`が`<section><p>{children}</p></section>`をレンダリングするなら、`<Card>`の子要素は`<p>`の子要素として検査されます。デフォルト以外のスロットのように、プリテンダーで位置が指定されていない場合は、親との関係を検査しません。
- 条件の別々の分岐は、同時にレンダリングされません。`{a ? <main /> : <main />}`の2つの要素や、`v-if`と`v-else`の要素、[テンプレート言語](#branches)の`<% if %>`と`<% else %>`の要素は、重複でも兄弟でもありません。1つのファイルにある2つのコンポーネントも、それぞれが別のページの一部なので同じ扱いです。
- 条件の中の要素は、レンダリングされるものとして扱われます。`{a && <main />}`は、ほかの`<main />`と合わせて数に含めます。それぞれが条件を持つ2つのブロック（Svelteの`{#if a}…{/if}{#if b}…{/if}`、Vueの2つの`v-if`、EJSの2つの`<% if %>`）の要素も同じです。JSXやAstroの2つの式の要素（`{a && <main />}{b && <main />}`）は、同時にレンダリングされない可能性があるため、重複として報告しません。これは、ルールが要素の数を調べるときの扱いです。設定に書いた[セレクタ](/docs/guides/selectors#what-a-template-renders)では、それぞれに条件が付いた2つの要素が兄弟かどうかは判定できません。
- 要素の内容についての違反は、どの分岐でも解消されない場合に報告します。`<ul>{#if a}<p>…</p>{:else}<p>…</p>{/if}</ul>`には、どちらの場合も`li`がありません。
- ループの中のものは、1回だけレンダリングされるものとして扱われます。
- ソースコードから判別できないものは報告しません。JSXの`{children}`、Svelteの`{@html …}`、EJSの`<%- … %>`、eRubyの`<%= … %>`のような式、対応するプリテンダーのないコンポーネント、内容を与える属性（`v-html`、`set:html`）は、どのような要素でもレンダリングする可能性があります。
- コードは、出力がわかる範囲で解釈します。`{"text"}`はそのテキスト、`{null}`は何もないものとして扱います。言語がエスケープする出力（Svelteの`{text}`、Vueの`{{ text }}`、EJSの`<%= text %>`、Pugの`= text`）は、内容が不明なテキストであり、要素ではありません。
- JSXでは、同じファイルの中で変数に代入した要素や関数が返す要素は、その変数や呼び出しがレンダリングされる場所にあるものとして扱われます。`const title = <h2>…</h2>;`があれば、`{title}`はその`<h2>`です。`const note = <p>…</p>;`があれば、`<ul>{note}</ul>`はその`<p>`を子要素として検査します。違反は、要素が書かれている位置に報告されます。複数の場所でレンダリングされる要素は、そのうちの1か所（通常は最初の場所）でだけ検査します。どこでレンダリングされるか、またはレンダリングされるかどうかを判別できない場合は、親との関係を検査しません。
- ほかのコードに渡したマークアップも、親が不明なものとして扱われます。別のファイルの関数に渡す引数（JSXやAstroの`<ul>{wrap(<p>…</p>)}</ul>`）や、テンプレート言語のヘルパー、マクロ、独自のタグの中身（eRubyの`<%= content_tag(:li) do %>`、Nunjucksの`{% call item() %}`、Pugの`mixin`）がその例です。そのマークアップの中は検査します。`map`に渡したコールバックの中身と、ループの中身（EJSの`items.forEach()`、eRubyの`items.each do`など）は、書かれている場所にレンダリングされるものとして扱われます。
- Astroでは、式の中で用意しただけの要素も、親が不明なものとして扱われます。引数の既定値、変数に代入した要素、関数が返す要素がその例です。`<ul>{items.map(({ icon = <p>…</p> }) => <li>{icon}</li>)}</ul>`の`<p>`は、`<ul>`の子としては検査しませんが、`<ul>`の中にある要素としては検査します。式がその変数、引数、または関数の結果をそのまま返す場合（`const row = <p>…</p>; return row;`）は、式のある場所にレンダリングされるものとして検査します。
- ページの別の場所にレンダリングされるものは、書かれている場所の要素の中にはないものとして扱われます。JSXの`createPortal()`の第1引数と、Alpine.jsの`<template x-teleport>`の中身がその例です。`<button>{createPortal(<b>Name</b>, document.body)}</button>`のボタンには、名前がありません。ページの一部であることは変わらないため、その中の`id`の重複は報告されます。
- コンポーネントやパーシャルの最上位の要素がどこに置かれるかはわからないため、仕様が定める親についての条件は検査しません。

すべてのルールがこのすべてに従うわけではありません。ルールごとの違いは、各ルールのページで説明しています。

### 動的スキャン {#pretenders-scan}

:::caution[実験的機能]
この機能は**実験的**であり、将来のリリースで変更される可能性があります。
:::

コンポーネントを手動で1つずつ列挙する代わりに、Markuplintでコンポーネントのソースファイルをスキャンして、プリテンダーの設定を自動で生成できます。

スキャンには`@markuplint/pretenders`が必要です。`markuplint`と一緒にはインストールされません。Vue、Svelte、Astroのファイルをスキャンするには、その言語のパーサーパッケージ（`@markuplint/vue-parser`、`@markuplint/svelte-parser`、`@markuplint/astro-parser`）も必要です。

```shell npm2yarn
npm install -D @markuplint/pretenders
```

スキャンはネイティブコードで動作します。ネイティブコードは、macOS・Windows・Linuxではこのパッケージと一緒にインストールされます。読み込めない場合や、ほかの環境を使う場合は、[FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)を参照してください。

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ]
  }
}
```

この設定により、コンポーネントごとにプリテンダーを書く必要がなくなります。Markuplintは実行時にコンポーネントのファイルを解析し、次の内容を判定します。

- コンポーネントがルート要素としてレンダリングするHTML要素
- コンポーネントが子要素を受け入れるかどうか（スロット検出）、子要素を包む要素、その周りでコンポーネントがレンダリングするもの
- ルート要素の属性。値が式の属性（Vueの`:type="kind"`など）は、存在するが値は検証しない属性として記録されます

#### 対応ファイルタイプ

使用するスキャナーは、ファイルの拡張子によって決まります。

| 拡張子                       | スキャナー             | フレームワーク         |
| ---------------------------- | ---------------------- | ---------------------- |
| `.js`, `.jsx`, `.ts`, `.tsx` | JSXスキャナー          | React, Preact, Solid等 |
| `.vue`                       | テンプレートスキャナー | Vue                    |
| `.svelte`                    | テンプレートスキャナー | Svelte                 |
| `.astro`                     | テンプレートスキャナー | Astro                  |

複数の種類のファイルを同時にスキャンできます。

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      },
      {
        "files": "./src/components/**/*.vue",
        "ignoreComponentNames": ["BaseLayout"]
      }
    ]
  }
}
```

#### スキャナーが検出するもの

次のReactコンポーネントを例にします。

```tsx
const ProfileCard = ({ children }) => {
  return <article className="profile">{children}</article>;
};
```

スキャナーは、`ProfileCard`が`<article>`をレンダリングし、子要素を受け入れることを検出します。これは次の手動定義と同等です。

```json
{
  "selector": "ProfileCard",
  "as": {
    "element": "article",
    "slots": true
  }
}
```

コンポーネント自身がレンダリングする要素とテキストも、コードから判別できる範囲で[`as.contents`](/docs/configuration/properties#pretenders/as-contents)に記録されます。

これにより、`<ProfileCard>`の中身が、`<article>`と同じく[フローコンテンツ](https://momdo.github.io/html/dom.html#flow-content-2)だけかどうかを検証できます。`<p>`の中に`<ProfileCard>`をネストした場合も、不正と判定されます。

#### スキャンと手動定義の併用

`scan`と手動の`data`定義は併用できます。スキャナーが特定のコンポーネントの設定を正しく判定できない場合や、スキャン結果を上書きしたい場合に使います。

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ],
    "data": [
      {
        "selector": "SpecialComponent",
        "as": {
          "element": "nav",
          "aria": { "name": { "fromAttr": "label" } }
        }
      }
    ]
  }
}
```

`fromAttr`は、コンポーネントを使う側の属性を、フレームワークの規則に従って検索します。Vueでは`my-label`と`myLabel`は同じpropです。JSXではpropの名前が完全に一致する必要があるため、`Label`と`label`は別のpropです。名前は、コンポーネントがpropを宣言している綴りのとおりに書いてください。これはスキャンと同じく実験的な機能です。

設定の詳細は[`pretenders.scan`](/docs/configuration/properties#pretenders/scan)を参照してください。

#### Vueのグローバルコンポーネント

`app.component()`で登録したコンポーネントと、ツール（Nuxt、unplugin-vue-componentsなど）が自動でインポートするコンポーネントは、テンプレートでインポートせずに使えます。登録または宣言しているファイルを、[`pretenders.globalComponents`](/docs/configuration/properties#pretenders/global-components)に指定してください。

```json class=config
{
  "pretenders": {
    "auto": true,
    "globalComponents": "./src/main.ts"
  }
}
```

### `as`属性について

コンポーネントに`as`属性がある場合、その属性で指定した要素として評価されます。

<!-- prettier-ignore -->
```html
<x-ul as="ul"><!-- <ul>として評価 -->
  <x-li as="li"></x-li><!-- <li>として評価 -->
  <x-li as="li"></x-li><!-- <li>として評価 -->
  <x-li as="li"></x-li><!-- <li>として評価 -->
</x-ul>
```

`as`は要素を決めるためのもので、その要素の属性ではありません。カスタム要素や、属性をそのまま渡すVueの組み込みコンポーネント（`<Transition as="div">`）では、`[as]`や`hasAttribute('as')`の対象になりません。

`as`で指定した名前は、文書に書かれたタグ名と同じように解釈されます。HTMLでは小文字に変換され（`as="METER"`は`meter`）、SVG要素の名前は本来の大文字・小文字に戻されます（`<svg>`の中の`as="foreignobject"`は`foreignObject`）。

VueはDOM APIで要素を生成するため、名前の種類によって扱いが異なります。コンポーネントの名前は大文字・小文字がそのまま残り（`as="RouterLink"`）、HTML要素の名前は小文字に変換されます。SVG要素の名前は、テンプレートに書いたタグと同じく、書かれたとおりに扱われます（`<svg>`の中の`as="clippath"`は`clippath`）。

コンポーネントから継承された属性も、同じように評価されます。

<!-- prettier-ignore -->
```html
<!-- <img src="image.png" alt="image">として評価 -->
<x-img src="image.png" alt="image">
```

これは、書かれたとおりに出力されるカスタム要素の場合です。カスタム要素ではないコンポーネント（JSXの`<Text as="p">`やVueの`<Box as="a">`）も、`as`で指定した要素として評価されますが、コンポーネントがpropsをどう扱うかは判別できません。コンポーネントは、propsを要素に渡さずに自身で使用することがあります。例えば、Chakra UIは`align`などのスタイル用propsを自身で使用します。styled-componentsは、一時的（transient）なpropsと`shouldForwardProp`で除外されるpropsを除いて、要素に渡します。コンポーネントが独自の属性を設定することもあります。

このようなコンポーネントでは、ルールは次のように動作します。

- 属性の名前や値が要素に対して正しいかを検査するルール（`no-obsolete-attr`、`no-unknown-attr`、`no-invalid-attr-value`など）は、propsを検査しません。
- 属性がないことを報告するルール（`require-attr`、`require-accessible-name`）は、報告しません。

`as`の値がレンダリング時に決まる場合（`as={tag}`）、コンポーネントは、対応するプリテンダーのないものとして評価されます。

<!-- prettier-ignore -->
```jsx
<Text align="center" as="p">Text</Text>{/* <p>として評価。`align`は検査しない */}
```

propsを検査の対象にするには、コンポーネントが何を要素に渡すかを[`pretenders`](/docs/configuration/properties#pretenders)で指定します。`inheritAttrs`を指定するとpropsが要素に渡されるものとして扱われます。`omitInheritedAttrs`には、コンポーネント自身が使用し、要素には渡さないpropsを指定します。`elementFromAttr`には、要素を決めるpropの名前を指定します。プロジェクトのコンポーネントについては、[`pretenders.auto`](/docs/configuration/properties#pretenders/auto)とスキャナーがこれらの設定を生成します。

## 次のステップ

- [プリセットを使う](/docs/guides/presets): フレームワーク別のプリセット（例: `markuplint:recommended-react`）を選ぶ
- [ルールを適用する](/docs/guides/applying-rules): プロジェクトに合わせてルールをカスタマイズする
- [設定プロパティ](/docs/configuration/properties): `parser`、`specs`、`pretenders`のリファレンス
