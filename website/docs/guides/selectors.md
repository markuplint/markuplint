# Understanding Selectors

When you want to [apply rules to specific elements](applying-rules#applying-rules-to-specific-elements), you use **selectors** in the `nodeRules` or `childNodeRules` properties. Markuplint's selector syntax supports **CSS Selectors**, extended pseudo-classes, and regular expressions — giving you flexible control over which elements a rule targets.

## CSS Selectors

Markuplint supports parts of [**W3C Selectors Level 4**](https://www.w3.org/TR/selectors-4/).

<details>
<summary>Supported selector syntaxes and operators</summary>

| Selector Type                                    | Code Example                                                                              | Support |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------- |
| Universal selector                               | `*`                                                                                       | ✅      |
| Type selector                                    | `div`                                                                                     | ✅      |
| ID selector                                      | `#id`                                                                                     | ✅      |
| Class selector                                   | `.class`                                                                                  | ✅      |
| Attribute selector                               | `[data-attr]`                                                                             | ✅      |
| Attribute selector, Exact match                  | `[data-attr=value]`                                                                       | ✅      |
| Attribute selector, Include whitespace separated | `[data-attr~=value]`                                                                      | ✅      |
| Attribute selector, Subcode match                | <code>[data-attr\|=value]</code>                                                          | ✅      |
| Attribute selector, Partial match                | `[data-attr*=value]`                                                                      | ✅      |
| Attribute selector, Forward match                | `[data-attr^=value]`                                                                      | ✅      |
| Attribute selector, Backward match               | `[data-attr$=value]`                                                                      | ✅      |
| Negation pseudo-class                            | `:not(div)`                                                                               | ✅      |
| Matches-Any pseudo-class                         | `:is(div)`                                                                                | ✅      |
| Specificity-adjustment pseudo-class              | `:where(div)`                                                                             | ✅      |
| Relational pseudo-class                          | `:has(div)` `:has(> div)`                                                                 | ✅      |
| Directionality pseudo-class                      | `:dir(ltr)`                                                                               | ❌      |
| Language pseudo-class                            | `:lang(en)`                                                                               | ❌      |
| Hyperlink pseudo-class                           | `:any-link`                                                                               | ❌      |
| Link History pseudo-class                        | `:link` `:visited`                                                                        | ❌      |
| Local link pseudo-class                          | `:local-link`                                                                             | ❌      |
| Target pseudo-class                              | `:target`                                                                                 | ❌      |
| Target container pseudo-class                    | `:target-within`                                                                          | ❌      |
| Reference element pseudo-class                   | `:scope`                                                                                  | ✅      |
| Current-element pseudo-class                     | `:current` `:current(div)`                                                                | ❌      |
| Past pseudo-class                                | `:past`                                                                                   | ❌      |
| Future pseudo-class                              | `:future`                                                                                 | ❌      |
| Interactive pseudo-class                         | `:active` `:hover` `:focus` `:focus-within` `:focus-visible`                              | ❌      |
| Enable and disable pseudo-class                  | `:enable` `:disable`                                                                      | ❌      |
| Mutability pseudo-class                          | `:read-write` `:read-only`                                                                | ❌      |
| Placeholder-shown pseudo-class                   | `:placeholder-shown`                                                                      | ❌      |
| Default-option pseudo-class                      | `:default`                                                                                | ❌      |
| Selected-option pseudo-class                     | `:checked`                                                                                | ❌      |
| Indeterminate value pseudo-class                 | `:indeterminate`                                                                          | ❌      |
| Validity pseudo-class                            | `:valid` `:invalid`                                                                       | ❌      |
| Range pseudo-class                               | `:in-range` `:out-of-range`                                                               | ❌      |
| Optionality pseudo-class                         | `:required` `:optional`                                                                   | ❌      |
| Empty-Value pseudo-class                         | `:blank`                                                                                  | ❌      |
| User-interaction pseudo-class                    | `:user-invalid`                                                                           | ❌      |
| Root pseudo-class                                | `:root`                                                                                   | ✅      |
| Heading pseudo-class                             | `:heading` `:heading(2, 3)`                                                               | ✅      |
| Empty pseudo-class                               | `:empty`                                                                                  | ❌      |
| Nth-child pseudo-class                           | `:first-child`                                                                            | ✅      |
| Nth-child pseudo-class                           | `:nth-child(2)` `:nth-last-child(2)` `:last-child` `:only-child`                          | ❌      |
| Nth-child pseudo-class (`of El` Syntax)          | `:nth-child(2 of div)` `:nth-last-child(2 of div)`                                        | ❌      |
| Nth-of-type pseudo-class                         | `:nth-of-type(2)` `:nth-last-of-type(2)` `:first-of-type` `:last-of-type` `:only-of-type` | ❌      |
| Nth-col pseudo-class                             | `:nth-col(2)` `:nth-last-col(2)`                                                          | ❌      |
| Pseudo elements                                  | `::before` `::after`                                                                      | ❌      |
| Descendant combinator                            | `div span`                                                                                | ✅      |
| Child combinator                                 | `div > span`                                                                              | ✅      |
| Next-sibling combinator                          | `div + span`                                                                              | ✅      |
| Subsequent-sibling combinator                    | `div ~ span`                                                                              | ✅      |
| Column combinator                                | <code>div \|\| span</code>                                                                | ❌      |
| Nesting selector                                 | `&` `& div`                                                                               | ❌      |
| Multiple selectors                               | `div, span`                                                                               | ✅      |

</details>

`:heading()` takes the [HTML computed heading level](https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading-functional): the rank of `h1`–`h6` plus the `headingoffset` of the element and its ancestors (up to a `headingreset`), capped at 9. `aria-level` and `role="heading"` do not count. A level that no heading can have (`:heading(0)`, `:heading(10)`) matches nothing. The offset is not known from the markup when a `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` of a framework), when an ancestor element has a spread attribute (`<section {...props}>`) or is a component that no pretender resolved (either may set one), above a file that is a part of a page (a component, a partial, a JSX file, an HTML file that does not begin with a doctype or an `html` element) and above the content of a `template` element, whose usage site is not in the file. Then the heading may have more than one level, and `:heading()` matches it only when every level it may have is listed: `<section headingoffset={n}><h3>` matches `:heading` and `:heading(3, 4, 5, 6, 7, 8, 9)`, but not `:heading(3)`, and neither does the `h3` of `const A = () => <h3 />;` match `:heading(3)`. The markup does not tell which level it has, so `:heading(3)` is not decided for it (see [Selectors that the markup does not decide](#selectors-that-the-markup-does-not-decide)), and neither is `:not(:heading(3))`.

A selector that uses a syntax marked ❌, or gives a pseudo-class an argument it does not accept (for example `:aria(foo)`, `:model(foo)`, `:heading(a)`, an argument given to `:scope`, `:root` or `:first-child`, which take none, or an empty item in the list of `:not()`, `:has()` or `:closest()`), is reported as an error of the configuration, the same as a selector that cannot be parsed. In the lists of `:is()` and `:where()`, which are forgiving, an empty item is dropped and an empty list matches nothing; an item that cannot be read is still an error, so that a misspelt item is reported. This applies to every selector the configuration holds, whether in `nodeRules`, `childNodeRules`, `pretenders` or `overrides`, and whether or not the document has an element it would be matched against.

:::tip

Markuplint supports the **`:has` selector**. Combined with combinator operators, it allows very flexible element selection.

```json class=config title=":has selector with Subsequent-sibling combinator"
{
  "nodeRules": [
    {
      // Apply to all elements that are <picture>'s child and previous siblings of <img>
      "selector": "picture img:has(~)",
      "rules": {
        "require-attr": true
      }
    }
  ]
}
```

:::

### Case of tag names

A type selector compares tag names case-insensitively for HTML elements, as CSS does. In a language whose parser tells the case of a tag name apart — JSX, Svelte, Astro, and MDX — it compares them as written: `FooBar` matches `<FooBar>` but not `<foobar>`, and `DIV` does not match `<div>`. The same goes for `nodeName` of a [regular expression selector](#regular-expression-selector). Write the selector in the case of the tag.

A Vue template has its own rule, as Vue resolves a tag to a component by any spelling of its name ([Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)). A type selector of a component stands for each spelling: `FooBar`, `fooBar` and `foo-bar` match `<FooBar>`, `<fooBar>` and `<foo-bar>` alike, and none of them matches `<foobar>`. A selector of one word is the name as written or capitalized, so `Transition` matches `<transition>`. An HTML element is told by its name in lower case: `button` matches `<button>` but not `<Button>`, and `Button` matches `<Button>` but not `<button>`. What is an HTML element is Vue's own list of native tags: a tag that the list does not hold, such as `<marquee>` or `<search>`, resolves to a component, so `Marquee` matches `<marquee>` too. A regular expression selector is not normalized and is matched with the name as it is written.

### Names with a prefix

In HTML, a name with a colon is one name, so the type selector is the whole of it: `th\:block` matches `<th:block>`, and `block` does not. In JSX and Vue, an SVG or MathML element with a prefix is matched by the name after it, as the DOM has it: `rect` matches `<svg:rect>`. `nodeName` of a [regular expression selector](#regular-expression-selector) is matched with the same name.

### Case of attribute names

An attribute selector compares the name as the browser's DOM does, so a selector follows what the page has and not how the source spells it. On an HTML element and on a custom element the case is ignored: `[role]` matches `<div ROLE>` and `[DATA-VALUE]` matches `<div data-value>`. On an SVG or MathML element the name the DOM gives the attribute is compared exactly, as CSS does. Where the HTML parser reads the name (HTML, Pug, Astro, and the static attributes of Svelte), the DOM has the spelling of the specification: `[viewBox]` matches `<svg VIEWBOX>`, and `[viewbox]` does not. Where code sets the name through the DOM API (JSX, MDX, Vue, and the dynamic attributes of Svelte), an SVG or MathML element keeps the name as written: `[ROLE]` matches `<svg ROLE>`, and `[role]` does not. The props of a component are compared as written; in Vue, `[my-label]` and `[myLabel]` are one prop. A [regular expression selector](#regular-expression-selector) for the name of an attribute is matched with the name the DOM gives it (a Vue prop, with either spelling), and ignores case where an attribute selector does.

### Attribute values

An attribute selector compares the value the DOM has. A value written in the markup has its character references decoded, as the HTML parser decodes them (JSX and MDX by their own rules), so `[title="a&b"]` matches `<div title="a&amp;b">`; Astro passes the attributes of a component as written. Of two attributes of one name, an element has one, and only that one is matched: the first in HTML (the HTML parser drops the second), the last in JSX and MDX, and on an Astro component or custom element (a props object, where a later key replaces an earlier one). An attribute that the framework merges with another of its name (`:class` of Vue, `class:list` of Astro) is matched as well.

The case of a value is significant, as it is in CSS, with the exception that HTML makes: on an HTML element and on a custom element, the values of [the attributes that HTML lists](https://html.spec.whatwg.org/multipage/semantics-other.html#case-sensitivity-of-selectors) (`type`, `rel`, `lang`, `method` and others) are compared case-insensitively, so `[type=text]` matches `<input type="TEXT">`. The props of a component and the attributes of an SVG or MathML element are compared as written. `[type=text s]` compares the case on every element, and `[title=a i]` ignores it.

### `:has()`

Each selector in the list of `:has()` starts from the element, by the combinator it is written with, or else as a descendant: `li:has(a, + li)` matches an `<li>` that has an `<a>` in it, or that an `<li>` follows. `li:has(+ li a)` matches an `<li>` when the next `<li>` has an `<a>` in it. The elements that a selector passes through are inside the element too: `div:has(section p)` does not match a `<div>` that is in a `<section>`. To name an element outside, use `:is()`: `div:has(:is(section p))`.

`:has()` looks into every branch of a conditional block of a framework, such as `{#if}` of Svelte.

### Components

A component that a [pretender](./beyond-html#pretenders) resolves is matched both as it is written and as the element it stands for: with `{ "selector": "MyButton", "as": "button" }`, `MyButton` and `button` both match `<MyButton>`. `:heading`, `:heading()`, `:aria()`, `:role()`, `:model()` and `:display-size()` ask what the element is in the page, so they ask the element that the component stands for either way: `MyButton:role(button)` matches it too.

A component that is an ancestor or a sibling is found by both names as well: if `MyCard` stands for a `section`, `MyCard > p` and `section > p` both match the `<p>` in `<MyCard><p>`.

A component that no pretender resolves may render its children in an element that the markup does not tell. The parent of such a child is [not decided](#selectors-that-the-markup-does-not-decide): neither `div > p` nor `:not(div > p)` holds for the `<p>` in `<div><Unknown><p>`. A selector that names the component holds (`Unknown > p`), and so do `* > p` and `div p`.

### Selectors that the markup does not decide

A selector has three outcomes, not two: it holds, it does not, or the markup does not decide it. The markup does not decide a condition on the value of an attribute whose value is known only when it is rendered (`type={t}` of a framework: its code is not its value), nor a condition on an attribute that a spread attribute (`{...props}`) may set when the element does not write it, nor which element is the parent of a child given to a component that no pretender resolves (see [Components](#components)), nor whether two elements that have a condition each are siblings (see [What a template renders](#what-a-template-renders)). `[type="module"]` on `<script type={t}>` is not decided, and neither is `:not([type="module"])`. A condition on whether the attribute is written holds as written: `[type]` holds on `<script type={t}>`. A compound selector fails when any part fails, whatever the others are; `:not()` of a selector that is not decided is not decided; a selector list, `:is()`, `:where()`, `:has()` and `:closest()` hold when any item holds.

How a selector that is not decided is read depends on what it is for. A rule that would report because the selector holds does not report, and a rule that would report because the selector does not hold does not report either: what the markup does not tell is not reported. In `nodeRules` and `childNodeRules`, a selector that is not decided for an element makes markuplint run the rules under both readings, and keep only the violations that both report identically (the same position, message and severity). A document that has such a selector is therefore verified twice. In `pretenders`, an element whose selector is not decided stays a component that no pretender resolved.

### Trees

The content of a `<template>` element and a declarative shadow root (a `<template shadowrootmode>` that is attached to its parent element) are trees of their own, as they are in the DOM. A selector is matched within the tree of the element: `section p` does not match a `<p>` in the content of a `<template>` that is in a `<section>`, and `:has()` and `:closest()` do not cross the boundary either. In React and Vue, the children of a `<template>` without a directive are in the tree of the document, so they are matched as any other children are. In a file that is code (JSX, a template literal), each piece of markup is a tree: the elements of two components in one file are not siblings.

### What a template renders

A combinator, `:has()`, `:closest()` and `:first-child` go by the elements that a template of a framework renders, which may differ from the ones that are written in it.

- **An element that the framework does not output** is passed through: a fragment (`<>`, `<Fragment>`), Vue's `<template v-if>`, and a component that a pretender resolves to a fragment. `ul > li` matches the `<li>` in `<ul><template v-if="a"><li>`. A selector that names such an element finds it where it is written, so `template > li` matches that `<li>` too.
- **A child given to a component** is in the element that the component renders it in, if the pretender tells which one that is ([`slots`](../configuration/properties#pretenders/as-slots) or [`contents`](../configuration/properties#pretenders/as-contents)). When `MyNav` renders `<nav><ul>{children}</ul></nav>`, `ul > li` matches the `<li>` in `<MyNav><li>`, and `nav > li` does not. What the component renders by itself is found as well: `nav:has(ul)` matches `<MyNav>`.
- **Elements in different branches of a condition** (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not siblings: `li + li` does not match the second `<li>` of `{a ? <li /> : <li />}`. `a + b` and `a ~ b` pass over the elements that are never rendered with the `b`, and so does `:first-child` over those before the element. Whether two elements that have a condition each (`{a && <li />}{b && <li />}`) are siblings is [not decided](#selectors-that-the-markup-does-not-decide), though [a rule may count both](/docs/guides/beyond-html#what-the-rules-read). Otherwise an element in a condition is taken as rendered: `li + li` matches the last `<li>` of `{a && <li />}<li />`. A selector that names a directive is about the source, so `[v-if] + [v-else]` matches the second `<li>` of `<li v-if="a"></li><li v-else></li>`.

## Specificity

Markuplint applies **specificity** the same way as **CSS Selectors**, allowing you to control the priority of rule application. It is computed from the selector as it is written, whatever the element is: `:is()`, `:not()`, `:has()` and `:closest()` count as the most specific selector in their list, `:where()` counts as nothing, and each other [extended selector](#extended-selectors) counts as a pseudo-class. Of a selector list (`h1, #id`), the most specific selector that matches the element counts.

```json class=config title="Control priority"
{
  "nodeRules": [
    {
      // Apply
      "selector": "#id.class-name", // Specificity: 1-1-0
      "rules": {
        "require-attr": true
      }
    },
    {
      // Don't apply (Ignore)
      "selector": ".class-name", // Specificity: 0-1-0
      "rules": {
        "require-attr": false
      }
    }
  ]
}
```

:::info
When selectors have the same specificity, rules are applied **in order** of their settings.
:::

:::tip
Markuplint supports the **`:where` selector**, which always has zero specificity.

```json class=config title="Control priority"
{
  "nodeRules": [
    {
      // Don't apply
      "selector": ":where(#id.class-name)", // Specificity: 0-0-0
      "rules": {
        "require-attr": true
      }
    },
    {
      // Apply (Overwrite)
      "selector": ".class-name", // Specificity: 0-1-0
      "rules": {
        "require-attr": false
      }
    }
  ]
}
```

:::

## Extended selectors

Markuplint provides extended pseudo-class-like selectors for HTML-specific matching.

- [~~`:closest`~~](./selectors#ex-selector-closest) (**Deprecated** — use `:is()` instead)
- [`:aria`](./selectors#ex-selector-aria)
- [`:role`](./selectors#ex-selector-role)
- [`:model`](./selectors#ex-selector-model)
- [`:display-size`](./selectors#ex-selector-display-size)

| Syntax                | Description                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `:closest(selectors)` | **Deprecated.** Use `:is(selectors *)` instead. See [migration guide](#ex-selector-closest).                                                |
| `:aria(has name)`     | [ARIA pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)                   |
| `:role(heading)`      | [ARIA Role pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)              |
| `:model(interactive)` | [Content Model pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#content-model-pseudo-class) |
| `:display-size(> 1)`  | [Display Size pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#display-size-pseudo-class)   |

:::info

These selectors are **experimental features** and do not guarantee compatibility. They may be removed in the next major version if they conflict with CSS Selectors.

:::

### `:closest` {#ex-selector-closest}

:::caution Deprecated
`:closest()` is deprecated and will be removed in the next major version. Use the standard `:is()` pseudo-class with the descendant combinator instead.
:::

**Concept**: [`Element.closest`](https://dom.spec.whatwg.org/#ref-for-dom-element-closest%E2%91%A0) method

```
:closest(selectors)
```

Matches elements that have an ancestor matching the given selectors.

**Migration:** Replace `:closest(X)` with `:is(X *)`:

| Before                              | After                         |
| ----------------------------------- | ----------------------------- |
| `:closest(nav)`                     | `:is(nav *)`                  |
| `:closest(.wrapper)`                | `:is(.wrapper *)`             |
| `div:closest(nav):closest(section)` | `div:is(nav *):is(section *)` |

### `:aria` {#ex-selector-aria}

**ARIA pseudo-class**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                |
| ------------- | -------------------- | ------------------------------------------ |
| `has name`    | `:aria(has name)`    | Apply elements have accessible name        |
| `has no name` | `:aria(has no name)` | Apply elements have **no** accessible name |

An element whose name may be in a branch of a conditional block (`{#if}` of Svelte, `<template x-if>` of Alpine.js, and the element that has `v-if`, `v-else-if`, `v-else` or `v-for` of Vue) has no name as written but may have one, so `has name` applies to it and `has no name` does not. So does an element whose `aria-labelledby` may refer to an element that the markup does not tell (`aria-labelledby={id}`, or a token that refers to no element in a tree that has `<p id={id}>`), or to an element whose text it does not tell (an element that a pretender declares in `contents` or as a slot wrapper, or one whose content is not known).

### `:role` {#ex-selector-role}

**ARIA Role pseudo-class**

```
:role(roleName)
:role(roleName|version)
```

For example, `:role(button)` matches `<button>` and `<div role="button">`.

You can specify **version of WAI-ARIA** by separating the pipe like `:role(form|1.1)`.

A role that the version of WAI-ARIA does not define (`:role(buton)`, `:role(button, link)`), and an abstract role (`:role(widget)`), which no element has, are reported as an error of the configuration when a document is linted: the roles are those of the specifications the document is linted with. A selector that is never matched against an element with them (a `pretenders` selector, which is read only for an element that is not an HTML element) is not checked for its role.

### `:model` {#ex-selector-model}

**Content Model pseudo-class**

```
:model(contentModel)
```

For example, `:model(interactive)` matches `<a>`(with `href` attr), `<button>`, and more.

A category that lists custom elements in the HTML Standard, such as `flow`, `phrasing` and `palpable`, also matches custom elements (`<x-foo>`) and components (`<Foo />`). An element that a component pretends to be is judged by the name it pretends to be: it matches only when that name contains a hyphen.

An element that the HTML Standard allows only as the first child of its parent matches only there: `:model(flow)` matches `<style>` only as the first child. The first child is counted as the HTML Standard counts it, so non-whitespace text before the element counts (comments and inter-element whitespace do not): the `<style>` in `<div>text<style>` does not match. A template expression before the element (`{{ msg }}`) does not count, as what it outputs is known only at run time; text and elements inside a conditional block count, as the content of the block is taken as present. `:first-child` written in a selector keeps the Selectors definition, which counts elements only.

### `:display-size` {#ex-selector-display-size}

**Display Size pseudo-class**

```
:display-size(operator number)
```

The operator is one of `=`, `>`, `>=`, `<` and `<=`, and the number is a non-negative integer. For example, `select:is([multiple], :display-size(> 1))` matches a `<select>` that has the `multiple` attribute or whose display size is greater than 1.

It matches only a `<select>` element of the HTML namespace, and compares its [display size](https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size). The display size is the number that the `size` attribute is parsed as by the rules for parsing non-negative integers, or, when the attribute is absent or cannot be parsed, 4 if the element has the `multiple` attribute and 1 if it has not. Leading whitespace, a `+` sign, leading zeros and trailing characters are allowed, so `size="01"` is 1, `size="2abc"` is 2, and `size="0"` is 0. An attribute selector cannot tell these apart, as `[size]:not([size="1"])` takes `size="01"` for something other than 1.

The `size` is read as the text it is written in. A `size` whose value is known only when it is rendered (`size={n}`, `:size="n"`), and a `size` or `multiple` that a spread attribute may set, are not decided: the display size is not known from the markup, so `:display-size()` is not decided either (see [Selectors that the markup does not decide](#selectors-that-the-markup-does-not-decide)).

## Regular expression selector

Use **regular expressions** to select elements by matching the **node name**, **attribute name**, **attribute value**, or a combination of these.

```json class=config
{
  "childNodeRules": [
    {
      "regexSelector": {
        "nodeName": "/^[a-z]+$/",
        "attrName": "/^[a-z]+$/",
        "attrValue": "/^[a-z]+$/"
      },
      "rules": {
        "require-attr": "true"
      }
    }
  ]
}
```

For more complex matching patterns, see the [`regexSelector` property reference](/docs/configuration/properties#regexselector).

:::caution
`regexSelector` and `selector` cannot be used together. If both are specified, `selector` takes priority.
:::

## Next steps

- **[Applying Rules](/docs/guides/applying-rules)** — Use selectors in `nodeRules` and `childNodeRules`
- **[Usecases](/docs/configuration/usecases)** — Real-world examples using selectors and regex selectors
- **[Configuration Properties](/docs/configuration/properties)** — Full reference for `nodeRules`, `childNodeRules`, and `regexSelector`
