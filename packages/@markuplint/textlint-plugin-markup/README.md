# @markuplint/textlint-plugin-markup

A plugin of [textlint](https://textlint.org/) that checks the text of HTML and JSX. It finds the text with the parsers and the configuration of [markuplint](https://markuplint.dev/), and gives it to the rules of textlint without the markup.

> [!WARNING]
> **Do not run `textlint --fix` on the files that this plugin reads.** When no rule of the run can fix, textlint replaces each file with its text, without the markup, and exits with 0. The package is not published until textlint has changed that. See [It only lints](#it-only-lints).

A rule sees a word as one even when a tag stands in the middle of it, and a text directly in a `div` is a paragraph, as in the [HTML Standard](https://html.spec.whatwg.org/multipage/dom.html#paragraphs):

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

## Requirements

The package is not published yet, so it runs in the repository of markuplint only. It needs:

- Node.js 24 or later, and textlint 16.1.4 or a later 16.x
- `@markuplint/jsx-parser`, for `.jsx` and `.tsx`
- `@markuplint/pretenders`, when the configuration of markuplint has `pretenders.scan`, `pretenders.auto` or a pretender with a `filePath`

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
- An element that only styles its words (`span`, `b`, `small`) is left out, and so are `<wbr>`, a comment and the reading of a `ruby`.
- White space becomes one space, as in a browser. In HTML, a line break between two Japanese or Chinese characters becomes nothing, as in Firefox. In JSX, it becomes a space, which the compiler puts there: `一、` and `二。` on two lines are `一、 二。`.
- A string in an expression of JSX is read: `{' '}`, `{"text"}`, and each of the two in `{isNew ? 'Add' : 'Edit'}`.
- `sub` and `sup` are read with the text around them (`CO<sub>2</sub>` is `CO2`). A `sup` that refers to a note is not, and the paragraph around it stays whole: one after the end of a sentence (`文です。<sup>1</sup>`), one with nothing but a link, and one that starts with `※` or `注`. Its own text is read apart, after the paragraph.
- A `q` has the quotation marks that a browser puts there for the `lang` around it. When no `lang` tells the language, a text with kana is taken for Japanese (`「」`), and any other for one with `“”`.

## What is not known to be a whole paragraph

A paragraph that has a link, an emphasis or an expression in it is read in parts. A rule that judges a sentence or a paragraph would count a part as the whole, so **no diagnostic is given for a part, unless `partialTextRules` names the rule**.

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

The ids of the rules, as textlint prints them after a message, whose diagnostics are kept in a text that is only a part of a paragraph, or that is not known to be a whole one. That is every text in a paragraph with one of these:

- a link, `em`, `strong`, `code`, `s`, `del` or a custom element
- a `<br>`, an image or a control
- an element with nothing in it (`<span id="total"></span>`, `<i class="icon"></i>`), as a script, a style sheet or an attribute can put something there
- an element that can be hidden (`hidden`, `popover`, `x-show`)
- an expression whose value the code does not tell (`{name}さん、…`), or that has more than one (`{isNew ? 'Add' : 'Edit'}`)
- a component that is not known to render its children alone (see [Components](#components))

And it is a text that nothing says is a paragraph:

- in a heading, a button, a `label`, an `option` or a `pre`
- in an item of a list, a cell of a table or another element than `p`, when no sentence ends in it (`<li>項目</li>`)
- in an element such as `span` at the root of an expression of JSX (`const label = <span>…</span>;`), as the code does not tell what it is put beside

It is empty by default. Name the rules that judge a word by itself, such as `prh`: without its name there, `prh` reports nothing in `<li>ウエブ</li>`.

### Components

[`pretenders`](https://markuplint.dev/docs/guides/beyond-html#pretenders) in the configuration of markuplint tell which element a component stands for. The text in a component that stands for a `p` is a paragraph.

What the component renders around its children (`slots`) and beside them (`contents`) counts as if it was written there. With a heading beside them, they are a paragraph of their own, and with an icon beside them, a part of one. In a component without a pretender, they are a part as well.

A text that the component renders by itself is read together with its children, so a sentence that starts in the one and ends in the other is one sentence. The text is in the file of the component, so nothing is reported about it where the component is used. Children that the component does not render are read apart.

## It only lints

It gives no fix to textlint, and what `textlint --fix` does with the files that this plugin reads depends on the rules:

- With a rule that can fix (`prh` is one), the command stops with an error and writes no file, not even those that another plugin reads.
- **With no such rule, textlint writes the text that the plugin gave it over the file.** The markup is lost, and a character reference (`&lt;`) becomes the character. The plugin cannot prevent it.
- `fixFiles()` and `fixText()` of the Node.js API of textlint, and the tools of `textlint --mcp` that give the fixed content, do the same: their output is the text without the markup.

Give `--fix` the other files only: `textlint --fix "**/*.md"`.

## Known limitations

What is read:

- Only `.html`, `.jsx` and `.tsx` files are read, and there is no option for another extension.
- An attribute (`alt`, `title`) is not read.
- A style sheet is not read. An element is taken for what it is in HTML, whatever its `display` and its `white-space` are.
- `excludeFiles` of markuplint has no effect. Name the files in `.textlintignore`.
- The comments of `textlint-filter-rule-comments` (`<!-- textlint-disable -->`) have no effect.
- Do not use `textlint --cache`. It does not check a file again when only the configuration of markuplint, or a component, has changed.

What is reported:

- A line in the message of a rule (`Line 5 sentence length(120) exceeds …`) is a line of the text without the markup.
- An error of syntax is reported at 1:0, with a stack trace and a request to report it to the author of the plugin, which are of textlint. The message has the position and the reason: `The markup cannot be read (2:10): …`.
