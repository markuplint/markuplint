# カスタムルールをつくる

カスタムルールは[APIドキュメント](/docs/api/)を参照しながら作れますが、コマンドを使うと簡単に作れます。

```shell
npx @markuplint/create-rule
```

表示される質問に答えてください。

```
? What purpose do you create the rule for? …
❯ Add the rule to this project
  Create the rule and publish it as a package
```

<!-- textlint-disable ja-technical-writing/sentence-length -->

最初の質問では、「ルールをこのプロジェクトに追加する（Add the rule to this project）」か、「ルールを作成してパッケージとして公開する（Create the rule and publish it as a package）」のどちらかを選んでください。

<!-- textlint-enable ja-technical-writing/sentence-length -->

## プロジェクトへ追加する

ディレクトリ名を聞かれるので答えます。ルール名も答えてください。

TypeScriptかJavaScriptのどちらかの言語を選び、テストを含めるかどうかを決めてください。

すると、以下のファイルが作成されます。

<FileTree>

- 📂 `[cwd]`
  - 📂 `[dir-name]`
    - 📄 `index.ts` # もしくは`index.js`
    - 📂 `rules`
      - 📄 `[rule-name].ts` # もしくは`[rule-name].js`
      - 📄 `[rule-name].spec.ts` # もしくは`[rule-name].spec.js`（任意）

</FileTree>

:::info

テストは[Vitest](https://vitest.dev/)用のコードで生成されます。ほかのテストランナーを使う場合は書き換えてください。

:::

作成したルールは、設定ファイルに指定して適用します。

```json class=config
{
  "plugins": ["./[dir-name]/index.js"], // ソースがTypeScriptの場合、別途トランスパイルが必要です。
  "rules": {
    "[dir-name]/[rule-name]": true
  }
}
```

:::note

デフォルトでは、ディレクトリ名（上の例の`[dir-name]`）がプラグイン名になります。プラグインの定義で変えられます。

```ts title="./[dir-name]/index.ts"
import { createPlugin } from '@markuplint/ml-core';

import { ruleName } from './rules/ruleName';

export default createPlugin({
  name: '[dir-name]', // 👈 必要であれば変更してください。
  create(setting) {
    return {
      rules: {
        ruleName: ruleName(setting),
      },
    };
  },
});
```

:::

## プラグインをnpmパッケージとして作成する

プラグイン名を聞かれるので答えます。ルール名も答えてください。

TypeScriptかJavaScriptのどちらかの言語を選び、テストを含めるかどうかを決めてください。

すると、以下のファイルが作成されます。

<FileTree>

- 📂 `[cwd]`
  - 📄 `README.md`
  - 📄 `package.json`
  - 📄 `tsconfig.json` # TypeScriptを選択したときのみ
  - 📂 `src`
    - 📄 `index.ts` # もしくは`index.js`
    - 📂 `rules`
      - 📄 `[rule-name].ts` # もしくは`[rule-name].js`
      - 📄 `[rule-name].spec.ts` # もしくは`[rule-name].spec.js`（任意）

</FileTree>

## 基本的な評価方法

`document`オブジェクトから対象のノードを取得して評価し、違反を`report`関数に渡します。`document`オブジェクトには、Markuplint固有のメソッド（`walkOn`など）と、ネイティブのDOM API（`querySelector`など）があります。用途に応じて使い分けてください。

```ts
createRule({
  async verify({ document, report }) {
    // Walkスタイル
    await document.walkOn('Element', el => {
      if (el.localName === 'div') {
        report({
          scope: el,
          message: 'The div element is found',
        });
      }
    });

    // DOM探索スタイル
    const el = document.querySelector('div');
    if (el) {
      report({
        scope: el,
        message: 'The div element is found',
      });
    }
  },
});
```

`report`関数に違反の情報を渡す方法は2つあります。ひとつは、上の例のようにノードを渡す方法です。もうひとつは、行と列の番号と、範囲内の文字列を渡す方法です。

```ts
report({
  scope: node, // ノード（要素、属性、テキストノードなど）を設定します
  message: 'Warning message',
});

report({
  line: 20,
  col: 10,
  raw: 'string in range',
  message: 'Warning message',
});
```

`raw`には、その位置から始まるソースコードの文字列を設定します。レポートでは、`raw`の長さの分だけ行に印が付きます。位置しかわからないときは`''`を設定します。その場合は1文字に印が付きます。

### コンポーネント

対応する[プリテンダー](/docs/guides/beyond-html#pretenders)のあるコンポーネントの`localName`と属性は、プリテンダーで指定した要素のものです。`matches()`、`closest()`、`querySelector()`では、コンポーネントの名前でも見つかります。プリテンダーが`button`なら、`MyButton`も`button`も`<MyButton>`に一致します（セレクタのガイドの[コンポーネント](/docs/guides/selectors#components)を参照）。

`rawName`は、ソースコードに書かれている名前です。HTMLの`<image>`はパーサーが`img`にしますが、`rawName`は`image`です。このときは`renamedFrom`も`image`になり、ほかの要素では`undefined`です。コンポーネントに書かれている属性が`attributes`に含まれるのは、プリテンダーに[`inheritAttrs`](/docs/configuration/properties#asinheritattrs)があるときだけです。ないときは、`<MyButton class="a">`に対して`matches('[class]')`は`true`を返しますが、`getAttribute('class')`は`null`を返します。

プリテンダーがあっても、ソースコードの読み方は変わりません。終了タグが必要か、文字をエスケープする必要があるかなど、ソースコードについてのルールでは`writtenTag`を使います。その`localName`と`namespaceURI`は、書かれているタグのものです。プリテンダーが`textarea`の`<x-field>`なら、`x-field`になります。

### ツリー

`<template>`要素の内容と宣言的シャドウルートは、DOMと同じく独立したツリーです。

- `querySelector()`、`querySelectorAll()`、`getElementById()`は、呼び出し元のノードが属するツリーの中だけを検索します。`closest()`とセレクタも、そのツリーの境界を越えません。
- すべてのツリーを対象にするときは、`deepQuerySelectorAll()`か、すべてのノードを走査する`walkOn()`を使います。
- `el.getRootNode()`は要素が属するツリーを返します。`el.treeParentElement`は、そのツリーでの親要素です。
- `children`、兄弟要素、`querySelectorAll()`は、DOMの順に並びます。`walkOn()`と`document.nodeList`は、ソースコードの順です。HTMLのパーサーが要素を移動すると、この2つは異なります。たとえば、`<table>`の直下に書いた`<div>`は、表の前に置かれます。JSXで変数や関数の要素をレンダリングする場合も異なります。`const a = <b />; return <p>{a}</p>`の`<b>`は、ソースコードでは`<p>`より前にあります。`document.nodesInTreeOrder`は、`nodeList`のノードをDOMの順に並べたものです。
- `el.content`は`<template>`要素の内容です。`el.shadowRoot`は、`shadowrootmode="open"`で要素に付与された宣言的シャドウルートです。
- `parentNode`と`parentElement`は、ツリーの境界を越えます。`<template>`の中の最初の要素では、`<template>`要素を返します。
- フレームワークが別の場所にレンダリングする内容は、文書のツリーに属します。Alpine.jsの`<template x-teleport>`の内容が該当し、その`<template>`の`el.content`は`null`です。レンダリング先の親は不明なため、内容の最上位にある要素の`el.treeParentElement`は`null`になり、内容に含まれるすべての要素の`el.isRenderedElsewhere`は`true`になります。祖先を必要とするルールでは、このような要素を報告しないでください。JSXの`createPortal()`の第1引数も同じです。その最上位では、`parentNode`と`parentElement`も`null`になります。

## メッセージの多言語化

`translate`関数（別名`t`）は、メッセージを翻訳します。

```ts
createRule({
  async verify({ document, report, translate, t }) {
    const noTitle = !document.querySelector('title');
    if (noTitle) {
      report({
        line: 1,
        col: 1,
        raw: '',
        message: translate('missing {0}', t('the "{0*}" {1}', 'title', 'element')),
      });
    }
  },
});
```

```shell title="英語の結果:"
Missing the "title" element
```

```shell title="日本語の結果:"
「title」要素がありません
```

詳細は[`@markuplint/i18n`のAPI](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/i18n#api)をご覧ください。

:::info

現在、[辞書データ](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/i18n/locales)には英語の他に日本語しかありません。他の言語の翻訳への[貢献](/community/contributing)も歓迎しています。

:::

## 次のステップ

- [APIドキュメント](/docs/api/): ルール開発のためのAPIリファレンス
- [ルールを適用する](/docs/guides/applying-rules): 設定ファイルでカスタムルールを適用する方法
