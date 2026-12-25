---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

The `@markuplint/rule-textlint` package is removed. Uninstall it and delete the `textlint` entry from Markuplint config.

Run [textlint](https://textlint.org/) by itself instead, with a plugin that reads your files:

- [`@markuplint/textlint-plugin-markup`](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup) (experimental) checks the text of HTML and JSX. It gives the rules the text without the markup, so a word with a tag such as `<b>` in the middle of it (`some<b>thing</b>`) is one word. It reads the files with the parsers and the [`pretenders`](/docs/guides/beyond-html#pretenders) of your Markuplint config. It does not fix the files.
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html) checks HTML alone, and can fix the files. A tag ends a word there.

Neither reads the files of Vue, Svelte, Astro or a template engine.

To check the markup in Markdown, use `@markuplint/markdown-parser` with Markuplint.
