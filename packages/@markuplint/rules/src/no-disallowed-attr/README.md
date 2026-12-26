---
id: no-disallowed-attr
description: Warns if an attribute is defined by the specification but not allowed in this context.
---

# `no-disallowed-attr`

Warns if an attribute is defined by the specification but not allowed in this context:

- The attribute is explicitly marked as not for use on this element (`noUse`).
- The condition of a conditional attribute isn't met. A condition on the parent or an ancestor isn't checked when the file doesn't show that element: at the top of a component, a partial or the content of a `template` element (`<li value="2">` in a file of its own), or in a component without a matching [pretender](/docs/guides/beyond-html#pretenders).
- The `is` attribute is specified on an autonomous custom element.

This rule is based on the [HTML Living Standard](https://html.spec.whatwg.org/). The settings are in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

[`no-unknown-attr`](/docs/rules/no-unknown-attr) checks whether the attribute name exists at all. [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) checks the value of an allowed attribute.

❌ Examples of **incorrect** code for this rule

```html
<a target="_blank">The Anchor</a>
```

✅ Examples of **correct** code for this rule

```html
<a href="/" target="_blank">The Anchor</a>
```

:::note

In some conditions, this rule doesn't evaluate an element that has a spread attribute (`{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in the place of an attribute, such as `<?= $attrs ?>`). For example, the rule disallows the `target` attribute on an `a` element without the `href` attribute, but it can't check this when it is unknown whether the spread attribute includes `href`.

```jsx
const Component = (props) => {
  return <a target="_blank" {...props}>;
}
```

:::

---

## Details

Attribute names are compared in the same way as the DOM compares them, which depends on the syntax and the element. In the HTML syntax, `TABINDEX` is the same as `tabindex`, and `IS` on an autonomous custom element is the `is` attribute. See [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case) for details. The names and prefixes in the options (`allowAttrs`, `ignoreAttrNamePrefix`) are compared in the same way.

### Setting `allowAttrs` option {#setting-allow-attrs-option}

This option has the same format as the option of the same name in [`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option). See that rule for the full description. Set the same `allowAttrs` on both rules.

### Setting `ignoreAttrNamePrefix` option

This option has the same format as the option of the same name in [`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-ignoreattrnameprefix-option).
