# @markuplint/selector

[![npm version](https://badge.fury.io/js/%40markuplint%2Fselector.svg)](https://www.npmjs.com/package/@markuplint/selector)

**Extended [W3C Selectors](https://www.w3.org/TR/selectors-4/) matcher**

Supported selectors and operators:

| Selector Type                                    | Code Example                                                                              | Support |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------- |
| Universal selector                               | `*`                                                                                       | ✅      |
| Type selector                                    | `div`                                                                                     | ✅      |
| ID selector                                      | `#id`                                                                                     | ✅      |
| Class selector                                   | `.class`                                                                                  | ✅      |
| Class prefix selector                            | `.class-*`                                                                                | ❌      |
| Attribute selector                               | `[data-attr]`                                                                             | ✅      |
| Attribute selector, Exact match                  | `[data-attr=value]` `[data-attr=value i]`                                                 | ✅      |
| Attribute selector, Include whitespace separated | `[data-attr~=value]` `[data-attr~=value i]`                                               | ✅      |
| Attribute selector, Subcode match                | <code>[data-attr\|=value]</code> <code>[data-attr\|=value i]</code>                       | ✅      |
| Attribute selector, Partial match                | `[data-attr*=value]` `[data-attr*=value i]`                                               | ✅      |
| Attribute selector, Forward match                | `[data-attr^=value]` `[data-attr^=value i]`                                               | ✅      |
| Attribute selector, Backward match               | `[data-attr$=value]` `[data-attr$=value i]`                                               | ✅      |
| Negation pseudo-class                            | `:not(div)`                                                                               | ✅      |
| Matches-Any pseudo-class                         | `:is(div)`                                                                                | ✅      |
| Specificity-adjustment pseudo-class              | `:where(div)`                                                                             | ✅      |
| Relational pseudo-class                          | `:has(div)` `:has(> div)` `:has(+ div)` `:has(~ div)`                                     | ✅      |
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
| Enable and disable pseudo-class                  | `:enabled` `:disabled`                                                                    | ❌      |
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
| Child combinator                                 | `div > span` (`:has(> span)`)                                                             | ✅      |
| Next-sibling combinator                          | `div + span` (`:has(+ span)`)                                                             | ✅      |
| Subsequent-sibling combinator                    | `div ~ span` (`:has(~ span)`)                                                             | ✅      |
| Column combinator                                | <code>div \|\| span</code>                                                                | ❌      |
| Multiple selectors                               | `div, span`                                                                               | ✅      |

`:heading()` matches by the [HTML computed heading level](https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading-functional): the rank of `h1`–`h6` plus the `headingoffset` of the element and its ancestors (up to a `headingreset`), capped at 9. It ignores `aria-level` and `role="heading"`. A level that no heading can have (`:heading(0)`, `:heading(10)`) matches nothing. An argument that is not a comma-separated list of integers (`:heading(a)`, `:heading(1,)`) throws `InvalidSelectorError` when the selector is created.

If the offset of a heading can't be determined from the source, the heading may have more than one level. `:heading()` then matches it only when every possible level is listed. If only some of them are listed, the result is unknown (`SelectorUnmatchedResult#unknown`). The offset can't be determined in these cases:

- A `headingoffset` or `headingreset` is known only at run time (an attribute whose `isDynamicValue` is true, as `@markuplint/ml-core` sets it).
- An ancestor element has a spread attribute, or is a component without a matching pretender (`MLElement#mayHaveUnknownAttribute`).
- The file is only part of a page (`MLDocument#isFragment`): a component, a partial, a JSX file, or an HTML file that does not begin with a doctype or an `html` element.
- The heading is in the content of a `template` element (`MLDocumentFragment#isTemplateContent`).

`:scope`, `:root` and `:first-child` take no argument, and throw `InvalidSelectorError` when the selector is created with one. So do `:not()`, `:has()` and `:closest()` when their selector list has an empty item. The lists of `:is()` and `:where()` are forgiving: an empty item is dropped, and an empty list matches nothing. An item that is not valid is still an error there, so that typos are reported.

The following selectors throw `InvalidSelectorError` too when the selector is created:

- An empty item in the top-level list: `.a,, .b`, `.a,`, and an empty string
- A combinator with nothing after it: `p >`, `a > > b`
- A selector that starts with a combinator outside `:has()`: `> p`, `:not(> p)`
- A type selector or `*` that is not at the start of its compound selector: `div*`, `[a]div`
- `:has()` inside `:has()`
- `:not`, `:is`, `:where`, `:has` or `:closest` without parentheses
- A tag name, class or ID that is not a CSS identifier: `p..a`, `a#`, `.1a`. Escape such a name: `.\31 a`
- A namespace prefix on a class or ID: `svg|.a`
- Anything else that has no meaning in Selectors: `:not(a)(b)`, `[title*x]`, `[title=x y]`

Two kinds of attribute selector are accepted although CSS does not allow them, and will throw in the next major version ([#5566](https://github.com/markuplint/markuplint/issues/5566)): an unquoted value that is not an identifier (write `[tabindex="0"]`, not `[tabindex=0]`), and an attribute name that is not an identifier (`[@click]`).

## Namespaces

You can't declare a namespace prefix. These are available:

| Selector     | Matches                                                              |
| ------------ | -------------------------------------------------------------------- |
| `svg\|a`     | `a` in the SVG namespace                                             |
| `mml\|mi`    | `mi` in the MathML namespace                                         |
| `*\|a`, `a`  | `a` in any namespace                                                 |
| `\|a`        | `a` without a namespace, which no element of an HTML document is     |
| `[xlink\|a]` | An attribute in the namespace (`html`, `svg`, `mml`, `xlink`, `xml`) |
| `[*\|a]`     | An attribute in any namespace, or without one                        |
| `[a]`        | The same as `[*\|a]`                                                 |
| `[\|a]`      | An attribute without a namespace                                     |

Prefixes are case-insensitive. Any other prefix, such as `foo|a`, throws `InvalidSelectorError` when the selector is created, and so does `html|a`: `html` is a prefix for attributes only.

## Case sensitivity

Names are matched according to the element's namespace, as defined in the
HTML Standard and in "Case sensitivity" of Selectors Level 4:

| Match target    | HTML namespace                                                                                                                                                                                                                                                                                      | SVG / MathML                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Tag name        | ASCII case-insensitive (`DIV` matches `div`); case-sensitive for a custom element                                                                                                                                                                                                                   | Case-sensitive                                  |
| Attribute name  | ASCII case-insensitive (`[CHARSET]` matches `<meta CHARSET>` and `<meta charset>`)                                                                                                                                                                                                                  | Case-sensitive (e.g. SVG `viewBox` ≠ `viewbox`) |
| Attribute value | ASCII case-insensitive for [the attributes that HTML lists](https://html.spec.whatwg.org/multipage/semantics-other.html#case-sensitivity-of-selectors) (`type`, `rel`, `lang`, …), case-sensitive for the others; the `i` flag (`[title="a" i]`) and the `s` flag (`[type="text" s]`) override both | Case-sensitive; the `i` flag overrides it       |
| Pseudo-class    | ASCII case-insensitive (`:NOT(div)` matches like `:not(div)`)                                                                                                                                                                                                                                       | Same                                            |

The `i` and `s` flags apply only to attribute values. Attribute names always
follow the rules above.

## Extended selectors

Markuplint adds these pseudo-classes:

| Selector Type              | Code Example          |
| -------------------------- | --------------------- |
| ARIA pseudo-class          | `:aria(has name)`     |
| ARIA Role pseudo-class     | `:role(heading)`      |
| Content Model pseudo-class | `:model(interactive)` |
| Display Size pseudo-class  | `:display-size(> 1)`  |

An argument that the pseudo-class does not accept throws `InvalidSelectorError` when the selector is created, not when it is matched with an element. Examples are `:aria(foo)`, `:role(button|9.9)`, `:display-size(> a)`, and a `:model()` category that the specification does not define. If the selector is created with `specs`, a `:role()` role that is abstract or that the version of WAI-ARIA does not define is an error too. If it is created without `specs`, only the arguments that can be checked without them are checked at that time, and the others throw `InvalidSelectorError` when the selector is matched.

These pseudo-classes and `:heading` match an element by what it is in the rendered page (see [Components and templates](#components-and-templates)).

### ARIA pseudo-class

```
:aria(syntax)
```

| Syntax        | Example              | Description                                   |
| ------------- | -------------------- | --------------------------------------------- |
| `has name`    | `:aria(has name)`    | Matches an element with an accessible name    |
| `has no name` | `:aria(has no name)` | Matches an element without an accessible name |

An element may get its name from a branch of a conditional block (`{#if}` in Svelte, `<template x-if>` in Alpine.js, or an element with `v-if`, `v-else-if`, `v-else` or `v-for` in Vue). Because such an element may have a name, `has name` matches it and `has no name` does not. The result is the same for an element whose `aria-labelledby` may refer to an element that can't be determined from the source, such as `aria-labelledby={id}`, or a token that refers to no element in a tree that has `<p id={id}>`.

### ARIA Role pseudo-class

```
:role(roleName)
:role(roleName|version)
```

For example, `:role(button)` matches `<button>` and `<div role="button">`.

You can specify the version of WAI-ARIA after a pipe, like `:role(form|1.1)`.

### Content Model pseudo-class

```
:model(interactive)
:model(palpable)
```

For example, `:model(interactive)` matches `<a>` (with the `href` attribute), `<button>`, and so on.

A category that lists custom elements in the HTML Standard, such as `flow`, `phrasing` and `palpable`, also matches custom elements (`<x-foo>`) and components (`<Foo />`). For a component with a pretender, the element name in the pretender is used, and it is treated as a custom element only when that name contains a hyphen.

An element that the HTML Standard allows only as the first child of its parent matches only there: `:model(flow)` matches `<style>` only as the first child. The first child is determined as in the HTML Standard:

- Non-whitespace text before the element counts, so the `<style>` in `<div>text<style>` does not match. Comments and inter-element whitespace do not count.
- A template expression before the element (`{{ msg }}`) does not count, because its output is known only at run time.
- Text and elements inside a conditional block count, because the content of the block is assumed to be present.

`:first-child` written in a selector follows the definition in Selectors, which counts only elements.

### Display Size pseudo-class

```
:display-size(operator number)
```

The operator is one of `=`, `>`, `>=`, `<` and `<=`, and the number is a non-negative integer. For example, `select:is([multiple], :display-size(> 1))` matches a `<select>` that has the `multiple` attribute or whose display size is greater than 1.

It matches only a `<select>` element in the HTML namespace, by its [display size](https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size). The display size is the value of the `size` attribute, parsed with the rules for parsing non-negative integers. If the attribute is absent or cannot be parsed, the display size is 4 when the element has the `multiple` attribute and 1 when it does not. Leading whitespace, a `+` sign, leading zeros and trailing characters are allowed, so `size="01"` is 1, `size="2abc"` is 2, and `size="0"` is 0. An attribute selector cannot do this: `[size]:not([size="1"])` also matches `size="01"`.

The value of `size` is used as it is written. If the host marks `size` as known only when it is rendered (`SelectorAttr#dynamicValue`), or if code may set `size` or `multiple` (`SelectorElement#attributeMayBeSetByCode`), the result is unknown: the pseudo-class returns an unmatched result with `unknown: true`.

## Regex selector

```json
{
  "nodeName": "/^[a-z]+$/",
  "attrName": "/^[a-z]+$/",
  "attrValue": "/^[a-z]+$/"
}
```

## Components and templates

A plain DOM has neither. A host whose markup has them, such as `@markuplint/ml-core`, describes them with the optional members of `SelectorElement`.

### Elements that stand for another element

A host may have an element that stands for another one (`SelectorElement#isPretending`), such as a component of `@markuplint/ml-core` that has a pretender. `matchSelector()` and the combinators match it as that other element. They also match it as it is written (`SelectorElement#readAsWritten`) in these cases:

- The compound selector has a type, ID, class or attribute selector. One inside `:not()` or `:has()` does not count, and each item of `:is()` and `:where()` counts on its own. A `nodeName` of a regular expression selector that matches nearly every name (`/^(?!a$)/`) does not count either.
- The element has nothing in the rendered page (`SelectorElement#isRenderedAway`), and it is the element that is given to `matchSelector()`.

While an element is matched as it is written, the following still read every element as it is rendered (`SelectorElement#readAsRendered`):

- The [extended selectors](#extended-selectors) and `:heading`
- The other compound selectors of the same selector: `main:has(> section) > Card` matches a `Card` that stands for a `section`.

A host with `isPretending` needs both `readAsWritten` and `readAsRendered`.

`match()`, `matchWithUnknown()` and `search()` of the object that `createSelector()` returns match the element only in the way that the host reads it at that moment. Use `matchSelector()` to match it in both ways.

### Elements that a template renders

Combinators follow the rendered page. If the markup of the host is a template of a framework, these members describe the rendered tree:

- `treeParentElement`, `treeChildren`, `treeSiblings`, `isRenderedAway`, `isRenderedWith` and `rendersUnknownElement`
- `isAfterInTree` and `isSettled`, which only make matching faster. The results are the same without them.

If an element has `rendersUnknownElement` (a component whose output can't be determined from the source), the parent of its contents is unknown. The result of `div > p` for those contents is therefore unknown, unless the left side names the element itself (`Unknown > p`) or gives the same result whatever the element renders (`* > p`, and `main * > p` if the element is in a `div` in the `main`). The result of `div:has(> p)` for a `div` that has the element is unknown as well.

## Install

The [`markuplint`](https://www.npmjs.com/package/markuplint) package includes this package.

<details>
<summary>To install it on its own:</summary>

```shell
$ npm install @markuplint/selector

$ yarn add @markuplint/selector
```

</details>
