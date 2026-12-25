---
id: no-always-matching-source
description: Requires a media or type attribute on a source element that is followed by a sibling with a srcset attribute.
---

# `no-always-matching-source`

Requires a `<source>` element to have a usable `media` or `type` attribute (or both) when it is followed by a sibling `<source>` or `<img>` element with a `srcset` attribute, per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/embedded-content.html#the-source-element). Without one, the `<source>` always matches, and the candidates after it are never used.

Split out of the former `srcset-sizes-constraint` rule, alongside [`no-unpaired-srcset-sizes`](/docs/rules/no-unpaired-srcset-sizes), [`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors), and [`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading).

## How it works

- Only `<source>` elements inside `<picture>` are checked. Elements with spread attributes (`{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in the place of an attribute, such as `<?= $attrs ?>`) are skipped. Elements that have a `media` or `type` attribute in a [branch of a condition](/docs/guides/beyond-html#branches) (`<source <?php if ($a): ?> media="…" <?php endif; ?>>`) are skipped too.
- A `media` attribute distinguishes the source only when its value, without leading and trailing ASCII whitespace, is neither empty nor `all` (ASCII case-insensitive). A `type` attribute always distinguishes it, whatever its value. A dynamic `media` or `type` value is assumed to distinguish the source, so the element is skipped. A literal written as code (`media={"all"}`) is evaluated as the value that the framework renders. If the framework doesn't output the literal (`null`, `false`), or it is unknown how the framework renders it, the element is skipped, as with a dynamic value.
- It doesn't matter whether the current `<source>` itself has a `srcset` attribute. The requirement is about distinguishing it from the candidates of the siblings that follow it.

❌ Examples of **incorrect** code for this rule

```html
<!-- No media/type before a srcset-bearing sibling -->
<picture>
  <source srcset="a.webp" />
  <source srcset="b.jpg" />
  <img src="b.jpg" alt="photo" />
</picture>

<!-- media="all" does not distinguish the source -->
<picture>
  <source srcset="a.webp" media="all" />
  <img src="b.jpg" srcset="b.jpg" alt="photo" />
</picture>
```

✅ Examples of **correct** code for this rule

```html
<!-- Distinguished by a media query -->
<picture>
  <source srcset="a.webp" media="(min-width: 600px)" />
  <source srcset="b.jpg" />
  <img src="b.jpg" alt="photo" />
</picture>

<!-- Distinguished by a type -->
<picture>
  <source srcset="a.webp" type="image/webp" />
  <img src="b.jpg" srcset="b.jpg" alt="photo" />
</picture>
```

## References

- [HTML Living Standard - The source element](https://html.spec.whatwg.org/multipage/embedded-content.html#the-source-element)
