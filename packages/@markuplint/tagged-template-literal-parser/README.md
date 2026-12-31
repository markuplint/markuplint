# @markuplint/tagged-template-literal-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Ftagged-template-literal-parser.svg)](https://www.npmjs.com/package/@markuplint/tagged-template-literal-parser)

Use **markuplint** with [**tagged template literals**](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Template_literals#tagged_templates) containing HTML, such as those used by [lit-html](https://lit.dev/docs/templates/overview/), [lit-element](https://lit.dev/docs/components/rendering/), and similar libraries.

## Install

```shell
$ npm install -D @markuplint/tagged-template-literal-parser

$ yarn add -D @markuplint/tagged-template-literal-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    "\\.ts$": "@markuplint/tagged-template-literal-parser"
  }
}
```

This parser extracts HTML from tagged template literals like:

```ts
import { html } from 'lit';

const greeting = html` <h1>Hello ${name}</h1> `;
```

The parser keeps each `${...}` expression in the AST as one `#ps:ttl-expression` node, and does not check the code in it. A template literal with a supported tag inside an expression (e.g., ``${items.map(i => html`<li>${i}</li>`)}``) is parsed separately, as markup of its own.

## Supported tag names

By default, the parser recognizes template literals tagged with `html`. Member expression tags are also supported (e.g., `LitElement.html`).

### Custom tag names

To support additional tag names (e.g., `svg`), import the `TaggedTemplateLiteralParser` class and create a custom instance:

```ts
import { TaggedTemplateLiteralParser } from '@markuplint/tagged-template-literal-parser';

const parser = new TaggedTemplateLiteralParser(['html', 'svg']);
```

## Platforms

The parser runs native code. The code for your platform is installed with this package on macOS and Windows (x64 and arm64) and on Linux (x64 and arm64, with glibc 2.28 or later, or with musl). If it is not found, or if you are on another platform, see [the FAQ](https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code).

## Not supported yet

- Files that contain JSX syntax (`.tsx`) may fail to parse, because the parser reads them as TypeScript without JSX ([#5672](https://github.com/markuplint/markuplint/issues/5672)). Use `@markuplint/jsx-parser` for them.
