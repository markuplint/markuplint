# タイプAPI

タイプAPIを使うと、ルールのオプションで属性値の型を指定できます。
例えば、[`no-unknown-attr`](/docs/rules/no-unknown-attr)ルールの[`allowAttrs`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)オプションや、[`no-restricted-attr`](/docs/rules/no-restricted-attr)ルールの[`disallowAttrs`](/docs/rules/no-restricted-attr#setting-disallow-attrs-option)オプションに型を指定できます。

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

Markuplintは、次のいずれかの方法で属性の型を定義しています。

## タイプの種類

### 識別子

| 識別子                             | 主に使用されている箇所                                 | 仕様                                                                                                                                                     | サポート |
| ---------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `Any`                              | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `NoEmptyAny`                       | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `OneLineAny`                       | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `Zero`                             | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `Number`                           | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `Uint`                             | いくつかの属性                                         |                                                                                                                                                          | ✅       |
| `Int`                              | `li[value]`、`ol[start]`                               |                                                                                                                                                          | ✅       |
| `JSON`                             | いくつかのフレームワークの属性など                     |                                                                                                                                                          | ✅       |
| `XMLName`                          | <code>svg&#x7C;[attributeName]</code>ほか              | [XML](https://www.w3.org/TR/xml/#d0e804)                                                                                                                 | ✅       |
| `DOMID`                            | `id`属性ほか                                           | [WHATWG](https://momdo.github.io/html/dom.html#global-attributes:concept-id)                                                                             | ✅       |
| `FunctionBody`                     | イベントハンドラー属性                                 |                                                                                                                                                          | 🚧       |
| `Pattern`                          | `input[pattern]`                                       | [WHATWG](https://momdo.github.io/html/input.html#compiled-pattern-regular-expression)                                                                    | ✅       |
| `DateTime`                         | `time[datetime]`ほか                                   | [WHATWG](https://momdo.github.io/html/text-level-semantics.html#datetime-value)                                                                          | ✅       |
| `DateStringWithOptionalTime`       | `del[datetime]`、`ins[datetime]`                       | [WHATWG](https://momdo.github.io/html/edits.html#attr-mod-datetime)                                                                                      | ✅       |
| `DateString`                       | `type=date`の`input[value]`                            | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#dates)                                                                                   | ✅       |
| `TimeString`                       | `type=time`の`input[value]`                            | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#times)                                                                                   | ✅       |
| `MonthString`                      | `type=month`の`input[value]`                           | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#months)                                                                                  | ✅       |
| `WeekString`                       | `type=week`の`input[value]`                            | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#weeks)                                                                                   | ✅       |
| `LocalDateTimeString`              | `type=datetime-local`の`input[value]`                  | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#local-dates-and-times)                                                                   | ✅       |
| `SimpleColor`                      | `type=color`の`input[value]`                           | [WHATWG](<https://momdo.github.io/html/input.html#color-state-(type=color)>)                                                                             | ✅       |
| `Email`                            | `type=email`の`input[value]`                           | [WHATWG](https://momdo.github.io/html/input.html#valid-e-mail-address)                                                                                   | ✅       |
| `TabIndex`                         | `tabindex`属性                                         | [WHATWG](https://momdo.github.io/html/interaction.html#attr-tabindex)                                                                                    | ✅       |
| `BCP47`                            | `lang`属性ほか                                         | [RFC](https://www.rfc-editor.org/info/bcp47)                                                                                                             | ✅       |
| `URL`                              | いくつかの属性                                         | [WHATWG](https://momdo.github.io/html/urls-and-fetching.html#valid-url-potentially-surrounded-by-spaces)                                                 | ✅       |
| `NonEmptyURL`                      | `img[src]`ほか                                         | [WHATWG](https://momdo.github.io/html/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces)                                       | ✅       |
| `BaseURL`                          | `base[href]`                                           | [WHATWG](https://momdo.github.io/html/semantics.html#set-the-frozen-base-url)                                                                            | ✅       |
| `AbsoluteURL`                      | `itemtype`属性（リストとして）                         | [WHATWG](https://url.spec.whatwg.org/#syntax-url-absolute)                                                                                               | ✅       |
| `AbsoluteURLOrEmpty`               | `type=url`の`input[value]`                             | [WHATWG](<https://momdo.github.io/html/input.html#url-state-(type=url)>)                                                                                 | ✅       |
| `SRIHash`                          | `integrity`属性                                        | [W3C](https://w3c.github.io/webappsec-subresource-integrity/#integrity-metadata-description)                                                             | ✅       |
| `HashName`                         | `img[usemap]`                                          | [WHATWG](https://momdo.github.io/html/common-microsyntaxes.html#valid-hash-name-reference)                                                               | ✅       |
| `OneCodePointChar`                 | `accesskey`属性（リストとして）                        | [WHATWG](https://momdo.github.io/html/interaction.html#the-accesskey-attribute)                                                                          | ✅       |
| `CustomElementName`                | `is`属性                                               | [WHATWG](https://momdo.github.io/html/custom-elements.html#valid-custom-element-name)                                                                    | ✅       |
| ~~`BrowsingContextName`~~          | 代わりに`NavigableTargetName`を使ってください          | **廃止**                                                                                                                                                 | ✅       |
| ~~`BrowsingContextNameOrKeyword`~~ | 代わりに`NavigableTargetNameOrKeyword`を使ってください | **廃止**                                                                                                                                                 | ✅       |
| `NavigableTargetName`              | `iframe[name]`ほか                                     | [WHATWG](https://momdo.github.io/html/document-sequences.html#valid-navigable-target-name)                                                               | ✅       |
| `NavigableTargetNameOrKeyword`     | `a[target]`ほか                                        | [WHATWG](https://momdo.github.io/html/document-sequences.html#valid-navigable-target-name-or-keyword)                                                    | ✅       |
| `HTTPSchemaURL`                    | `a[ping]`ほか（リストとして）                          | [WHATWG](https://momdo.github.io/html/links.html#ping)                                                                                                   | ✅       |
| `MIMEType`                         | `embed[type]`ほか                                      | [WHATWG](https://mimesniff.spec.whatwg.org/#valid-mime-type)                                                                                             | ✅       |
| `MediaQueryList`                   | `link[media]`ほか                                      | [W3C](https://www.w3.org/TR/mediaqueries-5/#mq-features)                                                                                                 | ✅       |
| `HTTPEquivRefresh`                 | `http-equiv=refresh`の`meta[content]`                  | [WHATWG](https://momdo.github.io/html/semantics.html#attr-meta-http-equiv-refresh)                                                                       | ✅       |
| `HTTPEquivContentType`             | `http-equiv=content-type`の`meta[content]`             | [WHATWG](https://momdo.github.io/html/semantics.html#attr-meta-http-equiv-content-type)                                                                  | ✅       |
| `ContentSecurityPolicy`            | `http-equiv=content-security-policy`の`meta[content]`  | [W3C](https://www.w3.org/TR/CSP3/#framework-policy)                                                                                                      | ✅       |
| `RequiredCSP`                      | `iframe[csp]`                                          | [W3C](https://w3c.github.io/webappsec-cspee/#csp-attribute)                                                                                              | ✅       |
| `ConnectionAllowlist`              | `iframe[connectionallowlist]`                          | [WICG](https://w3c.github.io/connection-allowlists/#connection-allowlist-attribute)                                                                      | ✅       |
| `ItemProp`                         | `itemprop`属性（リストとして）                         | [WHATWG](https://momdo.github.io/html/microdata.html#names:-the-itemprop-attribute)                                                                      | ✅       |
| `Srcset`                           | `img[srcset]`ほか                                      | [WHATWG](https://momdo.github.io/html/images.html#srcset-attributes)                                                                                     | ✅       |
| `SourceSizeList`                   | `img[sizes]`ほか                                       | [WHATWG](https://momdo.github.io/html/images.html#sizes-attributes)                                                                                      | ✅       |
| `SourceSizeListWithoutAuto`        | `link[imagesizes]`                                     | [WHATWG](https://momdo.github.io/html/images.html#sizes-attributes)                                                                                      | ✅       |
| `IconSize`                         | `link[sizes]`（リストとして）                          | [WHATWG](https://momdo.github.io/html/semantics.html#attr-link-sizes)                                                                                    | ✅       |
| `AutoComplete`                     | `input[autocomplete]`ほか                              | [WHATWG](https://momdo.github.io/html/form-control-infrastructure.html#attr-fe-autocomplete)                                                             | ✅       |
| `AutoCompleteNoWebauthn`           | `select[autocomplete]`                                 | [WHATWG](https://momdo.github.io/html/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                                                    | ✅       |
| `AutoCompleteAnchorMantle`         | `type=hidden`の`input[autocomplete]`                   | [WHATWG](https://momdo.github.io/html/form-control-infrastructure.html#autofill-anchor-mantle)                                                           | ✅       |
| `Accept`                           | `input[accept]`                                        | [WHATWG](https://momdo.github.io/html/input.html#attr-input-accept)                                                                                      | ✅       |
| `SerializedPermissionsPolicy`      | `fencedframe[allow]`, `iframe[allow]`                  | [W3C](https://w3c.github.io/webappsec-permissions-policy/#serialized-permissions-policy)                                                                 | ✅       |
| `LinkTypeForLinkElement`           | `link[rel]`                                            | [WHATWG](https://momdo.github.io/html/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values)                            | ✅       |
| `LinkTypeForLinkElementInBody`     | `<body>`内の`link[rel]`                                | [WHATWG](https://momdo.github.io/html/links.html#body-ok) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions)   | ✅       |
| `LinkTypeForAnchorAndAreaElement`  | `a[rel]`、`area[rel]`                                  | [WHATWG](https://momdo.github.io/html/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions) | ✅       |
| `LinkTypeForFormElement`           | `form[rel]`                                            | [WHATWG](https://momdo.github.io/html/links.html#linkTypes) [microformats](https://microformats.org/wiki/existing-rel-values#HTML5_link_type_extensions) | ✅       |
| `ValidCustomCommand`               | `button[command]`                                      | [WHATWG](https://momdo.github.io/html/form-elements.html#attr-button-command-custom)                                                                     | ✅       |
| `<css-declaration-list>`           | `style`属性                                            | [CSS](https://drafts.csswg.org/css-style-attr/#syntax)                                                                                                   | ✅       |
| `<class-list>`                     | `class`属性                                            | [SVG](https://www.w3.org/TR/SVG/styling.html#ClassAttribute)                                                                                             | ✅       |
| `<svg-font-size>`                  | SVGのいくつかの属性                                    | [CSS](https://drafts.csswg.org/css-fonts-5/#descdef-font-face-font-size)                                                                                 | 🚧       |
| `<svg-font-size-adjust>`           | SVGのいくつかの属性                                    | [CSS](https://drafts.csswg.org/css-fonts-5/#propdef-font-size-adjust)                                                                                    | 🚧       |
| `<'color-profile'>`                | SVGのいくつかの属性                                    | [SVG](https://www.w3.org/TR/SVG11/color.html#ColorProfileProperty)                                                                                       | 🚧       |
| `<'color-rendering'>`              | SVGのいくつかの属性                                    | [SVG](https://www.w3.org/TR/SVG11/painting.html#ColorRenderingProperty)                                                                                  | 🚧       |
| `<'enable-background'>`            | SVGのいくつかの属性                                    | [SVG](https://www.w3.org/TR/SVG11/filters.html#EnableBackgroundProperty)                                                                                 | 🚧       |
| `<list-of-svg-feature-string>`     | SVGのいくつかの属性                                    | [SVG](https://www.w3.org/TR/SVG11/feature.html)                                                                                                          | 🚧       |
| `<animatable-value>`               | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#FromAttribute)                                                                                       | 🚧       |
| `<begin-value-list>`               | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax)                                                                                | ✅       |
| `<end-value-list>`                 | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax)                                                                                  | ✅       |
| `<list-of-value>`                  | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute)                                                                                     | ✅       |
| `<clock-value>`                    | SVGのいくつかの属性                                    | [SMIL](https://www.w3.org/TR/2001/REC-smil-animation-20010904/#Timing-ClockValueSyntax)                                                                  | ✅       |
| `<positive-clock-value>`           | SVGの`dur`ほか                                         | [SVG](https://w3c.github.io/svgwg/specs/animations/#DurAttribute)                                                                                        | ✅       |
| `<positive-number>`                | SVGの`repeatCount`                                     | [SVG](https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute)                                                                                | ✅       |
| `<color-matrix>`                   | SVGのいくつかの属性                                    | [W3C](https://drafts.csswg.org/filter-effects-1/#element-attrdef-fecolormatrix-values)                                                                   | ✅       |
| `<dasharray>`                      | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDasharrayProperty)                                                                      | ✅       |
| `<key-points>`                     | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeyPointsAttribute)                                                                                  | ✅       |
| `<key-splines>`                    | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeySplinesAttribute)                                                                                 | ✅       |
| `<key-times>`                      | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#KeyTimesAttribute)                                                                                   | ✅       |
| `<system-language>`                | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute)                                                                        | ✅       |
| `<origin>`                         | SVGのいくつかの属性                                    | [SMIL](https://www.w3.org/TR/2001/REC-smil-animation-20010904/#MotionOriginAttribute)                                                                    | ✅       |
| `<svg-path>`                       | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/paths.html#PathDataBNF)                                                                                     | 🚧       |
| `<points>`                         | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/shapes.html#DataTypePoints)                                                                                 | ✅       |
| `<preserve-aspect-ratio>`          | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/coords.html#PreserveAspectRatioAttribute)                                                                   | ✅       |
| `<view-box>`                       | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/coords.html#ViewBoxAttribute)                                                                               | ✅       |
| `<rotate>`                         | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/specs/animations/#RotateAttribute)                                                                                     | ✅       |
| `<text-coordinate>`                | SVGのいくつかの属性                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/text.html#TSpanAttributes)                                                                                  | ✅       |
| `<list-of-lengths>`                | SVGのいくつかの属性                                    |                                                                                                                                                          | ✅       |
| `<list-of-numbers>`                | SVGのいくつかの属性                                    |                                                                                                                                                          | ✅       |
| `<list-of-percentages>`            | SVGのいくつかの属性                                    |                                                                                                                                                          | ✅       |
| `<non-negative-number>`            | SVGの`pathLength`                                      | [SVG](https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute)                                                                             | ✅       |
| `<non-negative-svg-length>`        | SVGのいくつかの属性（0以上）                           | [SVG](https://w3c.github.io/svgwg/svg2-draft/geometry.html#R)                                                                                            | ✅       |
| `<number-optional-number>`         | SVGのいくつかの属性                                    |                                                                                                                                                          | ✅       |
| `<svg-stroke-dasharray>`           | SVGの`stroke-dasharray`                                | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing)                                                                                | ✅       |
| `<svg-stroke-width>`               | SVGの`stroke-width`                                    | [SVG](https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth)                                                                                  | ✅       |

[CSSTree](https://github.com/csstree/csstree)が定義している型も使えます。

:::caution

識別子は、省略せずに**全体を**文字列として指定する必要があります。

例えば、`<'color-profile'>`の場合、次のように指定します。

```json
{
  "value": "<'color-profile'>"
}
```

`<`、`>`、`'`も必要です。

:::

### リスト型

- トークンの型を指定します
- 区切り文字を`space`または`comma`で指定します
- 任意に、一意性を必要とするかどうかを指定します
- 任意に、同時に指定してはならないキーワードを指定します（`conflicts`）。`with`のいずれかのキーワードがあるとき、`keyword`は指定できません。報告されるのは`keyword`です。大文字・小文字を区別するリストでない限り、ASCIIの大文字・小文字を区別せずに比較します
- 任意に、順序付きのリストかどうかを指定します（`ordered`）。順序は検証されません
- 任意に、大文字・小文字を区別するかどうかを指定します
- 任意に、空でもよいかどうかを指定します（`allowEmpty`）。デフォルトは`true`です。`number`が1個以上の項目を求める場合は`false`です
- 任意に、項目数を指定します（`number`）。値は`"zeroOrMore"`、`"oneOrMore"`、または`min`と`max`（どちらもその数を含む）を持つオブジェクトです。`min`が`max`より大きいと、どの値もマッチしません。`allowEmpty`に`true`を指定すると、空のリストか、その項目数のリストが有効になります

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

### 列挙型

- 値のリストを指定します
- 任意に、大文字・小文字を区別するかどうかを指定します
- 任意に、値が無効な場合の状態（無効値のデフォルト）を指定します
- 任意に、属性がない場合の状態（欠損値のデフォルト）を指定します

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

### 数値型

- `float`または`integer`のどちらかの型を指定します
- 任意に、下限を指定します（その値より大きい、またはその値以上）
- 任意に、上限を指定します（その値より小さい、またはその値以下）
- 任意に、範囲外の数値を範囲内に丸められるかどうかを指定します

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

### ディレクティブ型

属性値をディレクティブとトークンに分け、それぞれを検証します。値の中の部分ごとに規則が異なる属性に使います。

- ディレクティブ接辞の配列を指定します
  - 文字列は、接頭辞として評価されます
  - 複雑なディレクティブが必要な場合、正規表現を指定します
  - 接尾辞を持つディレクティブが必要な場合、名前付きグループ`token`を含む正規表現を指定します
- トークンの型を指定します
- 任意に、参照URLを指定します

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

### パターン型

`/regex/flags`形式の正規表現か、値と完全に一致する文字列を指定します。

```json
{
  "value": {
    "pattern": "/^[a-z]+$/"
  }
}
```

### 複数型

複数の型を配列で指定できます。値がどれか1つに一致すれば有効です（**OR**条件）。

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

## インターフェイス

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
