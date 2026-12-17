---
id: no-invalid-attr-value
description: Warn if an attribute's value doesn't match the type or pattern the specification (or the custom rule) requires.
---

# `no-invalid-attr-value`

Warn if an attribute's value doesn't match the type or pattern the specification (or the custom rule) requires.

This rule according to [HTML Living Standard](https://html.spec.whatwg.org/). It has settings in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

An attribute that has to have the value of another attribute of the element is checked as well: `xml:lang` of an HTML element has to have the value of `lang`, compared as ASCII case-insensitive strings.

So is the bound of `min` and `max` on an SVG animation element: when both are clock values, `min` must not be greater than `max` (`min="5s" max="2s"` is reported on `min`). A value that is not a clock value (`media`, `indefinite`), or that is invalid, is not compared.

> If both min and max attributes are specified then the max value must be greater than or equal to the min value. If this requirement is not fulfilled then both attributes are ignored.

Cite: [SMIL Animation](https://www.w3.org/TR/smil-animation/#MinMax)

A keyword value matches in any letter case (`spreadMethod="PAD"`), as HTML's enumerated attributes and the keywords of the CSS grammars that SVG writes its attributes in do; a value that the specification gives as an exact string matches only in that case (`xml:space="preserve"`, not `"PRESERVE"`).

Whether the attribute name is known and applicable at all is [`no-unknown-attr`](/docs/rules/no-unknown-attr)'s and [`no-disallowed-attr`](/docs/rules/no-disallowed-attr)'s concern; this rule only checks the value of an attribute both of those already accept.

❌ Examples of **incorrect** code for this rule

```html
<button tabindex="non-integer">The Button</button> <a href="/" referrerpolicy="invalid-value">The Anchor</a>
```

✅ Examples of **correct** code for this rule

```html
<button tabindex="0">The Button</button> <a href="/" referrerpolicy="no-referrer">The Anchor</a>
```

:::note

This rule doesn't evaluate the element that has the **spread attribute** (`{...props}` of JSX, `v-bind="obj"` and `:[key]` of Vue, `&attributes` of Pug, a block of a template language in the place of an attribute such as `<?= $attrs ?>`) in some condition, mirroring [`no-disallowed-attr`](/docs/rules/no-disallowed-attr)'s note on the same subject — dynamic (template-interpolated) values are never reported as invalid, since their content isn't known at lint time. A literal written as code (`type={"bogus"}`) is judged as the value that the framework renders it to; a literal that the framework does not output (`null`, `false`) or renders in a way that is not known is skipped, as a dynamic value is.

An attribute that applies only under a condition that the markup does not decide (`<feComposite operator={op} k1="abc">`: `k1` is for `operator="arithmetic"`, and `op` is known only when it is rendered) is still checked: a value that its type rejects is wrong whether or not the attribute applies.

:::

---

## Details

Attribute names are compared as the DOM compares them, which depends on the syntax and on the element: `TYPE` is `type` in the HTML syntax. See [Attribute name case](/docs/rules/no-unknown-attr#attribute-name-case) for the details. The names in `allowAttrs` are compared the same way.

### The `pattern` attribute {#pattern-attribute}

The value of `<input pattern>` is accepted exactly when it compiles as a regular expression with the `v` flag, which is how the HTML Standard compiles it. A browser that cannot compile it ignores the attribute.

> Let regexpCompletion be RegExpCreate(pattern, "v").

Cite: [HTML Standard](https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)

> Let anchoredPattern be the string "^(?:", followed by pattern, followed by ")$".

Cite: [HTML Standard](https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)

The `v` flag is stricter than the flag-less mode, so a pattern that was valid without it can be reported. For example, a hyphen at the end of a character class must be escaped: write `[\w.\-]+`, not `[\w.-]+`.

### SVG presentation attributes {#svg-presentation-attributes}

A presentation attribute of SVG (`fill`, `stroke-width`, `opacity`, `r` of `circle`, and so on) accepts the CSS-wide keywords `inherit`, `initial`, `unset`, `revert` and `revert-layer`, in any letter case and with white space around them, besides what its type says. The value is parsed as a value of the CSS property, and every CSS property accepts them.

> These are attributes whose name matches (or is similar to) a given CSS property and whose value is parsed as a value of that property.

Cite: [SVG 2](https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes)

> As specified in CSS Values and Units [css-values-3], all CSS properties can accept these values.

Cite: [CSS Cascading and Inheritance Level 5](https://drafts.csswg.org/css-cascade-5/#defaulting-keywords)

An attribute of the same name that SVG does not call a presentation attribute does not accept them: `x` of `text` and `pattern`, `r` of `radialGradient`, and `fill` of `animate`, which is the animation attribute (`freeze` or `remove`).

### Setting `allowAttrs` option {#setting-allow-attrs-option}

Shares its shape with [`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)'s option of the same name. This rule uses the `value` type/pattern given there to validate the attribute's value; set the same `allowAttrs` on both rules so the two stay in sync.

## Configuration Example

### RDFa (RDFa lite)

`vocab`'s value is a URL, so it is checked by this rule once [`no-unknown-attr`](/docs/rules/no-unknown-attr#the-open-graph-protocol) allows the attribute:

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
