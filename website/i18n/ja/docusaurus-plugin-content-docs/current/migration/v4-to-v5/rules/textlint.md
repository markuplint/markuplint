---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

`@markuplint/rule-textlint` は削除されました。アンインストールし、Markuplint 設定から `textlint` を消してください。

代わりに[textlint](https://textlint.org/)を単体で実行してください。対象のファイルを読むプラグインを組み合わせます。

- [`@markuplint/textlint-plugin-markup`](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup)（実験的）は、HTMLとJSXのテキストを検査します。ルールにはマークアップを除いたテキストを渡すため、途中に`<b>`などのタグがある単語（`ウェ<b>ブ</b>`）も1つの単語として扱われます。ファイルの読み取りには、Markuplint設定のパーサーと[`pretenders`](/docs/guides/beyond-html#pretenders)を使います。ファイルは自動修正しません。
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html)は、HTMLだけを検査します。ファイルを自動修正できますが、単語はタグの位置で分かれます。

どちらも、Vue、Svelte、Astroやテンプレートエンジンのファイルは読みません。

Markdownの中のマークアップを検査するには、Markuplintで`@markuplint/markdown-parser`を使ってください。
