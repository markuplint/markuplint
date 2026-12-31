---
sidebar_position: 1
title: 'invalid-attr'
---

# `invalid-attr`

v5 splits this rule into four rules. Some option formats that v4 accepted are no longer valid.

| New rule                | What it checks                 |
| ----------------------- | ------------------------------ |
| `no-unknown-attr`       | Name not in the spec           |
| `no-disallowed-attr`    | Name known but disallowed here |
| `no-invalid-attr-value` | Value type/grammar             |
| `no-restricted-attr`    | User `disallowAttrs` only      |

The three rules that check against the spec ignore `aria-*` and `role`. The ARIA rules check those.

| Old option                         | New rules                                                                |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `allowAttrs`                       | `no-unknown-attr`, `no-disallowed-attr`, `no-invalid-attr-value`         |
| `ignoreAttrNamePrefix`             | `no-unknown-attr`, `no-disallowed-attr`                                  |
| `allowToAddPropertiesForPretender` | `no-unknown-attr`                                                        |
| `disallowAttrs`                    | `no-restricted-attr` (alias adds this rule only when the option was set) |

Until v6, `invalid-attr` still works as an alias with a deprecation warning. See [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names).

## `{ type: X }` wrapper removed

In v4, `ValueRule` accepted `{ type: AttributeType }`. In v5, write the type name (or a pattern) directly as the `value` in `allowAttrs`.

```json
{
  "rules": {
    "no-unknown-attr": {
      "options": {
        "allowAttrs": [{ "name": "x-count", "value": "Int" }]
      }
    }
  }
}
```

In the new rules, the object form of `allowAttrs` / `disallowAttrs` is deprecated. Use the array form.

The old `attrs` option is removed. Use `allowAttrs` / `disallowAttrs`.

## Newly flagged values in v5

:::info[Behavioral change (no config action required)]
v5 checks attribute values in several areas where v4 accepted any value (`Any`). Even if you don't change your config, the markup below may cause violations that v4 didn't report.

Because of the split, `ruleId` in your CI output changes too. Most of the violations below are reported by `no-invalid-attr-value`. `no-disallowed-attr` reports attributes that are only allowed under a condition that isn't met, and `require-attr` reports missing attributes.
:::

Each row links to the issue that introduced the check and to the section of the spec that it is based on. If you think a new violation is wrong, read the linked issue first. For several of these checks, `excluded-ids.json` records cases where nu-validator is stricter than the spec, with citations.

| Area                                                                             | Example that now fails                                                                                     | Issue                                                         | Spec                                                                                                                                               |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `input[value]` by `type`                                                         | `<input type="color" value="ff0000">`                                                                      | [#3598](https://github.com/markuplint/markuplint/issues/3598) | [HTML LS: the `input` element](https://html.spec.whatwg.org/multipage/input.html#the-input-element)                                                |
| `link[as]` by `rel`                                                              | `<link rel="preload" as="audio">`                                                                          | [#3189](https://github.com/markuplint/markuplint/issues/3189) | [HTML LS: the `link` element](https://html.spec.whatwg.org/multipage/semantics.html#attr-link-as)                                                  |
| `img[role]` + `alt=""`                                                           | `<img role="presentation" alt="">`                                                                         | [#3641](https://github.com/markuplint/markuplint/issues/3641) | [ARIA in HTML: `img`](https://www.w3.org/TR/html-aria/#el-img)                                                                                     |
| URL forbidden code points                                                        | `<a href="http://example.com/&#x0B;">`                                                                     | [#3629](https://github.com/markuplint/markuplint/issues/3629) | [URL LS: URL code points](https://url.spec.whatwg.org/#url-code-points)                                                                            |
| `meta[content]` by `http-equiv` (`refresh` / `content-type` / `x-ua-compatible`) | `<meta http-equiv="refresh" content="garbage">`<br />`<meta http-equiv="X-UA-Compatible" content="IE=10">` | [#3734](https://github.com/markuplint/markuplint/issues/3734) | [HTML LS: meta `http-equiv`](https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv)                                           |
| `media=` strict MQL5 grammar                                                     | `<link media="screen and (color: 1em)">`                                                                   | [#3850](https://github.com/markuplint/markuplint/issues/3850) | [Media Queries Level 5 §2.4](https://www.w3.org/TR/mediaqueries-5/#mq-features)                                                                    |
| URL-typed attrs strict URL LS                                                    | `<a href="http://user:pass@example.com">`                                                                  | [#3848](https://github.com/markuplint/markuplint/issues/3848) | [URL LS: URL parsing](https://url.spec.whatwg.org/#url-parsing)                                                                                    |
| Media `src` non-empty                                                            | `<img src="">`                                                                                             | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: valid non-empty URL](https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces) |
| `<base href>` URL LS strict                                                      | `<base href="http://user@example.com/">`                                                                   | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: set the frozen base URL](https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url)                                  |
| `<input type=url value>` absolute                                                | `<input type="url" value="/relative">`                                                                     | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: URL state](<https://html.spec.whatwg.org/multipage/input.html#url-state-(type=url)>)                                                     |
| Form-submission URLs non-empty                                                   | `<form action="">`                                                                                         | —                                                             | [HTML LS: valid non-empty URL](https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces) |
| `<video poster>` non-empty                                                       | `<video poster="" src="movie.mp4">`                                                                        | —                                                             | [HTML LS: `video` `poster`](https://html.spec.whatwg.org/multipage/media.html#attr-video-poster)                                                   |
| `<base>` needs href or target                                                    | `<base>`                                                                                                   | —                                                             | [HTML LS: the `base` element](https://html.spec.whatwg.org/multipage/semantics.html#the-base-element)                                              |
| `<input type=image>` requires alt                                                | `<input type="image" src="b.png">`                                                                         | —                                                             | [HTML LS: input image button](<https://html.spec.whatwg.org/multipage/input.html#image-button-state-(type=image)>)                                 |
| Standalone `autocomplete=webauthn`                                               | `<input autocomplete="webauthn">`                                                                          | —                                                             | [HTML LS: `webauthn` token](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                 |
| `<select autocomplete>` cannot include `webauthn`                                | `<select autocomplete="section-a billing work tel-country-code webauthn">`                                 | —                                                             | [HTML LS: `webauthn` token](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                 |
| `<input type=hidden autocomplete>` rejects `on` / `off`                          | `<input type="hidden" autocomplete="on">`                                                                  | —                                                             | [HTML LS: autofill anchor mantle](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle)                  |
| `input[name="isindex"]` forbidden                                                | `<input type="text" name="isindex">`                                                                       | —                                                             | [HTML LS: the `name` attribute](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-name)                              |
| `srcset` duplicate descriptors                                                   | `<img srcset="a 1x, b 1x">`                                                                                | —                                                             | [HTML LS: `srcset` attributes](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes)                                               |
| `link[disabled]` needs stylesheet                                                | `<link rel="icon" href="x" disabled>`                                                                      | —                                                             | [HTML LS: `link[disabled]`](https://html.spec.whatwg.org/multipage/semantics.html#attr-link-disabled)                                              |
| `rel="alternate stylesheet"` title                                               | `<link rel="alternate stylesheet" href="x">`                                                               | —                                                             | [HTML LS: alternate stylesheet](https://html.spec.whatwg.org/multipage/links.html#link-type-stylesheet)                                            |
| `lang` / `hreflang` IANA registry validation                                     | `<html lang="zzz">`                                                                                        | [#3829](https://github.com/markuplint/markuplint/issues/3829) | [RFC 5646 §2.2.9](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9)                                                                       |

### Patterns now flagged on URL-typed attributes (`href`, `src`, `action`, `cite`, `itemid`, `itemtype`, ...)

The `URL` type now detects validation errors of the URL Living Standard that `new URL()` corrects without telling you. v4 accepted the following patterns, but in v5 `no-invalid-attr-value` reports them:

- `invalid-credentials` ([URL LS §1.1](https://url.spec.whatwg.org/#invalid-credentials)): `<a href="http://user:pass@example.com">`, `<a href="//user@example.com">`, even `<a href="http://@example.com">` (empty userinfo is still an `@` in the authority). Remove the userinfo from the URL.
- `special-scheme-missing-following-solidus` ([URL LS](https://url.spec.whatwg.org/#special-scheme-missing-following-solidus)): `<a href="http:foo">`, `<a href="https:/foo">`, `<a href="ftp:bar">`. Special-scheme URLs require `scheme://`.
- `file-scheme-missing-following-solidus` ([URL LS](https://url.spec.whatwg.org/#special-scheme-missing-following-solidus)): `<a href="file:foo">`, `<a href="file:/foo">`, `<a href="file:">`. Use the three-slash form `file:///path`.
- `invalid-reverse-solidus` ([URL LS](https://url.spec.whatwg.org/#invalid-reverse-solidus)): `<a href="http://example.com\foo">`, `<a href="/foo\bar">`. URL LS converts `\` to `/` in special-scheme URLs but reports a validation error. In non-special schemes (`data:`, `mailto:`), `\` is part of the opaque path and is still accepted.
- `file-invalid-Windows-drive-letter-host` ([URL LS](https://url.spec.whatwg.org/#file-invalid-windows-drive-letter-host)): `<a href="file://C:/foo">`, `<a href="file://C|/foo">`. The host of a `file:` URL cannot be a Windows drive letter. Use the three-slash form `file:///C:/foo`.
- Non-URL code points ([URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit), [URL code points](https://url.spec.whatwg.org/#url-code-points)): `<a href="http://example.com/a|b">`, `<a href="file:///C|/foo">`, `<a href="/search?q={x}">`, and the legacy Google Fonts URL `?family=Roboto:400|Open+Sans`. `"`, `<`, `>`, `^`, `` ` ``, `{`, `|` and `}` are reported in the path, query and fragment of a special-scheme URL, a relative URL or a `scheme://` URL. Percent-encode them (`%7C`). Values that are code (JSX `href={…}`, Vue `:href`) and the content of a non-special scheme without `//` (`data:`, `javascript:`) are not checked. A template placeholder in plain HTML (`/a/{{x}}`) is reported.
- More than one `#` ([URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit) in fragment state): `<a href="http://example.com/#a#b">`. URL parsers percent-encode the second `#`, but the URL writing grammar doesn't allow it. Percent-encode the inner `#` (`%23`) or remove it.
- Brackets outside an IPv6 host ([URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit)): `<a href="[61:24:74]:98">` (relative URL with IPv6-looking brackets), `<a href="http://example.com/path[a]">`. `[` and `]` are not URL code points. They are only allowed around an IPv6 host (`http://[::1]/`).
- `data:` URL without `,` ([RFC 2397](https://datatracker.ietf.org/doc/html/rfc2397)): `<a href="data:">`, `<a href="data:/example.com/">`. Add the required `,` before the data.

### Patterns now flagged on media `src`, `<base href>`, and `<input type=url value>`

In addition to the URL checks above, v5 is stricter about these attributes:

- `<audio src>`, `<embed src>`, `<iframe src>`, `<img src>`, `<input type=image src>`, `<script src>`, `<source src>`, `<track src>`, `<video src>` now have the type `NonEmptyURL`, which rejects empty and whitespace-only values. HTML LS §4.8 defines them as "valid non-empty URL potentially surrounded by spaces".
- `<form action>`, `<button formaction>`, `<input formaction>`, `<object data>`, `<link href>`, `<video poster>` now have the type `NonEmptyURL` too. The spec defines each of them as "valid non-empty URL potentially surrounded by spaces", but v4 used the type `URL`, which allows empty values. `no-invalid-attr-value` now reports empty and whitespace-only values.
- `<base>` must have `href`, `target`, or both (HTML LS §4.2.3). v4 did not report a `<base>` without attributes. `require-attr` now does. Add either attribute to fix it.
- `<input type="image">` must have an `alt` attribute (HTML LS §4.10.5.1.18). `require-attr` now reports it if `alt` is missing.
- `autocomplete="webauthn"` alone is non-conforming (HTML LS §4.10.18.7). The `webauthn` token "must appear along with at least one other token". `<input autocomplete="webauthn">` is now a violation. Combinations like `autocomplete="name webauthn"` are still valid.
- `<select autocomplete>` cannot include the `webauthn` token (HTML LS §attr-fe-autocomplete-webauthn). The spec allows `webauthn` only on `<input>` and `<textarea>`: "webauthn is only valid for input and textarea elements." A `<select>` whose `autocomplete` ends in `webauthn` (e.g. `autocomplete="section-a billing work tel-country-code webauthn"`) is now a `no-invalid-attr-value` violation at the `webauthn` token. The same value without `webauthn` is still valid on `<select>`. `<textarea>` and non-hidden `<input>` are unaffected.
- `autocomplete` on `<input type="hidden">` cannot include `on` / `off` (HTML LS §autofill-anchor-mantle). On hidden inputs, `autocomplete` wears the _autofill anchor mantle_, and the attribute "must have a value that is an ordered set of space-separated tokens consisting of just autofill detail tokens (i.e. the 'on' and 'off' keywords are not allowed)." Use a concrete field name (such as `autocomplete="transaction-currency"`) or remove the attribute. Other `<input>` elements still accept `on` / `off`.
- `<input name="isindex">` is not allowed (HTML LS §4.10.18.2). The value `isindex` stayed reserved when the obsolete `<isindex>` element was removed. v5 reports it, case-sensitively as in the spec.
- Duplicate descriptors in `srcset` are non-conforming (HTML LS §4.8.4.4.1). "An invalid image candidate string is one with [...] a duplicate descriptor." The `Srcset` type now rejects duplicate densities (`1x, 1x`, or `1x` together with an omitted descriptor, which means 1x) and duplicate widths (`480w, 480w`). Descriptors are compared as numbers, so `1x, 1.0x` is a duplicate too.
- `<link disabled>` is only valid with `rel="stylesheet"` (HTML LS §4.6.7.18). The `disabled` content attribute "must only be specified on link elements that have a rel attribute that contains the stylesheet keyword." `<link rel="icon" disabled>` is now a `no-disallowed-attr` violation, because the spec defines the attribute but does not allow it here.
- `<link rel="alternate stylesheet">` requires a non-empty `title` (HTML LS §4.6.7.4). When `rel` contains both `alternate` and `stylesheet`, the spec requires a `title` attribute "with a non-empty value". `require-attr` reports a missing `title`, and `no-invalid-attr-value` reports an empty one (`title=""`).
- `<base href>` is now checked as a URL in full. v4 only rejected the schemes `data:` and `javascript:`. v5 still rejects them.
- `<input type="url" value>` now accepts only absolute URLs and empty values (HTML LS §4.10.5.1.7 "if specified and not empty"). Relative URLs are rejected. Write the full `https://…` URL or leave the attribute empty.

:::note[Stricter than nu-validator]
`<base href>` is now checked with Node.js's `URL.canParse`. Markuplint therefore reports a host that looks like an IPv4 address with a last octet over 255 (e.g., `<base href="http://192.168.0.257/">`). URL LS also defines such a host as [a failure of the IPv4 parser](https://url.spec.whatwg.org/#concept-ipv4-parser), but nu-validator accepts it.
:::

### Language tags validated against the IANA registry (`lang`, `hreflang`, `srclang`, ...)

HTML LS requires the `lang` attribute to be ["a valid BCP 47 language tag"](https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes), and [RFC 5646 §2.2.9](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9) defines _valid_ as: "Either the tag is in the list of grandfathered tags or all of its primary language, extended language, script, region, and variant subtags appear in the IANA Language Subtag Registry as of the particular registry date." v4 only checked the syntax (well-formedness). v5 also checks each subtag against the [IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry). The data comes from the npm package [`language-subtag-registry`](https://www.npmjs.com/package/language-subtag-registry), so it is updated when you update that dependency.

This applies to every attribute of the type `BCP47`: `lang` / `xml:lang` (HTML and SVG), `hreflang`, `<track srclang>`, and SVG `systemLanguage`.

These are now reported:

- Unregistered primary language subtags, such as `lang="zzz"`. `zzz` is not assigned in ISO 639 or the IANA registry.
- Unregistered extended language subtags, such as `lang="bat-smg"`. `smg` (Samogitian) is a primary language subtag, not a registered extlang. Write `lang="sgs"` instead.
- Unregistered script, region and variant subtags, such as `en-Qzzz` and `en-Zzzz-ZY`.
- Duplicate variant subtags (`de-DE-1901-1901`) and duplicate singleton (extension) subtags (`en-a-bbb-a-ccc`). These are the other conditions for validity in RFC 5646 §2.2.9.

These are still valid:

- Grandfathered tags, both with a modern replacement (`i-klingon`) and without one (`i-default`).
- Deprecated subtags (`lang="mo"`). They are still registered, and RFC 5646 makes no distinction for validity. nu-validator only gives a warning, and Markuplint does not report them.
- Private-use tags and subtags: `x-default`, `qaa`, `en-Qaaa`, `en-XA` (the registry's `qaa..qtz` / `qaaa..qabx` / `qm..qz` / `xa..xz` ranges).
- Extension sequences (`en-u-ca-gregory`). Each extension has its own RFC, and RFC 5646 §2.2.9 treats conformance to it as a stricter class than validity.

### Patterns now flagged on `media=`

The `media` attribute on `link`, `style`, `source`, and `svg|style` now has its own type `MediaQueryList`. v4 checked it only as a generic `<media-query-list>` and accepted the following patterns. In v5, `no-invalid-attr-value` reports them:

- Deprecated media types (MQL5 §2.3): `<link media="aural">`, `<link media="tv">`, `<link media="projection">`, `<link media="handheld">`, `<link media="braille">`, `<link media="embossed">`, `<link media="speech">`, `<link media="tty">`. Replace with `screen` / `print` / `all`, or use a feature query.
- Deprecated media features (MQL4): `(device-width: ...)`, `(device-height: ...)`, `(device-aspect-ratio: ...)` and their `min-` / `max-` variants. Use `(width: ...)` / `(height: ...)` / `(aspect-ratio: ...)` instead.
- Feature values of the wrong type (MQL5 §2.4): `(min-width: 400)` (length without unit), `(min-width: 400dpi)` (resolution unit on length feature), `(color: 1em)` (length unit on integer feature), `(resolution: 96)` (resolution without unit).
- Negative ratios on `<ratio>` features (CSS Values `<ratio>` is `<number [0,∞]>`): `(aspect-ratio: -1/1)`, `(aspect-ratio: 1/-1)`. A negative `<integer>` such as `(color: -1)` and a degenerate ratio such as `(aspect-ratio: 0/1)` are valid: range features are false in the negative range, so they accept a negative value.

### Malformed media conditions on `media=` and `sizes=` (`<general-enclosed>` rejection)

[Media Queries Level 5 §3](https://www.w3.org/TR/mediaqueries-5/#typedef-general-enclosed) forbids `<general-enclosed>` in author stylesheets. It exists only so that older user agents can parse syntax that is added in the future. v4 accepted a `<media-condition>` that only matched `<general-enclosed>`, because css-tree's grammar allows it. In v5, `no-invalid-attr-value` reports it.

These are now reported in `media=` on `link` / `style` / `source` / `svg|style`, and in `sizes=` on `img` / `source`:

- `(min-width:)`: there is no value after the colon.
- `(123)`: there is a number where an `<ident>` is expected.
- Any other `(...)` that does not match the `<media-feature>` grammar and only matches `<general-enclosed>`.

A well-formed `(<ident>: <value>)` with an unknown feature name (e.g. `(-webkit-min-device-pixel-ratio: 2)`, `(future-feature: 42)`) is still accepted, so features added to Media Queries in the future will not be reported.

Inside `sizes=`, CSS function calls in a `<source-size-value>` (`clamp(...)`, `min(...)`, `max(...)`, `calc(...)`, `env(...)`) are not checked, because their arguments are not media conditions.

These checks run without any config change, and you can't turn them off individually. If one of them causes you a problem, please [file an issue](https://github.com/markuplint/markuplint/issues/new?template=bug_report.md) with the markup and the relevant paragraph of the spec. If we misread the spec, we will revert or narrow the check.

### Additional patterns not covered above

The same rules also became stricter in these areas during the RC period. They don't need a config change either.

| Area                                                                            | Example that now fails                                                                          | Issue                                                         | Spec                                                                                                                           |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `script` attribute applicability table                                          | `<script type="module" defer src="a.js">`, `<script blocking="render">` (no `src`)              | —                                                             | [HTML LS §4.12.1](https://html.spec.whatwg.org/multipage/scripting.html#attr-script-defer)                                     |
| `meta[http-equiv=content-type]` requires literal `charset=utf-8`                | `<meta http-equiv="Content-Type" content="text/html; charset=Shift_JIS">`                       | —                                                             | [HTML LS: encoding declaration state](https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-type) |
| `meta[http-equiv=content-security-policy]` CSP3 grammar                         | `<meta http-equiv="Content-Security-Policy" content="not a policy">`                            | [#3942](https://github.com/markuplint/markuplint/issues/3942) | [CSP Level 3](https://www.w3.org/TR/CSP3/)                                                                                     |
| `bdo[dir]` excludes `auto`, and is now required                                 | `<bdo dir="auto">`, `<bdo>` (no `dir`)                                                          | —                                                             | [HTML LS: the `bdo` element](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-bdo-element)                 |
| `usemap="#"` (empty fragment)                                                   | `<img usemap="#">`                                                                              | [#3945](https://github.com/markuplint/markuplint/issues/3945) | [HTML LS: `HashName` reference](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-hash-name-reference)    |
| `itemid`/`itemtype` require `itemscope`                                         | `<div itemid="https://example.com/item">` (no `itemscope`)                                      | [#3733](https://github.com/markuplint/markuplint/issues/3733) | [HTML LS §5.2.2](https://html.spec.whatwg.org/multipage/microdata.html#attr-itemid)                                            |
| `input` `min`/`max` value must match the type's format, `progress[max]` above 0 | `<input type="date" min="not-a-date">`, `<input type="number" min="abc">`, `<progress max="0">` | —                                                             | [HTML LS §4.10.5](https://html.spec.whatwg.org/multipage/input.html#the-input-element)                                         |
| `source[sizes]` requires `srcset`                                               | `<source sizes="100vw">` (no `srcset`)                                                          | —                                                             | [HTML LS: `source`](https://html.spec.whatwg.org/multipage/embedded-content.html#attr-source-sizes)                            |
