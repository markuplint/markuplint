---
id: permitted-contents
description: Validate the content model and structural constraints of HTML elements.
---

# `permitted-contents`

Validate the content model and structural constraints of HTML elements according to the [HTML Living Standard](https://html.spec.whatwg.org/). The content models are defined in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

An element of MathML that `@markuplint/html-spec` defines is validated according to the [schema of MathML 4](https://github.com/w3c/mathml-schema/tree/main/mathml4/rnc), with the [HTML elements that the HTML Standard allows in it](https://html.spec.whatwg.org/multipage/embedded-content-other.html#mathml).

This rule warns when:

- A child element or text node is not allowed by the parent's content model
- An element that requires non-empty text content is empty or contains only whitespace (e.g., `<title>`)

The HTML parser makes `<image>` an `img`, but no element may contain it as it is written, so it is reported as `image`. Write `<img>`.

You can also define the content models of custom elements and of components in template engines such as Vue, and [limit the contents of an element of HTML, SVG or MathML](#limiting-the-contents-of-a-standard-element) further.

Other rules check these related constraints:

- [`no-disallowed-ancestor`](/docs/rules/no-disallowed-ancestor): an element inside a forbidden ancestor, or with an ancestor outside those its content model allows (e.g., `<address>` inside `<address>`, `<main>` inside `<section>`)
- [`require-ancestor`](/docs/rules/require-ancestor): a missing required ancestor (e.g., `<area>` outside `<map>`)
- [`no-duplicate-sibling-attr`](/docs/rules/no-duplicate-sibling-attr): an attribute that must be unique among siblings repeated on elements of the same type (e.g., multiple `<track default>`)

A setting for an element applies to the contents of that element. To allow a child that is reported, disable the rule for its parent (`ul` for the `p` in `<ul><p></p></ul>`), not for the child. Some elements, such as `<a>` and `<video>`, disallow certain elements at any depth. To allow one of those, disable the rule for the element that disallows it (`a` for the `button` in `<a href="/"><div><button></button></div></a>`).

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore-start -->
```html
<ul>
	<div>Not allowed DIV element</div>
</ul>
<ul>Not allowed text node</ul>

<table>
	<thead><tr><th>Header cell<th></tr></thead>
	<tfoot><tr><td>Wrong ordered TFOOT element<td></tr></tfoot>
	<tbody><tr><td>Body cell<td></tr></tbody>
</table>

<!-- header's content model disallows a nested header regardless of ancestry -->
<header>
	<div>
		<header>Not allowed nested header</header>
	</div>
</header>

<!-- button disallows interactive content descendants; a[href] is interactive
     content even though <a> itself has a transparent content model -->
<button>
	<a href="/path"><span>Not allowed interactive content</span></a>
</button>
```
<!-- prettier-ignore-end -->

✅ Examples of **correct** code for this rule

<!-- prettier-ignore-start -->
```html
<ul>
	<li>List item</li>
	<li>List item</li>
</ul>

<table>
	<thead><tr><th>Header cell<th></tr></thead>
	<tbody><tr><td>Body cell<td></tr></tbody>
	<tfoot><tr><td>Footer cell<td></tr></tfoot>
</table>

<header>
	<nav>Navigation</nav>
</header>

<button>
	<a>Non-interactive because it has no href attribute</a>
</button>
```
<!-- prettier-ignore-end -->

---

## Details

### Setting value

- Type: `Array`
- Optional
- Default: `[]`

Specify an array of the elements that you want to set a rule for. The following example sets a rule for each of the custom elements `x-container` and `x-item`.

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": []
      },
      {
        "tag": "x-item",
        "contents": []
      }
    ]
  }
}
```

#### `tag`

- Type: `string`
- Required

Specify the target element (tag) name. If more than one rule has the same name, the first one is used.

- In HTML, and in template languages that write HTML (Pug, EJS, PHP, …), the name is case-insensitive.
- In JSX, MDX, Vue, Svelte and Astro, it is case-sensitive: `Button` is the component `<Button>`, not `<button>`. In a Vue template, a component can be referred to by any spelling of its name, so `FooBar` also stands for `<foo-bar>` and `<fooBar>`.
- For an element of SVG or MathML, use its name (`g`) or its name with a prefix (`svg:g`, `mml:mi`). If HTML has an element of the same name, the name without a prefix is the element of HTML: `a` is the `<a>` of HTML, and `svg:a` is the one of SVG.

This is for `tag` only. The names in `contents` are [selectors](/docs/guides/selectors): write `path` or `svg|a`, not `svg:path`, write the name of a custom element or a component as it is in the source, and escape the other characters of a name (`motion\\.h1` for `<motion.h1>`).

#### `contents`

Specify the allowed elements as an array. The order of the array is the **allowed content order**. Content that is not in the array is **not allowed**. Set `true` instead of an array to allow any content, or `false` to allow none.

Use one of the six keywords `require`, `optional`, `oneOrMore`, `zeroOrMore`, `choice` and `transparent` for each item.

`require`, `optional`, `oneOrMore` and `zeroOrMore` set the number of elements. Use the keyword as the key and the tag name (or `#text` for text nodes) as the value. The value can also be an array of tag names, any of which is allowed, or an array of items, which are repeated as a group. You can't use more than one keyword in an item.

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [
          { "require": "x-item" },
          { "optional": "y-item" },
          { "oneOrMore": "z-item" },
          { "zeroOrMore": "#text" },
          // ❌ Cannot specify keywords simultaneously
          {
            "require": "x-item",
            "optional": "y-item"
          }
        ]
      }
    ]
  }
}
```

| Keyword      | Number of nodes |
| ------------ | --------------- |
| `require`    | Always one      |
| `optional`   | Zero or one     |
| `oneOrMore`  | One or more     |
| `zeroOrMore` | Zero or more    |

Set an upper limit with the `max` key. With `require`, you can also set a lower limit with the `min` key.

Some combinations mean the same thing, such as these two:

```json
{ "optional": "tag", "max": 5 }
{ "zeroOrMore": "tag", "max": 5 }
```

---

The `choice` keyword takes an array and has the following meaning:

| Keyword  | Meanings |
| -------- | -------- |
| `choice` | Any one  |

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [
          {
            "choice": [{ "oneOrMore": "x-item" }, { "oneOrMore": "y-item" }]
          }
        ]
      }
    ]
  }
}
```

Each of the choices is an item, or an array of items in order: `{ "choice": [[{ "require": "x-title" }, { "require": "x-item" }], { "oneOrMore": "y-item" }] }`.

---

The `transparent` keyword makes the element [transparent](https://html.spec.whatwg.org/multipage/dom.html#transparent-content-models), as `<a>` and `<ins>` are in HTML. The children that no other item takes are also checked as children of the element around it. The value is the selector that these children have to match. Use `*` to allow any of them.

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-container",
        "contents": [{ "zeroOrMore": "x-header" }, { "transparent": ":not(b)" }]
      }
    ]
  }
}
```

In a `choice`, the element is transparent only when the other choices don't take all of its children.

A `transparent` item is not checked, and any child is allowed, when it is in a group that can repeat (`{ "oneOrMore": [{ "transparent": ":not(b)" }] }`), or when the `choice` items that have one can be combined in more than 64 ways.

#### `conditional`

- Type: `Array`
- Optional

Set other `contents` for the elements that match a selector. Specify the selector in `condition`. An element gets the `contents` of the first item whose `condition` it matches, instead of the `contents` of the tag rule.

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "x-list",
        "contents": [{ "oneOrMore": "x-item" }],
        "conditional": [{ "condition": "[empty]", "contents": [{ "require": "x-message" }] }]
      }
    ]
  }
}
```

If the source doesn't tell whether an element matches a `condition` ([Selectors that cannot be determined statically](/docs/guides/selectors#selectors-that-the-markup-does-not-decide)), the rule reports only what is not allowed in either case.

### Limiting the contents of a standard element

A tag rule for an element of HTML, SVG or MathML is checked in addition to the content model in the specification. The rule can only limit the contents further. It cannot allow what the specification does not. For that, disable this rule for the element, which turns off its tag rule too.

```json class=config
{
  "rules": {
    "permitted-contents": [
      {
        "tag": "header",
        "contents": [{ "require": "h1" }, { "zeroOrMore": ["p", "nav"] }]
      }
    ]
  }
}
```

With this config, a `<header>` must start with an `<h1>`, and may then have `<p>` and `<nav>` elements only.

- In HTML, the parser adds the elements whose tags are omitted, and the rule sees them: the child of the `<table>` in `<table><tr>…</tr></table>` is a `<tbody>`, not the `<tr>`. In JSX, Vue, Svelte, Astro and Pug, the child is the `<tr>`.
- A `<template shadowrootmode>` is not a child: its content is the shadow tree of the element. A rule sees it only if its `contents` name `template`.
- To allow a transparent element such as `<ins>`, add it to the list. What it contains is then checked too: with `{ "zeroOrMore": ["h1", "ins"] }`, `<header><ins><h1></h1></ins></header>` is valid, and a `<p>` in the `<ins>` is not. An element in it does not count as a required one.
- A `transparent` item makes the rule for the element around it check the contents too, if there is one. The specification does not take the element for a transparent one.
- A component without a matching [pretender](/docs/guides/beyond-html#pretenders) is checked by its name, as in any other tag rule, and so is an element whose name is known only when it is rendered (`<component :is="tag">` in Vue). Add the names that the element may have.
- The contents of `<script>` and `<style>` are not checked, except for those of SVG.

### Tag rules with the [`pretenders`](/docs/guides/beyond-html#pretenders) option

When an element is mapped to an HTML element via [`pretenders`](/docs/guides/beyond-html#pretenders) (e.g., a JSX component `<Breadcrumbs>` that is treated as `<nav>`), this rule checks the element in two ways:

1. As the HTML element. The element is checked against the HTML content model of the element that it is mapped to (e.g., `<nav>`). All other rules treat the element in this way too. If you have written a tag rule for `nav`, the element is checked against it as well. A tag rule matches a child component by both of its names, so `BreadcrumbList` and `ol` both match `<BreadcrumbList>`, except in a rule for the name of a component with a pretender (the second way).
2. By the component name. If you have written a tag rule for the component's original name (the name used in the source code), the element is also checked against that rule. Here, the child elements are matched by their component names too: `BreadcrumbList` matches `<BreadcrumbList>`, not the `<ol>` that it is mapped to. A `condition` is checked against the component as it is written in the source code: `[title]` matches only if the attribute is written on the component, not if only the pretender adds it. The elements inside the component are matched in both ways there: `:has(ol)` and `:has(BreadcrumbList)` both match if it contains a `<BreadcrumbList>`.

The second check runs only when **both** conditions are met:

- The element is mapped to an HTML element (by the `pretenders` config or an `as` attribute)
- The `permitted-contents` config contains an entry whose `tag` is the component name used in the source code

If there is no tag rule for the component name, only the first check runs.

```json class=config
{
  "pretenders": [
    { "selector": "Breadcrumbs", "as": "nav" },
    { "selector": "BreadcrumbsLabel", "as": "span" },
    { "selector": "BreadcrumbList", "as": "ol" },
    { "selector": "BreadcrumbItem", "as": "li" },
    { "selector": "BreadcrumbLink", "as": "a" }
  ],
  "rules": {
    "permitted-contents": [
      {
        "tag": "Breadcrumbs",
        "contents": [{ "optional": "BreadcrumbsLabel" }, { "require": "BreadcrumbList" }]
      },
      { "tag": "BreadcrumbList", "contents": [{ "oneOrMore": "BreadcrumbItem" }] },
      { "tag": "BreadcrumbItem", "contents": [{ "require": "BreadcrumbLink" }] },
      { "tag": "BreadcrumbLink", "contents": [{ "require": "#text" }] }
    ]
  }
}
```

With this config, the rule checks both the structure of the components and the HTML content model (`<nav>`/`<ol>`/…). The two checks report violations independently, so a child node that violates both is reported more than once, unless the messages are the same. This is intentional: you can see each problem separately.

### Setting `ignoreHasMutableChildren` option

- Type: `boolean`
- Default: `true`

Doesn't report an element with mutable child elements, which appear in a preprocessor language like _Pug_ or a component library like _Vue_. (_Pug_ and _Vue_ need [@markuplint/pug-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/pug-parser) and [@markuplint/vue-parser](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/vue-parser) respectively.)

```pug
html
	// The head element has no title element, which would normally be reported. It is ignored because the head element contains a mutable element such as include.
	head
		include path/to/meta-list.pug
	body
		p lorem...
```

A component without a matching [pretender](/docs/guides/beyond-html#pretenders), such as `<Meta />` in JSX, may render the required element, because what it renders is unknown. A component with a matching pretender is checked as the element that it is mapped to.

An element that has a component without a matching pretender as a child is still checked. The rule excludes the component and checks the rest. It doesn't report a missing child or the order of the elements, because the component may render what is missing. It does report a violation that no component can fix: an element that the content model doesn't allow at all (`<div>` in `<ul><Item /><div></div></ul>`), and more elements than the content model allows.

A tag rule, on the other hand, checks such a component by the name used in the source. What is in a component whose own tag rule has a `transparent` item is checked in both cases. What a descendant of a child renders is not a child of the element, so it doesn't make the element mutable.

### Conditional child nodes

By default, a violation in the branches of a template language block (`{#if}` in Svelte, `if` and `case` in Pug) and in the content of a `<template v-if>` is reported only when no way of rendering them avoids it. Set `evaluateConditionalChildNodes` to `true` to check each way that they can be rendered. The nodes of a branch are rendered together. A chain that ends with `else` (or `default`) renders one of its branches, and the next `if` starts another chain. Vue's `<template v-for>` is not a branch. Its body is a child of the element above it, like the body of an `{#each}` block.

Content that an element doesn't allow at any depth is not allowed in any branch. It is therefore reported in a `<template v-if>` even when the option is off: `<button><template v-if="a"><a href="/">b</a></template></button>`.

The option doesn't affect template languages whose tags are written alongside the content (`<% if (a) { %>` in EJS, `<?php if ($a): ?>`). The rule always checks [the branches of their conditions](/docs/guides/beyond-html#branches) and reports a child that is not allowed in one of them.

With the option off, a child in a branch of a block or in a `<template v-if>` that is not allowed is reported only when every way of rendering the branches has such a child: both `<p>` of `<ul>{#if a}<p>a</p>{:else}<p>b</p>{/if}</ul>` are reported. Such a child is not reported when one of the ways is right, or when the branches among the children can be rendered in more than 64 ways. A child that is allowed, but not that many times, is reported when one of the ways has too many: the second `<figcaption>` of `<figure>{#if a}<figcaption>a</figcaption>{/if}<img /><figcaption>b</figcaption></figure>`.

In the same way, a missing required child is reported only when it is missing whichever branch is rendered. (When the branches can be rendered in more than 64 ways, it is reported only when no branch has it.) With the option on, it is reported when it is missing in at least one of the ways that the branches can be rendered. A loop may render a different branch in each iteration, so a child in any of its branches is not treated as missing: `{xs.map(x => (x.a ? <dt /> : <dd />))}` has both.

A loop renders its content one or more times. A number of elements that the content model doesn't take as written is not reported when some number of iterations gives one that it takes: in `<mmultiscripts>`, which takes scripts in pairs, `<mi>x</mi>{xs.map(x => <mn>{x}</mn>)}` is not reported, and `<mi>x</mi><mn>1</mn>{xs.map(x => (<><mn>{x}</mn><mn>{x}</mn></>))}` is.

What a template language outputs in an element that allows only text (`title`, `textarea`) is text. It is combined with the text next to it: `<title>{page} - Site</title>` has one piece of content.

Only one of the values of an expression is rendered, so `{a ? <img /> : <img />}` in JSX and Astro is not two images. The items of an array (`{[<img />, <img />]}`) are rendered together.

Only one of the elements in a chain of `v-if`, `v-else-if` and `v-else` is rendered, whether or not the option is on, so `<caption v-if>` and `<caption v-else>` are not two captions. A comment or whitespace between them doesn't end the chain. When a parent has more than six pairs of `v-if` and `v-else`, the elements in the remaining chains are treated as if they were all rendered together, so both elements of such a pair may be reported.

What you pass to the default slot of a component with a matching pretender (`<template #default>`, `<template v-slot>`) is a child of the component. The component determines where a named or dynamic slot is placed, so its position can't be determined from the source.

### Detection limit for conditional transparent elements

When many transparent elements (e.g. `<a>`, `<ins>`, `<del>`) with conditional branches such as `{#if}`/`{:else}` are siblings, the rule checks every combination of their branches. The number of combinations grows exponentially, so it is limited to `2^10 = 1024`. Conditional branches directly in the parent and in nested transparent elements count toward it too. Beyond that, at roughly **11 or more conditional transparent siblings**, the rule merges all branches and checks them together. This never causes false positives, but the rule may miss real violations in that structure.

Real markup rarely reaches this limit. To check whether a document does, run with the debug logger enabled:

```shell
DEBUG=ml-rules:content-model npx markuplint target.html
```

A `Transparent pattern cap exceeded` line is logged for each element that exceeds the limit.
