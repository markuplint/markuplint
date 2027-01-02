# Understanding selectors

When you want to [apply rules to specific elements](applying-rules#applying-rules-to-specific-elements), you use **selectors** in the `nodeRules` or `childNodeRules` properties. Markuplint supports these kinds of selectors:

- [CSS selectors](#css-selectors), such as `ul > li`
- [Extended selectors](#extended-selectors), which are pseudo-classes that Markuplint adds, such as `:role(button)`
- [Regular expression selectors](#regular-expression-selector), which you write in `regexSelector` instead of `selector`

## CSS selectors

Markuplint supports a part of [Selectors Level 4](https://www.w3.org/TR/selectors-4/), and `:heading` from [Selectors Level 5](https://drafts.csswg.org/selectors-5/). Both are still drafts. The tables below show which selectors are supported and which specification defines them.

### Supported selectors {#supported-selectors}

#### Basic selectors

| Selector    | Matches                                                   | Specification                                          | Support |
| ----------- | --------------------------------------------------------- | ------------------------------------------------------ | ------- |
| `div`       | Elements with the tag name                                | Selectors 4                                            | ✅      |
| `*`         | All elements                                              | Selectors 4                                            | ✅      |
| `.class`    | Elements with the class                                   | Selectors 4                                            | ✅      |
| `#id`       | The element with the ID                                   | Selectors 4                                            | ✅      |
| `svg\|a`    | Elements in the namespace (see [Namespaces](#namespaces)) | Selectors 4                                            | ✅      |
| `div, span` | Elements that match any selector in the list              | Selectors 4                                            | ✅      |
| `.prefix-*` | Elements with a class that starts with the prefix         | Selectors 5                                            | ❌      |
| `&` `& > p` | The elements of the parent rule in nested CSS             | [CSS Nesting](https://drafts.csswg.org/css-nesting-1/) | ❌      |

#### Attribute selectors

| Selector                       | Matches                                                                                                   | Specification | Support |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------- | ------- |
| `[title]`                      | Elements with the attribute                                                                               | Selectors 4   | ✅      |
| `[title="a"]`                  | The value is `a`                                                                                          | Selectors 4   | ✅      |
| `[rel~="a"]`                   | The value is a space-separated list that contains `a`                                                     | Selectors 4   | ✅      |
| `[lang\|="a"]`                 | The value is `a`, or starts with `a-`                                                                     | Selectors 4   | ✅      |
| `[href^="a"]`                  | The value starts with `a`                                                                                 | Selectors 4   | ✅      |
| `[href$="a"]`                  | The value ends with `a`                                                                                   | Selectors 4   | ✅      |
| `[href*="a"]`                  | The value contains `a`                                                                                    | Selectors 4   | ✅      |
| `[title="a" i]` `[type="a" s]` | With any of the operators above, the value is compared case-insensitively (`i`) or case-sensitively (`s`) | Selectors 4   | ✅      |

You can omit the quotes only if the value is a CSS identifier: `[lang=ja]` is valid.

:::warning[Errors in the next major version]

Markuplint accepts these forms for now, although they are not valid in CSS. The next major version will report them as errors.

- An unquoted value that is not an identifier: write `[tabindex="0"]`, not `[tabindex=0]`, and `[src$=".svg"]`, not `[src$=.svg]`.
- An attribute name that is not an identifier: write `[\@click]`, not `[@click]`. In a framework template, neither may be what you want (see [Directives and attributes of frameworks](#directives)).

:::

#### Combinators

| Selector            | Matches                                              | Specification | Support |
| ------------------- | ---------------------------------------------------- | ------------- | ------- |
| `ul a`              | An `a` inside a `ul`                                 | Selectors 4   | ✅      |
| `ul > li`           | An `li` that is a child of a `ul`                    | Selectors 4   | ✅      |
| `dt + dd`           | A `dd` immediately after a `dt`                      | Selectors 4   | ✅      |
| `h2 ~ p`            | A `p` after an `h2` with the same parent             | Selectors 4   | ✅      |
| `col \|\| td`       | A `td` in the column of a `col`                      | Selectors 5   | ❌      |
| `label /for/ input` | An `input` that the attribute of a `label` refers to | Selectors 5   | ❌      |

#### Logical combinations

| Selector                              | Matches                                                                       | Specification | Support |
| ------------------------------------- | ----------------------------------------------------------------------------- | ------------- | ------- |
| `:is(h1, h2)`                         | Elements that match any selector in the list                                  | Selectors 4   | ✅      |
| `:where(h1, h2)`                      | The same as `:is()`, with a [specificity](#specificity) of zero               | Selectors 4   | ✅      |
| `:not(h1, h2)`                        | Elements that match no selector in the list                                   | Selectors 4   | ✅      |
| `:has(img)` `:has(> img)` `:has(+ p)` | Elements that have a matching element in or after them (see [`:has()`](#has)) | Selectors 4   | ✅      |

#### Position and structure

| Selector                                                                                  | Matches                                                                    | Specification | Support |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------- | ------- |
| `:root`                                                                                   | The `html` element                                                         | Selectors 4   | ✅      |
| `:scope`                                                                                  | The element that the selector is checked against, so every element matches | Selectors 4   | ✅      |
| `:first-child`                                                                            | An element that is the first child of its parent                           | Selectors 4   | ✅      |
| `:heading` `:heading(1, 2)`                                                               | Headings, or headings of the levels (see [`:heading`](#heading))           | Selectors 5   | ✅      |
| `:last-child` `:only-child` `:nth-child(2)` `:nth-last-child(2)` `:nth-child(2 of p)`     | Elements by their position among their siblings                            | Selectors 4   | ❌      |
| `:first-of-type` `:last-of-type` `:only-of-type` `:nth-of-type(2)` `:nth-last-of-type(2)` | Elements by their position among the siblings with the same tag name       | Selectors 4   | ❌      |
| `:nth-col(2)` `:nth-last-col(2)`                                                          | Table cells by their column                                                | Selectors 5   | ❌      |
| `:empty`                                                                                  | Elements without content                                                   | Selectors 4   | ❌      |
| `:defined`                                                                                | Elements that are built in or registered as custom elements                | Selectors 4   | ❌      |

#### Language, links, and states

Markuplint checks source code, where most of these states don't exist.

:::tip[Select by what the source says]

Use an attribute selector such as `[disabled]`, `[checked]`, `[open]` or `[lang="ja"]`.

:::

| Selector                                                                                              | Matches                                                   | Specification | Support |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------- | ------- |
| `:lang(en)` `:dir(ltr)`                                                                               | The language or the text direction                        | Selectors 4   | ❌      |
| `:any-link` `:link` `:visited` `:target`                                                              | Links, and the element that the URL of the page points to | Selectors 4   | ❌      |
| `:local-link`                                                                                         | Links to the same page                                    | Selectors 5   | ❌      |
| `:hover` `:active` `:focus` `:focus-visible` `:focus-within`                                          | What the user points at, activates or focuses             | Selectors 4   | ❌      |
| `:interest-source` `:interest-target`                                                                 | What the user shows interest in                           | Selectors 5   | ❌      |
| `:enabled` `:disabled` `:read-only` `:read-write` `:placeholder-shown` `:autofill` `:default`         | The state of a form control                               | Selectors 4   | ❌      |
| `:checked` `:unchecked` `:indeterminate`                                                              | Whether a control is selected                             | Selectors 4   | ❌      |
| `:valid` `:invalid` `:in-range` `:out-of-range` `:required` `:optional` `:user-valid` `:user-invalid` | Whether the input is valid or required                    | Selectors 4   | ❌      |
| `:blank`                                                                                              | Form controls with an empty value                         | Selectors 5   | ❌      |
| `:open` `:popover-open` `:modal` `:fullscreen` `:picture-in-picture`                                  | How an element is displayed                               | Selectors 4   | ❌      |
| `:playing` `:paused` `:seeking` `:buffering` `:stalled` `:muted` `:volume-locked`                     | The state of a media element                              | Selectors 4   | ❌      |
| `:current` `:current(p)` `:past` `:future`                                                            | The position on a timeline, such as subtitles             | Selectors 5   | ❌      |
| `:state(loading)`                                                                                     | A state that a custom element defines                     | Selectors 5   | ❌      |

#### Shadow trees and pseudo-elements

| Selector                                                       | Matches                                             | Specification                                                 | Support |
| -------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------- | ------- |
| `:host` `:host(.a)` `:host-context(.a)` `:has-slotted`         | A shadow host, or a slot with content               | [CSS Shadow](https://drafts.csswg.org/css-shadow-1/)          | ❌      |
| `::slotted(p)` `::part(label)`                                 | Elements put in a slot, or exposed by a shadow tree | [CSS Shadow](https://drafts.csswg.org/css-shadow-1/)          | ❌      |
| `::before` `::after` `::first-line` `::placeholder` `::marker` | Pseudo-elements, which no source code contains      | [CSS Pseudo-Elements](https://drafts.csswg.org/css-pseudo-4/) | ❌      |

Apart from the [extended selectors](#extended-selectors), a pseudo-class or pseudo-element that is not in these tables is not supported either.

The selectors with ❌ are of two kinds. The exception is `&`: it has no meaning in a configuration, where rules are not nested.

- These [can't be detected](/community/support-policy#bugs-and-unsupported), because the source doesn't have the answer: `:defined`, `:visited`, `:target`, `:local-link`, `:hover`, `:active`, `:focus`, `:focus-visible`, `:focus-within`, `:interest-source`, `:interest-target`, `:autofill`, `:user-valid`, `:user-invalid`, `:popover-open`, `:modal`, `:fullscreen`, `:picture-in-picture`, `:playing`, `:paused`, `:seeking`, `:buffering`, `:stalled`, `:volume-locked`, `:current`, `:past`, `:future`, `:state()`, and the pseudo-elements other than `::slotted()` and `::part()`.
- The others, such as `:last-child`, `:empty` and `:disabled`, are not supported yet. If you need such a selector, look for it in [the open Issues](https://github.com/markuplint/markuplint/issues?q=is%3Aissue+is%3Aopen+label%3AUnsupported), and [create one](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md) if there is none.

### Invalid selectors {#invalid-selectors}

Markuplint reports a selector as a configuration error if it is not supported, or if the specification does not allow it, even when its intent is clear. The only exceptions are the two forms of [attribute selectors](#attribute-selectors) that are accepted until the next major version.

:::info[When selectors are checked]

- Every selector in `nodeRules`, `childNodeRules`, `pretenders` and `overrides` is checked, even if the document has no element to match it against.
- A selector in the value or options of a rule, such as `require-element`, is reported when the rule uses it.

:::

Rewrite an invalid selector as follows:

| Invalid selector                                                            | Rewrite                                       |
| --------------------------------------------------------------------------- | --------------------------------------------- |
| `.a,` `.a,, .b` (an empty item)                                             | `.a` `.a, .b`                                 |
| `p >` (nothing after the combinator)                                        | `p > *`                                       |
| `:not(> p)` (starts with a combinator outside `:has()`)                     | `:not(div > p)` (name the parent)             |
| `p:not` (no parentheses)                                                    | `p:not(.a)`                                   |
| `p..a` `a#` `.1a` (a name that is not a CSS identifier)                     | `p.a` `a` `.\31 a`                            |
| `:not(.a)(.b)` `[title*x]` `[title=x y]` (no meaning in CSS)                | `:not(.a, .b)` `[title*="x"]` `[title="x y"]` |
| `[title]div` `:not(.a)p` `div*` (the tag name or `*` is not at the start)   | `div[title]` `p:not(.a)` `div`                |
| `ul:has(li:has(a))` `h1:has(~ p:has(~ hr))` (nested `:has()`)               | `ul:has(li a)` `h1:has(~ p ~ hr)`             |
| `foo\|div` `[foo\|id]` `svg\|.a` (an unknown or misplaced namespace prefix) | `div` `[id]` `svg\|*.a`                       |

These are also errors:

- An argument that a pseudo-class does not accept: `:aria(foo)`, `:model(foo)`, `:heading(a)`, or any argument to `:scope`, `:root` or `:first-child`.
- An empty item in the list of `:not()`, `:has()` or `:closest()`.

:::caution[Different from CSS]

In CSS, `:is()` and `:where()` ignore an invalid item. Markuplint reports it as an error, so that you notice typos. Only an empty item is dropped, and an empty list matches nothing, as in CSS.

:::

### Namespaces {#namespaces}

You can't declare a namespace prefix. These are available:

| Selector             | Matches                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `svg\|a`             | An `a` element of SVG                                                                    |
| `mml\|mi`            | An `mi` element of MathML                                                                |
| `a` `*\|a`           | An `a` element in any namespace                                                          |
| `\|a`                | An `a` element without a namespace. No element of an HTML document matches, not even `a` |
| `[xlink\|href]`      | The `xlink:href` attribute of an SVG or MathML element                                   |
| `[xml\|lang]`        | The `xml:lang` attribute of an SVG or MathML element                                     |
| `[href]` `[*\|href]` | `href` in any namespace, `xlink:href` included                                           |
| `[\|href]`           | `href` without a namespace, so not `xlink:href`                                          |

An attribute has a namespace only where the HTML parser gives it one: `xlink:href`, `xml:lang`, `xmlns` and a few others, on an element of SVG or MathML. On an HTML element, `xlink:href` is a plain name with a colon in it, so `[xlink|href]` and `[href]` don't match it. The whole name, `[xlink\:href]` or `[xml\:lang]`, matches in both cases.

`[lang]` doesn't match `xml:lang`. `[href]` is the one selector without a prefix that matches an attribute by its local name: `[title]` doesn't match `xlink:title`.

### `:has()` {#has}

Each selector in the `:has()` list is relative to the element. It starts with the combinator you write, or with the descendant combinator if you omit it: `li:has(a, + li)` matches an `<li>` that contains an `<a>`, or one that is immediately followed by an `<li>`. `li:has(+ li a)` matches an `<li>` when the next `<li>` contains an `<a>`, and `p:has(~ img)` matches a `<p>` that has an `<img>` after it.

```json class=config title="Require alt only for the images of a figure that has a caption"
{
  "nodeRules": [
    {
      "selector": "figure:has(> figcaption) img",
      "rules": {
        "require-attr": "alt"
      }
    }
  ]
}
```

:::caution[Intermediate elements]

Intermediate elements must be inside the element too: `div:has(section p)` does not match a `<div>` just because the `<div>` is in a `<section>`. To refer to an element outside, use `:is()`: `div:has(:is(section p))`.

:::

### `:heading` and `:heading()` {#heading}

`:heading` matches `h1`–`h6`, and `:heading(1, 2)` matches the headings of the levels in the list. `aria-level` and `role="heading"` are ignored. A level that no heading can have, such as `:heading(0)` or `:heading(10)`, is not an error but matches nothing.

The level is the [computed heading level](https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading-functional) of HTML: the number of the tag name plus the `headingoffset` of the element and its ancestors (up to a `headingreset`), capped at 9.

:::caution[In a component or a partial]

The ancestors outside the file are unknown, so `:heading(2)` may match nothing. Use `h2` or `:heading` instead (see [Selectors that cannot be determined statically](#selectors-that-the-markup-does-not-decide)).

:::

## Extended selectors

Markuplint adds these pseudo-classes, most of which match by the meaning of an element in HTML and ARIA. You can combine them with CSS selectors.

| Selector                                            | Matches                                                |
| --------------------------------------------------- | ------------------------------------------------------ |
| [`:aria(has name)`](#ex-selector-aria)              | Elements that have an accessible name                  |
| [`:role(button)`](#ex-selector-role)                | Elements that have the ARIA role                       |
| [`:model(interactive)`](#ex-selector-model)         | Elements that belong to the content category           |
| [`:display-size(> 1)`](#ex-selector-display-size)   | `<select>` elements by their display size              |
| [`:allowed-in-body`](#ex-selector-allowed-in-body)  | `<link>` elements that may be in the body              |
| [`:ml-blank-attr(alt)`](#ex-selector-ml-blank-attr) | Elements whose attribute is empty or white space alone |
| [`:closest(nav)`](#ex-selector-closest)             | **Deprecated.** Elements that have a matching ancestor |

:::caution[Experimental]

These selectors are **experimental features** and do not guarantee compatibility. They may be removed in the next major version if they conflict with CSS Selectors.

:::

### `:aria` {#ex-selector-aria}

**ARIA pseudo-class**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                       |
| ------------- | -------------------- | ------------------------------------------------- |
| `has name`    | `:aria(has name)`    | Matches elements that have an accessible name     |
| `has no name` | `:aria(has no name)` | Matches elements that have **no** accessible name |

:::info[Names that may exist only when rendered]

If the name of an element may be in a branch of a conditional block (`{#if}` in Svelte, `<template x-if>` in Alpine.js, and an element with `v-if`, `v-else-if`, `v-else` or `v-for` in Vue), the element has no name as written but may have one when rendered. `has name` matches such an element, and `has no name` does not.

This also applies to an element whose `aria-labelledby` may refer to one of the following:

- An element that cannot be determined from the source (`aria-labelledby={id}`, or a token that refers to no element in a tree that has `<p id={id}>`).
- An element whose text cannot be determined from the source (an element that a pretender declares in `contents` or as a slot wrapper, or one whose content is unknown).

:::

### `:role` {#ex-selector-role}

**ARIA Role pseudo-class**

```
:role(roleName)
:role(roleName|version)
```

For example, `:role(button)` matches `<button>` and `<div role="button">`.

You can specify the **version of WAI-ARIA** after a pipe, like `:role(form|1.1)`.

A role that is not defined in that version of WAI-ARIA (`:role(buton)`, `:role(button, link)`) and an abstract role (`:role(widget)`), which no element has, are reported as configuration errors.

:::info[When roles are checked]

Roles are checked when a document is linted, because the valid roles depend on the specifications used to lint it. Roles are not checked in a selector that is never matched using those specifications, namely a `pretenders` selector, which is used only for elements that are not HTML elements.

:::

### `:model` {#ex-selector-model}

**Content Model pseudo-class**

```
:model(contentModel)
```

For example, `:model(interactive)` matches `<a>`(with `href` attr), `<button>`, and more.

A category that lists custom elements in the HTML Standard, such as `flow`, `phrasing` and `palpable`, also matches custom elements (`<x-foo>`) and components (`<Foo />`). For a component with a matching pretender, the name of the element it stands for determines whether it counts as a custom element: it does only when that name contains a hyphen.

An element that the HTML Standard allows only as the first child of its parent matches only in that position: `:model(flow)` matches `<style>` only as the first child. As in the HTML Standard, non-whitespace text before the element counts (comments and inter-element whitespace do not), so the `<style>` in `<div>text<style>` does not match. A template expression before the element (`{{ msg }}`) does not count, because its output is known only at run time. Text and elements inside a conditional block count, because the content of the block is assumed to be present. A `:first-child` that you write in a selector follows the definition in Selectors, which counts only elements.

### `:display-size` {#ex-selector-display-size}

**Display Size pseudo-class**

```
:display-size(operator number)
```

The operator is one of `=`, `>`, `>=`, `<` and `<=`, and the number is a non-negative integer. For example, `select:is([multiple], :display-size(> 1))` matches a `<select>` that has the `multiple` attribute or whose display size is greater than 1.

It matches only `<select>` elements in the HTML namespace, and compares their [display size](https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size). The display size is the value of the `size` attribute, parsed by the rules for parsing non-negative integers. If the attribute is absent or cannot be parsed, the display size is 4 if the element has the `multiple` attribute and 1 if it does not. Leading whitespace, a `+` sign, leading zeros and trailing characters are allowed, so `size="01"` is 1, `size="2abc"` is 2, and `size="0"` is 0. An attribute selector cannot make this distinction: `[size]:not([size="1"])` treats `size="01"` as something other than 1.

`size` is parsed from the text as written in the source.

:::caution[Sizes known only at render time]

`:display-size()` is [undetermined](#selectors-that-the-markup-does-not-decide) when the value of `size` is known only at render time (`size={n}`, `:size="n"`), or when a spread attribute may set `size` or `multiple`.

:::

### `:allowed-in-body` {#ex-selector-allowed-in-body}

**Allowed In Body pseudo-class**

It takes no argument. It matches a `<link>` element in the HTML namespace that the HTML Standard [allows in the body](https://html.spec.whatwg.org/multipage/semantics.html#allowed-in-the-body): one with an `itemprop` attribute, or one whose `rel` has at least one keyword and only [body-ok keywords](https://html.spec.whatwg.org/multipage/links.html#body-ok) (`dns-prefetch`, `modulepreload`, `pingback`, `preconnect`, `prefetch`, `preload`, `stylesheet`). An attribute selector cannot say this: `link[rel="preload"]` does not match `rel="preload modulepreload"`. The content models use it, so `:model(flow)` and `:model(phrasing)` match the same `<link>` elements.

:::caution[Values known only at render time]

An `itemprop` attribute that is written makes `:allowed-in-body` match, and so does a written `rel` of body-ok keywords that no spread attribute can override. Otherwise, it is [undetermined](#selectors-that-the-markup-does-not-decide) when a spread attribute may set `rel` or `itemprop`, or when the value of `rel` is known only at render time (`rel={r}`, `:rel="r"`) and no written keyword rules it out.

:::

### `:ml-blank-attr` {#ex-selector-ml-blank-attr}

**Blank Attribute pseudo-class**

```
:ml-blank-attr(attribute-name)
```

Matches an element that has the attribute with a value that is empty or holds [ASCII white space](https://infra.spec.whatwg.org/#ascii-whitespace) alone. An attribute selector cannot say this: `[alt=""]` does not match `alt="  "`. A value with a no-break space (`alt="&nbsp;"`) is not blank, and an element without the attribute does not match. The attribute name is compared as that of an attribute selector is.

:::caution[Values known only at render time]

`:ml-blank-attr()` is [undetermined](#selectors-that-the-markup-does-not-decide) when the value of the attribute is known only at render time (`alt={x}`, `:alt="x"`) and no written part of it holds a character, or when a spread attribute may set the attribute.

:::

### `:closest` {#ex-selector-closest}

:::caution[Deprecated]
`:closest()` is deprecated and will be removed in the next major version. Use the standard `:is()` pseudo-class with the descendant combinator instead.
:::

Based on the [`Element.closest`](https://dom.spec.whatwg.org/#ref-for-dom-element-closest%E2%91%A0) method.

```
:closest(selectors)
```

Matches elements that have an ancestor matching the given selectors.

To migrate, replace `:closest(X)` with `:is(X *)`:

| Before                              | After                         |
| ----------------------------------- | ----------------------------- |
| `:closest(nav)`                     | `:is(nav *)`                  |
| `:closest(.wrapper)`                | `:is(.wrapper *)`             |
| `div:closest(nav):closest(section)` | `div:is(nav *):is(section *)` |

## Regular expression selector

Use `regexSelector` to select elements by matching the **node name**, the **attribute name** and the **attribute value** against regular expressions. An element must match all the fields that you specify.

```json class=config title="Require aria-controls on a button whose data-open or data-close is a fragment"
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "button",
        "attrName": "/^data-(?:open|close)$/",
        "attrValue": "/^#/"
      },
      "rules": {
        "require-attr": "aria-controls"
      }
    }
  ]
}
```

:::caution[Do not combine with `selector`]

`regexSelector` and `selector` cannot be used together. If both are specified, `selector` takes priority.

:::

To use the captured strings in the settings of a rule, or to combine conditions on parents and siblings, see the [`regexSelector` property reference](/docs/configuration/properties#regexselector).

:::info[What the names are compared with]

- `nodeName` is matched against the same name as a type selector (see [Tag names](#case-of-tag-names)). In Vue, the casing in the source counts: `FooBar` matches `<FooBar>`, but not `<foo-bar>`.
- `attrName` is matched against the name in the DOM, and ignores case wherever an attribute selector does (see [Attribute names](#case-of-attribute-names)). For a component prop in Vue, it is matched against both the name as written and the name in camelCase: `myLabel` matches `<MyCard my-label>` too.
- For a component with a matching pretender, a `nodeName` that matches nearly every name (`/^[a-z]+$/`, `/^(?!button$)/`) is checked only against the element in the pretender, as `:not(button)` is. If `attrName` or `attrValue` is specified too, the component as it is written is checked as well, as with `[class]:not(button)` (see [Components](#components)).

:::

## Specificity

Markuplint applies **specificity** the same way as CSS, so you can control which rules take priority. Specificity is calculated from the selector as written, regardless of the element. `:is()`, `:not()`, `:has()` and `:closest()` have the specificity of the most specific selector in their list, `:where()` has none, and each other [extended selector](#extended-selectors) counts as a pseudo-class. For a selector list (`h1, #id`), the most specific selector that matches the element is used.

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

When selectors have the same specificity, rules are applied **in order** of their settings.

:::tip
Markuplint supports the `:where` selector, which always has zero specificity.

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

## How elements are matched {#how-elements-are-matched}

A selector is matched against the elements and attributes of the DOM, not against the text of the source. For example, `tbody > tr` matches the `<tr>` of `<table><tr>`, where the `<tbody>` is omitted. The sections below also describe the cases where a name or a value is compared as written.

### Tag names {#case-of-tag-names}

Type selectors compare the tag names of HTML elements case-insensitively, as in CSS.

In languages whose parser distinguishes the case (JSX, Svelte, Astro, and MDX), names are compared as written: `FooBar` matches `<FooBar>` but not `<foobar>`, and `DIV` does not match `<div>`. Write the selector in the same case as the tag. Vue has [its own rule](#case-of-tag-names-in-vue).

The HTML parser changes one name: `<image>` in HTML is an `img` element, so `img` matches it and `image` does not. `image` matches the element of SVG, and the `<image>` of JSX, Vue and Svelte.

#### Names with a prefix {#names-with-a-prefix}

A name with a colon is a single name in HTML, so write the whole name: `th\:block` matches `<th:block>`, and `block` does not. In JSX and Vue, an SVG or MathML element with a prefix is matched by the name after the prefix, as in the DOM: `rect` matches `<svg:rect>`.

### Attribute names {#case-of-attribute-names}

Write the name that the attribute has in the DOM.

- On HTML elements and custom elements, case is ignored: `[role]` matches `<div ROLE>`, and `[DATA-VALUE]` matches `<div data-value>`.
- On SVG and MathML elements, the name in the DOM must match exactly, as in CSS.
  - When the HTML parser processes the name (HTML, Pug, Astro, and static attributes in Svelte), the DOM has the spelling defined in the specification: `[viewBox]` matches `<svg VIEWBOX>`, and `[viewbox]` does not.
  - When code sets the name through the DOM API (JSX, MDX, Vue, and dynamic attributes in Svelte), the name stays as written: `[ROLE]` matches `<svg ROLE>`, and `[role]` does not.
- For attributes that a framework writes in its own syntax, such as `@click` in Vue, see [Directives and attributes of frameworks](#directives).

### Attribute values

Attribute selectors compare the value in the DOM. Character references in the source are decoded as the HTML parser decodes them (JSX and MDX have their own rules), so `[title="a&b"]` matches `<div title="a&amp;b">`. Astro passes the attributes of a component as written.

If the same attribute is written twice, the element has only one of them, and only that one is matched. In HTML it is the first, because the HTML parser drops the second. In JSX and MDX, and on Astro components and custom elements, it is the last, because a later key replaces an earlier one in a props object. An attribute that the framework merges with another of the same name (`:class` in Vue, `class:list` in Astro) is matched as well.

Values are case-sensitive, as in CSS, with one exception defined by HTML: on HTML elements and custom elements, the values of [the attributes that HTML lists](https://html.spec.whatwg.org/multipage/semantics-other.html#case-sensitivity-of-selectors) (`type`, `rel`, `lang`, `method` and others) are compared case-insensitively, so `[type=text]` matches `<input type="TEXT">`. Component props and the attributes of SVG and MathML elements are compared as written. `[type=text s]` is case-sensitive on every element, and `[title=a i]` is case-insensitive.

### Trees {#trees}

The content of a `<template>` element and a declarative shadow root (a `<template shadowrootmode>` that is attached to its parent element) are separate trees, as in the DOM. A selector is matched within the tree of the element: `section p` does not match a `<p>` in the content of a `<template>` that is in a `<section>`, and `:has()` and `:closest()` do not cross the boundary either.

In React and Vue, the children of a `<template>` without a directive are in the document tree, so they are matched like any other children. In a code file (JSX, a template literal), each piece of markup is a separate tree: the elements of two components in one file are not siblings.

## Selectors in framework templates {#frameworks}

In a template of a framework, elements and attributes are often written differently from what is rendered. A selector is matched against what is rendered, as far as the source tells.

### Directives and attributes of frameworks {#directives}

**Select an attribute by the name that it has in the DOM**, not by the name of the directive. `[onclick]` matches `<button @click="f">` in Vue; `[\@click]` does not.

| Source                                                               | Selector                       |
| -------------------------------------------------------------------- | ------------------------------ |
| `@click` `v-on:click` in Vue, `@click` `x-on:click` in Alpine.js     | `[onclick]`                    |
| `:title` `v-bind:title` in Vue, `:title` `x-bind:title` in Alpine.js | `[title]`                      |
| `hx-on:click` `data-hx-on:click` in htmx                             | `[onclick]`                    |
| `className` `htmlFor` in React                                       | `[class]` (or `.name`) `[for]` |
| `class:name` `bind:value` in Svelte                                  | `[class]` `[value]`            |
| `class:list` in Astro                                                | `[class]`                      |

:::warning[A spec plugin is required]

Markuplint knows these names from the spec plugin of the framework, such as `@markuplint/vue-spec`. Add it to the [`specs`](/docs/configuration/properties#specs) property. Without it, the names are matched as written, so `[onclick]` does not match `@click`, and no error tells you so. The names in Astro need no spec plugin.

:::

A directive that is not an attribute in the DOM is selected by the name as written: `[v-if]`, `[v-model]`, `[x-show]`, `[hx-get]`, and `[on\:click]` for `on:click` in Svelte.

- Escape `:`, `.`, `@` and `|` with a backslash (`\\` in JSON).
- The shorthand for an event of htmx is selected by the full name: `[hx-on\:htmx\:before-request]` for `hx-on::before-request` and `data-hx-on::before-request`. The other attributes keep their names: `[hx-get]` does not match `data-hx-get`.
- `[v-bind]` matches `v-bind="obj"`, and `[x-bind]` matches `x-bind="obj"`. The attributes that they set are unknown, as with other [spread attributes](#selectors-that-the-markup-does-not-decide).

:::caution[Arguments and modifiers]

They are part of the name as written: `[v-model]` does not match `v-model.trim`. Write `[v-model\.trim]`, and `[on\:click\|once]` for `on:click|once` in Svelte. A name in the DOM has no modifiers, so `[onclick]` matches `@click.prevent` too.

:::

A condition on the value depends on what the value is:

- Code [cannot be determined](#selectors-that-the-markup-does-not-decide): neither `[title="a"]` nor `:not([title="a"])` matches `<p :title="t">`. A string literal is compared as its value, so `[title="a"]` matches `<p :title="'a'">`.
- A string that has expressions in it is compared by the rest of the string in Svelte: `.btn` and `[class^="btn"]` match `<p class="btn {size}">`, and `[class^="a"]` does not. A condition that depends on the expression cannot be determined: neither `.large` nor `:not(.large)` matches. The regular expression of a `regexSelector` matches if it is found in the rest of the string whatever the expression gives: `/^btn/` matches, and `/^btn$/` cannot be determined. In template engines such as EJS, no condition on the value (`class="btn <%= size %>"`) can be determined.
- Classes in `class:list` of Astro or `class:name` of Svelte cannot be determined even if they are literals: `[class]` matches, but neither `.a` nor `:not(.a)` does.
- The values of some directives, such as `hx-get` and `x-show`, are compared as written: `[hx-get="/a"]` matches `<p hx-get="/a">`.

On a component, a prop that React names differently from HTML is also selected by the name in HTML: `[class]` matches `<Foo className="a">`, and `[tabindex]` matches `<Foo tabIndex="1">`. Other props are compared as written: `[onClick]` matches `<Foo onClick={f}>`, and `[onclick]` does not. In Vue, `[my-label]` and `[myLabel]` are the same prop.

### Tag names in Vue {#case-of-tag-names-in-vue}

Vue resolves a tag to a component in any casing ([Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)), so a type selector for a component matches every casing: `FooBar`, `fooBar` and `foo-bar` each match `<FooBar>`, `<fooBar>` and `<foo-bar>`, and none of them matches `<foobar>`. A single-word selector matches the name as written or capitalized, so `Transition` matches `<transition>`.

HTML elements are identified by their lowercase name: `button` matches `<button>` but not `<Button>`, and `Button` matches `<Button>` but not `<button>`. Vue's own list of native tags determines which tags are HTML elements. A tag that is not on the list, such as `<marquee>` or `<search>`, resolves to a component, so `Marquee` matches `<marquee>` too.

### Names given by a string {#names-given-by-a-string}

In Vue, Svelte and Pug, an element whose name is given by a string is matched by that name: `p` matches `<component is="p">`, `<svelte:element this="p">` and `#{"p"}`, and `component` does not. If the name is known only at render time (`:is="tag"`), the element is matched by the name of the tag.

### Components {#components}

A component with a matching [pretender](./beyond-html#pretenders) can be selected both by its own name and as the element in the pretender: with `{ "selector": "MyButton", "as": "button" }`, `MyButton` and `button` both match `<MyButton>`. `:heading`, `:heading()`, `:aria()`, `:role()`, `:model()`, `:display-size()` and `:allowed-in-body` depend on what the element is in the page, so they always check the element that the component stands for: `MyButton:role(button)` matches it too.

A compound selector (a selector without a combinator, or each part of one that is separated by combinators) is checked against the component as it is written only if it has a type, ID, class or attribute selector. Otherwise, it is checked only against the element in the pretender.

- A selector inside `:not()` or `:has()` does not count. `:not(MyButton)` and `button:not(MyButton)` match `<MyButton>`, because a `button` is not a `MyButton`.
- All parts of a compound selector are checked in the same way. `[class]:not(button)` matches `<MyButton class="a">`, because the component as it is written has a `class` and is not a `button`. `button[class]` does not match it, unless the pretender has [`inheritAttrs`](../configuration/properties#asinheritattrs).
- Each item of `:is()` and `:where()` is checked on its own, like the items of a selector list.
- A component that has no element in the page, such as one whose pretender is `#fragment`, is always checked as it is written too when the selector is for the component itself. Its position in the source may differ from its position in the page, so `:first-child` and `:not(:first-child)` may both match it.

:::caution[Selectors that do not match a component]

`:not(button)`, `:has(> img)` and `*` have no type, ID, class or attribute selector of their own, so `:not(button)` does not match `<MyButton>`. To match the component as well, add its name: `MyButton, :not(button)`.

:::

The option of [`permitted-contents`](/docs/rules/permitted-contents#tag-rules-with-the-pretenders-option) matches a child component in both ways too, except in a rule whose `tag` is the name of a component with a pretender: there, a child is checked only by its own name.

Both names also work for a component that is an ancestor or a sibling: if the pretender of `MyCard` is a `section`, `MyCard > p` and `section > p` both match the `<p>` in `<MyCard><p>`.

:::tip[Exclude a component from a rule]

Turn the rule off in an entry for the component. The entry must come after the others and have at least the same [specificity](#specificity), such as `MyButton[class]` after `button[class]`.

:::

A component without a matching pretender may render its children inside another element that cannot be determined from the source. The parent of such a child is [undetermined](#selectors-that-the-markup-does-not-decide): neither `div > p` nor `:not(div > p)` matches the `<p>` in `<div><Unknown><p>`. `div > * > p` is undetermined too, because `*` may be an element that the component renders, and so is `div:has(> p)` for the `<div>`, because the component may render the `<p>` without another element around it.

:::tip[Select what is in such a component]

Name the component (`Unknown > p`), or do not depend on the parent: `* > p`, `div p` and `div:has(p)` match too.

:::

### What a template renders {#what-a-template-renders}

Combinators, `:has()`, `:closest()` and `:first-child` are evaluated on the elements that a framework template renders, which may differ from the elements written in it.

- Elements that the framework does not output are skipped: a fragment (`<>`, `<Fragment>`), Vue's `<template v-if>`, a `<template>` with `x-if` or `x-for` in Alpine.js, and a component whose pretender maps it to a fragment. `ul > li` matches the `<li>` in `<ul><template v-if="a"><li>`. A selector that names such an element matches it where it is written, so `template > li` matches that `<li>` too, and `template + p` and `ul:has(template)` match in the same way. A `<template>` with `x-if` or `x-for` in Alpine.js is a conditional block or a loop, not an element, so no selector names it.
- What the framework renders in another place, such as the content of a `<template x-teleport>` in Alpine.js and the first argument of `createPortal()` in JSX, is not inside the elements it is written in: `section p` and `section:has(p)` do not match in `<section><template x-teleport="body"><p>`. It is in the document tree, but its parent and ancestors are unknown, as at the top of the content of a `<template>` element, and a selector does not find them: `p:not(section p)` matches that `<p>`, and `template > p` does not.
- In JSX, an element that is assigned to a variable or returned by a function in the same file is matched where it is rendered: after `const item = <li />;`, `ul > li` matches the `<li>` in `<ul>{item}</ul>`.
- The parent of markup that is passed to other code, such as `{wrap(<p />)}` in JSX and `{% call item() %}` in Nunjucks, is [undetermined](#selectors-that-the-markup-does-not-decide), like that of a child of a component without a pretender. `ul p` matches in `<ul>{wrap(<p />)}</ul>`, and `ul > p` is undetermined.
- In Astro, the parent of an element that is the default value of a parameter, is assigned to a variable or is returned by a function in an expression is undetermined in the same way, unless the expression returns the parameter, the variable or the result of the function itself. In `<ul>{items.map(({ icon = <p /> }) => <li>{icon}</li>)}</ul>`, `ul p` matches the `<p>`, and `ul > p` is undetermined.
- A child passed to a component is inside the element that the component renders it in, if the pretender specifies that element ([`slots`](../configuration/properties#pretenders/as-slots) or [`contents`](../configuration/properties#pretenders/as-contents)). When `MyNav` renders `<nav><ul>{children}</ul></nav>`, `ul > li` matches the `<li>` in `<MyNav><li>`, and `nav > li` does not. Elements that the component itself renders are matched as well: `nav:has(ul)` matches `<MyNav>`. A child that the component does not render (`"slots": null`) is still inside the component: `main p` and `main:has(p)` match in `<main><Hidden><p>`, for a `Hidden` that has it.
- Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not siblings: `li + li` does not match the second `<li>` of `{a ? <li /> : <li />}`. `a + b` and `a ~ b` skip the elements that are never rendered with `b`, and `:first-child` skips such elements before the element.
- It is [undetermined](#selectors-that-the-markup-does-not-decide) whether two elements that each have a condition (`{a && <li />}{b && <li />}`) are siblings, though [a rule may count both](/docs/guides/beyond-html#what-the-rules-read).
- Otherwise, an element in a condition is assumed to be rendered: `li + li` matches the last `<li>` of `{a && <li />}<li />`.
- `:has()` searches every branch of a framework's conditional block, such as `{#if}` in Svelte.
- A selector that names a directive refers to the source, so `[v-if] + [v-else]` matches the second `<li>` of `<li v-if="a"></li><li v-else></li>`. This works for elements that are written side by side, but not for elements in different blocks, such as Svelte's `{#if}` and `{:else}`.

### Selectors that cannot be determined statically {#selectors-that-the-markup-does-not-decide}

When the source does not contain enough information, the result of a selector is **undetermined**: neither the selector nor its `:not()` matches.

| Source                                                                   | Undetermined      | Matches                                    | What is unknown                                               |
| ------------------------------------------------------------------------ | ----------------- | ------------------------------------------ | ------------------------------------------------------------- |
| `<script type={t}>`                                                      | `[type="module"]` | `[type]`                                   | The value, until render time                                  |
| `<p {...props}>`                                                         | `[title]`         | `p`                                        | Whether the spread attribute sets `title`                     |
| The `<p>` in `<div><Unknown><p>`                                         | `div > p`         | `div p`                                    | The parent, because `Unknown` has no [pretender](#components) |
| The `<p>` in `<ul>{wrap(<p />)}</ul>`                                    | `ul > p`          | `ul p`                                     | The parent, because `wrap()` may render another element       |
| The `<p>` in `<ul>{a.map(({ b = <p /> }) => <li>{b}</li>)}</ul>` (Astro) | `ul > p`          | `ul p`                                     | The parent, because the `<p>` is only prepared there          |
| The second `<li>` in `{a && <li />}{b && <li />}`                        | `li + li`         | `li`                                       | Whether both are [rendered](#what-a-template-renders)         |
| The `<h3>` in `<section headingoffset={n}><h3>`                          | `:heading(3)`     | `:heading` `:heading(3, 4, 5, 6, 7, 8, 9)` | The [level](#heading), unless every possible level is listed  |

The level of a heading is also undetermined in these places, because an unknown ancestor may have a `headingoffset`:

- In an element with a spread attribute, or in a component without a matching pretender
- In a file that is only part of a page: a component, a partial, a JSX file, or an HTML file that does not begin with a doctype or an `html` element
- In the content of a `template` element

#### In a part of a selector

| Selector with an undetermined part                         | Result                                          |
| ---------------------------------------------------------- | ----------------------------------------------- |
| Compound selector (`div[title]`)                           | Does not match if any other part does not match |
| Selector list, `:is()`, `:where()`, `:has()`, `:closest()` | Matches if any other item matches               |
| `:not()`                                                   | Undetermined                                    |

#### What Markuplint does

| Where the selector is used     | An undetermined selector                                                                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The value or options of a rule | The rule reports nothing                                                                                                                                               |
| `nodeRules`, `childNodeRules`  | The document is verified twice, as if the selector matched and as if it did not. Only the violations with the same position, message and severity in both are reported |
| `pretenders`                   | The element is treated as a component without a matching pretender                                                                                                     |

## Next steps

- [Applying rules](/docs/guides/applying-rules): use selectors in `nodeRules` and `childNodeRules`
- [Usecases](/docs/configuration/usecases): real-world examples using selectors and regex selectors
- [Configuration properties](/docs/configuration/properties): full reference for `nodeRules`, `childNodeRules`, and `regexSelector`
