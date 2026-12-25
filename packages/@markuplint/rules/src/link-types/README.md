---
id: link-types
description: Validates link type keywords in the `rel` attribute against the WHATWG standard.
---

# `link-types`

Validates link type keywords in the `rel` attribute on `<link>`, `<a>`, `<area>`, and `<form>` elements against the [WHATWG standard](https://html.spec.whatwg.org/multipage/links.html#linkTypes).

This rule checks:

- Whether the keyword is allowed on the specific element (e.g., `bookmark` is allowed on `<a>` but not on `<link>`)
- Whether a `<link>` element inside `<body>` uses only [body-ok](https://html.spec.whatwg.org/multipage/links.html#body-ok) keywords
- Whether the keyword is a [dropped, rejected, or non-HTML](https://microformats.org/wiki/existing-rel-values) keyword from the Microformats registry

While a proposal for the HTML Standard is open, the keyword that it adds (`messages` of [DOM Localization](https://github.com/whatwg/proposal-dom-localization)) is checked in the same way as the WHATWG keywords, regardless of `allowMicroformats`. The [`no-experimental-features`](/docs/rules/no-experimental-features) rule reports it as experimental.

:::note

The `no-invalid-attr-value` rule also validates `rel` attribute values as part of its type check, but it does not check whether a keyword is body-ok and always allows Microformats keywords. The `link-types` rule checks for body-ok, lets you restrict Microformats keywords, and has more detailed error messages. You can use both rules together.

:::

❌ Examples of **incorrect** code for this rule

```html
<!-- "bookmark" is not allowed on <link> -->
<link rel="bookmark" />

<!-- "canonical" is not body-ok, so it's not allowed inside <body> -->
<html>
  <head></head>
  <body>
    <link rel="canonical" href="https://example.com/" />
  </body>
</html>

<!-- "stylesheet" is not allowed on <a> -->
<a rel="stylesheet" href="/style.css">link</a>
```

✅ Examples of **correct** code for this rule

```html
<link rel="stylesheet" href="/style.css" />
<link rel="canonical" href="https://example.com/" />
<a rel="noopener noreferrer" href="https://example.com/">link</a>
<form rel="nofollow" action="/submit"></form>
```

---

## Configuration example

### `allowMicroformats`

type: `boolean | string[]`
default: `true`

Controls whether [Microformats](https://microformats.org/wiki/existing-rel-values) link type keywords are allowed, in addition to the WHATWG standard keywords. The Microformats keyword list is based on the [microformats.org wiki](https://microformats.org/wiki/existing-rel-values) registered keywords.

The default is `true`: [HTML Living Standard §4.6.8 the rel attribute](https://html.spec.whatwg.org/multipage/links.html#linkTypes) requires conformance checkers to accept keywords registered on the microformats wiki (proposed or ratified) as extensions to the spec, so rejecting them would itself be non-conformant.

Even when Microformats keywords are allowed, they are still checked against the element. For example, keywords defined only for `<a>` are rejected on `<link>`. Microformats keywords are always rejected on `<form>` because the Microformats registry does not define any for forms.

#### `false`: WHATWG standard keywords only {#false--whatwg-standard-keywords-only}

```json class=config
{
  "rules": {
    "link-types": {
      "options": {
        "allowMicroformats": false
      }
    }
  }
}
```

#### `string[]`: Allow only specified keywords {#string--allow-only-specified-keywords}

You can also specify custom keywords that are not in any registry.

```json class=config
{
  "rules": {
    "link-types": {
      "options": {
        "allowMicroformats": ["apple-touch-icon", "mask-icon"]
      }
    }
  }
}
```
