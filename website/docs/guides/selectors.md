# Understanding selectors

When you want to [apply rules to specific elements](applying-rules#applying-rules-to-specific-elements), you use **selectors** in the `nodeRules` or `childNodeRules` properties. Markuplint supports CSS selectors, extended pseudo-classes, and regular expressions.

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
| Class prefix selector                            | `.class-*`                                                                                | ❌      |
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
| Child combinator                                 | `div > span`                                                                              | ✅      |
| Next-sibling combinator                          | `div + span`                                                                              | ✅      |
| Subsequent-sibling combinator                    | `div ~ span`                                                                              | ✅      |
| Column combinator                                | <code>div \|\| span</code>                                                                | ❌      |
| Nesting selector                                 | `&` `& div`                                                                               | ❌      |
| Multiple selectors                               | `div, span`                                                                               | ✅      |

</details>

`:heading()` compares the [HTML computed heading level](https://html.spec.whatwg.org/multipage/semantics-other.html#selector-heading-functional): the rank of `h1`–`h6` plus the `headingoffset` of the element and its ancestors (up to a `headingreset`), capped at 9. `aria-level` and `role="heading"` are ignored. A level that no heading can have (`:heading(0)`, `:heading(10)`) matches nothing.

The heading offset cannot be determined from the source in these cases:

- The value of a `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` in a framework).
- An ancestor element has a spread attribute (`<section {...props}>`) or is a component without a matching pretender. Either may set one of these attributes.
- The file is only part of a page (a component, a partial, a JSX file, or an HTML file that does not begin with a doctype or an `html` element), so the ancestors outside the file are unknown.
- The heading is in the content of a `template` element. The place where the content is used is not in the file.

The heading may then have more than one level, and `:heading()` matches it only when every possible level is listed. `<section headingoffset={n}><h3>` matches `:heading` and `:heading(3, 4, 5, 6, 7, 8, 9)`, but not `:heading(3)`. The `h3` of `const A = () => <h3 />;` does not match `:heading(3)` either. Because the level is unknown, both `:heading(3)` and `:not(:heading(3))` are undetermined for these headings (see [Selectors that cannot be determined statically](#selectors-that-the-markup-does-not-decide)).

The following selectors are reported as configuration errors, like a selector that cannot be parsed:

- A selector that uses a syntax marked ❌.
- A selector that passes a pseudo-class an argument it does not accept, for example `:aria(foo)`, `:model(foo)` or `:heading(a)`. This includes any argument to `:scope`, `:root` or `:first-child`, which take none, and an empty item in the list of `:not()`, `:has()` or `:closest()`.
- A selector that the specification does not allow, even if its intent is clear. Rewrite it as follows:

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

You can't declare a namespace prefix. `svg` and `mml` are available for elements (`svg|a`), and `xlink` for attributes (`[xlink|href]`). For `xml:lang`, write the whole name: `[xml\:lang]`. A bar with nothing before it means "without a namespace": `|a` does not match an `<a>` of HTML, and `[|href]` does not match `xlink:href`. If you mean any of them, write `a` and `[href]`.

`:is()` and `:where()` take a forgiving selector list: an empty item is dropped, and an empty list matches nothing. An item that is not valid is still an error, so misspelled items are reported.

Every selector in `nodeRules`, `childNodeRules`, `pretenders` and `overrides` is checked, even if the document has no element to match it against. A selector in the value or options of a rule, such as `require-element`, is reported when the rule uses it.

:::tip

Markuplint supports the `:has` selector. You can combine it with combinators to select elements by their descendants or siblings.

```json class=config title=":has selector with Subsequent-sibling combinator"
{
  "nodeRules": [
    {
      // Apply to all elements that are <picture>'s child and previous siblings of <img>
      "selector": "picture > :has(~ img)",
      "rules": {
        "require-attr": true
      }
    }
  ]
}
```

:::

### Case of tag names

Type selectors compare the tag names of HTML elements case-insensitively, as CSS does. In languages whose parser distinguishes the case of tag names (JSX, Svelte, Astro, and MDX), names are compared as written: `FooBar` matches `<FooBar>` but not `<foobar>`, and `DIV` does not match `<div>`. This also applies to `nodeName` in a [regular expression selector](#regular-expression-selector). Write the selector in the same case as the tag.

Vue templates follow their own rule, because Vue resolves a tag to a component in any casing ([Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)). A type selector for a component matches every casing: `FooBar`, `fooBar` and `foo-bar` each match `<FooBar>`, `<fooBar>` and `<foo-bar>`, and none of them matches `<foobar>`. A single-word selector matches the name as written or capitalized, so `Transition` matches `<transition>`.

HTML elements in Vue templates are identified by their lowercase name: `button` matches `<button>` but not `<Button>`, and `Button` matches `<Button>` but not `<button>`. Vue's own list of native tags determines which tags are HTML elements. A tag that is not on the list, such as `<marquee>` or `<search>`, resolves to a component, so `Marquee` matches `<marquee>` too. Regular expression selectors are not normalized and are matched against the name as written.

### Names with a prefix

In HTML, a name with a colon is a single name, so write the whole name in the type selector: `th\:block` matches `<th:block>`, and `block` does not. In JSX and Vue, an SVG or MathML element with a prefix is matched by the name after the prefix, as in the DOM: `rect` matches `<svg:rect>`. `nodeName` in a [regular expression selector](#regular-expression-selector) is matched against the same name.

### Names given by a string

In Vue, Svelte and Pug, an element whose name is given by a string is matched by that name: `p` matches `<component is="p">`, `<svelte:element this="p">` and `#{"p"}`, and `component` does not. If the name is known only at render time (`:is="tag"`), the element is matched by the name of the tag.

### Case of attribute names

Attribute selectors compare names as the browser's DOM does, so the attribute name in the page matters, not its spelling in the source.

- On HTML elements and custom elements, case is ignored: `[role]` matches `<div ROLE>`, and `[DATA-VALUE]` matches `<div data-value>`.
- On SVG and MathML elements, the name in the DOM must match exactly, as in CSS.
  - When the HTML parser processes the name (HTML, Pug, Astro, and static attributes in Svelte), the DOM has the spelling defined in the specification: `[viewBox]` matches `<svg VIEWBOX>`, and `[viewbox]` does not.
  - When code sets the name through the DOM API (JSX, MDX, Vue, and dynamic attributes in Svelte), the name stays as written: `[ROLE]` matches `<svg ROLE>`, and `[role]` does not.
- Component props are compared as written. In Vue, `[my-label]` and `[myLabel]` are the same prop.

A [regular expression selector](#regular-expression-selector) for an attribute name is matched against the name in the DOM (for a Vue prop, either spelling). It ignores case wherever an attribute selector does.

### Attribute values

Attribute selectors compare the value in the DOM. Character references in the source are decoded as the HTML parser decodes them (JSX and MDX have their own rules), so `[title="a&b"]` matches `<div title="a&amp;b">`. Astro passes the attributes of a component as written.

If the same attribute is written twice, the element has only one of them, and only that one is matched. In HTML it is the first, because the HTML parser drops the second. In JSX and MDX, and on Astro components and custom elements, it is the last, because a later key replaces an earlier one in a props object. An attribute that the framework merges with another of the same name (`:class` in Vue, `class:list` in Astro) is matched as well.

Values are case-sensitive, as in CSS, with one exception defined by HTML: on HTML elements and custom elements, the values of [the attributes that HTML lists](https://html.spec.whatwg.org/multipage/semantics-other.html#case-sensitivity-of-selectors) (`type`, `rel`, `lang`, `method` and others) are compared case-insensitively, so `[type=text]` matches `<input type="TEXT">`. Component props and the attributes of SVG and MathML elements are compared as written. `[type=text s]` is case-sensitive on every element, and `[title=a i]` is case-insensitive.

### `:has()`

Each selector in the `:has()` list is relative to the element. It starts with the combinator you write, or with the descendant combinator if you omit it: `li:has(a, + li)` matches an `<li>` that contains an `<a>`, or one that is immediately followed by an `<li>`. `li:has(+ li a)` matches an `<li>` when the next `<li>` contains an `<a>`.

Intermediate elements must be inside the element too: `div:has(section p)` does not match a `<div>` just because the `<div>` is in a `<section>`. To refer to an element outside, use `:is()`: `div:has(:is(section p))`.

`:has()` searches every branch of a framework's conditional block, such as `{#if}` in Svelte.

### Components

A component with a matching [pretender](./beyond-html#pretenders) can be selected both by its own name and as the element in the pretender: with `{ "selector": "MyButton", "as": "button" }`, `MyButton` and `button` both match `<MyButton>`. `:heading`, `:heading()`, `:aria()`, `:role()`, `:model()` and `:display-size()` depend on what the element is in the page, so they always check the element that the component stands for: `MyButton:role(button)` matches it too.

A compound selector (a selector without a combinator, or each part of one that is separated by combinators) is checked against the component as it is written only if it has a type, ID, class or attribute selector. Otherwise, it is checked only against the element in the pretender.

- `:not(button)`, `:has(> img)` and `*` have none of these, so `:not(button)` does not match `<MyButton>`. To match the component as well, add its name: `MyButton, :not(button)`.
- A selector inside `:not()` or `:has()` does not count. `:not(MyButton)` and `button:not(MyButton)` match `<MyButton>`, because a `button` is not a `MyButton`.
- All parts of a compound selector are checked in the same way. `[class]:not(button)` matches `<MyButton class="a">`, because the component as it is written has a `class` and is not a `button`. `button[class]` does not match it, unless the pretender has [`inheritAttrs`](../configuration/properties#asinheritattrs).
- Each item of `:is()` and `:where()` is checked on its own, like the items of a selector list.
- A component that has no element in the page, such as one whose pretender is `#fragment`, is always checked as it is written too when the selector is for the component itself. Its position in the source may differ from its position in the page, so `:first-child` and `:not(:first-child)` may both match it.

To exclude a component from a rule, turn the rule off in an entry for the component. The entry must come after the others and have at least the same [specificity](#specificity), such as `MyButton[class]` after `button[class]`.

The option of [`permitted-contents`](/docs/rules/permitted-contents#tag-rules-with-the-pretenders-option) checks a component in only one of the two ways: by its own name if the `tag` of the rule is the name of a component with a pretender, and as the element in the pretender otherwise.

Both names also work for a component that is an ancestor or a sibling: if the pretender of `MyCard` is a `section`, `MyCard > p` and `section > p` both match the `<p>` in `<MyCard><p>`.

A component without a matching pretender may render its children inside another element that cannot be determined from the source. The parent of such a child is [undetermined](#selectors-that-the-markup-does-not-decide): neither `div > p` nor `:not(div > p)` matches the `<p>` in `<div><Unknown><p>`. `div > * > p` is undetermined too, because `*` may be an element that the component renders, and so is `div:has(> p)` for the `<div>`, because the component may render the `<p>` without another element around it. A selector that names the component matches (`Unknown > p`), and so do `* > p`, `div p` and `div:has(p)`.

### Selectors that cannot be determined statically {#selectors-that-the-markup-does-not-decide}

A selector has three possible results: it matches, it does not match, or it is undetermined because the source does not contain enough information. The following are undetermined:

- A condition on the value of an attribute when the value is known only at render time (`type={t}` in a framework: the code is not the value).
- A condition on an attribute that is not written on the element but may be set by a spread attribute (`{...props}`).
- Which element is the parent of a child passed to a component without a matching pretender (see [Components](#components)).
- Whether two elements that each have a condition are siblings (see [What a template renders](#what-a-template-renders)).

For example, `[type="module"]` is undetermined for `<script type={t}>`, and so is `:not([type="module"])`. A condition on whether an attribute is present only needs the attribute to be written: `[type]` matches `<script type={t}>`.

When part of a selector is undetermined, the result is decided as follows:

- A compound selector does not match if any part does not match, whatever the other parts are.
- `:not()` is undetermined if the selector in it is undetermined.
- A selector list, `:is()`, `:where()`, `:has()` and `:closest()` match if any item matches.

How Markuplint handles an undetermined selector depends on where the selector is used:

- In a rule, nothing is reported, whether the rule reports elements that match the selector or elements that do not.
- In `nodeRules` and `childNodeRules`, Markuplint runs the rules both as if the selector matched and as if it did not, and keeps only the violations that are identical in both results (the same position, message and severity). A document with such a selector is therefore verified twice.
- In `pretenders`, the element is treated as a component without a matching pretender.

### Trees

The content of a `<template>` element and a declarative shadow root (a `<template shadowrootmode>` that is attached to its parent element) are separate trees, as in the DOM. A selector is matched within the tree of the element: `section p` does not match a `<p>` in the content of a `<template>` that is in a `<section>`, and `:has()` and `:closest()` do not cross the boundary either.

In React and Vue, the children of a `<template>` without a directive are in the document tree, so they are matched like any other children. In a code file (JSX, a template literal), each piece of markup is a separate tree: the elements of two components in one file are not siblings.

### What a template renders

Combinators, `:has()`, `:closest()` and `:first-child` are evaluated on the elements that a framework template renders, which may differ from the elements written in it.

- Elements that the framework does not output are skipped: a fragment (`<>`, `<Fragment>`), Vue's `<template v-if>`, and a component whose pretender maps it to a fragment. `ul > li` matches the `<li>` in `<ul><template v-if="a"><li>`. A selector that names such an element matches it where it is written, so `template > li` matches that `<li>` too.
- A child passed to a component is inside the element that the component renders it in, if the pretender specifies that element ([`slots`](../configuration/properties#pretenders/as-slots) or [`contents`](../configuration/properties#pretenders/as-contents)). When `MyNav` renders `<nav><ul>{children}</ul></nav>`, `ul > li` matches the `<li>` in `<MyNav><li>`, and `nav > li` does not. Elements that the component itself renders are matched as well: `nav:has(ul)` matches `<MyNav>`.
- Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not siblings: `li + li` does not match the second `<li>` of `{a ? <li /> : <li />}`. `a + b` and `a ~ b` skip the elements that are never rendered with `b`, and `:first-child` skips such elements before the element.
- It is [undetermined](#selectors-that-the-markup-does-not-decide) whether two elements that each have a condition (`{a && <li />}{b && <li />}`) are siblings, though [a rule may count both](/docs/guides/beyond-html#what-the-rules-read).
- Otherwise, an element in a condition is assumed to be rendered: `li + li` matches the last `<li>` of `{a && <li />}<li />`.
- A selector that names a directive refers to the source, so `[v-if] + [v-else]` matches the second `<li>` of `<li v-if="a"></li><li v-else></li>`. This works for elements that are written side by side, but not for elements in different blocks, such as Svelte's `{#if}` and `{:else}`.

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

:::info
When selectors have the same specificity, rules are applied **in order** of their settings.
:::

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

## Extended selectors

Markuplint provides extended pseudo-class-like selectors for HTML-specific matching.

- [~~`:closest`~~](./selectors#ex-selector-closest) (deprecated, use `:is()` instead)
- [`:aria`](./selectors#ex-selector-aria)
- [`:role`](./selectors#ex-selector-role)
- [`:model`](./selectors#ex-selector-model)
- [`:display-size`](./selectors#ex-selector-display-size)

| Syntax                | Description                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `:closest(selectors)` | **Deprecated.** Use `:is(selectors *)` instead. See [migration guide](#ex-selector-closest).                                                |
| `:aria(has name)`     | [ARIA pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)                   |
| `:role(heading)`      | [ARIA Role pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-role-pseudo-class)         |
| `:model(interactive)` | [Content Model pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#content-model-pseudo-class) |
| `:display-size(> 1)`  | [Display Size pseudo-class](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#display-size-pseudo-class)   |

:::info

These selectors are **experimental features** and do not guarantee compatibility. They may be removed in the next major version if they conflict with CSS Selectors.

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

### `:aria` {#ex-selector-aria}

**ARIA pseudo-class**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                       |
| ------------- | -------------------- | ------------------------------------------------- |
| `has name`    | `:aria(has name)`    | Matches elements that have an accessible name     |
| `has no name` | `:aria(has no name)` | Matches elements that have **no** accessible name |

If the name of an element may be in a branch of a conditional block (`{#if}` in Svelte, `<template x-if>` in Alpine.js, and an element with `v-if`, `v-else-if`, `v-else` or `v-for` in Vue), the element has no name as written but may have one when rendered. `has name` matches such an element, and `has no name` does not.

This also applies to an element whose `aria-labelledby` may refer to one of the following:

- An element that cannot be determined from the source (`aria-labelledby={id}`, or a token that refers to no element in a tree that has `<p id={id}>`).
- An element whose text cannot be determined from the source (an element that a pretender declares in `contents` or as a slot wrapper, or one whose content is unknown).

### `:role` {#ex-selector-role}

**ARIA Role pseudo-class**

```
:role(roleName)
:role(roleName|version)
```

For example, `:role(button)` matches `<button>` and `<div role="button">`.

You can specify the **version of WAI-ARIA** after a pipe, like `:role(form|1.1)`.

A role that is not defined in that version of WAI-ARIA (`:role(buton)`, `:role(button, link)`) and an abstract role (`:role(widget)`), which no element has, are reported as configuration errors. They are reported when a document is linted, because the valid roles depend on the specifications used to lint it. Roles are not checked in a selector that is never matched using those specifications, namely a `pretenders` selector, which is used only for elements that are not HTML elements.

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

`size` is parsed from the text as written in the source. `:display-size()` is undetermined when the value of `size` is known only at render time (`size={n}`, `:size="n"`), or when a spread attribute may set `size` or `multiple` (see [Selectors that cannot be determined statically](#selectors-that-the-markup-does-not-decide)).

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

For a component with a matching pretender, a `nodeName` that matches nearly every name (`/^[a-z]+$/`, `/^(?!button$)/`) is checked only against the element in the pretender, as `:not(button)` is. If `attrName` or `attrValue` is specified too, the component as it is written is checked as well, as with `[class]:not(button)` (see [Components](#components)).

For more complex matching patterns, see the [`regexSelector` property reference](/docs/configuration/properties#regexselector).

:::caution
`regexSelector` and `selector` cannot be used together. If both are specified, `selector` takes priority.
:::

## Next steps

- [Applying rules](/docs/guides/applying-rules): use selectors in `nodeRules` and `childNodeRules`
- [Usecases](/docs/configuration/usecases): real-world examples using selectors and regex selectors
- [Configuration properties](/docs/configuration/properties): full reference for `nodeRules`, `childNodeRules`, and `regexSelector`
