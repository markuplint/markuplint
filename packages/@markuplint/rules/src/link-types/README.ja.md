---
id: link-types
description: '`rel`属性のリンクタイプキーワードをWHATWG標準に照らして検証します。'
---

# `link-types`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`<link>`、`<a>`、`<area>`、`<form>`要素の`rel`属性のリンクタイプキーワードを[WHATWG標準](https://momdo.github.io/html/links.html#linkTypes)に照らして検証します。

このルールは以下をチェックします。

- キーワードが特定の要素で許可されているかどうか（例: `bookmark`は`<a>`では許可されているが、`<link>`では許可されていない）
- `<body>`内の`<link>`要素が[body-ok](https://momdo.github.io/html/links.html#body-ok)のキーワードだけを使っているかどうか
- キーワードがMicroformatsレジストリで[廃止、却下、または非HTML](https://microformats.org/wiki/existing-rel-values)とされているかどうか

HTML Standardへの提案が検討中の間、その提案が追加するキーワード（[DOM Localization](https://github.com/whatwg/proposal-dom-localization)の`messages`）は、`allowMicroformats`の値にかかわらず、WHATWG標準のキーワードと同じようにチェックします。[`no-experimental-features`](/docs/rules/no-experimental-features)ルールは、このキーワードを実験的なものとして報告します。

:::note

`no-invalid-attr-value`ルールも型の検査の一部として`rel`属性値を検証しますが、キーワードがbody-okかどうかはチェックせず、Microformatsキーワードを常に許可します。`link-types`ルールは、body-okかどうかをチェックし、Microformatsキーワードを制限でき、エラーメッセージもより詳細です。両方のルールを併用できます。

:::

❌ 間違ったコード例

```html
<!-- "bookmark"は<link>では許可されていない -->
<link rel="bookmark" />

<!-- "canonical"はbody-okではないため、<body>内では許可されていない -->
<html>
  <head></head>
  <body>
    <link rel="canonical" href="https://example.com/" />
  </body>
</html>

<!-- "stylesheet"は<a>では許可されていない -->
<a rel="stylesheet" href="/style.css">link</a>
```

✅ 正しいコード例

```html
<link rel="stylesheet" href="/style.css" />
<link rel="canonical" href="https://example.com/" />
<a rel="noopener noreferrer" href="https://example.com/">link</a>
<form rel="nofollow" action="/submit"></form>
```

---

## 設定例

### `allowMicroformats`

型: `boolean | string[]`
デフォルト: `true`

WHATWG標準キーワードに加えて、[Microformats](https://microformats.org/wiki/existing-rel-values)のリンクタイプキーワードを許可するかどうかを指定します。Microformatsキーワードのリストは[microformats.org wiki](https://microformats.org/wiki/existing-rel-values)の登録済みキーワードに基づいています。

デフォルトは`true`です。[HTML Living Standard §4.6.8 the rel attribute](https://momdo.github.io/html/links.html#linkTypes)は、適合性チェッカーに対しmicroformats wikiに登録されたキーワード（proposedまたはratified）を仕様への拡張として受け入れるよう求めています。これらを拒否すると、チェッカー自体が仕様に適合しなくなります。

Microformatsキーワードが許可されている場合でも、要素ごとの検証は行います。例えば、`<a>`専用のキーワードは`<link>`では拒否されます。Microformatsレジストリにはフォーム用の定義がないため、`<form>`ではMicroformatsキーワードは常に拒否されます。

#### `false`: WHATWG標準キーワードのみ {#false--whatwg-standard-keywords-only}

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

#### `string[]`: 指定したキーワードのみ許可 {#string--allow-only-specified-keywords}

レジストリに登録されていない独自のキーワードも指定できます。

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

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
