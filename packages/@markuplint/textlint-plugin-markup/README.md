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

## What is not known to be a whole paragraph

A paragraph that has a link, an emphasis or a `<br>` in it is read in parts. A rule that judges a sentence or a paragraph would count a part as the whole, so **no diagnostic is given for a part, unless `partialTextRules` names the rule**.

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

The ids of the rules, as textlint prints them after a message, whose diagnostics are kept in a text that is only a part of a paragraph, or that is not known to be a whole one:

- beside or in a link, `em`, `strong`, `code`, `del`, `ruby` or a custom element
- beside a `<br>`, an image or a control
- beside an element with nothing in it (`<span id="total"></span>`, `<i class="icon"></i>`), as a script, a style sheet or an attribute can put something there
- beside an expression (`{name}さん、…`)
- beside or in a component without a pretender, or with one that has `contents`, or `slots` other than `true`
- in a heading, a button or a label

It is empty by default. Name the rules that judge a word by itself, such as `prh`.

### Components

[`pretenders`](https://markuplint.dev/docs/guides/beyond-html#pretenders) in the configuration of markuplint tell which element a component stands for. The text in a component that stands for a `p` is a paragraph. When the pretender has `contents`, or `slots` other than `true`, the component may render something beside the text, so the text is taken for a part.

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
- `excludeFiles` of markuplint has no effect. Name the files in `.textlintignore`.
- The comments of `textlint-filter-rule-comments` (`<!-- textlint-disable -->`) have no effect.
- Do not use `textlint --cache`. It does not check a file again when only the configuration of markuplint, or a component, has changed.

What is a paragraph:

- `<wbr>`, and `{/* a comment */}`, `{' '}` and `{"a string"}` of JSX, stand between two parts of a paragraph as an expression does. The string is not read.
- An element such as `span` at the root of a JSX expression (`const label = <span>…</span>;`) is taken for a whole paragraph.
- The line breaks and the indents of the source are characters of the text, and a rule for the length of a sentence counts them.

What is reported:

- In a text with a character reference (`&amp;`), every diagnostic has the position of the start of the text, and those of one rule with one message are given as one.
- A line in the message of a rule (`Line 5 sentence length(120) exceeds …`) is a line of the text without the markup.
- An error of syntax is reported at 1:0, with a stack trace and a request to report it to the author of the plugin, which are of textlint. The message has the position and the reason: `The markup cannot be read (2:10): …`.
