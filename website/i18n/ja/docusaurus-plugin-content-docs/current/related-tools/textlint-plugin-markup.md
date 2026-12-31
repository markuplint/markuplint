---
sidebar_label: 'textlintプラグイン'
---

# HTMLとコンポーネントファイルのためのtextlintプラグイン

`@markuplint/textlint-plugin-markup`は、[textlint](https://textlint.org/)のプラグインです。追加すると、textlintでHTML、JSX、Vue、Svelte、Astroのファイルの文章を検査できます。

:::info
Markuplintの機能でも、Markuplintのプラグインでもありません。textlintに追加して使うもので、実行されるのはtextlintのルールだけです。ファイルの解析にMarkuplintのパーサーと設定ファイルを使いますが、`markuplint`本体のインストールは不要です。
:::

:::caution[実験的機能]
このパッケージは**実験的**です。オプションや、ルールに渡されるテキストは、マイナーリリースで変更される可能性があります。
:::

## できること

マークアップを除き、読者が目にするとおりのテキストをtextlintのルールに渡します。途中にタグがある単語も、1つの単語として扱われます。

```tsx title="src/example.tsx"
export const Example = () => (
  <p>
    ウ<b>エブ</b>の段落。
  </p>
);
```

この例でルールが受け取るのは`ウエブの段落。`です。検出された問題は、元のファイルの位置で報告されます。

属性に書いた言葉もルールに渡します。画像の代替テキストは、画像の位置で文章の一部になります。テキストを持たないリンクの`aria-label`も同じです。`title`、`placeholder`、`nav`の名前は、単独で読みます。何をどこで読むかは、[パッケージのREADME](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#alternative-texts-and-descriptions)（英語）を参照してください。

## インストール

```shell npm2yarn
npm install -D textlint @markuplint/textlint-plugin-markup
```

HTML以外の言語を検査する場合は、その言語のパーサーもインストールします。たとえばJSXの場合は次のとおりです。

```shell npm2yarn
npm install -D @markuplint/jsx-parser
```

ほかの言語のパーサーは、`@markuplint/vue-parser`、`@markuplint/svelte-parser`、`@markuplint/astro-parser`です。Vueの場合は`@markuplint/vue-spec`もインストールしてください。入れないと、`v-text`や`v-html`で置き換えられるテキストも報告されます。

必要なNode.jsとtextlintのバージョンや、設定によって必要になるほかのパッケージは、[パッケージのREADME](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#install)（英語）を参照してください。

## 設定

**textlintの**設定ファイルにプラグインを追加します。`@markuplint/markup`はパッケージ名の短縮形です。この例では、別途インストールしたルール[`textlint-rule-prh`](https://github.com/textlint-rule/textlint-rule-prh)を使います。

```json title=".textlintrc.json"
{
  "plugins": {
    "@markuplint/markup": true
  },
  "rules": {
    "prh": { "rulePaths": ["./prh.yml"] }
  }
}
```

```yaml title="prh.yml"
version: 1
rules:
  - expected: ウェブ
    patterns:
      - ウエブ
```

HTMLであれば、設定はこれだけです。ほかの言語の場合は、プラグインが読み込むMarkuplintの設定ファイルでパーサーを指定します。使うものだけを残してください。

```json class=config title=".markuplintrc.json"
{
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser",
    "\\.vue$": "@markuplint/vue-parser",
    "\\.svelte$": "@markuplint/svelte-parser",
    "\\.astro$": "@markuplint/astro-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

コンポーネントがHTML要素の代わりになっている場合は、同じファイルの[`pretenders`](/docs/guides/beyond-html#pretenders)の設定も反映されます。

## 使い方

textlintを実行します。

```shell
npx textlint "src/**/*.{html,jsx,tsx,vue,svelte,astro}"
```

```
/path/to/src/example.tsx
  3:5  error  ウエブ => ウェブ  prh
```

## 知っておきたいこと

- ファイルは自動修正されません。`textlint --fix`を実行しても、このプラグインの対象ファイルは変更されません。
- 対象は`.html`、`.jsx`、`.tsx`、`.vue`、`.svelte`、`.astro`だけです。テンプレートエンジンのファイルと、Pugで書いたVueのテンプレートは未対応です（[#5675](https://github.com/markuplint/markuplint/issues/5675)）。`.vue`ファイルで読むのは、ファイル内の`<template>`だけです。
- 段落の一部でしかない可能性のあるテキストでは、何も報告しません。途中に名前のない画像や`{name}`がある文章、文になっていない表のセル、文になっていない`title`などが該当します。文全体を検査するルールは、このようなテキストを正しく判定できないためです。`prh`のように単語だけを検査するルールは、[`partialTextRules`](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#partialtextrules)に指定すると、このようなテキストでも報告します。

```json title=".textlintrc.json"
{
  "plugins": {
    "@markuplint/markup": {
      "partialTextRules": ["prh"]
    }
  }
}
```

要素ごとの読み取り方、コメントでルールを無効にする方法、未対応のもの、検出できないことなどの詳細は、[パッケージのREADME](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#readme)（英語）を参照してください。
