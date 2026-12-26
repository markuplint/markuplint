---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

`@markuplint/rule-textlint`パッケージは削除されました。アンインストールして、Markuplintの設定から`textlint`を削除してください。

代わりに[textlint](https://textlint.org/)を単体で実行してください。HTMLやコンポーネントのファイルを検査するには、textlintのプラグインが必要です。たとえば、次の2つがあります。

- [`@markuplint/textlint-plugin-markup`](/docs/related-tools/textlint-plugin-markup)（実験的）は、HTML、JSX、Vue、Svelte、Astroに対応しています。途中にタグがある単語も1つの単語として扱います。ファイルは自動修正しません。
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html)は、HTMLだけに対応しています。ファイルを自動修正できますが、単語はタグの位置で分かれます。

Markdownの中のマークアップを検査するには、Markuplintで`@markuplint/markdown-parser`を使ってください。
