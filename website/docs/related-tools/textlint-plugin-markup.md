---
sidebar_label: 'textlint plugin'
---

# textlint plugin for HTML and JSX

`@markuplint/textlint-plugin-markup` is a plugin of [textlint](https://textlint.org/). With it, textlint checks the text in your HTML and JSX files.

:::info
This is neither a feature nor a plugin of Markuplint. You add it to textlint, and no rule of Markuplint runs. It uses the parsers and the configuration file of Markuplint to read your files, but you don't need to install `markuplint` itself.
:::

:::caution[Experimental]
This package is **experimental**. Its options, and the text that the rules get, may change in a minor release.
:::

## What it does

It gives the rules of textlint the text as a reader sees it, without the markup. A word is one word even with a tag in the middle of it:

```tsx title="src/example.tsx"
export const Example = () => (
  <p>
    Written in Java<b>script</b>.
  </p>
);
```

A rule gets `Written in Javascript.` here, and what it reports has the position in your file.

It gives the rules the words in attributes too: the alternative text of an image stands in the sentence in the place of the image, and so does the `aria-label` of a link without words of its own. A `title`, a `placeholder` or the name of a `nav` is read by itself. The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#alternative-texts-and-descriptions) says what is read and where.

## Installation

```shell npm2yarn
npm install -D textlint @markuplint/textlint-plugin-markup
```

To check JSX, install the parser as well:

```shell npm2yarn
npm install -D @markuplint/jsx-parser
```

The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#install) has the versions of Node.js and textlint that it needs, and the other packages that some configurations need.

## Configuration

Add the plugin to the configuration file **of textlint**. `@markuplint/markup` is the short form of the package name. This example uses the rule [`textlint-rule-prh`](https://github.com/textlint-rule/textlint-rule-prh), which you install separately:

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

HTML needs nothing more. For JSX, set the parser in the configuration file of Markuplint, which the plugin reads:

```json class=config title=".markuplintrc.json"
{
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  }
}
```

If your components stand for HTML elements, the plugin also follows the [`pretenders`](/docs/guides/beyond-html#pretenders) in that file.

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

- **It doesn't fix files.** `textlint --fix` leaves the files that this plugin reads as they are.
- **It reads `.html`, `.jsx` and `.tsx` only.** Vue, Svelte, Astro and template engines are not supported.
- **It reports nothing in a text that may be only a part of a paragraph**, such as one with an image without a name or `{name}` in it, a table cell without a full sentence, or a `title` that is not a sentence. A rule that judges a whole sentence would be wrong there. For a rule that judges single words, such as `prh`, name it in [`partialTextRules`](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#partialtextrules) to get its reports there too:

```json title=".textlintrc.json"
{
  "plugins": {
    "@markuplint/markup": {
      "partialTextRules": ["prh"]
    }
  }
}
```

The [README of the package](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/textlint-plugin-markup#readme) explains the details: how each element is read, how to turn rules off with comments, and the known limitations.
