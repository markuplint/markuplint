---
id: map-id-name-match
description: Requires the id and name attributes of a map element to have the same value when both are present.
---

# `map-id-name-match`

Per [HTML Living Standard §4.8.12 (the map element)](https://html.spec.whatwg.org/multipage/image-maps.html#the-map-element), when a `<map>` element has both an `id` and a `name` attribute, the two attributes must have the same value.

The comparison is case-sensitive. The rule takes "same value" in the specification to mean an exact match, so it reports `<map id="Foo" name="foo">`. The parsing rules for `<img usemap>` match the `name` attribute of a map case-insensitively, but that is separate from this requirement.

❌ Examples of **incorrect** code for this rule

```html
<map id="foo" name="bar"><area href="a.html" alt="A" /></map>
```

✅ Examples of **correct** code for this rule

```html
<map id="foo" name="foo"><area href="a.html" alt="A" /></map> <map name="foo"><area href="a.html" alt="A" /></map>
```
