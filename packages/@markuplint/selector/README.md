# @markuplint/selector

[![npm version](https://badge.fury.io/js/%40markuplint%2Fselector.svg)](https://www.npmjs.com/package/@markuplint/selector)

**Extended [W3C Selectors](https://www.w3.org/TR/selectors-4/) matcher**

The [selectors guide](https://markuplint.dev/docs/guides/selectors) lists the selectors that are supported and how they are matched. This document covers what matters when you use the package on its own.

## CSS selectors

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

You can't declare a namespace prefix. The prefixes are `svg` and `mml` for elements, and `html`, `svg`, `mml`, `xlink` and `xml` for attributes, in any case. Any other prefix, such as `foo|a` or `html|a`, throws `InvalidSelectorError` when the selector is created. [Namespaces](https://markuplint.dev/docs/guides/selectors#namespaces) of the guide says what each form matches.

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

Markuplint adds pseudo-classes that match by the meaning of an element. The guide describes the syntax and what each of them matches: [`:aria()`](https://markuplint.dev/docs/guides/selectors#ex-selector-aria), [`:role()`](https://markuplint.dev/docs/guides/selectors#ex-selector-role), [`:model()`](https://markuplint.dev/docs/guides/selectors#ex-selector-model), [`:display-size()`](https://markuplint.dev/docs/guides/selectors#ex-selector-display-size), [`:allowed-in-body`](https://markuplint.dev/docs/guides/selectors#ex-selector-allowed-in-body) and [`:ml-blank-attr()`](https://markuplint.dev/docs/guides/selectors#ex-selector-ml-blank-attr).

An argument that the pseudo-class does not accept throws `InvalidSelectorError` when the selector is created, not when it is matched with an element. Examples are `:aria(foo)`, `:role(button|9.9)`, `:display-size(> a)`, and a `:model()` category that the specification does not define. If the selector is created with `specs`, a `:role()` role that is abstract or that the version of WAI-ARIA does not define is an error too. If it is created without `specs`, only the arguments that can be checked without them are checked at that time, and the others throw `InvalidSelectorError` when the selector is matched.

`:heading` and these pseudo-classes, except `:ml-blank-attr()`, match an element by what it is in the rendered page (see [Components and templates](#components-and-templates)). `:ml-blank-attr()` reads an attribute as an attribute selector does.

`:display-size()` uses the value of `size` as it is written. If the host marks `size` as known only when it is rendered (`SelectorAttr#dynamicValue`), or if code may set `size` or `multiple` (`SelectorElement#attributeMayBeSetByCode`), the result is unknown: the pseudo-class returns an unmatched result with `unknown: true`. A host that knows a part of such a value gives it as `SelectorAttr#knownTexts`, which the conditions on a class, an ID and an attribute read.

`:allowed-in-body` takes no argument. A written `itemprop`, or a written `rel` of body-ok keywords that code cannot override, decides it. Otherwise it is unknown when code may set `rel` or `itemprop`, or when the value of `rel` is known only when it is rendered and no known keyword rules it out.

`:ml-blank-attr()` takes one attribute name. It is unknown when the value is known only when it is rendered and no known part of it holds a character, or when code may set the attribute.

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

- `treeParentElement`, `treeChildren`, `treeSiblings`, `isRenderedWith` and `rendersUnknownElement`
- `isRenderedAway`, `isInNoTree` and `tellsSlot`, for an element that the page doesn't have, and `placeChildren` and `getElementsBeside()`, which list such elements among the others. Provide the last two together, so that `A ~ B` and `A:has(~ B)` agree.
- `isSettled`, which only makes matching faster. The results are the same without it.

Use `withOutputOnly()` for a selector that is about the page and not about the markup. In it, an attribute selector alone finds neither an element that the page doesn't have nor a component that doesn't pass the attribute on: `:has([tabindex])` doesn't match for `<slot tabindex="0">` of Vue, and `:has(slot)` does. The element that the selector is asked about is matched as usual.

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
