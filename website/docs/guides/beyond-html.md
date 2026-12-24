# Beyond HTML

Markuplint can lint syntaxes **beyond HTML** — including JSX, Vue, Svelte, Pug, PHP, and more — by using parser and spec plugins.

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

| Template or syntax                                                                         | Parser                                       | Spec                      |
| ------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------- |
| [**JSX**](https://react.dev/learn/writing-markup-with-jsx)                                 | `@markuplint/jsx-parser`                     | `@markuplint/react-spec`  |
| [**Vue**](https://vuejs.org/)                                                              | `@markuplint/vue-parser`                     | `@markuplint/vue-spec`    |
| [**Svelte**](https://svelte.dev/)                                                          | `@markuplint/svelte-parser`                  | `@markuplint/svelte-spec` |
| [**SvelteKit**](https://kit.svelte.dev/)                                                   | `@markuplint/svelte-parser/kit`              | -                         |
| [**Astro**](https://astro.build/)                                                          | `@markuplint/astro-parser`                   | -                         |
| [**Alpine.js**](https://alpinejs.dev)                                                      | `@markuplint/alpine-parser`                  | `@markuplint/alpine-spec` |
| [**HTMX**](https://htmx.org)                                                               | -                                            | `@markuplint/htmx-spec`   |
| [**Tagged template literals**](https://lit.dev/) (lit-html etc.)                           | `@markuplint/tagged-template-literal-parser` | -                         |
| [**Markdown**](https://commonmark.org/)                                                    | `@markuplint/markdown-parser`                | -                         |
| [**MDX**](https://mdxjs.com/)                                                              | `@markuplint/mdx-parser`                     | `@markuplint/react-spec`  |
| [**Pug**](https://pugjs.org/)                                                              | `@markuplint/pug-parser`                     | -                         |
| [**PHP**](https://www.php.net/)                                                            | `@markuplint/php-parser`                     | -                         |
| [**Smarty**](https://www.smarty.net/)                                                      | `@markuplint/smarty-parser`                  | -                         |
| [**eRuby**](https://docs.ruby-lang.org/en/master/ERB.html)                                 | `@markuplint/erb-parser`                     | -                         |
| [**EJS**](https://ejs.co/)                                                                 | `@markuplint/ejs-parser`                     | -                         |
| [**Mustache**](https://mustache.github.io/) or [**Handlebars**](https://handlebarsjs.com/) | `@markuplint/mustache-parser`                | -                         |
| [**Nunjucks**](https://mozilla.github.io/nunjucks/)                                        | `@markuplint/nunjucks-parser`                | -                         |
| [**Liquid**](https://liquidjs.com/)                                                        | `@markuplint/liquid-parser`                  | -                         |

:::note
There is `@markuplint/html-parser` package but the core package includes it.
You don't need to install and to specify it to the configuration.
:::

:::caution Unsupported syntaxes

It's not able to support syntaxes if one's attribute is complex.

- [PHP](https://www.php.net/)
- [Smarty](https://www.smarty.net/)
- [eRuby](https://docs.ruby-lang.org/en/master/ERB.html)
- [EJS](https://ejs.co/)
- [Mustache](https://mustache.github.io/)/[Handlebars](https://handlebarsjs.com/)
- [Nunjucks](https://mozilla.github.io/nunjucks/)
- [Liquid](https://liquidjs.com/)

### ✅ Available code

```html
<div attr="{{ value }}"></div>
```

<!-- prettier-ignore -->
```html
<div attr='{{ value }}'></div>
```

```html
<div attr="{{ value }}-{{ value2 }}-{{ value3 }}"></div>
```

### ❌ Unavailable code

If it doesn't nest by quotations.

<!-- prettier-ignore -->
```html
<div attr={{ value }}></div>
```

**PULL REQUEST WANTED**: This problem is recognized by developers and created as an issue [#240](https://github.com/markuplint/markuplint/issues/240).

:::

### Conditions and loops of template languages {#branches}

In PHP, Smarty, eRuby, EJS, Mustache, Handlebars, Nunjucks and Liquid, the tags of a condition or a loop are beside its content. Markuplint reads which branch each part of the source is in, and checks the branches as they are rendered: one of them at a time.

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

- What is in two branches of one statement is not rendered together, so the `id` above is not a duplicate.
- A start tag, or an end tag, can be in each branch. What follows the statement is in the element of the last branch.
- An attribute can be in a branch. Leave white space between it and the tags of the condition: `<p <?php if ($note): ?>class="note"<?php endif; ?>>` is read as an element with attributes that are not known.
- A start tag can be in one statement and its end tag in another one, as long as the conditions are written the same, or one is the negation of the other: `<?php if ($a): ?><div><?php endif; ?>…<?php if ($a): ?></div><?php endif; ?>`.

What is not read:

- Apart from that, the conditions are not compared with each other. `<?php if ($a): ?>…<?php endif; ?><?php if (!$a): ?>…<?php endif; ?>` are two statements that may both be rendered. Write one with `else` instead. The two sections `{{#a}}…{{/a}}{{^a}}…{{/a}}` of Mustache are the exception, as they are the `else` of the language.
- A statement is read only when all of its tags are in the file and Markuplint knows each of them. The content of any other (a tag or a helper of your project, a function that a template is given to) is read as if there were no statement. A helper of Handlebars is one with branches when it has an `{{else}}`.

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

For example, the `key` attribute doesn't exist in native HTML elements, but it's commonly used in **React** and **Vue**. Spec plugins like `@markuplint/react-spec` and `@markuplint/vue-spec` tell Markuplint about these framework-specific attributes.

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

In addition, **spec plugins** include definitions for framework-specific attributes and directives.

## Pretenders

In **React**, **Vue**, and more, custom components cannot be evaluated as HTML elements. This means Markuplint's content model rules — such as [`permitted-contents`](/docs/rules/permitted-contents) — have no way of knowing what a component actually renders. Without this information, a `<Button>` component that renders a `<button>` element is treated as an unknown element, and invalid nesting like `<a><Button /></a>` (interactive content inside interactive content) goes undetected.

:::note Scope
Pretenders apply to **custom components only** — web components, JSX/Vue/Svelte authored components, and HTML-parsed names that have no spec entry. Targeting a standard HTML, SVG, or MathML element (`<button>`, `<h1>`, etc.) is a no-op so that deprecation, ARIA, and browser-support rules keyed on the original tag are not silently masked. In a Vue document, what counts as standard is Vue's own list of native tags, so `<marquee>` and `<search>` are components there when one is imported or registered.
:::

<!-- prettier-ignore -->
```jsx
<List>{/* No evaluate as native HTML Element */}
  <Item />{/* No evaluate as native HTML Element */}
  <Item />{/* No evaluate as native HTML Element */}
  <Item />{/* No evaluate as native HTML Element */}
</List>
```

The **Pretenders** feature resolves that by telling Markuplint what each component renders as.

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
<List>{/* Evaluate as <ul> */}
  <Item />{/* Evaluate as <li> */}
  <Item />{/* Evaluate as <li> */}
  <Item />{/* Evaluate as <li> */}
</List>
```

This works well for small projects, but manually maintaining the list becomes tedious as your component library grows. That's where **dynamic scanning** comes in.

See the details of [`pretenders`](/docs/configuration/properties#pretenders) property on the configuration if you want.

To enforce structural relationships between components (e.g., a `<Breadcrumbs>` must contain a `<BreadcrumbList>`), combine pretenders with the [`permitted-contents`](/docs/rules/permitted-contents) rule. Its tag-rule entries are evaluated against the component's source-level name in addition to the pretended HTML content model, so component-level structure can be validated alongside the underlying HTML.

### Dynamic scanning {#pretenders-scan}

:::caution[Experimental]
This feature is **experimental** and may change in future releases.
:::

Instead of manually listing every component, you can let Markuplint **scan your component source files** and discover pretender mappings automatically.

Scanning needs `@markuplint/pretenders`, which `markuplint` does not install. To scan Vue, Svelte or Astro files it also needs the parser package of the language (`@markuplint/vue-parser`, `@markuplint/svelte-parser`, `@markuplint/astro-parser`):

```shell npm2yarn
npm install -D @markuplint/pretenders
```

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

This single configuration replaces what might otherwise be dozens of manual pretender entries. When Markuplint runs, it analyzes your component files and determines:

- **Which HTML element** each component renders as its root element
- **Whether the component accepts children** (slots detection), which element wraps them, and what the component renders around them
- **Attributes** on the root element. An attribute whose value is an expression (such as `:type="kind"` in Vue) is recorded as present with a value that is not validated

#### Supported file types

File extensions determine the scanner automatically:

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

The scanner automatically discovers that `ProfileCard` renders as `<article>` and accepts children. This is equivalent to writing:

```json
{
  "selector": "ProfileCard",
  "as": {
    "element": "article",
    "slots": true
  }
}
```

Now Markuplint can correctly validate that `<ProfileCard>` contains only [flow content](https://html.spec.whatwg.org/multipage/dom.html#flow-content-2) (as `<article>` does), and that nesting `<ProfileCard>` inside a `<p>` would be invalid.

#### Combining scan with manual definitions

You can use `scan` alongside manual `data` definitions. This is useful when the scanner cannot determine the correct mapping for a particular component, or when you want to override the scanned result:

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

`fromAttr` finds the attribute at the usage site by the rules of the framework: in Vue, `my-label` and `myLabel` are the same prop; in JSX, a prop is matched exactly, so `Label` is not `label`. Write the name the way the component declares its prop. This is experimental, like the scan itself.

See [`pretenders.scan`](/docs/configuration/properties#pretenders/scan) for the full configuration reference.

### The `as` attribute

If a component has the `as` attribute, it is evaluated as the element specified by this attribute.

<!-- prettier-ignore -->
```html
<x-ul as="ul"><!-- Evaluate as <ul> -->
  <x-li as="li"></x-li><!-- Evaluate as <li> -->
  <x-li as="li"></x-li><!-- Evaluate as <li> -->
  <x-li as="li"></x-li><!-- Evaluate as <li> -->
</x-ul>
```

`as` is what makes the element, never an attribute of it: the element that `as` names has no `as` attribute, so `[as]` and `hasAttribute('as')` do not see it on a custom element or on a Vue built-in that passes its attributes through (`<Transition as="div">`).

The name that `as` gives is read as the document reads a tag name written in it. In HTML it is folded to lower case (`as="METER"` is `meter`), and the name of an SVG element is restored (`as="foreignobject"` in an `<svg>` is `foreignObject`). In Vue, which creates the element through the DOM API, the name of a component keeps its case (`as="RouterLink"`), the name of an HTML element is folded to lower case, and the name of an SVG element is kept as it is written, as a tag written in the template is (`as="clippath"` in an `<svg>` is `clippath`).

This evaluation also applies to its attributes that are inherited from the component.

<!-- prettier-ignore -->
```html
<!-- Evaluate as <img src="image.png" alt="image"> -->
<x-img src="image.png" alt="image">
```

This is so for a custom element, which is the element that it is written as. A component that is not a custom element (`<Text as="p">` in JSX, `<Box as="a">` in Vue) also stands for the element that `as` names, and that is all that is known of it: the element is evaluated, and what the component does with its props is not. The component may consume a prop instead of passing it on (Chakra UI consumes its style props, such as `align`, while styled-components passes on a prop that is not transient or filtered by `shouldForwardProp`) and may set attributes of its own. So the rules that judge the name or the value of an attribute against the element (`no-obsolete-attr`, `no-unknown-attr`, `no-invalid-attr-value` and the like) do not judge the props, and the rules that report an attribute that is missing (`require-attr`, `require-accessible-name`) do not report. A value of `as` that is known only when it is rendered (`as={tag}`) names no element, and the component is evaluated as one that no pretender describes.

<!-- prettier-ignore -->
```jsx
<Text align="center" as="p">Text</Text>{/* Evaluate as <p>. `align` is not judged against it. */}
```

To have the props judged, say what the component passes on with [`pretenders`](/docs/configuration/properties#pretenders): `inheritAttrs` passes them on, `omitInheritedAttrs` names those that the component takes for itself, and `elementFromAttr` names the prop that tells the element. [`pretenders.auto`](/docs/configuration/properties#pretenders/auto) and the scanners write them for a component of the project.

## Next steps

- **[Using Presets](/docs/guides/presets)** — Choose a framework-specific preset (e.g., `markuplint:recommended-react`)
- **[Applying Rules](/docs/guides/applying-rules)** — Customize rules for your project
- **[Configuration Properties](/docs/configuration/properties)** — Full reference for `parser`, `specs`, and `pretenders`
