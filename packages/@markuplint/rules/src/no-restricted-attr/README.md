---
id: no-restricted-attr
description: Disallow specific attributes, or specific attribute/value combinations, that your project's rules forbid regardless of the HTML specification.
---

# `no-restricted-attr`

Disallow specific attributes, or specific attribute/value combinations, that your project's rules forbid regardless of the HTML specification. Unlike [`no-unknown-attr`](/docs/rules/no-unknown-attr), [`no-disallowed-attr`](/docs/rules/no-disallowed-attr), and [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value), this rule doesn't check attributes against the specification. It only checks the `disallowAttrs` you configure.

This rule does nothing by default. Configure `disallowAttrs` to use it.

❌ Examples of **incorrect** code for this rule

```html
<div x-attr></div>
```

✅ Examples of **correct** code for this rule

```html
<div></div>
```

---

## Details

Attribute names are compared the same way as in the DOM, which depends on the syntax and the element. With `"disallowAttrs": ["accesskey"]`, `ACCESSKEY` in the HTML syntax is disallowed too, but `<svg ACCESSKEY>` in JSX is not. See [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case) for the details.

### Setting `disallowAttrs` option {#setting-disallow-attrs-option}

The array can contain both **strings** and **objects**.

A string is the name of an attribute to disallow. An object has both `name` and `value` properties, and disallows the attribute only when its value matches.

```json
{
  "no-restricted-attr": {
    "options": {
      "disallowAttrs": [
        // Disallow `x-attr` attribute.
        "x-attr",

        // Disallow `x-attr2` attribute when the value is an integer.
        // If the value is not an integer, the attribute itself is allowed.
        {
          "name": "x-attr2",
          "value": "Int"
        },

        // Disallow `x-attr3` attribute when the value is "apple" or "orange".
        // If the value is not "apple" and "orange", the attribute itself is allowed.
        {
          "name": "x-attr3",
          "value": {
            "enum": ["apple", "orange"]
          }
        },

        // Disallow `x-attr4` attribute when the value matches the pattern.
        // If the value doesn't match the pattern, the attribute itself is allowed.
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

You can use the types defined in [The types API](/docs/api/types) for the `value` property. You can also use the `enum` property to list the disallowed values, or the `pattern` property to match them with a regular expression.

A directive that is not an attribute of the page (`@click` and `v-html` of Vue, `hx-on:click` of htmx) is disallowed by the name as written. `onclick` does not disallow `@click`. A directive that sets an attribute (`:title` of Vue) is disallowed by both names, `:title` and `title`.

Character references in the attribute value are decoded by the rules of the language before it is compared: `"enum": ["a&b"]` matches `title="a&amp;b"`.

:::caution
If the array has duplicate attribute names, the last one takes precedence.
:::

## Configuration example

### Restricting `accesskey` project-wide {#restricting-accesskey}

```json class=config
{
  "rules": {
    "my-project/no-accesskey": {
      "rules": {
        "no-restricted-attr": {
          "options": {
            "disallowAttrs": ["accesskey"]
          }
        }
      }
    }
  }
}
```
