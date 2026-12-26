---
sidebar_position: 4
title: 'textlint'
---

# `@markuplint/rule-textlint`

The `@markuplint/rule-textlint` package is removed. Uninstall it and delete the `textlint` entry from your Markuplint config.

Run [textlint](https://textlint.org/) on its own instead. It needs a plugin for HTML or component files, such as one of these:

- [`@markuplint/textlint-plugin-markup`](/docs/related-tools/textlint-plugin-markup) (experimental) supports HTML, JSX, Vue, Svelte and Astro. It treats a word as one word even if there is a tag inside it. It does not fix files.
- [`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html) supports only HTML and can fix files. It splits a word at a tag.

To check the markup in Markdown, use `@markuplint/markdown-parser` with Markuplint.
