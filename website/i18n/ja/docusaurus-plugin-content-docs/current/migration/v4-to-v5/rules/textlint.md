---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

`@markuplint/rule-textlint`は削除されました。アンインストールし、Markuplint設定から`textlint`を消してください。

代わりに[textlint](https://textlint.org/)を単体で実行してください。HTMLやコンポーネントのファイルを読むには、textlintのプラグインが必要です。たとえば、次の2つがあります。

- [`@markuplint/textlint-plugin-markup`](/docs/related-tools/textlint-plugin-markup)（実験的）は、HTML、JSX、Vue、Svelte、Astroを読みます。途中にタグがある単語も1つの単語として扱います。ファイルは自動修正しません。
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html)は、HTMLだけを読みます。ファイルを自動修正できますが、単語はタグの位置で分かれます。

Markdownの中のマークアップを検査するには、Markuplintで`@markuplint/markdown-parser`を使ってください。
