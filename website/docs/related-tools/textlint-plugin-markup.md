---
sidebar_label: 'textlint plugin'
---

# textlint plugin for HTML and JSX

`@markuplint/textlint-plugin-markup` is a plugin of [textlint](https://textlint.org/). With it, textlint checks the text in your HTML and JSX files.

:::info
This is neither a feature nor a plugin of Markuplint. You add it to textlint, and no Markuplint rules run. It uses Markuplint's parsers and configuration file to parse your files, but you don't need to install `markuplint` itself.
:::

:::caution[Experimental]
This package is **experimental**. Its options and the text passed to the rules may change in a minor release.
:::

## What it does

The plugin passes text to textlint rules as readers see it, without the markup. A word with a tag in the middle is still treated as one word:

```tsx title="src/example.tsx"
export const Example = () => (
  <p>
    Written in Java<b>script</b>.
  </p>
);
```

Here, a rule receives `Written in Javascript.`, and problems are reported at their position in the original file.

The rules also get the words in attributes. The alternative text of an image is part of the sentence where the image is, and so is the `aria-label` of a link without text of its own. A `title`, a `placeholder` or the name of a `nav` is read on its own. The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#alternative-texts-and-descriptions) says what is read and where.

## Installation

```shell npm2yarn
npm install -D textlint @markuplint/textlint-plugin-markup
```

To check JSX, install the parser as well:

```shell npm2yarn
npm install -D @markuplint/jsx-parser
```

The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#install) lists the required versions of Node.js and textlint, and the other packages that some configurations need.

## Configuration

Add the plugin to the configuration file **of textlint**. `@markuplint/markup` is the short form of the package name. This example uses the [`textlint-rule-prh`](https://github.com/textlint-rule/textlint-rule-prh) rule, which you install separately:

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
  - expected: JavaScript
    patterns:
      - Javascript
```

For HTML, no other configuration is needed. For JSX, set the parser in the Markuplint configuration file, which the plugin loads:

```json class=config title=".markuplintrc.json"
{
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  }
}
```

If your components render HTML elements, the plugin also uses the [`pretenders`](/docs/guides/beyond-html#pretenders) in that file.

## Usage

Run textlint:

```shell
npx textlint "src/**/*.{html,jsx,tsx}"
```

```
/path/to/src/example.tsx
  3:16  error  Javascript => JavaScript  prh
```

## Things to know

- It doesn't fix files. `textlint --fix` leaves files handled by this plugin unchanged.
- It supports only `.html`, `.jsx` and `.tsx`. Vue, Svelte, Astro and template engines are not supported.
- It reports nothing in text that may be only part of a paragraph, such as text with an image without a name or `{name}` in it, a table cell without a full sentence, or a `title` that is not a sentence. Rules that check whole sentences would give wrong results there. If a rule checks single words, as `prh` does, add it to [`partialTextRules`](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#partialtextrules) to get its reports there too:

```json title=".textlintrc.json"
{
  "plugins": {
    "@markuplint/markup": {
      "partialTextRules": ["prh"]
    }
  }
}
```

The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#readme) describes how each element is handled, how to turn rules off with comments, and the known limitations.
