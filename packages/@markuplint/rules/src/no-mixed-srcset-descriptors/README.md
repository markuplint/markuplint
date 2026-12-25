---
id: no-mixed-srcset-descriptors
description: Disallows mixing width and pixel density descriptors in a srcset attribute.
---

# `no-mixed-srcset-descriptors`

Disallows mixing **width** (`w`) and **pixel density** (`x`) descriptors within a single `srcset` attribute on `<img>` and `<source>` elements, per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes).

Split out of the former `srcset-sizes-constraint` rule, alongside [`no-unpaired-srcset-sizes`](/docs/rules/no-unpaired-srcset-sizes), [`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading), and [`no-always-matching-source`](/docs/rules/no-always-matching-source).

## How it works

- Only `<img>` and `<source>` elements inside `<picture>` are checked.
- Dynamic attribute values (e.g., Vue `:srcset="x"`, JSX `srcset={x}`) are skipped.
- An element with a spread attribute is skipped: `{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in place of an attribute such as `<?= $attrs ?>`.
- A literal written as code (`srcset={"a.png 1x"}`) is checked as the value that the framework renders. A literal that the framework doesn't output (`null`, `false`), or whose rendered value is unknown, is skipped like a dynamic value.
- An image candidate without a descriptor (e.g., `image.png` without `480w` or `2x`) is treated as having an implied `1x` density descriptor.

❌ Examples of **incorrect** code for this rule

```html
<img srcset="a.png 480w, b.png 2x" src="a.png" alt="photo" />
```

✅ Examples of **correct** code for this rule

```html
<!-- All width descriptors -->
<img srcset="a.png 480w, b.png 1024w" sizes="100vw" src="b.png" alt="photo" />

<!-- All pixel density descriptors -->
<img srcset="a.png 1x, b.png 2x" src="a.png" alt="photo" />
```

## Note on overlap with `no-invalid-attr-value`

The `Srcset` type validator of the [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) rule also checks this. When both rules are enabled, both may report mixed width and density descriptors. This is intentional: `no-invalid-attr-value` validates the syntax of the `srcset` value, and this rule checks the combination of descriptors. If you want to avoid duplicate reports, you can use `no-invalid-attr-value` alone for this check.

## References

- [HTML Living Standard - Srcset attributes](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes)
