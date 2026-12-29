# Creating custom rules

You can create a custom rule by referring to the [API documentation](/docs/api/), but the easiest way is to use the scaffolding command:

```shell
npx @markuplint/create-rule
```

Answer the interactive questions:

```
? What purpose do you create the rule for? …
❯ Add the rule to this project
  Create the rule and publish it as a package
```

Choose either "Add the rule to this project" or "Create the rule and publish it as a package."

## Adding to your project

The command asks for a directory name and a rule name. Then choose TypeScript or JavaScript, and whether to include tests.

The following files are created:

<FileTree>

- 📂 `[cwd]`
  - 📂 `[dir-name]`
    - 📄 `index.ts` # or `index.js`
    - 📂 `rules`
      - 📄 `[rule-name].ts` # or `[rule-name].js`
      - 📄 `[rule-name].spec.ts` # or `[rule-name].spec.js` [Optional]

</FileTree>

:::info
The test code is written for [Vitest](https://vitest.dev/). Rewrite it as needed for your test runner.
:::

Then specify it in your configuration to apply it:

```json class=config
{
  "plugins": ["./[dir-name]/index.js"], // Transpile it first if the source is TypeScript
  "rules": {
    "[dir-name]/[rule-name]": true
  }
}
```

:::note

By default, the plugin name is the directory name (`[dir-name]` in the examples above). You can change it in the plugin definition:

```ts title="./[dir-name]/index.ts"
import { createPlugin } from '@markuplint/ml-core';

import { ruleName } from './rules/ruleName';

export default createPlugin({
  name: '[dir-name]', // 👈 Change here if you want
  create(setting) {
    return {
      rules: {
        ruleName: ruleName(setting),
      },
    };
  },
});
```

:::

## Creating a plugin as an npm package

The command asks for a plugin name and a rule name. Then choose TypeScript or JavaScript, and whether to include tests.

The following files are created:

<FileTree>

- 📂 `[cwd]`
  - 📄 `README.md`
  - 📄 `package.json`
  - 📄 `tsconfig.json` # Only if you chose TypeScript
  - 📂 `src`
    - 📄 `index.ts` # or `index.js`
    - 📂 `rules`
      - 📄 `[rule-name].ts` # or `[rule-name].js`
      - 📄 `[rule-name].spec.ts` # or `[rule-name].spec.js` [Optional]

</FileTree>

## Basic evaluation

Get the target nodes from the `document` object, check them, and pass violations to the `report` function. The `document` object has both Markuplint-specific methods (like `walkOn`) and native DOM APIs (like `querySelector`):

```ts
createRule({
  async verify({ document, report }) {
    // Walking style
    await document.walkOn('Element', el => {
      if (el.localName === 'div') {
        report({
          scope: el,
          message: 'The div element is found',
        });
      }
    });

    // DOM API traversing style
    const el = document.querySelector('div');
    if (el) {
      report({
        scope: el,
        message: 'The div element is found',
      });
    }
  },
});
```

There are two ways to report a violation: pass a node, or pass the line, column, and raw string:

```ts
report({
  scope: node, // Specify a node (Element, Attribute, or TextNode, etc.)
  message: 'Warning message',
});

report({
  line: 20,
  col: 10,
  raw: 'string in range',
  message: 'Warning message',
});
```

Set `raw` to the text of the source that starts at the position. The report marks as much of the line as `raw` is long. If you only have a position, set it to `''`, and the report marks one character.

### Components

A component with a matching [pretender](/docs/guides/beyond-html#pretenders) has the `localName` and the attributes of the element in the pretender. `matches()`, `closest()` and `querySelector()` find it by its own name too: `MyButton` and `button` both match a `<MyButton>` whose pretender is a `button` (see [Components](/docs/guides/selectors#components) in the selector guide).

`rawName` is the name in the source code. For `<image>` in HTML, which the parser makes an `img`, it is `image`, and so is `renamedFrom`, which is `undefined` for any other element. The attributes written on the component are in `attributes` only if the pretender has [`inheritAttrs`](/docs/configuration/properties#asinheritattrs). Without it, `matches('[class]')` returns `true` for `<MyButton class="a">`, but `getAttribute('class')` returns `null`.

A pretender doesn't change how the source is read. A rule about the source, such as whether a tag needs an end tag or a character needs to be escaped, uses `writtenTag`. Its `localName` and `namespaceURI` are those of the tag: `x-field` for an `<x-field>` whose pretender is a `textarea`.

### Trees

As in the DOM, the content of a `<template>` element and a declarative shadow root are separate trees.

- `querySelector()`, `querySelectorAll()` and `getElementById()` search only the tree of the node they are called on. `closest()` and selectors stop at the boundary of that tree.
- To search every tree, use `deepQuerySelectorAll()`, or `walkOn()`, which visits every node.
- `el.getRootNode()` returns the tree that contains the element, and `el.treeParentElement` is the parent of the element in that tree.
- `children`, siblings and `querySelectorAll()` are in the order of the DOM. `walkOn()` and `document.nodeList` are in the order of the source code. The two differ where the HTML parser moves an element: a `<div>` written directly in a `<table>` is placed before the table. They also differ where JSX renders an element from a variable or a function: the `<b>` of `const a = <b />; return <p>{a}</p>` comes before the `<p>` in the source code. `document.nodesInTreeOrder` has the nodes of `nodeList` in the order of the DOM.
- `el.content` is the content of a `<template>` element. `el.shadowRoot` is the declarative shadow root attached to an element with `shadowrootmode="open"`.
- `parentNode` and `parentElement` do cross the boundary. For the first element in a `<template>`, they return the `<template>` element.
- What a framework renders in another place, such as the content of a `<template x-teleport>` in Alpine.js, is in the tree of the document, and `el.content` of the `<template>` is `null`. The parent there is unknown: `el.treeParentElement` is `null` at the top of the content, and `el.isRenderedElsewhere` is `true` for every element in it. A rule that requires an ancestor should not report such an element. The same applies to the first argument of `createPortal()` in JSX, where `parentNode` and `parentElement` are `null` at the top as well.

## Messages <abbr title="internationalization">i18n</abbr>

The `translate` function (aliased as `t`) translates messages:

```ts
createRule({
  async verify({ document, report, translate, t }) {
    const noTitle = !document.querySelector('title');
    if (noTitle) {
      report({
        line: 1,
        col: 1,
        raw: '',
        message: translate('missing {0}', t('the "{0*}" {1}', 'title', 'element')),
      });
    }
  },
});
```

```shell title="Result in English:"
Missing the "title" element
```

```shell title="Result in Japanese:"
「title」要素がありません
```

See the [`@markuplint/i18n` API](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/i18n#api) for details.

:::info
Currently only Japanese is available besides English in the [dictionaries](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/i18n/locales). [Contributions](/community/contributing) for other languages are welcome.
:::

## Next steps

- [API documentation](/docs/api/): API reference for rule development
- [Applying rules](/docs/guides/applying-rules): how to apply custom rules in your configuration
