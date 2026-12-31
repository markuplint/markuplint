# Beyond HTML

Markuplint can lint syntaxes beyond HTML, such as JSX, Vue, Svelte, Pug, and PHP, by using parser and spec plugins.

## Installing plugins

Install the **parser plugin** through your package manager:

```shell npm2yarn
npm install -D @markuplint/pug-parser
```

If your code uses tagged template literals containing HTML (e.g., [lit-html](https://lit.dev/)), install the **tagged template literal parser**:

```shell npm2yarn
npm install -D @markuplint/tagged-template-literal-parser
```

If a syntax has its own specification you should install the **spec plugin** with the parser plugin:

```shell npm2yarn
npm install -D @markuplint/jsx-parser @markuplint/react-spec
```

```shell npm2yarn
npm install -D @markuplint/vue-parser @markuplint/vue-spec
```

### Supported syntaxes

| Template or syntax                                                                         | Version                                                                                                                  | Parser                                       | Spec                      |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------- |
| [**JSX**](https://react.dev/learn/writing-markup-with-jsx)                                 | React 19 (18 and earlier with [`@markuplint/react-spec/react-18`](https://www.npmjs.com/package/@markuplint/react-spec)) | `@markuplint/jsx-parser`                     | `@markuplint/react-spec`  |
| [**Vue**](https://vuejs.org/)                                                              | 3                                                                                                                        | `@markuplint/vue-parser`                     | `@markuplint/vue-spec`    |
| [**Svelte**](https://svelte.dev/)                                                          | 5 (legacy mode included)                                                                                                 | `@markuplint/svelte-parser`                  | `@markuplint/svelte-spec` |
| [**SvelteKit**](https://kit.svelte.dev/)                                                   | 1, 2, 3                                                                                                                  | `@markuplint/svelte-parser/kit`              | -                         |
| [**Astro**](https://astro.build/)                                                          | 7                                                                                                                        | `@markuplint/astro-parser`                   | -                         |
| [**Alpine.js**](https://alpinejs.dev)                                                      | 3                                                                                                                        | `@markuplint/alpine-parser`                  | `@markuplint/alpine-spec` |
| [**HTMX**](https://htmx.org)                                                               | 2                                                                                                                        | -                                            | `@markuplint/htmx-spec`   |
| [**Tagged template literals**](https://lit.dev/) (lit-html etc.)                           | -                                                                                                                        | `@markuplint/tagged-template-literal-parser` | -                         |
| [**Markdown**](https://commonmark.org/)                                                    | -                                                                                                                        | `@markuplint/markdown-parser`                | -                         |
| [**MDX**](https://mdxjs.com/)                                                              | 2, 3                                                                                                                     | `@markuplint/mdx-parser`                     | `@markuplint/react-spec`  |
| [**Pug**](https://pugjs.org/)                                                              | 3                                                                                                                        | `@markuplint/pug-parser`                     | -                         |
| [**PHP**](https://www.php.net/)                                                            | -                                                                                                                        | `@markuplint/php-parser`                     | -                         |
| [**Smarty**](https://www.smarty.net/)                                                      | -                                                                                                                        | `@markuplint/smarty-parser`                  | -                         |
| [**eRuby**](https://docs.ruby-lang.org/en/master/ERB.html)                                 | -                                                                                                                        | `@markuplint/erb-parser`                     | -                         |
| [**EJS**](https://ejs.co/)                                                                 | -                                                                                                                        | `@markuplint/ejs-parser`                     | -                         |
| [**Mustache**](https://mustache.github.io/) or [**Handlebars**](https://handlebarsjs.com/) | -                                                                                                                        | `@markuplint/mustache-parser`                | -                         |
| [**Nunjucks**](https://mozilla.github.io/nunjucks/)                                        | -                                                                                                                        | `@markuplint/nunjucks-parser`                | -                         |
| [**Liquid**](https://liquidjs.com/)                                                        | -                                                                                                                        | `@markuplint/liquid-parser`                  | -                         |

A version that is not in the table is [not supported yet](/community/support-policy#bugs-and-unsupported), even if some files of it can be linted. `-` means that no particular version is targeted.

The syntax of JSX is supported for every framework that uses it, such as Preact, SolidJS and Qwik. The names of attributes and events, and anything else that differs from React, are not supported yet ([#5681](https://github.com/markuplint/markuplint/issues/5681)).

:::note
There is `@markuplint/html-parser` package but the core package includes it.
You don't need to install and to specify it to the configuration.
:::

:::note
`@markuplint/jsx-parser` and `@markuplint/tagged-template-literal-parser` run native code. The code for macOS, Windows and Linux on x64 and arm64 is installed with them. See [the FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code) if it cannot be loaded, or for another platform.
:::

### What can be checked in template languages {#template-languages}

In PHP, Smarty, eRuby, EJS, Mustache, Handlebars, Nunjucks and Liquid, a tag can output anything: a part of an attribute, several elements, only an end tag, or nothing. What it outputs depends on values and on other files, and Markuplint doesn't run the template. It reads the markup that is written in the file, and treats the output of a tag as unknown content in that place.

So a template is checked correctly when the markup in the file is complete without that output. There is no end to the ways of writing one that isn't, and the source alone doesn't tell what they mean. The following are typical examples. They are written in Nunjucks, and the other languages are handled in the same way.

#### ✅ Checked

| Code                                                                     | How it is read                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `<p class="a {{ b }}">`, `<p class={{ b }}>`                             | The value of the attribute is unknown.                              |
| `<p {{ attrs }}>`, `<p data-{{ name }}="a">`                             | The element may have attributes that are not written.               |
| `<h{{ level }}>…</h{{ level }}>`, `<{{ tag }} {{ attrs }}>…</{{ tag }}>` | The name of the element is unknown. The elements in it are checked. |
| `<div>{{ content }}</div>`                                               | The content is unknown.                                             |
| `{% if a %}<div class="b">{% else %}<div>{% endif %}…</div>`             | One branch at a time. See [conditions and loops](#branches).        |

#### ⚠️ Not checked

Nothing is reported about the following, even if there is a problem. The first one [can't be detected](/community/support-policy#bugs-and-unsupported): the source has no answer. The other one is not supported yet ([#5668](https://github.com/markuplint/markuplint/issues/5668)).

| Code                                                                             | Reason                                                                                                              |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `<{{ tag }} class="a">` without `</{{ tag }}>`                                   | Read as text. Without an end tag of the same name, it can't be told from a less-than sign in a text (`a <{{ b }}`). |
| `<{% if a %}a{% else %}span{% endif %}>…</{% if a %}a{% else %}span{% endif %}>` | Read as text, because a branch gives the name of the tag. Write the whole tag in each branch instead.               |

#### ❌ May be reported although the output is correct

These can't be detected either, because the answer is in the output of a tag or in another file. The exceptions are the last two, which are not supported yet ([#5668](https://github.com/markuplint/markuplint/issues/5668)).

| Code                                                                               | What is reported                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<html lang="en">{{ head }}<p>…</p></body></html>`                                 | The `head` element has no `title`, even if `{{ head }}` outputs `<head>…</head><body>`.                                                                                                                                           |
| A file that ends with `<body><main>`, and another that closes them                 | The first has unclosed elements, and the second has end tags without a start tag.                                                                                                                                                 |
| `<div>{{ open }}…</section></div>`                                                 | `</section>` has no start tag, even if `{{ open }}` outputs `<section>`.                                                                                                                                                          |
| `<p class="a{{ b }} id="c">`                                                       | `c"` is not an attribute, even if `{{ b }}` outputs the closing quotation mark.                                                                                                                                                   |
| `<ul {% if a %}class="b">{% else %}id="c">{% endif %}…</ul>`                       | The attribute that another branch writes (`id="c"`) is a text in the `ul`, which can't contain one. The start tag ends at the first `>`. In an element that can contain text, nothing is reported. Write `>` after the condition. |
| `<svg><text><![CDATA[a{% if b %}c]]>{% else %}<b>d</b>]]>{% endif %}</text></svg>` | `</text>` and `</svg>` have no start tag. The CDATA section ends at the first `]]>`, so `<b>` is read as an element, which ends the `svg`.                                                                                        |

If you can, write the start tag and the end tag in the same file, outside the output of a tag. Otherwise, turn off the rules that don't fit those files:

```json class=config
{
  "overrideMode": "merge",
  "overrides": {
    "./partials/**/*": {
      "rules": {
        "no-orphaned-end-tag": false,
        "no-unclosed-element-at-eof": false
      }
    }
  }
}
```

Forms like these are collected in [#240](https://github.com/markuplint/markuplint/issues/240).

### Conditions and loops of template languages {#branches}

In PHP, Smarty, eRuby, EJS, Mustache, Handlebars, Nunjucks and Liquid, the tags of a condition or a loop are written alongside the markup they control. Markuplint determines which branch each part of the source belongs to, and checks one branch at a time, as it would be rendered.

<!-- prettier-ignore -->
```php
<?php if ($wide): ?>
  <div id="main" class="wide">
<?php else: ?>
  <div id="main">
<?php endif; ?>
    <p <?php if ($note): ?> class="note" <?php endif; ?>>text</p>
  </div>
```

- Markup in different branches of the same statement is never rendered together, so the `id` above is not a duplicate.
- Each branch can have its own start tag or end tag. Whatever follows the statement is treated as being inside the element of the last branch.
- An attribute can be in a branch. Leave white space between it and the tags of the condition: `<p <?php if ($note): ?>class="note"<?php endif; ?>>` is treated as an element with unknown attributes.
- A start tag and its end tag can be in separate statements, as long as the conditions are written the same, or one is the negation of the other: `<?php if ($a): ?><div><?php endif; ?>…<?php if ($a): ?></div><?php endif; ?>`.

There are two cases that are not handled:

- **Not supported yet** ([#5669](https://github.com/markuplint/markuplint/issues/5669)): Apart from the case above, conditions are not compared with each other. `<?php if ($a): ?>…<?php endif; ?><?php if (!$a): ?>…<?php endif; ?>` are treated as two statements that may both be rendered. Write a single statement with `else` instead. The exception is the pair of Mustache sections `{{#a}}…{{/a}}{{^a}}…{{/a}}`, which is how that language writes `else`.
- **What can't be detected**: A statement is recognized only when all of its tags are in the file and Markuplint knows each of them. For any other statement (a tag or a helper of your project, a function that takes a template), Markuplint cannot tell where the content is rendered, or whether it is. The content is checked, but [not against the element around the statement](#what-the-rules-read). A Handlebars helper is treated as a statement with branches when it has an `{{else}}`.

### SVG at the root of a component {#svg-root}

A component file does not tell where the component is used. In JSX, Vue, Svelte and Astro, elements that only SVG has (`g`, `path`) are read as SVG at the root of a component, so their attributes are checked in the same way as inside `<svg>`. If an HTML element is beside them, they are read as HTML.

## Applying plugins

Specify the plugin in the `parser` property of your [configuration file](/docs/configuration). If the syntax has a spec plugin, add it to the `specs` property as well. Use a regular expression as the key to match target file names.

```json class=config title="Use React"
{
  "parser": {
    "\\.jsx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.jsx$": "@markuplint/react-spec"
  }
}
```

```json class=config title="Use Vue"
{
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

```json class=config title="Use lit-html"
{
  "parser": {
    "\\.ts$": "@markuplint/tagged-template-literal-parser"
  }
}
```

```json class=config title="Use Markdown"
{
  "parser": {
    "\\.md$": "@markuplint/markdown-parser"
  }
}
```

```json class=config title="Use MDX"
{
  "parser": {
    "\\.mdx$": "@markuplint/mdx-parser"
  },
  "specs": {
    "\\.mdx$": "@markuplint/react-spec"
  }
}
```

See the [`parser`](/docs/configuration/properties#parser) and [`specs`](/docs/configuration/properties#specs) property references for details.

### Why need the spec plugins? {#why-need-the-spec-plugins}

For example, the `key` attribute doesn't exist in native HTML elements, but it's commonly used in React and Vue. Spec plugins like `@markuplint/react-spec` and `@markuplint/vue-spec` tell Markuplint about these framework-specific attributes.

```js
const Component = ({ list }) => {
  return (
    <ul>
      {list.map(item => (
        <li key={item.key}>{item.text}</li>
      ))}
    </ul>
  );
};
```

```html
<template>
  <ul>
    <li v-for="item in list" :key="item.key">{{ item.text }}</li>
  </ul>
</template>
```

Spec plugins also define other attributes and directives specific to each framework.

## Pretenders

In React, Vue, and similar frameworks, Markuplint cannot evaluate custom components as HTML elements, because it doesn't know what a component actually renders. This affects rules based on content models, such as [`permitted-contents`](/docs/rules/permitted-contents). For example, a `<Button>` component that renders a `<button>` element is treated as an unknown element, so invalid nesting like `<a><Button /></a>` (interactive content inside interactive content) is not reported.

:::note[Scope]
Pretenders apply to custom components only: web components, components in JSX, Vue, Svelte and so on, and names in HTML that have no spec entry. Specifying a standard HTML, SVG, or MathML element (`<button>`, `<h1>`, etc.) has no effect. Otherwise, the deprecation, ARIA, and browser-support rules for the original tag would be silently disabled. In a Vue document, Vue's own list of native tags determines what is standard, so `<marquee>` and `<search>` are components there when one is imported or registered.
:::

<!-- prettier-ignore -->
```jsx
<List>{/* Not evaluated as a native HTML element */}
  <Item />{/* Not evaluated as a native HTML element */}
  <Item />{/* Not evaluated as a native HTML element */}
  <Item />{/* Not evaluated as a native HTML element */}
</List>
```

**Pretenders** solve this by telling Markuplint which element each component renders.

### Manual configuration

You can manually specify a [selector](./selectors) for each component and the HTML element it renders:

```json class=config
{
  "pretenders": [
    {
      "selector": "List",
      "as": "ul"
    },
    {
      "selector": "Item",
      "as": "li"
    }
  ]
}
```

<!-- prettier-ignore -->
```jsx
<List>{/* Evaluated as <ul> */}
  <Item />{/* Evaluated as <li> */}
  <Item />{/* Evaluated as <li> */}
  <Item />{/* Evaluated as <li> */}
</List>
```

This works for small projects, but the list becomes tedious to maintain as your component library grows. In that case, use [dynamic scanning](#pretenders-scan).

See the [`pretenders`](/docs/configuration/properties#pretenders) property reference for details.

To enforce structural relationships between components (e.g., a `<Breadcrumbs>` must contain a `<BreadcrumbList>`), combine pretenders with the [`permitted-contents`](/docs/rules/permitted-contents) rule. The rule checks its tag entries against the component's name in the source as well as the content model of the HTML element that the component stands for, so you can validate the structure of your components together with the underlying HTML. An entry for that HTML element (e.g., `nav`) applies to the component too.

### How rules interpret components and conditions {#what-the-rules-read}

Rules check the rendered page, as far as it can be determined from the source:

- Elements and text that a component itself renders (those that its pretender [declares](/docs/configuration/properties#pretenders/as-contents)) are part of the page. They are counted as headings, a `<main>`, table cells and so on. They are not written where the component is used, so violations are reported on the component. A problem between two elements of the same component is, in general, reported only in the component's own file.
- A pretender doesn't change how the source is read. Rules about end tags, ignored tags and characters that need to be escaped go by the tag as written: `<x-field>` needs its end tag even if its pretender is an `input`.
- Content passed to a component (children and slots) is treated as being inside the element that the component renders it in. When `Card` renders `<section><p>{children}</p></section>`, the children of `<Card>` are checked as children of the `<p>`. When the pretender does not specify the position, as for a slot other than the default one, the content is not checked against a parent.
- Different branches of a condition are never rendered together. The two elements of `{a ? <main /> : <main />}`, of `v-if` and `v-else`, or of `<% if %>` and `<% else %>` in a [template language](#branches), are neither duplicates nor siblings. Two components in one file are handled the same way, because each is part of a different page.
- An element in a condition is assumed to be rendered: `{a && <main />}` is counted together with another `<main />`. This also applies to the elements of two blocks that each have a condition (`{#if a}…{/if}{#if b}…{/if}` in Svelte, two `v-if` in Vue, two `<% if %>` in EJS). The elements of two expressions in JSX or Astro (`{a && <main />}{b && <main />}`) may never be rendered together, so they are not reported as duplicates. This is how rules count elements. For a [selector](/docs/guides/selectors#what-a-template-renders) that you write, it is undetermined whether two elements that each have a condition are siblings.
- A violation of what an element contains is reported when no branch makes it right: `<ul>{#if a}<p>…</p>{:else}<p>…</p>{/if}</ul>` has no `li` in any case.
- The content of a loop is assumed to be rendered once.
- Anything that cannot be determined from the source is not reported. An expression such as `{children}` in JSX, `{@html …}` in Svelte, `<%- … %>` in EJS or `<%= … %>` in eRuby, a component without a matching pretender, and an attribute that gives the content (`v-html`, `set:html`) may render any element.
- Code is read as far as its output is known. `{"text"}` is that text, and `{null}` is nothing. An output that the language escapes (`{text}` in Svelte, `{{ text }}` in Vue, `<%= text %>` in EJS, `= text` in Pug) is text that is unknown, never an element.
- In JSX, an element that is assigned to a variable or returned by a function in the same file is treated as being where the variable or the call is rendered. After `const title = <h2>…</h2>;`, `{title}` is that `<h2>`, and `<ul>{note}</ul>` is checked with the `<p>` of `const note = <p>…</p>;` as its child. The violation is reported on the element where it is written. An element that is rendered in several places is checked in only one of them, usually the first. When it cannot be determined where or whether it is rendered, it is not checked against a parent.
- The parent is also unknown for markup that is passed to other code: an argument of a function from another file (`<ul>{wrap(<p>…</p>)}</ul>` in JSX and Astro), and the content of a helper, a macro or a custom tag in a template language (`<%= content_tag(:li) do %>` in eRuby, `{% call item() %}` in Nunjucks, `mixin` in Pug). What is in that markup is checked. The callback of `map` is rendered in its place, and so is the content of a loop, such as `items.forEach()` in EJS and `items.each do` in eRuby.
- In Astro, the parent is unknown as well for an element that an expression only prepares: the default value of a parameter, and an element that is assigned to a variable or returned by a function. The `<p>` in `<ul>{items.map(({ icon = <p>…</p> }) => <li>{icon}</li>)}</ul>` is not checked as a child of the `<ul>`, but it is still checked as an element inside it. If the expression returns the variable, the parameter or the result of the function itself (`const row = <p>…</p>; return row;`), the element is checked where the expression is.
- What is rendered in another place of the page is not part of the element it is written in: the first argument of `createPortal()` in JSX, and the content of `<template x-teleport>` in Alpine.js. `<button>{createPortal(<b>Name</b>, document.body)}</button>` has no name. It is still part of the page, so a duplicate `id` in it is reported.
- What an element at the top of a component or a partial is placed in is unknown, so a condition of the specification on its parent is not checked.

Not every rule follows all of these. The page of each rule describes how it differs.

### Dynamic scanning {#pretenders-scan}

:::caution[Experimental]
This feature is **experimental** and may change in future releases.
:::

Instead of listing every component manually, you can have Markuplint scan your component source files and generate the pretender mappings.

Scanning needs `@markuplint/pretenders`, which `markuplint` does not install. To scan Vue, Svelte or Astro files, you also need the parser package for that language (`@markuplint/vue-parser`, `@markuplint/svelte-parser`, `@markuplint/astro-parser`):

```shell npm2yarn
npm install -D @markuplint/pretenders
```

The scan runs native code, which is installed with the package on macOS, Windows and Linux. See [the FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code) if it cannot be loaded, or if you use another platform.

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ]
  }
}
```

With this configuration, you don't have to write a pretender entry for each component. When Markuplint runs, it analyzes your component files and determines:

- Which HTML element each component renders as its root element
- Whether the component accepts children (slot detection), which element wraps them, and what the component renders around them
- The attributes on the root element. An attribute whose value is an expression (such as `:type="kind"` in Vue) is recorded as present with a value that is not validated

#### Supported file types

The scanner is selected by file extension:

| Extensions                   | Scanner          | Frameworks                 |
| ---------------------------- | ---------------- | -------------------------- |
| `.js`, `.jsx`, `.ts`, `.tsx` | JSX scanner      | React, Preact, Solid, etc. |
| `.vue`                       | Template scanner | Vue                        |
| `.svelte`                    | Template scanner | Svelte                     |
| `.astro`                     | Template scanner | Astro                      |

You can scan multiple file types at once:

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      },
      {
        "files": "./src/components/**/*.vue",
        "ignoreComponentNames": ["BaseLayout"]
      }
    ]
  }
}
```

#### What the scanner detects

Consider the following React component:

```tsx
const ProfileCard = ({ children }) => {
  return <article className="profile">{children}</article>;
};
```

The scanner detects that `ProfileCard` renders an `<article>` and accepts children. This is equivalent to writing:

```json
{
  "selector": "ProfileCard",
  "as": {
    "element": "article",
    "slots": true
  }
}
```

Elements and text that the component itself renders are recorded in [`as.contents`](/docs/configuration/properties#pretenders/as-contents), as far as they can be determined from the code.

Markuplint can then validate that `<ProfileCard>` contains only [flow content](https://html.spec.whatwg.org/multipage/dom.html#flow-content-2), as `<article>` does, and that `<ProfileCard>` is not nested inside a `<p>`.

#### Combining scan with manual definitions

You can use `scan` together with manual `data` definitions, for example when the scanner cannot determine the correct mapping for a component, or when you want to override the scanned result:

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ],
    "data": [
      {
        "selector": "SpecialComponent",
        "as": {
          "element": "nav",
          "aria": { "name": { "fromAttr": "label" } }
        }
      }
    ]
  }
}
```

`fromAttr` looks up the attribute where the component is used, following the rules of the framework. In Vue, `my-label` and `myLabel` are the same prop. In JSX, prop names must match exactly, so `Label` is not `label`. Write the name the way the component declares its prop. This is experimental, like scanning itself.

See [`pretenders.scan`](/docs/configuration/properties#pretenders/scan) for the full configuration reference.

#### Global components in Vue

A template can use a component that is registered with `app.component()`, or that a tool such as Nuxt or unplugin-vue-components imports automatically, without importing it. Specify the file that registers or declares the components in [`pretenders.globalComponents`](/docs/configuration/properties#pretenders/global-components):

```json class=config
{
  "pretenders": {
    "auto": true,
    "globalComponents": "./src/main.ts"
  }
}
```

### The `as` attribute

If a component has the `as` attribute, it is evaluated as the element specified by this attribute.

<!-- prettier-ignore -->
```html
<x-ul as="ul"><!-- Evaluated as <ul> -->
  <x-li as="li"></x-li><!-- Evaluated as <li> -->
  <x-li as="li"></x-li><!-- Evaluated as <li> -->
  <x-li as="li"></x-li><!-- Evaluated as <li> -->
</x-ul>
```

`as` determines the element and is not an attribute of that element. On a custom element, or on a Vue built-in component that passes its attributes through (`<Transition as="div">`), `[as]` and `hasAttribute('as')` do not find it.

The name in `as` is interpreted in the same way as a tag name written in the document. In HTML, it is converted to lowercase (`as="METER"` is `meter`), and the name of an SVG element gets its original case back (`as="foreignobject"` in an `<svg>` is `foreignObject`). Vue creates elements through the DOM API, so component names keep their case (`as="RouterLink"`), HTML element names are converted to lowercase, and SVG element names are kept as written, like a tag in the template (`as="clippath"` in an `<svg>` is `clippath`).

Attributes inherited from the component are evaluated in the same way.

<!-- prettier-ignore -->
```html
<!-- Evaluated as <img src="image.png" alt="image"> -->
<x-img src="image.png" alt="image">
```

This applies to custom elements, because a custom element is output as written. A component that is not a custom element (`<Text as="p">` in JSX, `<Box as="a">` in Vue) is also evaluated as the element that `as` names, but Markuplint doesn't know what the component does with its props. The component may use a prop itself instead of passing it on. For example, Chakra UI uses its style props, such as `align`, while styled-components passes on every prop that is not transient or filtered by `shouldForwardProp`. The component may also set attributes of its own.

For such a component:

- Rules that check the name or the value of an attribute against the element (`no-obsolete-attr`, `no-unknown-attr`, `no-invalid-attr-value` and the like) do not check the props.
- Rules that report a missing attribute (`require-attr`, `require-accessible-name`) do not report.

If the value of `as` is known only at render time (`as={tag}`), the component is evaluated as one without a matching pretender.

<!-- prettier-ignore -->
```jsx
<Text align="center" as="p">Text</Text>{/* Evaluated as <p>. `align` is not checked against it. */}
```

To have the props checked, use [`pretenders`](/docs/configuration/properties#pretenders) to specify what the component passes on. `inheritAttrs` passes the props on to the element, `omitInheritedAttrs` lists the props that the component uses itself, and `elementFromAttr` is the name of the prop that determines the element. [`pretenders.auto`](/docs/configuration/properties#pretenders/auto) and the scanners generate these settings for the components in your project.

## Next steps

- [Using presets](/docs/guides/presets): choose a framework-specific preset (e.g., `markuplint:recommended-react`)
- [Applying rules](/docs/guides/applying-rules): customize rules for your project
- [Configuration properties](/docs/configuration/properties): full reference for `parser`, `specs`, and `pretenders`
