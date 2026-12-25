---
id: head-element-order
description: Warns if elements within `<head>` are not in the expected order.
---

# `head-element-order`

Warns if elements within `<head>` are not in the expected order.

The order is defined by an array of CSS selectors. Elements are sorted by the position of their first matching selector. Elements that don't match any selector are placed at the end, preserving their relative source order.

To sort a group alphabetically, use an object entry with `"order": "alphabetical"` and an `"attr"` key.

A child of `head` is left out of the comparison if its position can't be determined from the source. This happens when:

- an attribute that a selector uses is unknown, because its value is dynamic or a spread attribute may set it
- the attribute is a prop of a framework component that has an `as` attribute but no pretender, because the component may use the prop itself
- the attribute used to sort its group alphabetically is unknown
- the element itself is unknown (a component without a matching [pretender](/docs/guides/beyond-html#pretenders), `<svelte:element this={tag}>`, a Pug mixin call), unless an entry in the list names it

The other children are still checked, but no automatic fix is available for such a `head`, because the fix would move the left-out child to a position that can't be determined. No fix is available either when the rule is disabled for a child of the `head`, because the fix would move that child too.

A child in a [branch of a condition](/docs/guides/beyond-html#branches) is compared only with the children that can be rendered together with it. No fix is available for a `head` with such a child, because the fix would move the child out of the branch.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore-start -->
```html
<head>
  <title>Title</title>
  <meta charset="UTF-8">
</head>
```
<!-- prettier-ignore-end -->

✅ Examples of **correct** code for this rule

<!-- prettier-ignore-start -->
```html
<head>
  <meta charset="UTF-8">
  <title>Title</title>
</head>
```
<!-- prettier-ignore-end -->

## Configuration

### Default value

```json
[
  "meta[charset]",
  "meta[http-equiv]",
  "meta[name=\"viewport\"]",
  "title",
  { "selector": "meta", "order": "alphabetical", "attr": "name" },
  "base",
  "link",
  "style",
  "script"
]
```

#### Why this order?

- `meta[charset]` must appear within the first 1024 bytes of the document per the HTML specification, so it comes first.
- `meta[http-equiv]` may affect how the browser interprets the document (e.g., `X-UA-Compatible`), so it should appear early.
- `meta[name="viewport"]` controls the initial viewport layout on mobile devices. Placing it before `<title>` avoids a potential layout shift during page load.
- `title` is required for accessibility and SEO, and is commonly placed after critical meta elements.
- The remaining `meta` elements, such as `description` and `author`, are sorted alphabetically by the `name` attribute for consistency.
- `base` must come before every element that takes a URL (`link`, `script`) when it has an `href` attribute, [as the HTML specification requires](https://html.spec.whatwg.org/multipage/semantics.html#the-base-element).
- `link`, `style`, and `script` follow the metadata elements, as is common in style guides and frameworks.

### Custom value

```json
{
  "head-element-order": [
    "meta[charset]",
    "meta[http-equiv]",
    "meta[name=\"viewport\"]",
    "title",
    { "selector": "meta", "order": "alphabetical", "attr": "name" },
    "base",
    "link[rel=\"preconnect\"]",
    "link[rel=\"stylesheet\"]",
    "link",
    "style",
    "script[src][async]",
    "script[src][defer]",
    "script[src]",
    "script"
  ]
}
```

This example separates `link` and `script` elements by their loading behavior, following the performance recommendations of [capo.js](https://github.com/rviscomi/capo.js/). `<link rel="preconnect">` comes before stylesheets, and async scripts are separated from synchronous ones.

### Order entry

Each entry can be a string (CSS selector) or an object with the following properties:

| Property   | Type                                 | Default          | Description                                             |
| ---------- | ------------------------------------ | ---------------- | ------------------------------------------------------- |
| `selector` | `string`                             | (required)       | CSS selector to match elements                          |
| `order`    | `"source-order"` \| `"alphabetical"` | `"source-order"` | Sort order within the group                             |
| `attr`     | `string`                             | -                | Attribute name to use as sort key for alphabetical sort |
