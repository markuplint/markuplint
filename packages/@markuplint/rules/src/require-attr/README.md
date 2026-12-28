---
id: require-attr
description: Warns if an attribute required by your configuration or by the specification is missing from an element.
---

# `require-attr`

Warns if an attribute required by your configuration or by the specification is missing from an element.

This rule is based on the [HTML Living Standard](https://html.spec.whatwg.org/). The required attributes are defined in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

Some attributes are required only under certain conditions. For example, `<link rel="preload">` must have an `as` attribute, but `<link rel="modulepreload">` may omit it. These conditions are defined for each element in [`@markuplint/html-spec/src/spec.<element>.jsonc`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src). Search for `"required":` to see which attributes are required under which conditions.

When at least one of several attributes is required (`"requiredEither":`, such as `href`, `imagesrcset` or `import` of `<link>`), an attribute counts only where it may be specified. `imagesrcset` may be specified only on `<link rel="preload" as="image">`, and `import` (an experimental proposal) only on a stylesheet link. `<link rel="icon">` without `href` is therefore reported as missing `href`.

The `<img>` element's `src` attribute is required by the [HTML Living Standard](https://html.spec.whatwg.org/).

When your configuration requires an attribute, a directive of a framework satisfies both the name as written and the name that it resolves to: `:title` of Vue satisfies a required `:title` and a required `title`.

❌ Examples of **incorrect** code for this rule

```html
<img />

<!-- "require-attr": "alt" -->
<img src="/path/to/image.png" />
```

✅ Examples of **correct** code for this rule

```html
<img src="/path/to/image.png" />

<!-- "require-attr": "alt" -->
<img src="/path/to/image.png" alt="alternative text" />
```

:::note

This rule doesn't check an element that has a **spread attribute**: `{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in place of an attribute (`<?= $attrs ?>`). In the code below, it doesn't check whether the `img` element has the `src` attribute, because Markuplint can't know whether the spread attribute includes the `src` property.

```jsx
const Component = (props) => {
	return <img {...props}>;
}
```

:::

---

## Configuration example

```json class=config
{
  "rules": {
    "require-attr": "alt"
  }
}
```

```json class=config
{
  "rules": {
    "require-attr": ["alt", "src"]
  }
}
```

```json class=config
{
  "rules": {
    "require-attr": [
      "alt",
      {
        "name": "src",
        "value": "/^\\/|^https:\\/\\//i"
      }
    ]
  }
}
```

You usually need different required attributes for each element type, so configure `require-attr` in the `nodeRules` option.

The following example requires the `alt` attribute on `<img>` elements:

```json class=config
{
  "rules": {
    "require-attr": true
  },
  "nodeRules": [
    {
      "selector": "img",
      "rules": {
        "require-attr": "alt"
      }
    }
  ]
}
```

### `ignoreAttrs`

Use the `ignoreAttrs` option to exclude specific attributes from the check without disabling the rule. This is useful for attributes that a framework handles or that you omit intentionally.

Names are compared in the same way as in the DOM (see [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case)). In the HTML syntax, `ALT` satisfies a required `alt`, and `"ignoreAttrs": ["viewbox"]` ignores a required `viewBox` of an `<svg>`. In JSX, the same entry doesn't ignore it, because an SVG element keeps the name as written. In JSX and Vue, a name with a capital letter in the option or in the rule value is treated as a framework prop and must match exactly, so write attribute names from the specification in lower case (`alt`).

```json class=config
{
  "nodeRules": [
    {
      "selector": "img",
      "rules": {
        "require-attr": {
          "options": {
            "ignoreAttrs": ["src", "srcset"]
          }
        }
      }
    }
  ]
}
```
