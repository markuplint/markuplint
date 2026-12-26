# @markuplint/textlint-plugin-markup

[![npm version](https://badge.fury.io/js/%40markuplint%2Ftextlint-plugin-markup.svg)](https://www.npmjs.com/package/@markuplint/textlint-plugin-markup)

A plugin of [textlint](https://textlint.org/) that checks the text of HTML, JSX, Vue, Svelte and Astro. It finds the text with the parsers and the configuration of [markuplint](https://markuplint.dev/), and gives it to the rules of textlint without the markup.

> [!WARNING]
> This package is experimental. Its options, and the text and the structure that the rules get, may change in a minor release.

A rule sees a word as one even with a tag such as `<span>` in the middle of it, and a text directly in a `div` is a paragraph, as in the [HTML Standard](https://html.spec.whatwg.org/multipage/dom.html#paragraphs):

```tsx
export const Example = () => (
  <div>
    ウ<span>エブ</span>の段落。
    <p>次の段落。</p>
  </div>
);
```

ウエブ is an unwanted spelling of ウェブ ("web"). With a dictionary that says so, [`textlint-rule-prh`](https://github.com/textlint-rule/textlint-rule-prh) reports it at the position of ウ in the file.

[`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html) and [`textlint-plugin-jsx`](https://github.com/hata6502/textlint-plugin-jsx) give the rules the source as it is. ウ and エブ are two texts there, and the text directly in the `div` is not a paragraph. They can fix, and this plugin cannot.

## Install

```shell
$ npm install -D textlint @markuplint/textlint-plugin-markup

$ yarn add -D textlint @markuplint/textlint-plugin-markup
```

It needs Node.js 24 or later, and textlint 16.2.1 or a later 16.x. Install these as well when they apply, the parsers and `@markuplint/pretenders` in version 5.12.0 or later:

- `@markuplint/jsx-parser`, for `.jsx` and `.tsx`
- `@markuplint/vue-parser`, `@markuplint/svelte-parser` and `@markuplint/astro-parser`, for the files of those languages
- `@markuplint/vue-spec`, for `.vue`
- `@markuplint/pretenders`, when the configuration of markuplint has `pretenders.scan`, `pretenders.auto` or a pretender with a `filePath`. To read components that are not JSX, it needs [the parser of their files](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/pretenders#readme) as well
- The other packages that the configuration of markuplint names, such as `@markuplint/react-spec`

`markuplint` itself is not needed: the plugin reads its configuration, and does not run its rules.

## Usage

Name the plugin in the configuration of textlint, `.textlintrc.json`. `@markuplint/markup` is short for the name of the package:

```json
{
  "plugins": {
    "@markuplint/markup": true
  },
  "rules": {
    "prh": { "rulePaths": ["./prh.yml"] }
  }
}
```

It reads the files as the configuration of markuplint says. Every language but HTML needs its parser there, in `.markuplintrc.json`. Name `@markuplint/vue-spec` as well for Vue: it tells what `v-text`, `v-html` and `v-show` do, without which the text that they replace is reported.

```json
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

The rule of this example has a dictionary, `prh.yml`:

```yaml
version: 1
rules:
  - expected: ウェブ
    patterns:
      - ウエブ
```

Then run textlint:

```console
$ npx textlint "src/**/*.{html,jsx,tsx,vue,svelte,astro}"

/path/to/src/example.tsx
  3:5  error  ウエブ => ウェブ  prh
```

## How the text is read

A rule gets the text as a reader sees it:

- A paragraph is a `p`, or a run of text in an element that takes paragraphs (`div`, `li`, `td`).
- An element that only styles its words (`span`, `b`, `small`) leaves nothing in the text, and neither do `<wbr>` and the reading of a `ruby`. A comment is taken out of the sentence that it stands in (see [Comments](#comments)).
- White space becomes one space, as in a browser. In HTML, a line break between two Japanese or Chinese characters becomes nothing, as in Firefox. In JSX, it becomes a space, which the compiler puts there: `一、` and `二。` on two lines are `一、 二。`.
- A file of Vue, Svelte or Astro is read as its compiler writes the page:
  - Svelte removes the white space at the start and the end of what an element or a block (`{#if}`) has. The rest is read as in HTML.
  - Vue removes a run of white space alone that is at the start or the end of what an element has, or is between two elements and has a line break. It makes one space of every other run.
  - Astro is read as Astro 7 compiles it by default (`compressHTML: 'jsx'`), as JSX. The text directly in a component or a custom element is left as written, and read as in HTML.
  - The content of a `pre`, a `textarea` and the like is as it is written.
- A string in an expression is read: `{' '}` and `{"text"}` in JSX, Svelte and Astro, `{{ 'text' }}` in Vue, and each of the two in `{isNew ? 'Add' : 'Edit'}`.
- A `<br>` is a line break in the paragraph, which goes on after it.
- `sub` and `sup` are read with the text around them (`CO<sub>2</sub>` is `CO2`). A `sup` that refers to a note is not, and the paragraph around it stays whole: one after the end of a sentence in the same line (`文です。<sup>1</sup>`), one with nothing but a link, and one that starts with `※` or `注`. Its own text is read apart, after the paragraph.
- A `q` has the quotation marks that a browser puts there for the `lang` around it. When no `lang` tells the language, a text with kana is taken for Japanese (`「」`), and any other for one with `“”`.

### The nodes

A rule gets the nodes that Markdown gives for the same text, except those for an image, a table and a `hr`. Its options therefore work as they do there:

| HTML                             | Node of textlint                                                        |
| -------------------------------- | ----------------------------------------------------------------------- |
| `a` with an `href`               | `Link`                                                                  |
| `em`, `strong`                   | `Emphasis`, `Strong`                                                    |
| `del`, `s`                       | `Delete`                                                                |
| `code`                           | `Code`, whatever is in it                                               |
| `br`                             | `Break`                                                                 |
| `h1` to `h6`                     | `Header`, with the level of the element                                 |
| `ul`, `menu`, `ol`, and the `li` | `List`¹, `ListItem`                                                     |
| `blockquote`                     | `BlockQuote`                                                            |
| `pre` with nothing but a `code`  | `CodeBlock`, with the language of its `class`²                          |
| any other text                   | `Paragraph`                                                             |
| a comment                        | `Html`, in the document: after the list, quotation or text it stands in |

¹ `ordered` is there unless the list of the `li` is in another file, and `start` when the markup tells the number of the first item.

² `<code class="language-js">`. In JSX, `className` is read as the `class` when the `specs` of markuplint name `@markuplint/react-spec`.

As in Markdown, a word with a part of it in another node (`ウ<em>エブ</em>`) is two texts for `prh`. It skips a link, an `em` and a quotation unless its options `checkLink`, `checkEmphasis` and `checkBlockQuote` say otherwise.

### Comments

The directives of [`textlint-filter-rule-comments`](https://github.com/textlint/textlint-filter-rule-comments) work in a comment of HTML and, in a file of JSX or Astro, in one of JavaScript in an expression (`{/* textlint-disable prh */}`). In JSX, they work outside of the markup too (`// textlint-disable prh`). They are for all that comes after them in the file, until a `textlint-enable`:

```html
<!-- textlint-disable prh -->
<p>ウエブと書いていた。</p>
<!-- textlint-enable prh -->
```

A rule has the name that textlint prints after a message. For one of a preset, that is the whole of `ja-technical-writing/ja-no-weak-phrase`.

A comment in a `<script>` or in a `<style>` is not read. In a file of Astro, neither is one of JavaScript in the front matter, or in the braces of a tag or of an attribute. The comments are there for these directives only: no rule reports anything about a comment itself.

## What is not known to be a whole paragraph

A paragraph that has an image or an expression in it is read in parts. A rule that judges a sentence or a paragraph would count a part as the whole, so **no diagnostic is given for a part, unless `partialTextRules` names the rule**. One about several texts, such as the whole document, is never given when one of them is a part.

### `partialTextRules`

```json
{
  "plugins": {
    "@markuplint/markup": {
      "partialTextRules": ["prh", "ja-technical-writing/ja-no-weak-phrase"]
    }
  }
}
```

The ids of the rules, as textlint prints them after a message, whose diagnostics are kept in a text that is only a part of a paragraph, or that is not known to be a whole one. That is every text in a paragraph, a heading, an item or a quotation with something in it that the markup does not tell, such as:

- an image, a control or a custom element
- a link whose address the code does not tell (`href={url}`, `{...props}`, a component that does not say what its `href` is)
- an element with nothing in it (`<span id="total"></span>`, `<i class="icon"></i>`), as a script, a style sheet or an attribute can put something there
- an element that can be hidden (`hidden`, `popover`, and `v-show` or `x-show` when the `specs` of markuplint name `@markuplint/vue-spec` or `@markuplint/alpine-spec`)
- an expression whose value the code does not tell (`{name}さん、…`), or that has more than one (`{isNew ? 'Add' : 'Edit'}`)
- a component that is not known to render its children alone (see [Components](#components))

And it is a text that nothing says is a paragraph:

- in a button, a `label`, an `option`, or a `pre` that is not known to be code
- in a cell of a table, a caption, a `dt`, a `div` or another element that is not in [the table above](#the-nodes), when no sentence ends in it (`<td>品名</td>`). A `div` in an item or in a quotation is read as that item or quotation
- in an element such as `span` at the root of an expression of JSX (`const label = <span>…</span>;`), as the code does not tell what it is put beside

It is empty by default. Name the rules that judge a word by itself, such as `prh`: without its name there, `prh` reports nothing in `<td>ウエブ</td>`.

### Components

[`pretenders`](https://markuplint.dev/docs/guides/beyond-html#pretenders) in the configuration of markuplint tell which element a component stands for. The text in a component that stands for a `p` is a paragraph.

For a component that stands for a link, tell the `href` as well. Without it, the address of the link is not known, and the text around it is read in parts. `inheritAttrs` says that the component gives all of its props to the element, and `fromAttr` names the prop that has the value:

```json
{
  "pretenders": {
    "data": [
      { "selector": "Link", "as": { "element": "a", "inheritAttrs": true } },
      {
        "selector": "RouterLink",
        "as": { "element": "a", "attrs": [{ "name": "href", "value": { "fromAttr": "to" } }] }
      }
    ]
  }
}
```

What the component renders around its children (`slots`) and beside them (`contents`) counts as if it was written there. With a heading beside them, they are a paragraph of their own, and with an icon beside them, a part of one. In a component without a pretender, they are a part as well.

A text that the component renders by itself is read together with its children, so a sentence that starts in the one and ends in the other is one sentence. The text is in the file of the component, so nothing is reported about it where the component is used. Children that the component does not render are read apart.

## It only lints

What a rule would fix is the text without the markup, which cannot be written back to the file. So `textlint --fix` leaves the files that this plugin reads as they are, and fixes those that another plugin reads, such as Markdown, in the same run. A textlint before 16.2.1 would replace the files with that text, so the plugin gives an error there, without `--fix` too. When a program has textlint bundled in it, the plugin cannot tell the version. It checks the files there, and gives an error for a fix, whatever the version is: leave the files that the plugin reads out of the fix.

- With `--fix`, textlint runs only the rules that can fix. It gives the number of the problems that remain, and gives it only when it has fixed something, so it can exit with 1 and print nothing. Run it without `--fix` to see all of the problems.
- A file with an error of syntax stops a run with `--fix`, and no file is fixed.

A textlint before 16.2.1 does not do so. It can replace a file with its text, and the markup is lost.

## Known limitations

What is read:

- Only `.html`, `.jsx`, `.tsx`, `.vue`, `.svelte` and `.astro` files are read, and there is no option for another extension.
- Of a `.vue` file, only the `<template>` that is in the file is read: not a custom block (`<i18n>`), nor a template that `src` names. A template in Pug (`<template lang="pug">`) is not read either. There is no error for any of them.
- An Astro before 7, or a project whose `compressHTML` is not `'jsx'`, keeps white space that the plugin reads as Astro 7 writes it. A line break between a text and a tag, or between two tags, is a space in the page there, and none here: two English words are read as one. A line break between two Japanese characters is one in the page there, and a space here.
- An attribute (`alt`, `title`) is not read.
- A style sheet is not read. An element is taken for what it is in HTML, whatever its `display` and its `white-space` are.
- `excludeFiles` of markuplint has no effect. Name the files in `.textlintignore`.
- A rule for an image, a table or a `hr` has nothing to say, as there is no node for them.
- Do not use `textlint --cache`. It does not check a file again when only the configuration of markuplint, or a component, has changed.

What is reported:

- A rule that splits the text into sentences, such as `sentence-length`, takes a sentence that ends in a link, an `em` or a `strong` for one with the next (`<strong>注意。</strong>触らないこと。`), as it does in Markdown (`**注意。** 触らないこと。`).
- A line in the message of a rule (`Line 5 sentence length(120) exceeds …`) is a line of the text that the rule gets, not of the file.
- An error of syntax is reported at 1:0, with a stack trace and a request to report it to the author of the plugin, which are of textlint. The message has the position and the reason: `The markup cannot be read (2:10): …`.
