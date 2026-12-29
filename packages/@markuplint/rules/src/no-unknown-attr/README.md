---
id: no-unknown-attr
description: Warn if an attribute is not defined by the specification (or the custom rule) for the element.
---

# `no-unknown-attr`

Warn if an attribute is not defined by the specification (or the custom rule) for the element.

This rule is based on the [HTML Living Standard](https://html.spec.whatwg.org/). The attribute definitions are in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

When an unknown attribute name is similar to a valid attribute of the element, the message includes a "Did you mean ...?" suggestion.

This rule only checks whether the name is known. [`no-disallowed-attr`](/docs/rules/no-disallowed-attr) reports a defined attribute that isn't allowed in the current context (`noUse`, an unmet `condition`, or `is` on an autonomous custom element), and [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) reports an invalid value of a known attribute.

❌ Examples of **incorrect** code for this rule

```html
<div unexist-attr></div>
```

✅ Examples of **correct** code for this rule

```html
<div></div>
```

---

## Details

### Attribute name case {#attribute-name-case}

Whether two spellings are the same attribute is determined by the DOM, and depends on how the name gets into the DOM:

- In the HTML syntax, attribute names are ASCII case-insensitive. `DATA-VALUE` is `data-value`, and `<svg VIEWBOX>` is `viewBox`.
- When code sets the name through the DOM API (JSX, MDX, Vue, and a dynamic attribute in Svelte), an HTML element converts the name to lower case, so `<div DATA-VALUE>` is `data-value`. An SVG or MathML element keeps the name as written, so `<svg ROLE>` is not `role` and is reported as unknown.
- The props of a component are not converted to lower case. In Vue, `my-label` and `myLabel` are the same prop.

The names and prefixes in the options (`allowAttrs`, `ignoreAttrNamePrefix`) are compared in the same way: an entry matches an attribute when the DOM treats the two names as the same attribute. An entry also matches a directive of a framework by the name as written: both `title` and `:title` match `:title` of Vue.

### Setting `allowAttrs` option {#setting-allow-attrs-option}

The array can contain both **strings** and **objects**.

A string is the name of an attribute to allow with any value. An object has both `name` and `value` properties. [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) uses the value type to validate the attribute's value, so set the same `allowAttrs` on both rules.

```json
{
  "no-unknown-attr": {
    "options": {
      "allowAttrs": [
        "x-attr",
        {
          "name": "x-attr2",
          "value": "Int"
        },
        {
          "name": "x-attr3",
          "value": {
            "enum": ["apple", "orange"]
          }
        },
        {
          "name": "x-attr4",
          "value": {
            "pattern": "/^[a-z]+$/"
          }
        }
      ]
    }
  }
}
```

You can use the types defined in [The types API](/docs/api/types) for the `value` property. You can also use the `enum` property to list the allowed values, or the `pattern` property to match them with a regular expression.

:::caution
If the array has duplicate attribute names, the last one takes precedence.
:::

### Setting `ignoreAttrNamePrefix` option

```json
{
  "no-unknown-attr": {
    "options": {
      "ignoreAttrNamePrefix": [
        // If Angular
        "app",
        "*ng"
      ]
    }
  }
}
```

Some parsers detect certain attributes as directives, and those are already ignored. For example, [vue-parser](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/vue-parser) ignores directives that start with `v-`. Set the same `ignoreAttrNamePrefix` on [`no-disallowed-attr`](/docs/rules/no-disallowed-attr) too.

## Configuration example

[The Open Graph protocol](https://ogp.me/) and [RDFa](https://rdfa.info/) are separate specifications from the HTML Standard. If you need their attributes, allow them as follows:

### The Open Graph protocol {#the-open-graph-protocol}

```json class=config
{
  "nodeRules": [
    {
      "selector": "meta[property]",
      "rules": {
        "no-unknown-attr": {
          "options": {
            "allowAttrs": ["property", "content"]
          }
        }
      }
    }
  ]
}
```

### RDFa (RDFa lite)

```json class=config
{
  "rules": {
    "no-unknown-attr": {
      "options": {
        "allowAttrs": [
          {
            "name": "vocab",
            "value": "URL"
          },
          "typeof",
          "property",
          "resource",
          "prefix"
        ]
      }
    }
  }
}
```

If you need structured data, we recommend [Microdata](https://developer.mozilla.org/en-US/docs/Web/HTML/Microdata) instead of RDFa.
