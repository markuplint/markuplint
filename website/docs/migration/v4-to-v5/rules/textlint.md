---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

The `@markuplint/rule-textlint` package is removed. Uninstall it and delete the `textlint` entry from Markuplint config.

Run [textlint](https://textlint.org/) by itself instead. To read HTML and component files, textlint needs a plugin. These are two of them:

- [`@markuplint/textlint-plugin-markup`](/docs/related-tools/textlint-plugin-markup) (experimental) reads HTML, JSX, Vue, Svelte and Astro, and takes a word with a tag in the middle of it for one word. It does not fix the files.
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html) reads HTML alone, and can fix the files. A tag ends a word there.

To check the markup in Markdown, use `@markuplint/markdown-parser` with Markuplint.
