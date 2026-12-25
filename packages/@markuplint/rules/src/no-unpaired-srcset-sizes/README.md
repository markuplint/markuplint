---
id: no-unpaired-srcset-sizes
description: Requires sizes when srcset uses width descriptors, and width descriptors when sizes is present.
---

# `no-unpaired-srcset-sizes`

Requires `sizes` when `srcset` uses width descriptors, and width descriptors when `sizes` is present, on `<img>` and `<source>` elements, per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes). On a `<link>`, requires `imagesizes` when `imagesrcset` uses width descriptors.

> An img element allows auto-sizes if: its loading attribute is in the Lazy state, and its sizes attribute's value is "auto" (ASCII case-insensitive), or starts with "auto," (ASCII case-insensitive).

Cite: [HTML Living Standard: An img element allows auto-sizes](https://html.spec.whatwg.org/multipage/embedded-content.html#allows-auto-sizes)

> If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the imagesizes attribute must also be present, and is a sizes attribute.

Cite: [HTML Living Standard: The link element](https://html.spec.whatwg.org/multipage/semantics.html#attr-link-imagesizes)

Split out of the former `srcset-sizes-constraint` rule, alongside [`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors), [`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading), and [`no-always-matching-source`](/docs/rules/no-always-matching-source).

| #   | Constraint                                                                                              | Target                    |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1   | When `sizes` is present, `srcset` must use **width descriptors** (`w`) only                             | `img`, `source`           |
| 2   | When `srcset` uses width descriptors, `sizes` is required                                               | `img`                     |
| 3   | Same as 2, unless the following sibling `<img>` allows auto-sizes (`loading="lazy"` and `sizes="auto"`) | `source` (in `<picture>`) |
| 4   | When `imagesrcset` uses width descriptors, `imagesizes` is required                                     | `link` (image preload)    |

## How it works

- Only `<img>`, `<link>`, and `<source>` elements inside `<picture>` are checked. A `<link>` is checked only where `imagesrcset` may be specified (`rel` contains `preload` and `as` is `image`). Elsewhere, [`no-disallowed-attr`](/docs/rules/no-disallowed-attr) reports the `imagesrcset`. The `imagesizes` of a `<link>` may not be `auto`, so `<link>` has no exception like the one for `<source>`.
- Dynamic attribute values (e.g., Vue `:srcset="x"`, JSX `srcset={x}`) are skipped.
- An element with a spread attribute is skipped: `{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in place of an attribute (`<?= $attrs ?>`). So is an element with one of these attributes in a [branch of a condition](/docs/guides/beyond-html#branches) (`<img <?php if ($a): ?> sizes="…" <?php endif; ?>>`).
- A literal written as code (`srcset={"a.png 1x"}`) is evaluated as the value that the framework renders. A literal that the framework doesn't output (`null`, `false`), or whose rendered value is unknown, is skipped like a dynamic value.
- A descriptor-less image candidate (e.g., `image.png` without `480w` or `2x`) does not count as a width descriptor.
- The `sizes` of the following `<img>` is `auto` only when its value is `auto` or starts with `auto,` (case-insensitive, not trimmed). `auto 100vw` is not `auto`.

❌ Examples of **incorrect** code for this rule

```html
<!-- sizes + density descriptors -->
<img srcset="a.png 1x, b.png 2x" sizes="100vw" src="a.png" alt="photo" />

<!-- width descriptors without sizes -->
<img srcset="a.png 480w, b.png 1024w" src="b.png" alt="photo" />

<!-- link: width descriptors without imagesizes -->
<link rel="preload" as="image" imagesrcset="a.png 480w, b.png 1024w" />

<!-- source width descriptors, no sizes, sibling img NOT lazy -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" alt="photo" />
</picture>

<!-- source width descriptors, no sizes, sibling img is lazy but its sizes is not auto -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" loading="lazy" alt="photo" />
</picture>
```

✅ Examples of **correct** code for this rule

```html
<!-- Width descriptors with sizes -->
<img srcset="a.png 480w, b.png 1024w" sizes="(max-width: 600px) 480px, 1024px" src="b.png" alt="photo" />

<!-- Density descriptors without sizes -->
<img srcset="a.png 1x, b.png 2x" src="a.png" alt="photo" />

<!-- link: width descriptors with imagesizes, and density descriptors without it -->
<link rel="preload" as="image" imagesrcset="a.png 480w, b.png 1024w" imagesizes="100vw" />
<link rel="preload" as="image" imagesrcset="a.png 1x, b.png 2x" />

<!-- source width descriptors, no sizes, sibling img allows auto-sizes -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" loading="lazy" sizes="auto" alt="photo" />
</picture>
```

## References

- [HTML Living Standard - Srcset attributes](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes)
- [HTML Living Standard - The img element](https://html.spec.whatwg.org/multipage/embedded-content.html#the-img-element)
- [HTML Living Standard - The source element](https://html.spec.whatwg.org/multipage/embedded-content.html#the-source-element)
- [HTML Living Standard - An img element allows auto-sizes](https://html.spec.whatwg.org/multipage/embedded-content.html#allows-auto-sizes)
