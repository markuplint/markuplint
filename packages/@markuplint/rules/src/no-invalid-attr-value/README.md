---
id: no-invalid-attr-value
description: Warn if an attribute's value doesn't match the type or pattern the specification (or the custom rule) requires.
---

# `no-invalid-attr-value`

Warn if an attribute's value doesn't match the type or pattern the specification (or the custom rule) requires.

This rule is based on the [HTML Living Standard](https://html.spec.whatwg.org/). The attribute definitions are in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

The rule also checks an attribute that must have the same value as another attribute of the element: `xml:lang` on an HTML element must have the same value as `lang`. The two are compared ASCII case-insensitively.

On an SVG animation element, the rule compares `min` and `max`. When both are clock values, `min` must not be greater than `max` (`min="5s" max="2s"` is reported on `min`). A value that is invalid, or that is not a clock value (`media`, `indefinite`), is not compared.

> If both min and max attributes are specified then the max value must be greater than or equal to the min value. If this requirement is not fulfilled then both attributes are ignored.

Cite: [SMIL Animation](https://www.w3.org/TR/smil-animation/#MinMax)

Keyword values are case-insensitive (`spreadMethod="PAD"`), like the enumerated attributes of HTML and the CSS keywords that SVG attributes use. A value that the specification defines as an exact string is case-sensitive: `xml:space="preserve"` is valid, but `"PRESERVE"` is not.

This rule only checks the values of attributes that [`no-unknown-attr`](/docs/rules/no-unknown-attr) and [`no-disallowed-attr`](/docs/rules/no-disallowed-attr) accept. Those rules check whether the name is known and whether the attribute is allowed on the element.

❌ Examples of **incorrect** code for this rule

```html
<button tabindex="non-integer">The Button</button> <a href="/" referrerpolicy="invalid-value">The Anchor</a>
```

✅ Examples of **correct** code for this rule

```html
<button tabindex="0">The Button</button> <a href="/" referrerpolicy="no-referrer">The Anchor</a>
```

:::note

In some conditions, this rule doesn't evaluate an element that has a **spread attribute** (`{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in place of an attribute such as `<?= $attrs ?>`). See the note on the same subject in [`no-disallowed-attr`](/docs/rules/no-disallowed-attr). Dynamic (template-interpolated) values are never reported as invalid, because their content isn't known at lint time. A literal written as code (`type={"bogus"}`) is checked as the value that the framework renders. A literal that the framework doesn't output (`null`, `false`), or whose rendered value is unknown, is skipped like a dynamic value.

An attribute that applies only under a certain condition is still checked when it is unknown whether the condition is met. In `<feComposite operator={op} k1="abc">`, for example, `k1` applies only to `operator="arithmetic"`, and `op` is only known at render time. A value that the type doesn't allow is wrong whether or not the attribute applies.

:::

---

## Details

Attribute names are compared in the same way as in the DOM, which depends on the syntax and the element. In the HTML syntax, for example, `TYPE` is `type`. See [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case) for details. The names in `allowAttrs` are compared in the same way.

### The `pattern` attribute {#pattern-attribute}

The value of `<input pattern>` is valid if it compiles as a regular expression with the `v` flag, which is how the HTML Standard compiles it. A browser ignores the attribute if it can't compile the value.

> Let regexpCompletion be RegExpCreate(pattern, "v").

Cite: [HTML Standard](https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)

> Let anchoredPattern be the string "^(?:", followed by pattern, followed by ")$".

Cite: [HTML Standard](https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)

The `v` flag is stricter than the flag-less mode, so a pattern that was valid without it can be reported. For example, a hyphen at the end of a character class must be escaped: write `[\w.\-]+`, not `[\w.-]+`.

### SVG presentation attributes {#svg-presentation-attributes}

SVG presentation attributes (`fill`, `stroke-width`, `opacity`, `r` of `circle`, and so on) accept the CSS-wide keywords `inherit`, `initial`, `unset`, `revert` and `revert-layer` in addition to the values of their type. The keywords may be in any letter case and may have white space around them. The attribute value is parsed as a value of the CSS property, and every CSS property accepts these keywords.

> These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a value of that property.

Cite: [SVG 2](https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes)

> As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.

Cite: [CSS Cascading and Inheritance Level 5](https://drafts.csswg.org/css-cascade-5/#defaulting-keywords)

An attribute that has the same name but is not a presentation attribute in SVG doesn't accept them. Examples are `x` of `text` and `pattern`, `r` of `radialGradient`, and `fill` of `animate`, which is an animation attribute (`freeze` or `remove`).

### Setting `allowAttrs` option {#setting-allow-attrs-option}

This option has the same format as the option of the same name in [`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option). This rule validates the attribute's value against the type or pattern specified in `value`. Set the same `allowAttrs` on both rules.

## Configuration example

### RDFa (RDFa lite)

The value of `vocab` is a URL. Once [`no-unknown-attr`](/docs/rules/no-unknown-attr#the-open-graph-protocol) allows the attribute, this rule checks its value:

```json class=config
{
  "rules": {
    "no-invalid-attr-value": {
      "options": {
        "allowAttrs": [
          {
            "name": "vocab",
            "value": "URL"
          }
        ]
      }
    }
  }
}
```
