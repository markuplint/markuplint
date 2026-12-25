---
id: no-mismatched-aspect-ratio
description: Warns when the width/height attributes of an img or source element do not match the actual image aspect ratio.
---

# `no-mismatched-aspect-ratio`

Warns when the `width` and `height` attributes of an `<img>` or `<source>` (inside `<picture>`) element do not match the actual aspect ratio of the referenced image file.

Incorrect `width`/`height` attributes can cause layout shifts (CLS) because the browser reserves space based on these values before the image loads. If they don't match the intrinsic aspect ratio, the layout will jump when the image finishes loading.

## How it works

- `<img>` elements with `src`, `width`, and `height` attributes are checked.
- `<source>` elements inside `<picture>` with `srcset`, `width`, and `height` attributes are also checked. The first URL from the `srcset` attribute is used for dimension lookup.
- Remote URLs (`http://`, `https://`) and data URIs (`data:`) are skipped.
- If the image file cannot be found or read, nothing is reported.
- Dynamic attribute values (e.g., Vue `:src="x"`, JSX `src={x}`) are skipped.
- An element with a spread attribute is skipped: `{...props}` in JSX, `v-bind="obj"` and `:[key]` in Vue, `&attributes` in Pug, or a template language block in place of an attribute such as `<?= $attrs ?>`.
- A literal written as code (`src={"a.png"}`) is checked as the value that the framework renders. A literal that the framework doesn't output (`null`, `false`), or whose rendered value is unknown, is skipped like a dynamic value.
- Query strings (`?v=123`) and fragments (`#section`) in `src` are removed when the file path is resolved, but they are part of the cache key. As with cache busting in browsers, the same file with a different query string has a separate cache entry.
- The comparison allows a tolerance of ±0.5 pixels. `width` and `height` are integers, so they can't exactly match the ratio of an image whose size doesn't divide evenly. The difference is calculated by cross-multiplication (`|attrWidth * actualHeight - attrHeight * actualWidth| / actualWidth`), which avoids floating-point errors and gives a result in pixels.
- Image dimensions are cached in a temporary directory, so the same file is not read every time.

## Options

### `documentRoot`

Type: `string`
Default: `process.cwd()`

The root directory for resolving absolute image paths (paths starting with `/`). Relative paths are resolved from the location of the document file if it is available, and otherwise from `documentRoot`.

```json
{
  "no-mismatched-aspect-ratio": {
    "value": true,
    "options": {
      "documentRoot": "./public"
    }
  }
}
```

## Examples

❌ Examples of **incorrect** code for this rule

```html
<!-- Image is 100x50 but attributes say 100x100 -->
<img src="/photo.png" width="100" height="100" alt="photo" />
```

✅ Examples of **correct** code for this rule

```html
<!-- Image is 100x50, attributes match the 2:1 ratio -->
<img src="/photo.png" width="100" height="50" alt="photo" />

<!-- Scaled proportionally (still 2:1) -->
<img src="/photo.png" width="200" height="100" alt="photo" />
```
