---
sidebar_position: 1
title: 'invalid-attr'
---

# `invalid-attr`

v5では、このルールは4つに分割されました。v4で使えたオプションの形式のうち、いくつかはv5では使えません。

| 新しいルール            | 検査内容                                     |
| ----------------------- | -------------------------------------------- |
| `no-unknown-attr`       | 仕様にない属性名                             |
| `no-disallowed-attr`    | 仕様にあるが、その場所では許可されない属性名 |
| `no-invalid-attr-value` | 値の型・文法                                 |
| `no-restricted-attr`    | ユーザーが指定した`disallowAttrs`だけ        |

仕様に基づいて検査する3つのルールは、`aria-*`と`role`を対象にしません。これらはARIAのルールが検査します。

| 旧オプション                       | 移行先のルール                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `allowAttrs`                       | `no-unknown-attr`、`no-disallowed-attr`、`no-invalid-attr-value`                 |
| `ignoreAttrNamePrefix`             | `no-unknown-attr`、`no-disallowed-attr`                                          |
| `allowToAddPropertiesForPretender` | `no-unknown-attr`                                                                |
| `disallowAttrs`                    | `no-restricted-attr`（オプションが設定されていた場合だけ、エイリアスに含まれる） |

`invalid-attr`は、v6まではエイリアスとして使え、非推奨の警告が出ます。[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照してください。

## `{ type: X }`ラッパーの廃止 {#-type-x--wrapper-removed}

v4の`ValueRule`では`{ type: AttributeType }`と書けました。v5の`allowAttrs`では、型名（またはパターン）を`value`に直接書きます。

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

新しいルールでは、オブジェクト形式の`allowAttrs` / `disallowAttrs`は非推奨です。配列形式を使ってください。

旧`attrs`オプションは削除されました。`allowAttrs` / `disallowAttrs`を使ってください。

## v5で新たに検出される値 {#newly-flagged-values-in-v5}

:::info[動作の変更（設定の変更は不要）]
v5は、v4がどんな値でも受け付けていた（`Any`）属性の一部で、値を検査するようになりました。設定を変えずにv5へ上げても、次のようなマークアップで、v4では出なかった違反が報告されることがあります。

ルールの分割に伴い、CIの出力の`ruleId`も変わります。次の違反の多くは`no-invalid-attr-value`が報告します。条件付きで許可される属性が条件を満たさない場合は`no-disallowed-attr`、属性がない場合は`require-attr`が報告します。
:::

各行に、検査を導入したIssueと、根拠となる仕様のセクションへのリンクがあります。新しい違反が誤りだと思った場合は、まずリンク先のIssueを確認してください。いくつかの検査については、nu-validatorが仕様より厳しい事例を、仕様の引用とともに`excluded-ids.json`に記録しています。

| 対象領域                                                                              | v5で失敗する例                                                                                             | Issue                                                         | 仕様                                                                                                                                     |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `type`に応じた`input[value]`                                                          | `<input type="color" value="ff0000">`                                                                      | [#3598](https://github.com/markuplint/markuplint/issues/3598) | [HTML LS: input要素](https://momdo.github.io/html/input.html#the-input-element)                                                          |
| `rel`に応じた`link[as]`                                                               | `<link rel="preload" as="audio">`                                                                          | [#3189](https://github.com/markuplint/markuplint/issues/3189) | [HTML LS: link要素](https://momdo.github.io/html/semantics.html#attr-link-as)                                                            |
| `img[role]` + `alt=""`                                                                | `<img role="presentation" alt="">`                                                                         | [#3641](https://github.com/markuplint/markuplint/issues/3641) | [ARIA in HTML: img](https://www.w3.org/TR/html-aria/#el-img)                                                                             |
| URL内の禁止コードポイント                                                             | `<a href="http://example.com/&#x0B;">`                                                                     | [#3629](https://github.com/markuplint/markuplint/issues/3629) | [URL LS: URL code points](https://url.spec.whatwg.org/#url-code-points)                                                                  |
| `http-equiv`に応じた`meta[content]`（`refresh` / `content-type` / `x-ua-compatible`） | `<meta http-equiv="refresh" content="garbage">`<br />`<meta http-equiv="X-UA-Compatible" content="IE=10">` | [#3734](https://github.com/markuplint/markuplint/issues/3734) | [HTML LS: meta `http-equiv`](https://momdo.github.io/html/semantics.html#attr-meta-http-equiv)                                           |
| `media=`をMQL5の文法で厳密に検査                                                      | `<link media="screen and (color: 1em)">`                                                                   | [#3850](https://github.com/markuplint/markuplint/issues/3850) | [Media Queries Level 5 §2.4](https://www.w3.org/TR/mediaqueries-5/#mq-features)                                                          |
| URL型の属性をURL LSで厳密に検査                                                       | `<a href="http://user:pass@example.com">`                                                                  | [#3848](https://github.com/markuplint/markuplint/issues/3848) | [URL LS: URL parsing](https://url.spec.whatwg.org/#url-parsing)                                                                          |
| メディアの`src`は空にできない                                                         | `<img src="">`                                                                                             | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: valid non-empty URL](https://momdo.github.io/html/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces) |
| `<base href>`をURL LSで厳密に検査                                                     | `<base href="http://user@example.com/">`                                                                   | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: set the frozen base URL](https://momdo.github.io/html/semantics.html#set-the-frozen-base-url)                                  |
| `<input type=url value>`は絶対URLが必要                                               | `<input type="url" value="/relative">`                                                                     | [#3868](https://github.com/markuplint/markuplint/issues/3868) | [HTML LS: URL state](<https://momdo.github.io/html/input.html#url-state-(type=url)>)                                                     |
| フォーム送信先のURLは空にできない                                                     | `<form action="">`                                                                                         | —                                                             | [HTML LS: valid non-empty URL](https://momdo.github.io/html/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces) |
| `<video poster>`は空にできない                                                        | `<video poster="" src="movie.mp4">`                                                                        | —                                                             | [HTML LS: `video` `poster`](https://momdo.github.io/html/media.html#attr-video-poster)                                                   |
| `<base>`にはhrefかtargetが必要                                                        | `<base>`                                                                                                   | —                                                             | [HTML LS: the `base` element](https://momdo.github.io/html/semantics.html#the-base-element)                                              |
| `<input type=image>`にはaltが必要                                                     | `<input type="image" src="b.png">`                                                                         | —                                                             | [HTML LS: input image button](<https://momdo.github.io/html/input.html#image-button-state-(type=image)>)                                 |
| `autocomplete=webauthn`は単独で指定できない                                           | `<input autocomplete="webauthn">`                                                                          | —                                                             | [HTML LS: `webauthn` token](https://momdo.github.io/html/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                 |
| `<select autocomplete>`に`webauthn`は指定できない                                     | `<select autocomplete="section-a billing work tel-country-code webauthn">`                                 | —                                                             | [HTML LS: `webauthn` token](https://momdo.github.io/html/form-control-infrastructure.html#attr-fe-autocomplete-webauthn)                 |
| `<input type=hidden autocomplete>`に`on` / `off`は指定できない                        | `<input type="hidden" autocomplete="on">`                                                                  | —                                                             | [HTML LS: autofill anchor mantle](https://momdo.github.io/html/form-control-infrastructure.html#autofill-anchor-mantle)                  |
| `input[name="isindex"]`は指定できない                                                 | `<input type="text" name="isindex">`                                                                       | —                                                             | [HTML LS: the `name` attribute](https://momdo.github.io/html/form-control-infrastructure.html#attr-fe-name)                              |
| `srcset`の記述子は重複できない                                                        | `<img srcset="a 1x, b 1x">`                                                                                | —                                                             | [HTML LS: `srcset` attributes](https://momdo.github.io/html/images.html#srcset-attributes)                                               |
| `link[disabled]`はstylesheetだけに指定できる                                          | `<link rel="icon" href="x" disabled>`                                                                      | —                                                             | [HTML LS: `link[disabled]`](https://momdo.github.io/html/semantics.html#attr-link-disabled)                                              |
| `rel="alternate stylesheet"`にはtitleが必要                                           | `<link rel="alternate stylesheet" href="x">`                                                               | —                                                             | [HTML LS: alternate stylesheet](https://momdo.github.io/html/links.html#link-type-stylesheet)                                            |
| `lang` / `hreflang`をIANAレジストリと照合                                             | `<html lang="zzz">`                                                                                        | [#3829](https://github.com/markuplint/markuplint/issues/3829) | [RFC 5646 §2.2.9](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9)                                                             |

### URL型の属性（`href`、`src`、`action`、`cite`、`itemid`、`itemtype`など）で新たに違反となるパターン {#patterns-now-flagged-on-url-typed-attributes-href-src-action-cite-itemid-itemtype-}

`URL`型の検査で、`new URL()`が何も通知せずに補正するURL Living Standardの検証エラー（validation error）を検出するようになりました。次のパターンはv4では許容されていましたが、v5では`no-invalid-attr-value`が違反として報告します。

- `invalid-credentials`（[URL LS §1.1](https://url.spec.whatwg.org/#invalid-credentials)）：`<a href="http://user:pass@example.com">`、`<a href="//user@example.com">`など。`<a href="http://@example.com">`も、ユーザー情報は空ですが`@`があるため違反です。URLからユーザー情報を取り除いてください。
- `special-scheme-missing-following-solidus`（[URL LS](https://url.spec.whatwg.org/#special-scheme-missing-following-solidus)）：`<a href="http:foo">`、`<a href="https:/foo">`、`<a href="ftp:bar">`など。スペシャルスキームのURLには`scheme://`が必要です。
- `file-scheme-missing-following-solidus`（[URL LS](https://url.spec.whatwg.org/#special-scheme-missing-following-solidus)）：`<a href="file:foo">`、`<a href="file:/foo">`、`<a href="file:">`など。スラッシュを3つ付けた`file:///path`の形式で書いてください。
- `invalid-reverse-solidus`（[URL LS](https://url.spec.whatwg.org/#invalid-reverse-solidus)）：`<a href="http://example.com\foo">`、`<a href="/foo\bar">`など。URL LSは、スペシャルスキームのURLの`\`を`/`に変換しますが、検証エラーとして報告します。スペシャルスキーム以外（`data:`、`mailto:`）では、`\`は不透明なパス（opaque path）の一部なので、引き続き使えます。
- `file-invalid-Windows-drive-letter-host`（[URL LS](https://url.spec.whatwg.org/#file-invalid-windows-drive-letter-host)）：`<a href="file://C:/foo">`、`<a href="file://C|/foo">`など。`file:`のURLのホストを、Windowsのドライブ文字にはできません。スラッシュを3つ付けた`file:///C:/foo`の形式で書いてください。
- URLコードポイントではない文字（[URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit)、[URL code points](https://url.spec.whatwg.org/#url-code-points)）：`<a href="http://example.com/a|b">`、`<a href="file:///C|/foo">`、`<a href="/search?q={x}">`、古い形式のGoogle FontsのURL`?family=Roboto:400|Open+Sans`など。
  - 報告するのは、スペシャルスキームのURL、相対URL、`scheme://`形式のURLのパス・クエリ・フラグメントに含まれる`"`、`<`、`>`、`^`、`` ` ``、`{`、`|`、`}`です。パーセントエンコード（`%7C`）してください。プレーンなHTMLに書かれたテンプレートのプレースホルダー（`/a/{{x}}`）も報告します。
  - コードとして書かれた値（JSXの`href={…}`、Vueの`:href`）と、スペシャルスキーム以外で`//`のないURL（`data:`、`javascript:`）の内容は検査しません。
- 複数の`#`（[URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit)のフラグメントの状態）：`<a href="http://example.com/#a#b">`など。2つ目の`#`はURLパーサーがパーセントエンコードしますが、URLの記述の文法では許されません。2つ目の`#`を`%23`にパーセントエンコードするか、削除してください。
- IPv6ホスト以外の角かっこ（[URL LS: invalid-URL-unit](https://url.spec.whatwg.org/#invalid-url-unit)）：`<a href="[61:24:74]:98">`（IPv6のような角かっこを含む相対URL）、`<a href="http://example.com/path[a]">`など。`[`と`]`はURLコードポイントではありません。使えるのはIPv6ホスト（`http://[::1]/`）だけです。
- `,`のない`data:` URL（[RFC 2397](https://datatracker.ietf.org/doc/html/rfc2397)）：`<a href="data:">`、`<a href="data:/example.com/">`など。データの前に必須の`,`を追加してください。

### メディアの`src`、`<base href>`、`<input type=url value>`で新たに違反となるパターン {#patterns-now-flagged-on-media-src-base-href-and-input-typeurl-value}

上記のURLの検査に加えて、v5では次の属性の検査が厳しくなりました。

- `<audio src>`、`<embed src>`、`<iframe src>`、`<img src>`、`<input type=image src>`、`<script src>`、`<source src>`、`<track src>`、`<video src>`は`NonEmptyURL`型になり、空の値と空白だけの値を受け付けなくなりました。HTML LS §4.8は、これらを「valid non-empty URL potentially surrounded by spaces」と定義しています。
- `<form action>`、`<button formaction>`、`<input formaction>`、`<object data>`、`<link href>`、`<video poster>`も`NonEmptyURL`型になりました。仕様ではいずれも「valid non-empty URL potentially surrounded by spaces」と定義されていますが、v4では空の値も許容する`URL`型でした。空の値と空白だけの値は、`no-invalid-attr-value`が報告します。
- `<base>`には`href`と`target`の少なくとも一方が必要です（HTML LS §4.2.3）。属性のない`<base>`はv4では報告されませんでしたが、v5では`require-attr`が報告します。どちらかの属性を追加してください。
- `<input type="image">`には`alt`属性が必要です（HTML LS §4.10.5.1.18）。`alt`がない場合、`require-attr`が報告します。
- `autocomplete="webauthn"`は単独では指定できません（HTML LS §4.10.18.7）。仕様では、`webauthn`トークンはほかのトークンと一緒に指定しなければなりません。`<input autocomplete="webauthn">`は違反になりますが、`autocomplete="name webauthn"`のような組み合わせは引き続き有効です。
- `<select autocomplete>`に`webauthn`トークンは指定できません（HTML LS §attr-fe-autocomplete-webauthn）。仕様で`webauthn`を指定できるのは`<input>`と`<textarea>`だけです（「webauthn is only valid for input and textarea elements」）。`autocomplete`の末尾が`webauthn`の`<select>`（例：`autocomplete="section-a billing work tel-country-code webauthn"`）は、`webauthn`トークンの位置で`no-invalid-attr-value`の違反になります。`webauthn`を除いた同じ値は、`<select>`でも引き続き有効です。`<textarea>`と、`hidden`以外の`<input>`には影響しません。
- `<input type="hidden">`の`autocomplete`に`on` / `off`は指定できません（HTML LS §autofill-anchor-mantle）。この場合の`autocomplete`は、仕様でautofill anchor mantleと呼ばれる役割になり、値は自動入力の詳細トークンだけをスペースで区切ったものに限られます。`on`と`off`は使えません。具体的なフィールド名（`autocomplete="transaction-currency"`など）に変えるか、属性を削除してください。ほかの`<input>`では、引き続き`on` / `off`を指定できます。
- `<input name="isindex">`は指定できません（HTML LS §4.10.18.2）。廃止された`<isindex>`要素が削除されたあとも、`isindex`という値は予約されています。仕様と同じく、大文字と小文字を区別して検査します。
- `srcset`の記述子は重複できません（HTML LS §4.8.4.4.1）。仕様では、記述子が重複した画像候補文字列は無効です。`Srcset`型の検査で、画素密度の重複（`1x, 1x`や、`1x`と記述子の省略の組み合わせ。省略は1xを意味します）と、幅の重複（`480w, 480w`）を拒否するようになりました。記述子は数値として比較するため、`1x, 1.0x`も重複になります。
- `<link disabled>`は`rel="stylesheet"`の場合だけ有効です（HTML LS §4.6.7.18）。仕様で`disabled`属性を指定できるのは、`rel`属性に`stylesheet`キーワードを含む`link`要素だけです。`<link rel="icon" disabled>`は、属性そのものは仕様にありますが、この条件を満たさないため、`no-disallowed-attr`の違反になります。
- `<link rel="alternate stylesheet">`には空でない`title`が必要です（HTML LS §4.6.7.4）。仕様では、`rel`に`alternate`と`stylesheet`の両方が含まれる場合、空でない値を持つ`title`属性が必須です。`title`がない場合は`require-attr`、空の場合（`title=""`）は`no-invalid-attr-value`が報告します。
- `<base href>`は、URLとして全体を検査するようになりました。v4で禁止していたのは`data:`と`javascript:`のスキームだけでした。この2つはv5でも禁止しています。
- `<input type="url" value>`に指定できるのは、絶対URLか空の値だけになりました（HTML LS §4.10.5.1.7「if specified and not empty」）。相対URLは指定できません。`https://…`から始まる完全なURLを書くか、空にしてください。

:::note[nu-validatorより厳しい検査]
`<base href>`は、Node.jsの`URL.canParse`で検査するようになりました。その影響で、IPv4アドレスの形をしていて最後のオクテットが255を超えるホスト（例：`<base href="http://192.168.0.257/">`）を、Markuplintは違反として報告します。URL LSでも、このようなホストは[IPv4パーサーの失敗](https://url.spec.whatwg.org/#concept-ipv4-parser)と定められていますが、nu-validatorは許容します。
:::

### 言語タグをIANAレジストリと照合（`lang`、`hreflang`、`srclang`など） {#language-tags-validated-against-the-iana-registry-lang-hreflang-srclang-}

HTML LSは、`lang`属性の値を[「valid BCP 47 language tag」](https://momdo.github.io/html/dom.html#the-lang-and-xml:lang-attributes)と規定しています。[RFC 5646 §2.2.9](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9)は、「valid」を「Either the tag is in the list of grandfathered tags or all of its primary language, extended language, script, region, and variant subtags appear in the IANA Language Subtag Registry as of the particular registry date」と定義しています。

v4は構文（well-formedであること）だけを検査していました。v5は、各サブタグを[IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry)とも照合します。レジストリのデータはnpmパッケージの[`language-subtag-registry`](https://www.npmjs.com/package/language-subtag-registry)から取得するため、この依存パッケージを更新するとデータも更新されます。

対象は、`BCP47`型のすべての属性です。`lang` / `xml:lang`（HTMLとSVG）、`hreflang`、`<track srclang>`、SVGの`systemLanguage`が当てはまります。

新たに違反となるものは次のとおりです。

- 未登録の基本言語サブタグ：`lang="zzz"`など。`zzz`は、ISO 639にもIANAレジストリにもありません。
- 未登録の拡張言語サブタグ：`lang="bat-smg"`など。`smg`（サモギティア語）は基本言語サブタグで、拡張言語サブタグとしては登録されていません。`lang="sgs"`と書いてください。
- 未登録の文字体系・地域・変種サブタグ：`en-Qzzz`、`en-Zzzz-ZY`など。
- 変種サブタグの重複（`de-DE-1901-1901`）と、シングルトン（拡張）サブタグの重複（`en-a-bbb-a-ccc`）。RFC 5646 §2.2.9が定める、有効であるための残りの条件です。

次のものは引き続き有効です。

- Grandfatheredタグ。現在の置き換え先があるもの（`i-klingon`）も、ないもの（`i-default`）も有効です。
- 非推奨のサブタグ（`lang="mo"`）。登録は残っていて、RFC 5646は有効かどうかの判定で非推奨を区別しません。nu-validatorは警告だけを出し、Markuplintは報告しません。
- 私用のタグとサブタグ：`x-default`、`qaa`、`en-Qaaa`、`en-XA`（レジストリの`qaa..qtz` / `qaaa..qabx` / `qm..qz` / `xa..xz`の範囲）。
- 拡張シーケンス（`en-u-ca-gregory`）。拡張サブタグはそれぞれのRFCで規定されていて、RFC 5646 §2.2.9はその検査を、有効性（validity）より厳しい別の適合クラスとしています。

### `media=`で新たに違反となるパターン {#patterns-now-flagged-on-media}

`link`、`style`、`source`、`svg|style`の`media`属性は、専用の`MediaQueryList`型で検査するようになりました。v4では汎用の`<media-query-list>`として検査していたため、次のパターンを許容していました。v5では`no-invalid-attr-value`が違反として報告します。

- 非推奨のメディア種別（MQL5 §2.3）：`<link media="aural">`、`<link media="tv">`、`<link media="projection">`、`<link media="handheld">`、`<link media="braille">`、`<link media="embossed">`、`<link media="speech">`、`<link media="tty">`。`screen` / `print` / `all`に置き換えるか、メディア特性のクエリを使ってください。
- 非推奨のメディア特性（MQL4）：`(device-width: ...)`、`(device-height: ...)`、`(device-aspect-ratio: ...)`と、それぞれの`min-` / `max-`付きの特性。代わりに`(width: ...)` / `(height: ...)` / `(aspect-ratio: ...)`を使ってください。
- 型の合わない特性の値（MQL5 §2.4）：`(min-width: 400)`（長さに単位がない）、`(min-width: 400dpi)`（長さの特性に解像度の単位）、`(color: 1em)`（整数の特性に長さの単位）、`(resolution: 96)`（解像度に単位がない）。
- `<ratio>`の特性の負の比率（CSS Valuesの`<ratio>`は`<number [0,∞]>`）：`(aspect-ratio: -1/1)`、`(aspect-ratio: 1/-1)`。`(color: -1)`のような負の`<integer>`と、`(aspect-ratio: 0/1)`のような縮退した比率は有効です。範囲型の特性は、負の範囲では偽になるだけで、負の値も受け付けます。

### `media=`と`sizes=`の不正なメディア条件（`<general-enclosed>`の拒否） {#malformed-media-conditions-on-media-and-sizes-general-enclosed-rejection}

[Media Queries Level 5 §3](https://www.w3.org/TR/mediaqueries-5/#typedef-general-enclosed)は、制作者のスタイルシートで`<general-enclosed>`を使うことを禁止しています。`<general-enclosed>`は、将来追加される構文を古いユーザーエージェントが解析できるようにするためだけに存在します。v4は、`<general-enclosed>`だけにマッチする`<media-condition>`を許容していました。css-treeの文法がこれを許容するためです。v5では`no-invalid-attr-value`が違反として報告します。

`link`、`style`、`source`、`svg|style`の`media=`と、`img`、`source`の`sizes=`で、次のものが新たに報告されます。

- `(min-width:)`：コロンのあとに値がありません。
- `(123)`：`<ident>`が必要な位置に数値があります。
- そのほか、`<media-feature>`の文法に合わず、`<general-enclosed>`だけにマッチする`(...)`。

特性名が未知でも、`(<ident>: <value>)`の形が正しければ（例：`(-webkit-min-device-pixel-ratio: 2)`、`(future-feature: 42)`）、これまでどおり許容します。そのため、将来メディアクエリに追加される特性が違反になることはありません。

`sizes=`の`<source-size-value>`に含まれるCSS関数（`clamp(...)`、`min(...)`、`max(...)`、`calc(...)`、`env(...)`）は検査しません。関数の引数はメディア条件ではないためです。

これらの検査は、設定を変えなくても実行されます。個別には無効にできません。問題がある場合は、該当するマークアップと仕様の段落を添えて[Issueを作成](https://github.com/markuplint/markuplint/issues/new?template=bug_report.md)してください。仕様の解釈に誤りがあった場合は、検査を取り消すか、範囲を狭めます。

### 上記以外の追加パターン {#additional-patterns-not-covered-above}

RC期間中に、同じルールの検査が次の領域でも厳しくなりました。こちらも設定の変更は不要です。

| 対象領域                                                                             | v5で失敗する例                                                                                  | Issue                                                         | 仕様                                                                                                                 |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `script`の属性を指定できる条件                                                       | `<script type="module" defer src="a.js">`、`<script blocking="render">`（`src`なし）            | —                                                             | [HTML LS §4.12.1](https://momdo.github.io/html/scripting.html#attr-script-defer)                                     |
| `meta[http-equiv=content-type]`は`charset=utf-8`そのものが必要                       | `<meta http-equiv="Content-Type" content="text/html; charset=Shift_JIS">`                       | —                                                             | [HTML LS: encoding declaration state](https://momdo.github.io/html/semantics.html#attr-meta-http-equiv-content-type) |
| `meta[http-equiv=content-security-policy]`をCSP3の文法で検査                         | `<meta http-equiv="Content-Security-Policy" content="not a policy">`                            | [#3942](https://github.com/markuplint/markuplint/issues/3942) | [CSP Level 3](https://www.w3.org/TR/CSP3/)                                                                           |
| `bdo[dir]`は`auto`を指定できず、必須になった                                         | `<bdo dir="auto">`、`<bdo>`（`dir`なし）                                                        | —                                                             | [HTML LS: bdo要素](https://momdo.github.io/html/text-level-semantics.html#the-bdo-element)                           |
| `usemap="#"`（空のフラグメント）                                                     | `<img usemap="#">`                                                                              | [#3945](https://github.com/markuplint/markuplint/issues/3945) | [HTML LS: HashName reference](https://momdo.github.io/html/common-microsyntaxes.html#valid-hash-name-reference)      |
| `itemid` / `itemtype`は`itemscope`が必要                                             | `<div itemid="https://example.com/item">`（`itemscope`なし）                                    | [#3733](https://github.com/markuplint/markuplint/issues/3733) | [HTML LS §5.2.2](https://momdo.github.io/html/microdata.html#attr-itemid)                                            |
| `input`の`min` / `max`はtypeに合った書式が必要、`progress[max]`は0より大きい値が必要 | `<input type="date" min="not-a-date">`、`<input type="number" min="abc">`、`<progress max="0">` | —                                                             | [HTML LS §4.10.5](https://momdo.github.io/html/input.html#the-input-element)                                         |
| `source[sizes]`は`srcset`が必要                                                      | `<source sizes="100vw">`（`srcset`なし）                                                        | —                                                             | [HTML LS: source要素](https://momdo.github.io/html/embedded-content.html#attr-source-sizes)                          |
