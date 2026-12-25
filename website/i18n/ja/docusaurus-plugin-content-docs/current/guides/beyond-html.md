# HTML以外で使う

Markuplintは、パーサープラグインとスペックプラグインを使うことで、JSX、Vue、Svelte、Pug、PHPなど**HTML以外**の構文もリントできます。

## プラグインのインストール

パッケージマネージャーで**パーサープラグイン**をインストールします。

```shell npm2yarn
npm install -D @markuplint/pug-parser
```

HTMLを含むタグ付きテンプレートリテラル（[lit-html](https://lit.dev/)など）を使用する場合は、**タグ付きテンプレートリテラルパーサ**をインストールします。

```shell npm2yarn
npm install -D @markuplint/tagged-template-literal-parser
```

構文に独自の仕様がある場合は、パーサプラグインと一緒に**スペックプラグイン**をインストールする必要があります。

```shell npm2yarn
npm install -D @markuplint/jsx-parser @markuplint/react-spec
```

```shell npm2yarn
npm install -D @markuplint/vue-parser @markuplint/vue-spec
```

### サポートしている構文 {#supported-syntaxes}

| テンプレートエンジンまたは構文                                                             | パーサ                                       | スペック                  |
| ------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------- |
| [**JSX**](https://react.dev/learn/writing-markup-with-jsx)                                 | `@markuplint/jsx-parser`                     | `@markuplint/react-spec`  |
| [**Vue**](https://vuejs.org/)                                                              | `@markuplint/vue-parser`                     | `@markuplint/vue-spec`    |
| [**Svelte**](https://svelte.dev/)                                                          | `@markuplint/svelte-parser`                  | `@markuplint/svelte-spec` |
| [**SvelteKit**](https://kit.svelte.dev/)                                                   | `@markuplint/svelte-parser/kit`              | -                         |
| [**Astro**](https://astro.build/)                                                          | `@markuplint/astro-parser`                   | -                         |
| [**Alpine.js**](https://alpinejs.dev)                                                      | `@markuplint/alpine-parser`                  | `@markuplint/alpine-spec` |
| [**HTMX**](https://htmx.org)                                                               | -                                            | `@markuplint/htmx-spec`   |
| [**タグ付きテンプレートリテラル**](https://lit.dev/)（lit-html等）                         | `@markuplint/tagged-template-literal-parser` | -                         |
| [**Markdown**](https://commonmark.org/)                                                    | `@markuplint/markdown-parser`                | -                         |
| [**MDX**](https://mdxjs.com/)                                                              | `@markuplint/mdx-parser`                     | `@markuplint/react-spec`  |
| [**Pug**](https://pugjs.org/)                                                              | `@markuplint/pug-parser`                     | -                         |
| [**PHP**](https://www.php.net/)                                                            | `@markuplint/php-parser`                     | -                         |
| [**Smarty**](https://www.smarty.net/)                                                      | `@markuplint/smarty-parser`                  | -                         |
| [**eRuby**](https://docs.ruby-lang.org/en/master/ERB.html)                                 | `@markuplint/erb-parser`                     | -                         |
| [**EJS**](https://ejs.co/)                                                                 | `@markuplint/ejs-parser`                     | -                         |
| [**Mustache**](https://mustache.github.io/) or [**Handlebars**](https://handlebarsjs.com/) | `@markuplint/mustache-parser`                | -                         |
| [**Nunjucks**](https://mozilla.github.io/nunjucks/)                                        | `@markuplint/nunjucks-parser`                | -                         |
| [**Liquid**](https://liquidjs.com/)                                                        | `@markuplint/liquid-parser`                  | -                         |

:::note

`@markuplint/html-parser`というパッケージが存在しますが、コアパッケージに含まれており、インストールや設定ファイルへの指定は必要ありません。

:::

:::note

`@markuplint/jsx-parser`はネイティブコードで動きます。macOS、Windows、Linuxのx64とarm64のものが一緒にインストールされます。読み込めないときや、それ以外の環境については[FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)を参照してください。

:::

:::caution **未対応の構文**

以下のテンプレートエンジンまたは構文は、複雑な属性記述に対応できていません。

- [PHP](https://www.php.net/)
- [Smarty](https://www.smarty.net/)
- [eRuby](https://docs.ruby-lang.org/en/master/ERB.html)
- [EJS](https://ejs.co/)
- [Mustache](https://mustache.github.io/)/[Handlebars](https://handlebarsjs.com/)
- [Nunjucks](https://mozilla.github.io/nunjucks/)
- [Liquid](https://liquidjs.com/)

### ✅ 有効なコード

```html
<div attr="{{ value }}"></div>
```

<!-- prettier-ignore -->
```html
<div attr='{{ value }}'></div>
```

```html
<div attr="{{ value }}-{{ value2 }}-{{ value3 }}"></div>
```

### ❌ 未対応のコード

クォーテーションで囲われていないコード。

<!-- prettier-ignore -->
```html
<div attr={{ value }}></div>
```

**プルリクエスト募集中**: この問題は、開発者は認識しており、Issue [#240](https://github.com/markuplint/markuplint/issues/240)として作られています。

:::

### テンプレート言語の条件と繰り返し {#branches}

PHP、Smarty、eRuby、EJS、Mustache、Handlebars、Nunjucks、Liquidでは、条件や繰り返しのタグが、その中身と並んで書かれます。Markuplintは、ソースのどの部分がどの分岐にあるかを読み、描画されるときのとおりに、分岐を1つずつ検査します。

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

- 1つの文の別々の分岐にあるものは、一緒に描画されません。そのため、上の`id`は重複ではありません。
- 開始タグや終了タグを、分岐ごとに書けます。文の後に続くものは、最後の分岐の要素の中にあるものとして読みます。
- 属性も分岐の中に書けます。条件のタグとの間には空白を入れてください。`<p <?php if ($note): ?>class="note"<?php endif; ?>>`は、属性がわからない要素として読みます。
- 開始タグと終了タグを、別々の文に書けます。条件が同じ書き方か、一方がもう一方の否定であれば、組になるタグとして読みます。`<?php if ($a): ?><div><?php endif; ?>…<?php if ($a): ?></div><?php endif; ?>`がその例です。

次のものは読みません。

- これを除いて、条件どうしは比べません。`<?php if ($a): ?>…<?php endif; ?><?php if (!$a): ?>…<?php endif; ?>`は、両方が描画されうる2つの文とみなします。`else`を使った1つの文で書いてください。例外はMustacheの`{{#a}}…{{/a}}{{^a}}…{{/a}}`で、この言語の`else`にあたるため、1つの文として読みます。
- 文を読むのは、そのタグがすべてファイルの中にあり、どれもMarkuplintが知っているものであるときだけです。それ以外の文（プロジェクト独自のタグやヘルパー、テンプレートを受け取る関数）の中身は、描画されるかどうかがわからないため、JSXの[式の中身](#what-the-rules-read)と同じように読みます。Handlebarsのヘルパーは、`{{else}}`があれば、分岐のある文として読みます。

## プラグインの適用

[設定ファイル](/docs/configuration)の`parser`プロパティに適用するプラグインを指定します。また、スペックが存在する場合は`specs`プロパティにも追加します。`parser`プロパティのキーに対象ファイル名を特定できる正規表現を設定します。

```json class=config title="Reactでつかう"
{
  "parser": {
    "\\.jsx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.jsx$": "@markuplint/react-spec"
  }
}
```

```json class=config title="Vueでつかう"
{
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

```json class=config title="lit-htmlでつかう"
{
  "parser": {
    "\\.ts$": "@markuplint/tagged-template-literal-parser"
  }
}
```

```json class=config title="Markdownでつかう"
{
  "parser": {
    "\\.md$": "@markuplint/markdown-parser"
  }
}
```

```json class=config title="MDXでつかう"
{
  "parser": {
    "\\.mdx$": "@markuplint/mdx-parser"
  },
  "specs": {
    "\\.mdx$": "@markuplint/react-spec"
  }
}
```

詳しくは、 [`parser`](/docs/configuration/properties#parser)と[`specs`](/docs/configuration/properties#specs)の説明をご覧ください。

### なぜスペックプラグインが必要なのですか {#why-need-the-spec-plugins}

例えば、ネイティブのHTML要素には`key`属性は存在しませんが、**React**や**Vue**を使うときにはその固有の属性をつかうことがとても多いです。そこで、`@markuplint/react-spec`や`@markuplint/vue-spec`を指定する必要があります。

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

これ以外にも**スペックプラグイン**は、それぞれが持つ固有の属性やディレクティブを含んでいます。

## プリテンダー（偽装機能） {#pretenders}

**React**や**Vue**などでは、カスタムコンポーネントをHTML要素として評価ができません。つまり、markuplintのコンテンツモデルルール — [`permitted-contents`](/docs/rules/permitted-contents)など — は、コンポーネントが実際に何をレンダリングするか知る手段がありません。この情報がないと、`<button>`要素をレンダリングする`<Button>`コンポーネントは未知の要素として扱われ、`<a><Button /></a>`（インタラクティブコンテンツの中にインタラクティブコンテンツ）のような不正なネストが検出されません。

:::note 適用範囲
プリテンダーは**カスタムコンポーネントのみ**を対象とします — Web Components、JSX/Vue/Svelte 等の authored component、および HTML パースで spec エントリが存在しない名前です。標準の HTML / SVG / MathML 要素（`<button>`、`<h1>` など）を指定しても何も起きません。これにより、元タグに紐づく deprecation・ARIA・ブラウザサポートルールが暗黙に隠されることを防いでいます。Vue ドキュメントでは、何が標準かは Vue 自身のネイティブタグのリストで決まるため、`<marquee>` や `<search>` は、コンポーネントがインポートまたは登録されていればコンポーネントです。
:::

<!-- prettier-ignore -->
```jsx
<List>{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
  <Item />{/* ネイティブのHTML要素として評価できない */}
</List>
```

**プリテンダー**機能は、各コンポーネントが何としてレンダリングされるかをMarkuplintに伝えることでこれを解決します。

### 手動設定

コンポーネントとマッチする[セレクタ](./selectors)と、コンポーネントが公開する要素を手動で指定できます。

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

小規模プロジェクトではこの方法で十分ですが、コンポーネントライブラリが大きくなるにつれて手動でリストを管理するのは面倒になります。そこで**動的スキャン**が活躍します。

必要であれば、設定の[`pretenders`](/docs/configuration/properties#pretenders)プロパティの詳細を参照してください。

コンポーネント間の構造上の関係（たとえば`<Breadcrumbs>`の中に必ず`<BreadcrumbList>`を置くなど）を検証したい場合は、`pretenders`を[`permitted-contents`](/docs/rules/permitted-contents)ルールと組み合わせてください。タグルールのエントリーはコンポーネントのソースレベル名に対して、pretend後のHTMLコンテンツモデルとは別に評価されるため、元のHTMLと併せてコンポーネントレベルの構造を検証できます。

### ルールが読むもの {#what-the-rules-read}

ルールは、ソースから分かる範囲で、ソースがレンダリングするページを検査します。

- **コンポーネント自身がレンダリングするもの**（プリテンダーが[宣言した](/docs/configuration/properties#pretenders/as-contents)要素とテキスト）は、ページの一部です。見出し、`<main>`、表のセルなどとして数えます。コンポーネントを使う側には書かれていないため、その違反はコンポーネントの位置に報告します。1つのコンポーネントの要素どうしの問題は、原則として、そのコンポーネントのファイルでだけ報告します。
- **コンポーネントに渡したもの**は、コンポーネントがそれをレンダリングする要素の中にあるものとして読みます。`Card`が`<section><p>{children}</p></section>`をレンダリングするなら、`<Card>`の子要素は`<p>`の子要素として検査します。デフォルト以外のスロットのように、プリテンダーから位置が分からないときは、親との関係を検査しません。
- **条件の分岐**は、同時にレンダリングされません。`{a ? <main /> : <main />}`の2つの要素や、`v-if`と`v-else`の要素、[テンプレート言語](#branches)の`<% if %>`と`<% else %>`の要素は、重複でも兄弟でもありません。1つのファイルにある2つのコンポーネントも、それぞれが別のページの一部なので同じです。
- **条件の中の要素**は、レンダリングされるものとして読みます。`{a && <main />}`は、ほかの`<main />`と一緒に数えます。それぞれが条件を持つ2つのブロック（Svelteの`{#if a}…{/if}{#if b}…{/if}`、Vueの2つの`v-if`、EJSの2つの`<% if %>`）の要素も同じです。JSXやAstroの2つの式の要素（`{a && <main />}{b && <main />}`）は、同時にレンダリングされないかもしれないため、重複として報告しません。これはルールが要素を数えるときの読み方です。それぞれに条件が付いた2つの要素が、あなたの書く[セレクタ](/docs/guides/selectors#what-a-template-renders)にとって兄弟かどうかは決められません。
- **ループの中のもの**は、1回だけレンダリングされるものとして読みます。
- **ソースから分からないもの**は報告しません。`{children}`のような式や、どのプリテンダーにも解決されなかったコンポーネントは、どのような要素でもレンダリングする可能性があります。

すべてのルールがこのすべてに従うわけではありません。ルールごとの違いは、各ルールのページで説明しています。

### 動的スキャン {#pretenders-scan}

:::caution[実験的機能]
この機能は**実験的**であり、将来のリリースで変更される可能性があります。
:::

すべてのコンポーネントを手動でリスト化する代わりに、Markuplintにコンポーネントの**ソースファイルをスキャン**させ、プリテンダーマッピングを自動的に発見させることができます。

スキャンには、`markuplint`がインストールしない`@markuplint/pretenders`が必要です。Vue、Svelte、Astroのファイルをスキャンするには、その言語のパーサーパッケージ（`@markuplint/vue-parser`、`@markuplint/svelte-parser`、`@markuplint/astro-parser`）も必要です:

```shell npm2yarn
npm install -D @markuplint/pretenders
```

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

この1つの設定で、数十の手動プリテンダー定義を置き換えることができます。Markuplintは実行時にコンポーネントファイルを解析し、以下を判定します:

- コンポーネントがルート要素として**レンダリングするHTML要素**
- コンポーネントが**子要素を受け入れるか**どうか（スロット検出）、子要素を包む要素、およびその周りでコンポーネントがレンダリングするもの
- ルート要素の**属性**。値が式の属性（Vueの`:type="kind"`など）は、存在するが値は検証しない属性として記録されます

#### 対応ファイルタイプ

ファイル拡張子によって使用するスキャナーが自動的に決定されます:

| 拡張子                       | スキャナー             | フレームワーク         |
| ---------------------------- | ---------------------- | ---------------------- |
| `.js`, `.jsx`, `.ts`, `.tsx` | JSXスキャナー          | React, Preact, Solid等 |
| `.vue`                       | テンプレートスキャナー | Vue                    |
| `.svelte`                    | テンプレートスキャナー | Svelte                 |
| `.astro`                     | テンプレートスキャナー | Astro                  |

複数のファイルタイプを同時にスキャンできます:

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

以下のようなReactコンポーネントを例に考えます:

```tsx
const ProfileCard = ({ children }) => {
  return <article className="profile">{children}</article>;
};
```

スキャナーは、`ProfileCard`が`<article>`としてレンダリングされ、子要素を受け入れることを自動的に発見します。これは以下の手動定義と同等です:

```json
{
  "selector": "ProfileCard",
  "as": {
    "element": "article",
    "slots": true
  }
}
```

コンポーネント自身がレンダリングするものも、コードから分かる範囲で[`as.contents`](/docs/configuration/properties#pretenders/as-contents)に記録します。

これにより、Markuplintは`<ProfileCard>`が[フローコンテンツ](https://momdo.github.io/html/dom.html#flow-content-2)のみを含むことを正しく検証でき（`<article>`と同様）、`<p>`の中に`<ProfileCard>`をネストすることが不正であると判定できます。

#### スキャンと手動定義の併用

`scan`と手動の`data`定義を併用できます。スキャナーが特定のコンポーネントに対して正しいマッピングを判定できない場合や、スキャン結果をオーバーライドしたい場合に便利です:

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

`fromAttr`は、使用箇所の属性をフレームワークの規則で探します。Vueでは`my-label`と`myLabel`は同じpropです。JSXではpropを完全一致で照合するため、`Label`と`label`は別のpropです。名前は、コンポーネントがpropを宣言している綴りのとおりに書いてください。これはスキャンと同じく実験的です。

[`pretenders.scan`](/docs/configuration/properties#pretenders/scan)で設定リファレンスの全体を参照してください。

### `as`属性について

コンポーネントに`as`属性が指定されている場合、その属性の値として指定された要素として評価されます。

<!-- prettier-ignore -->
```html
<x-ul as="ul"><!-- <ul> として評価される -->
  <x-li as="li"></x-li><!-- <li> として評価される -->
  <x-li as="li"></x-li><!-- <li> として評価される -->
  <x-li as="li"></x-li><!-- <li> として評価される -->
</x-ul>
```

`as`は要素を決めるものであり、その要素の属性ではありません。`as`が指す要素に`as`属性はなく、カスタム要素や、属性をそのまま渡すVueの組み込み（`<Transition as="div">`）では、`[as]`や`hasAttribute('as')`に見えません。

`as`が指す名前は、文書に書かれたタグ名と同じように読みます。HTMLでは小文字に揃え（`as="METER"`は`meter`）、SVG要素の名前は元の大文字小文字に戻します（`<svg>`の中の`as="foreignobject"`は`foreignObject`）。VueはDOM APIで要素を作るため、コンポーネントの名前は大文字小文字を保ち（`as="RouterLink"`）、HTML要素の名前は小文字に揃え、SVG要素の名前はテンプレートに書いたタグと同じく書いたとおりに読みます（`<svg>`の中の`as="clippath"`は`clippath`）。

これは、コンポーネントから継承された属性に対しても同様に評価されます。

<!-- prettier-ignore -->
```html
<!-- <img src="image.png" alt="image"> として評価される -->
<x-img src="image.png" alt="image">
```

これはカスタム要素の場合で、カスタム要素は書かれたとおりの要素です。カスタム要素ではないコンポーネント（JSXの`<Text as="p">`やVueの`<Box as="a">`）も`as`が指す要素として評価されますが、分かるのはそれだけです。要素は評価しますが、コンポーネントがpropsをどう扱うかは評価しません。コンポーネントはpropsを渡さずに自分で消費することがあり（Chakra UIは`align`などのスタイル用propsを消費し、styled-componentsは一時的（transient）なpropsと`shouldForwardProp`で除かれるprops以外を渡します）、独自の属性を設定することもあります。そのため、属性の名前や値を要素に照らして判定するルール（`no-obsolete-attr`、`no-unknown-attr`、`no-invalid-attr-value`など）はpropsを判定せず、属性がないことを報告するルール（`require-attr`、`require-accessible-name`）は報告しません。`as`の値が描画されるときまで分からない場合（`as={tag}`）は要素を指さないので、コンポーネントはどのpretenderにも記述されていないものとして評価されます。

<!-- prettier-ignore -->
```jsx
<Text align="center" as="p">Text</Text>{/* <p>として評価します。`align`は判定しません。 */}
```

propsを判定させるには、コンポーネントが何を渡すかを[`pretenders`](/docs/configuration/properties#pretenders)に書きます。`inheritAttrs`は渡すこと、`omitInheritedAttrs`はコンポーネントが自分で消費するprops、`elementFromAttr`は要素を決めるpropを表します。プロジェクトのコンポーネントについては、[`pretenders.auto`](/docs/configuration/properties#pretenders/auto)とスキャナーが書き出します。

## 次のステップ

- **[プリセットを使う](/docs/guides/presets)** — フレームワーク別のプリセット（例: `markuplint:recommended-react`）を選ぶ
- **[ルールを適用する](/docs/guides/applying-rules)** — プロジェクトに合わせてルールをカスタマイズする
- **[設定プロパティ](/docs/configuration/properties)** — `parser`、`specs`、`pretenders` のリファレンス
