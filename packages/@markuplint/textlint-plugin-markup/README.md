# @markuplint/textlint-plugin-markup

[![npm version](https://badge.fury.io/js/%40markuplint%2Ftextlint-plugin-markup.svg)](https://www.npmjs.com/package/@markuplint/textlint-plugin-markup)

A plugin of [textlint](https://textlint.org/) that checks the text of HTML and JSX. It finds the text with the parsers and the configuration of [markuplint](https://markuplint.dev/), and gives it to the rules of textlint without the markup.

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

It reads the files as the configuration of markuplint says. JSX needs a parser there, in `.markuplintrc.json`:

```json
{
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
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
$ npx textlint "src/**/*.{html,jsx,tsx}"

/path/to/src/example.tsx
  3:5  error  ウエブ => ウェブ  prh
```

## How the text is read

A rule gets the text as a reader sees it:

- A paragraph is a `p`, or a run of text in an element that takes paragraphs (`div`, `li`, `td`).
- An element that only styles its words (`span`, `b`, `small`) leaves nothing in the text, and neither do `<wbr>` and the reading of a `ruby`. A comment is taken out of the sentence that it stands in (see [Comments](#comments)).
- White space becomes one space, as in a browser. In HTML, a line break between two Japanese or Chinese characters becomes nothing, as in Firefox. In JSX, it becomes a space, which the compiler puts there: `一、` and `二。` on two lines are `一、 二。`.
- A string in an expression of JSX is read: `{' '}`, `{"text"}`, and each of the two in `{isNew ? 'Add' : 'Edit'}`.
- A `<br>` is a line break in the paragraph, which goes on after it.
- `sub` and `sup` are read with the text around them (`CO<sub>2</sub>` is `CO2`). A `sup` that refers to a note is not, and the paragraph around it stays whole: one after the end of a sentence in the same line (`文です。<sup>1</sup>`), one with nothing but a link, and one that starts with `※` or `注`. Its own text is read apart, after the paragraph.
- A `q` has the quotation marks that a browser puts there for the `lang` around it. When no `lang` tells the language, a text with kana is taken for Japanese (`「」`), and any other for one with `“”`.

### Alternative texts and descriptions

The plugin also reads what an element says in words that are not its content: its accessible name, as markuplint computes it ([Accessible Name and Description Computation](https://w3c.github.io/accname/)), and its description.

A name **stands in the sentence** in the place of the element, when the element is in the sentence: the `alt` of an image (in a `picture` too), and the name of a link or of an element with `role="img"` or `role="button"` that has no words of its own, and of a named `svg`. `<p>Press <img alt="Search"> to start.</p>` is one sentence, `Press Search to start.`.

- A picture that says it is decoration (`alt=""`, `role="presentation"`, `aria-hidden="true"`) and shows no words is left out, and the sentence goes on. A picture that says nothing cuts the sentence in parts.
- **A name over words that are seen** (`<a aria-label="Price of the plan">here</a>`) gives the paragraph twice: what is seen, and what the names say. A rule therefore checks it twice. A diagnostic that both give at one place is given once, and one about the whole document is not given in such a file. A rule that counts over the whole document and reports at one place counts both.
- A name from `aria-labelledby` is read where the attribute is, and a diagnostic about those words alone is given where they are written.
- The name of a link is the text of the link, so `prh` skips it unless its option `checkLink` says otherwise.

These are **read by themselves**: a `title` that is not the name, `aria-description`, `placeholder`, the `value` of a button, the `label` of an `option` and of an `optgroup` (what they show), the name of an element that is in no sentence (`nav`, `iframe`, `area`, a `button`) and of a block, and the `alt` or `aria-label` of an element with `hidden`. As a text that nothing says is a paragraph, one without a sentence is read [only by the rules in `partialTextRules`](#partialtextrules), and so is a paragraph that has nothing but the name of an image.

A name is not read when the markup does not tell it (`alt={label}`, a spread attribute that may give another one, `aria.name` of a `pretenders` setting), when the element cannot have one (`aria-label` on a `span`), or when it is a default of the browser (the label of a submit button without a `value`). `aria-describedby` refers to a text that is read where it is written.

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

The directives of [`textlint-filter-rule-comments`](https://github.com/textlint/textlint-filter-rule-comments) work in a comment of HTML and, in a file of JSX, in one of JavaScript, both in an element (`{/* textlint-disable prh */}`) and outside of it (`// textlint-disable prh`). They are for all that comes after them in the file, until a `textlint-enable`:

```html
<!-- textlint-disable prh -->
<p>ウエブと書いていた。</p>
<!-- textlint-enable prh -->
```

A rule has the name that textlint prints after a message. For one of a preset, that is the whole of `ja-technical-writing/ja-no-weak-phrase`.

A comment in a `<script>` or in a `<style>` is not read. The comments are there for these directives only: no rule reports anything about a comment itself.

## What is not known to be a whole paragraph

A paragraph that has an image without a name, or an expression in it, is read in parts. A rule that judges a sentence or a paragraph would count a part as the whole, so **no diagnostic is given for a part, unless `partialTextRules` names the rule**. One about several texts, such as the whole document, is never given when one of them is a part.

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

- an image without a name, a control or a custom element
- a link whose address the code does not tell (`href={url}`, `{...props}`, a component that does not say what its `href` is)
- an element with nothing in it (`<span id="total"></span>`, `<i class="icon"></i>`), as a script, a style sheet or an attribute can put something there
- an element that can be hidden (`hidden`, `popover`, `x-show`)
- an expression whose value the code does not tell (`{name}さん、…`), or that has more than one (`{isNew ? 'Add' : 'Edit'}`)
- a component that is not known to render its children alone (see [Components](#components))

And it is a text that nothing says is a paragraph:

- in a button, a `label`, an `option`, or a `pre` that is not known to be code
- in an attribute that is read by itself, or in a paragraph that has nothing but the name of an image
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

- Only `.html`, `.jsx` and `.tsx` files are read, and there is no option for another extension.
- A style sheet is not read. An element is taken for what it is in HTML, whatever its `display` and its `white-space` are.
- `excludeFiles` of markuplint has no effect. Name the files in `.textlintignore`.
- A rule for an image, a table or a `hr` has nothing to say, as there is no node for them.
- Do not use `textlint --cache`. It does not check a file again when only the configuration of markuplint, or a component, has changed.

What is reported:

- A rule that splits the text into sentences, such as `sentence-length`, takes a sentence that ends in a link, an `em` or a `strong` for one with the next (`<strong>注意。</strong>触らないこと。`), as it does in Markdown (`**注意。** 触らないこと。`).
- A line in the message of a rule (`Line 5 sentence length(120) exceeds …`) is a line of the text that the rule gets, not of the file.
- An error of syntax is reported at 1:0, with a stack trace and a request to report it to the author of the plugin, which are of textlint. The message has the position and the reason: `The markup cannot be read (2:10): …`.
