# @markuplint/textlint-plugin-markup

[![npm version](https://badge.fury.io/js/%40markuplint%2Ftextlint-plugin-markup.svg)](https://www.npmjs.com/package/@markuplint/textlint-plugin-markup)

A [textlint](https://textlint.org/) plugin that checks the text in HTML, JSX, Vue, Svelte and Astro. It extracts the text with the parsers and the configuration of [markuplint](https://markuplint.dev/), and passes it to the textlint rules without the markup.

> [!WARNING]
> This package is experimental. Its options, and the text and nodes that it passes to the rules, may change in a minor release.

A word stays one word for the rules even if it has a tag such as `<span>` in the middle, and text directly in a `div` is a paragraph, as in the [HTML Standard](https://html.spec.whatwg.org/multipage/dom.html#paragraphs):

```tsx
export const Example = () => (
  <div>
    ウ<span>エブ</span>の段落。
    <p>次の段落。</p>
  </div>
);
```

ウエブ is an unwanted spelling of ウェブ ("web"). If your dictionary has this entry, [`textlint-rule-prh`](https://github.com/textlint-rule/textlint-rule-prh) reports it at the position of ウ in the file.

[`textlint-plugin-html`](https://github.com/textlint/textlint-plugin-html) and [`textlint-plugin-jsx`](https://github.com/hata6502/textlint-plugin-jsx) pass the source to the rules as it is. With them, ウ and エブ are two separate texts, and the text directly in the `div` is not a paragraph. They support `--fix`, and this plugin does not.

## Install

```shell
$ npm install -D textlint @markuplint/textlint-plugin-markup

$ yarn add -D textlint @markuplint/textlint-plugin-markup
```

It requires Node.js 24 or later, and textlint 16.2.1 or a later 16.x. Depending on your configuration, you also need these packages. The parsers and `@markuplint/pretenders` must be version 5.12.0 or later:

- `@markuplint/jsx-parser`, for `.jsx` and `.tsx`
- `@markuplint/vue-parser`, `@markuplint/svelte-parser` and `@markuplint/astro-parser`, for the files of those languages
- `@markuplint/vue-spec`, for `.vue`
- `@markuplint/pretenders`, if your markuplint configuration has `pretenders.scan`, `pretenders.auto`, `pretenders.globalComponents` or a pretender with a `filePath`. For components that are not JSX, also install [the parser for their files](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/pretenders#readme)
- Any other package named in your markuplint configuration, such as `@markuplint/react-spec`

You don't need `markuplint` itself. The plugin uses its configuration but does not run its rules.

## Usage

Add the plugin to the textlint configuration, `.textlintrc.json`. `@markuplint/markup` is the short form of the package name:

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

The plugin parses files according to the markuplint configuration. For every language but HTML, set its parser in `.markuplintrc.json`. For Vue, also name `@markuplint/vue-spec`: it tells what `v-text`, `v-html` and `v-show` do, and without it the text that they replace is reported.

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

The rule in this example uses a dictionary, `prh.yml`:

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

## How text is extracted

The rules get the text as a reader sees it:

- A paragraph is a `p`, or a run of text in an element that can contain paragraphs (`div`, `li`, `td`).
- The tags of elements that only style words (`span`, `b`, `small`) are removed, and so are `<wbr>` and the reading in a `ruby`. A comment is removed from the sentence around it (see [Comments](#comments)).
- White space is collapsed into one space, as in a browser. In HTML, a line break between two Japanese or Chinese characters is removed, as in Firefox. In JSX, it becomes a space, because the compiler puts one there: `一、` and `二。` on two lines are `一、 二。`.
- Vue, Svelte and Astro files are read as their compilers write the page:
  - Svelte removes the white space at the start and the end of what an element or a block (`{#if}`) contains. The rest is read as in HTML.
  - Vue removes a run of white space alone at the start or the end of what an element contains, and one between two elements that has a line break. Every other run becomes one space.
  - Astro is read as Astro 7 compiles it by default (`compressHTML: 'jsx'`), as JSX. The text directly in a component or a custom element is left as written, and read as in HTML.
  - The content of a `pre`, a `textarea` and the like stays as written.
- Strings in expressions are included: `{' '}` and `{"text"}` in JSX, Svelte and Astro, `{{ 'text' }}` in Vue, and both strings in `{isNew ? 'Add' : 'Edit'}`.
- A `<br>` is a line break within the paragraph. It does not end the paragraph.
- `sub` and `sup` are part of the text around them (`CO<sub>2</sub>` is `CO2`), except for a `sup` that refers to a note. That is a `sup` after the end of a sentence on the same line (`文です。<sup>1</sup>`), one that contains only a link, or one that starts with `※` or `注`. Its text is checked separately, after the paragraph, and the paragraph around it is still a whole one.
- A `q` gets the quotation marks that a browser adds for the surrounding `lang`. If there is no `lang`, text with kana is treated as Japanese (`「」`), and any other text gets `“”`.

### Alternative texts and descriptions

The rules also get words that are not in the content of an element: its accessible name, as markuplint computes it ([Accessible Name and Description Computation](https://w3c.github.io/accname/)), and its description.

If an element is part of a sentence, its name **is part of the sentence** where the element is. This applies to the `alt` of an image (also in a `picture`), to the name of a link or of an element with `role="img"` or `role="button"` that has no text of its own, and to the name of an `svg`. `<p>Press <img alt="Search"> to start.</p>` is one sentence: `Press Search to start.`.

- An image marked as decoration (`alt=""`, `role="presentation"`, `aria-hidden="true"`) that shows no text is left out, and the sentence continues. An image with no name and no such mark splits the sentence.
- If a name covers text that is visible (`<a aria-label="Price of the plan">here</a>`), the rules get the paragraph twice: once with the visible text, and once with the names. A problem that both give at one position is reported once. In such a file, problems about the whole document are not reported. A rule that counts over the whole document and reports at one position counts both.
- A name from `aria-labelledby` is read where the attribute is. A problem that is only in those words is reported where the words are written.
- The name of a link is the text of the link, so `prh` skips it unless its option `checkLink` is set.

These are **read on their own**:

- a `title` that is not the name, `aria-description`, `placeholder`, and the `value` of a button
- the `label` of an `option` or an `optgroup`, which the browser shows
- the name of an element that is not part of a sentence (`nav`, `iframe`, `area`, `button`) or of a block
- the `alt` or `aria-label` of an element with `hidden`

If such a text has no sentence in it, only the rules in [`partialTextRules`](#partialtextrules) report problems in it, because it may not be a paragraph. The same is true of a paragraph that has nothing but the name of an image.

A name is not read in these cases:

- it can't be determined from the source (`alt={label}`, `:alt="label"` in Vue, `alt="{count} items"` in Svelte, a spread attribute that may replace it, `aria.name` in a `pretenders` setting)
- the element can't have a name (`aria-label` on a `span`)
- it is a default of the browser (the label of a submit button without a `value`)

The text that `aria-describedby` refers to is read where it is written.

### The nodes

The rules get the same nodes as for the same text in Markdown, except for images, tables and `hr`. Their options therefore work as they do for Markdown:

| HTML                             | textlint node                                                      |
| -------------------------------- | ------------------------------------------------------------------ |
| `a` with an `href`               | `Link`                                                             |
| `em`, `strong`                   | `Emphasis`, `Strong`                                               |
| `del`, `s`                       | `Delete`                                                           |
| `code`                           | `Code`, whatever its contents                                      |
| `br`                             | `Break`                                                            |
| `h1` to `h6`                     | `Header`, with the level of the element                            |
| `ul`, `menu`, `ol`, and the `li` | `List`¹, `ListItem`                                                |
| `blockquote`                     | `BlockQuote`                                                       |
| `pre` that has only a `code`     | `CodeBlock`, with the language from its `class`²                   |
| any other text                   | `Paragraph`                                                        |
| a comment                        | `Html` in the document, after the list, quotation or text it is in |

¹ `ordered` is set unless the list of the `li` is in another file. `start` is set if the number of the first item can be determined from the source.

² `<code class="language-js">`. In JSX, `className` is treated as `class` if `specs` in the markuplint configuration has `@markuplint/react-spec`.

As in Markdown, a word that is partly in another node (`ウ<em>エブ</em>`) is two texts for `prh`. By default, `prh` skips links, `em` and quotations. You can change this with its options `checkLink`, `checkEmphasis` and `checkBlockQuote`.

### Comments

The directives of [`textlint-filter-rule-comments`](https://github.com/textlint/textlint-filter-rule-comments) work in HTML comments. In JSX and Astro files, they work in JavaScript comments in an expression (`{/* textlint-disable prh */}`). In JSX files, they also work outside the markup (`// textlint-disable prh`). They apply to everything after them in the file, until a `textlint-enable`:

```html
<!-- textlint-disable prh -->
<p>ウエブと書いていた。</p>
<!-- textlint-enable prh -->
```

Use the rule name that textlint prints after a message. For a rule in a preset, use the full name, such as `ja-technical-writing/ja-no-weak-phrase`.

Comments in `<script>` and `<style>` are ignored. In Astro files, so are the JavaScript comments in the front matter and in the braces of a tag or an attribute. Comments are used only for these directives, and no rule reports anything about a comment itself.

## Partial paragraphs

If a paragraph has an image without a name or an expression in it, the rules get it in parts. A rule that checks a sentence or a paragraph would treat a part as the whole. For this reason, **nothing is reported for a part unless the rule is listed in `partialTextRules`**. A problem that covers several texts, such as the whole document, is never reported if one of them is a part.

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

A list of rule names, as textlint prints them after a message. The problems that these rules find are also reported in text that is only part of a paragraph, or that may not be a whole one.

This includes every text in a paragraph, a heading, a list item or a quotation that contains something that can't be determined from the source, such as:

- an image without a name, a control or a custom element
- a link whose address is unknown (`href={url}`, `{...props}`, or a component whose pretender does not define the `href`)
- an empty element (`<span id="total"></span>`, `<i class="icon"></i>`), because a script, a style sheet or an attribute may put something there
- an element that can be hidden (`hidden`, `popover`, and `v-show` or `x-show` when `specs` in the markuplint configuration has `@markuplint/vue-spec` or `@markuplint/alpine-spec`)
- an expression whose value is unknown (`{name}さん、…`), or that has more than one possible value (`{isNew ? 'Add' : 'Edit'}`)
- a component that may render something other than its children (see [Components](#components))

It also includes text that may not be a paragraph:

- in a button, a `label`, an `option`, or a `pre` that is not known to be code
- in an attribute that is read on its own, or in a paragraph that has nothing but the name of an image
- in a table cell, a caption, a `dt`, a `div` or another element that is not in [the table above](#the-nodes), if no sentence ends in it (`<td>品名</td>`). A `div` in a list item or a quotation is treated as that item or quotation
- in an element such as `span` at the root of a JSX expression (`const label = <span>…</span>;`), because the text next to it is unknown

The default is an empty list. Add the rules that check individual words, such as `prh`. Otherwise `prh` reports nothing in `<td>ウエブ</td>`.

### Components

[`pretenders`](https://markuplint.dev/docs/guides/beyond-html#pretenders) in the markuplint configuration define which element a component renders. Text in a component that renders a `p` is a paragraph.

For a component that renders a link, define the `href` as well. Otherwise the address of the link is unknown, and the text around it is treated as partial. Set `inheritAttrs` if the component passes all of its props to the element, or name the prop that has the value with `fromAttr`:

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

What the component renders around its children (`slots`) and next to them (`contents`) is treated as if it were written there. If there is a heading next to the children, they are a paragraph of their own. If there is an icon next to them, they are part of a paragraph. The children of a component without a pretender are also treated as partial.

Text that the component itself renders is combined with its children, so a sentence that starts in one and ends in the other is one sentence. Nothing is reported about the component's own text where the component is used, because that text is in the file of the component. Children that the component does not render are checked separately.

## No support for `--fix`

Rules work on the text without the markup, so their fixes can't be written back to the file. `textlint --fix` leaves the files of this plugin unchanged. In the same run, it still fixes the files of other plugins, such as Markdown.

Versions of textlint before 16.2.1 would replace the file with the extracted text, and the markup would be lost. With those versions, the plugin throws an error, even without `--fix`. If textlint is bundled in another program, the plugin can't detect the version. It then checks the files as usual but throws an error on a fix, whatever the version is. Exclude the files of this plugin from the fix.

- With `--fix`, textlint runs only the rules that support fixing. It prints the number of remaining problems only when it has fixed something, so it can exit with 1 and print nothing. Run it without `--fix` to see all of the problems.
- If a file has a syntax error, a run with `--fix` stops, and no file is fixed.

## Not supported yet

- Only `.html`, `.jsx`, `.tsx`, `.vue`, `.svelte` and `.astro` files are supported, and there is no option for other extensions. Of a `.vue` file, only the `<template>` in the file is read: not a custom block (`<i18n>`), a template that `src` names, or a template in Pug (`<template lang="pug">`). None of these is an error ([#5675](https://github.com/markuplint/markuplint/issues/5675)).
- Rules for images, tables or `hr` report nothing, because there are no nodes for them ([#5676](https://github.com/markuplint/markuplint/issues/5676)).
- With an Astro before 7, or a project whose `compressHTML` is not `'jsx'`, the page keeps white space that the plugin does not ([#5677](https://github.com/markuplint/markuplint/issues/5677)). A line break between a text and a tag, or between two tags, is a space in such a page and none here, so two English words are read as one. A line break between two Japanese characters is removed in such a page, and is a space here.

## What can't be detected

- Style sheets are ignored. An element is treated according to its meaning in HTML, whatever its `display` and `white-space` are.

## Notes

- `excludeFiles` in the markuplint configuration has no effect. List the files in `.textlintignore` instead.
- Do not use `textlint --cache`. It does not check a file again when only the markuplint configuration or a component has changed.
- Rules that split the text into sentences, such as `sentence-length`, join a sentence that ends in a link, an `em` or a `strong` with the next one (`<strong>注意。</strong>触らないこと。`), as they do in Markdown (`**注意。** 触らないこと。`).
- A line number in the message of a rule (`Line 5 sentence length(120) exceeds …`) is a line of the extracted text, not of the file.
- A syntax error is reported at 1:0, and textlint adds a stack trace and a request to report it to the author of the plugin. The message has the real position and the reason: `The markup cannot be read (2:10): …`.
