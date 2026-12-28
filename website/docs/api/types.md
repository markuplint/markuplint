# The types API

Use the types API to specify the type of an attribute value in the options of a rule.
For example, you can specify a type in the [`allowAttrs`](/docs/rules/no-unknown-attr#setting-allow-attrs-option) option on the `no-unknown-attr` rule, or the [`disallowAttrs`](/docs/rules/no-restricted-attr#setting-disallow-attrs-option) option on the `no-restricted-attr` rule.

```json
{
  "no-unknown-attr": {
    "options": {
      "allowAttrs": [
        {
          "name": "any-attr-name",
          "value": "Boolean"
        }
      ]
    }
  }
}
```

Markuplint defines the types of attributes in one of the following ways.

## Kinds of types {#kind-of-types}

### Type identifiers

| Identifier                         | Use on                                                    | Spec                                                                                                                                                               | Supported |
| ---------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| `Any`                              | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `NoEmptyAny`                       | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `OneLineAny`                       | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `Zero`                             | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `Number`                           | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `Uint`                             | Some attributes                                           |                                                                                                                                                                    | ✅        |
| `Int`                              | `li[value]`, `ol[start]`                                  |                                                                                                                                                                    | ✅        |
| `JSON`                             | Attributes on some frameworks etc.                        |                                                                                                                                                                    | ✅        |
| `XMLName`                          | <code>svg&#x7C;[attributeName]</code> and more            | [XML](https://www.w3.org/TR/xml/#d0e804)                                                                                                                           | ✅        |
| `DOMID`                            | The `id` attribute and more                               | [WHATWG](https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id)                                                                             | ✅        |
| `FunctionBody`                     | Event handler attributes                                  |                                                                                                                                                                    | 🚧        |
| `Pattern`                          | `input[pattern]`                                          | [WHATWG](https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression)                                                                    | ✅        |
| `DateTime`                         | `time[datetime]` and more                                 | [WHATWG](https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value)                                                                          | ✅        |
| `DateStringWithOptionalTime`       | `del[datetime]`, `ins[datetime]`                          | [WHATWG](https://html.spec.whatwg.org/multipage/edits.html#attr-mod-datetime)                                                                                      | ✅        |
| `DateString`                       | `input[value]` when `type=date`                           | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#dates)                                                                                   | ✅        |
| `TimeString`                       | `input[value]` when `type=time`                           | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#times)                                                                                   | ✅        |
| `MonthString`                      | `input[value]` when `type=month`                          | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#months)                                                                                  | ✅        |
| `WeekString`                       | `input[value]` when `type=week`                           | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#weeks)                                                                                   | ✅        |
| `LocalDateTimeString`              | `input[value]` when `type=datetime-local`                 | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#local-dates-and-times)                                                                   | ✅        |
| `SimpleColor`                      | `input[value]` when `type=color`                          | [WHATWG](<https://html.spec.whatwg.org/multipage/input.html#color-state-(type=color)>)                                                                             | ✅        |
| `Email`                            | `input[value]` when `type=email`                          | [WHATWG](https://html.spec.whatwg.org/multipage/input.html#valid-e-mail-address)                                                                                   | ✅        |
| `TabIndex`                         | The `tabindex` attribute                                  | [WHATWG](https://html.spec.whatwg.org/multipage/interaction.html#attr-tabindex)                                                                                    | ✅        |
| `BCP47`                            | The `lang` attribute and more                             | [RFC](https://www.rfc-editor.org/info/bcp47)                                                                                                                       | ✅        |
| `URL`                              | Some attributes                                           | [WHATWG](https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-url-potentially-surrounded-by-spaces)                                                 | ✅        |
| `NonEmptyURL`                      | `img[src]` and more                                       | [WHATWG](https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)                                       | ✅        |
| `BaseURL`                          | `base[href]`                                              | [WHATWG](https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url)                                                                            | ✅        |
| `AbsoluteURL`                      | The `itemtype` attribute (as list)                        | [WHATWG](https://url.spec.whatwg.org/#syntax-url-absolute)                                                                                                         | ✅        |
| `AbsoluteURLOrEmpty`               | `input[value]` when `type=url`                            | [WHATWG](<https://html.spec.whatwg.org/multipage/input.html#url-state-(type=url)>)                                                                                 | ✅        |
| `SRIHash`                          | The `integrity` attribute                                 | [W3C](https://w3c.github.io/webappsec-subresource-integrity/#integrity-metadata-description)                                                                       | ✅        |
| `HashName`                         | `img[usemap]`                                             | [WHATWG](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-hash-name-reference)                                                               | ✅        |
| `OneCodePointChar`                 | The `accesskey` attribute (as list)                       | [WHATWG](https://html.spec.whatwg.org/multipage/interaction.html#the-accesskey-attribute)                                                                          | ✅        |
| `CustomElementName`                | The `is` attribute                                        | [WHATWG](https://html.spec.whatwg.org/multipage/custom-elements.html#valid-custom-element-name)                                                                    | ✅        |
| ~~`BrowsingContextName`~~          | Use `NavigableTargetName` instead.                        | **Obsolete**                                                                                                                                                       | ✅        |
| ~~`BrowsingContextNameOrKeyword`~~ | Use `NavigableTargetNameOrKeyword` instead.               | **Obsolete**                                                                                                                                                       | ✅        |
| `NavigableTargetName`              | `iframe[name]` and more                                   | [WHATWG](https://html.spec.whatwg.org/multipage/document-sequences.html#valid-navigable-target-name)                                                               | ✅        |
| `NavigableTargetNameOrKeyword`     | `a[target]` and more                                      | [WHATWG](https://html.spec.whatwg.org/multipage/document-sequences.html#valid-navigable-target-name-or-keyword)                                                    | ✅        |
| `HTTPSchemaURL`                    | `a[ping]` (as list) and more                              | [WHATWG](https://html.spec.whatwg.org/multipage/links.html#ping)                                                                                                   | ✅        |
| `MIMEType`                         | `embed[type]` and more                                    | [WHATWG](https://mimesniff.spec.whatwg.org/#valid-mime-type)                                                                                                       | ✅        |
| `MediaQueryList`                   | `link[media]` and more                                    | [W3C](https://www.w3.org/TR/mediaqueries-5/#mq-features)                                                                                                           | ✅        |
| `HTTPEquivRefresh`                 | `meta[content]` when `http-equiv=refresh`                 | [WHATWG](https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-refresh)                                                                       | ✅        |
| `HTTPEquivContentType`             | `meta[content]` when `http-equiv=content-type`            | [WHATWG](https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-type)                                                                  | ✅        |
| `ContentSecurityPolicy`            | `meta[content]` when `http-equiv=content-security-policy` | [W3C](https://www.w3.org/TR/CSP3/#framework-policy)                                                                                                                | ✅        |
| `RequiredCSP`                      | `iframe[csp]`                                             | [W3C](https://w3c.github.io/webappsec-cspee/#csp-attribute)                                                                                                        | ✅        |
| `ConnectionAllowlist`              | `iframe[connectionallowlist]`                             | [WICG](https://w3c.github.io/connection-allowlists/#connection-allowlist-attribute)                                                                                | ✅        |
| `ItemProp`                         | The `itemprop` attribute (as list)                        | [WHATWG](https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute)                                                                      | ✅        |
| `Srcset`                           | `img[srcset]` and more                                    | [WHATWG](https://html.spec.whatwg.org/multipage/images.html#srcset-attributes)                                                                                     | ✅        |
| `SourceSizeList`                   | `img[sizes]` and more                                     | [WHATWG](https://html.spec.whatwg.org/multipage/images.html#sizes-attributes)                                                                                      | ✅        |
| `SourceSizeListWithoutAuto`        | `link[imagesizes]`                                        | [WHATWG](https://html.spec.whatwg.org/multipage/images.html#sizes-attributes)                                                                                      | ✅        |
| `IconSize`                         | `link[sizes]` (as list)                                   | [WHATWG](https://html.spec.whatwg.org/multipage/semantics.html#attr-link-sizes)                                                                                    | ✅        |
| `AutoComplete`                     | `input[autocomplete]` and more                            | [WHATWG](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete)                                                             | ✅        |
| `AutoCompleteNoWebauthn`           | `select[autocomplete]`                                    | [WHATWG](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                                                    | ✅        |
| `AutoCompleteAnchorMantle`         | `input[autocomplete]` when `type=hidden`                  | [WHATWG](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle)                                                           | ✅        |
| `Accept`                           | `input[accept]`                                           | [WHATWG](https://html.spec.whatwg.org/multipage/input.html#attr-input-accept)                                                                                      | ✅        |
| `SerializedPermissionsPolicy`      | `fencedframe[allow]`, `iframe[allow]`                     | [W3C](https://w3c.github.io/webappsec-permissions-policy/#serialized-permissions-policy)                                                                           | ✅        |
| `LinkTypeForLinkElement`           | `link[rel]`                                               | [WHATWG](https://html.spec.whatwg.org/multipage/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values)                            | ✅        |
| `LinkTypeForLinkElementInBody`     | `link[rel]` in `<body>`                                   | [WHATWG](https://html.spec.whatwg.org/multipage/links.html#body-ok) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions)   | ✅        |
| `LinkTypeForAnchorAndAreaElement`  | `a[rel]`, `area[rel]`                                     | [WHATWG](https://html.spec.whatwg.org/multipage/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions) | ✅        |
| `LinkTypeForFormElement`           | `form[rel]`                                               | [WHATWG](https://html.spec.whatwg.org/multipage/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions) | ✅        |
| `ValidCustomCommand`               | `button[command]`                                         | [WHATWG](https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom)                                                                     | ✅        |
| `<css-declaration-list>`           | The `style` attribute                                     | [CSS](https://drafts.csswg.org/css-style-attr/#syntax)                                                                                                             | ✅        |
| `<class-list>`                     | The `class` attribute                                     | [SVG](https://www.w3.org/TR/SVG/styling.html#ClassAttribute)                                                                                                       | ✅        |
| `<svg-font-size>`                  | Some attributes for SVG                                   | [CSS](https://drafts.csswg.org/css-fonts-5/#descdef-font-face-font-size)                                                                                           | 🚧        |
| `<svg-font-size-adjust>`           | Some attributes for SVG                                   | [CSS](https://drafts.csswg.org/css-fonts-5/#propdef-font-size-adjust)                                                                                              | 🚧        |
| `<'color-profile'>`                | Some attributes for SVG                                   | [SVG](https://www.w3.org/TR/SVG11/color.html#ColorProfileProperty)                                                                                                 | 🚧        |
| `<'color-rendering'>`              | Some attributes for SVG                                   | [SVG](https://www.w3.org/TR/SVG11/painting.html#ColorRenderingProperty)                                                                                            | 🚧        |
| `<'enable-background'>`            | Some attributes for SVG                                   | [SVG](https://www.w3.org/TR/SVG11/filters.html#EnableBackgroundProperty)                                                                                           | 🚧        |
| `<list-of-svg-feature-string>`     | Some attributes for SVG                                   | [SVG](https://www.w3.org/TR/SVG11/feature.html)                                                                                                                    | 🚧        |
| `<animatable-value>`               | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#FromAttribute)                                                                                                 | 🚧        |
| `<begin-value-list>`               | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)                                                                                          | ✅        |
| `<end-value-list>`                 | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax)                                                                                            | ✅        |
| `<list-of-value>`                  | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute)                                                                                               | ✅        |
| `<clock-value>`                    | Some attributes for SVG                                   | [SMIL](https://www.w3.org/TR/2001/REC-smil-animation-20010904/#Timing-ClockValueSyntax)                                                                            | ✅        |
| `<positive-clock-value>`           | `dur` and more for SVG                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#DurAttribute)                                                                                                  | ✅        |
| `<positive-number>`                | `repeatCount` for SVG                                     | [SVG](https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute)                                                                                          | ✅        |
| `<color-matrix>`                   | Some attributes for SVG                                   | [W3C](https://drafts.csswg.org/filter-effects-1/#element-attrdef-fecolormatrix-values)                                                                             | ✅        |
| `<dasharray>`                      | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDasharrayProperty)                                                                                | ✅        |
| `<key-points>`                     | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeyPointsAttribute)                                                                                            | ✅        |
| `<key-splines>`                    | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeySplinesAttribute)                                                                                           | ✅        |
| `<key-times>`                      | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeyTimesAttribute)                                                                                             | ✅        |
| `<system-language>`                | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute)                                                                                  | ✅        |
| `<origin>`                         | Some attributes for SVG                                   | [SMIL](https://www.w3.org/TR/2001/REC-smil-animation-20010904/#MotionOriginAttribute)                                                                              | ✅        |
| `<svg-path>`                       | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/paths.html#PathDataBNF)                                                                                               | 🚧        |
| `<points>`                         | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/shapes.html#DataTypePoints)                                                                                           | ✅        |
| `<preserve-aspect-ratio>`          | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/coords.html#PreserveAspectRatioAttribute)                                                                             | ✅        |
| `<view-box>`                       | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/coords.html#ViewBoxAttribute)                                                                                         | ✅        |
| `<rotate>`                         | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/specs/animations/#RotateAttribute)                                                                                               | ✅        |
| `<text-coordinate>`                | Some attributes for SVG                                   | [SVG](https://w3c.github.io/svgwg/svg2-draft/text.html#TSpanAttributes)                                                                                            | ✅        |
| `<list-of-lengths>`                | Some attributes for SVG                                   |                                                                                                                                                                    | ✅        |
| `<list-of-numbers>`                | Some attributes for SVG                                   |                                                                                                                                                                    | ✅        |
| `<list-of-percentages>`            | Some attributes for SVG                                   |                                                                                                                                                                    | ✅        |
| `<non-negative-number>`            | `pathLength` for SVG                                      | [SVG](https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute)                                                                                       | ✅        |
| `<non-negative-svg-length>`        | Some attributes for SVG that are 0 or more                | [SVG](https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)                                                                                                      | ✅        |
| `<number-optional-number>`         | Some attributes for SVG                                   |                                                                                                                                                                    | ✅        |
| `<svg-stroke-dasharray>`           | `stroke-dasharray` for SVG                                | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing)                                                                                          | ✅        |
| `<svg-stroke-width>`               | `stroke-width` for SVG                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth)                                                                                            | ✅        |

You can also use the types that [CSSTree](https://github.com/csstree/csstree) defines.

:::caution
You must specify an identifier as a string in its **entirety**.

For example, specify `<'color-profile'>` as follows:

```json
{
  "value": "<'color-profile'>"
}
```

The `<`, `>`, and `'` are also required.

:::

### List of a type

- Specify a token type
- Specify a separator, either `space` or `comma`
- Optionally, specify whether it requires uniqueness
- Optionally, specify the keywords that must not be specified together (`conflicts`). `keyword` must not be present when any keyword in its `with` is present, and `keyword` is the one reported. Keywords are compared ASCII case-insensitively unless the list is case-sensitive
- Optionally, specify whether the list is ordered (`ordered`). Markuplint does not check the order
- Optionally, specify whether it is case-sensitive
- Optionally, specify whether it may be empty (`allowEmpty`). The default is `true`, or `false` when `number` takes at least one item
- Optionally, specify the number of items (`number`) as `"zeroOrMore"`, `"oneOrMore"`, or an object with `min` and `max`, both inclusive. A `min` greater than `max` never matches. With `allowEmpty` set to `true`, the list is either empty or has that number of items

```json
{
  "value": {
    "token": "URL",
    "separator": "space",
    "allowEmpty": true,
    "ordered": true,
    "unique": true,
    "caseInsensitive": true
  }
}
```

### Enumeration

- Specify an enumerated list
- Optionally, specify whether it is case-sensitive
- Optionally, specify the state used when the value is invalid (the invalid value default)
- Optionally, specify the state used when the attribute is missing (the missing value default)

```json
{
  "value": {
    "enum": ["text", "radio", "checkbox"],
    "caseInsensitive": false,
    "invalidValueDefault": "text",
    "missingValueDefault": "text"
  }
}
```

### Number

- Specify a type, either `float` or `integer`
- Optionally, specify a lower limit (greater than, or greater than or equal to)
- Optionally, specify an upper limit (less than, or less than or equal to)
- Optionally, specify whether an out-of-range number can be clamped

```json
{
  "value": {
    "type": "float",
    "gt": 0,
    "lte": 100,
    "clampable": true
  }
}
```

### Directive

Separates an attribute value into directives and tokens, and validates each of them. Use it for attributes whose value has several parts with different rules.

- Specify an array of directive affixes
  - A plain string is evaluated as a prefix
  - Specify a regular expression for a complex directive
  - Specify a regular expression with a named group `token` for a directive with a suffix
- Specify a token type
- Optionally, specify a reference URL

```json
{
  "value": {
    "directive": [
      "directive:",
      "command ",
      "/^regexp\\([a-z0-9]+\\)\\s+/i",
      "/^regexp\\s+(?<token>[a-z]+)\\s+suffix$/"
    ],
    "token": "MIMEType",
    "ref": "https://example.com/#document"
  }
}
```

### Pattern

Specify a regular expression in the form `/regex/flags`, or a string that the value must match exactly.

```json
{
  "value": {
    "pattern": "/^[a-z]+$/"
  }
}
```

### Multiple types

You can specify multiple types as an array. The value must match one of them (an **OR** condition).

```json
{
  "value": [
    "Number",
    "<color>",
    {
      "enum": ["A", "B", "C"]
    }
  ]
}
```

## Interface

```ts
type Type = TypeIdentifier | List | Enum | Number | Directive | Pattern;

type TypeIdentifier = KeywordType | CSSSyntax;
type KeywordType = string;
type CSSSyntax = string;

interface List {
  token: TypeIdentifier | Enum | Number;
  separator: 'space' | 'comma';
  disallowToSurroundBySpaces?: boolean;
  allowEmpty?: boolean;
  ordered?: boolean;
  unique?: boolean;
  conflicts?: { keyword: string; with: string[] }[];
  caseInsensitive?: boolean;
  number?: 'zeroOrMore' | 'oneOrMore' | { min: number; max: number };
}

interface Enum {
  enum: string[];
  caseInsensitive?: boolean;
  disallowToSurroundBySpaces?: boolean;
  invalidValueDefault?: string;
  missingValueDefault?: string;
  provisionalDefaults?: boolean;
  sameStates?: Record<string, string[]>;
}

interface Number {
  type: 'float' | 'integer';
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
  clampable?: boolean;
}

interface Directive {
  directive: string[];
  token: Type;
  ref?: string;
}

interface Pattern {
  pattern: string;
}
```
