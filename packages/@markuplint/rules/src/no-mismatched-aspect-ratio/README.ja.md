---
id: no-mismatched-aspect-ratio
description: imgまたはsource要素のwidth/height属性が実際の画像のアスペクト比と一致しない場合に警告します。
---

# `no-mismatched-aspect-ratio`

`<img>`要素と、`<picture>`内の`<source>`要素の`width`属性・`height`属性が、参照する画像ファイルの実際のアスペクト比と一致しない場合に警告します。

ブラウザは、画像を読み込む前に`width`属性と`height`属性の値に基づいて領域を確保します。これらの値が画像本来のアスペクト比と一致しないと、画像の読み込み完了時にレイアウトシフト（CLS）を引き起こすことがあります。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `src`、`width`、`height`属性を持つ`<img>`要素を検査します。
- `<picture>`内の`<source>`要素のうち、`srcset`、`width`、`height`属性を持つものも検査します。画像の寸法は、`srcset`属性の最初のURLから取得します。
- リモートURL（`http://`、`https://`）とデータURI（`data:`）は対象外です。
- 画像ファイルが見つからない場合と、読み込めない場合は、何も報告しません。
- 動的な属性値（Vueの`:src="x"`、JSXの`src={x}`など）は対象外です。
- スプレッド属性（JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置にあるテンプレート言語のブロック）を持つ要素は対象外です。
- コードとして書かれたリテラル（`src={"a.png"}`）は、フレームワークがレンダリングする値として検査します。フレームワークが出力しないリテラル（`null`、`false`）と、レンダリングされる値を判別できないリテラルは、動的な値と同じく対象外です。
- `src`のクエリ文字列（`?v=123`）とフラグメント（`#section`）は、ファイルパスを解決するときに取り除かれますが、キャッシュキーには含まれます。ブラウザのキャッシュバスティングと同じく、同じファイルでもクエリ文字列が異なれば別のキャッシュとして扱います。
- 比較では±0.5ピクセルの誤差を許容します。`width`属性と`height`属性は整数なので、寸法が割り切れない画像の比率とは厳密に一致しません。差は交差積（`|attrWidth * actualHeight - attrHeight * actualWidth| / actualWidth`）を使い、浮動小数点の誤差を避けてピクセル単位で計算します。
- 画像の寸法は一時ディレクトリにキャッシュし、同じファイルを何度も読み込まないようにします。

## オプション

### `documentRoot`

型: `string`
デフォルト: `process.cwd()`

絶対パス（`/`で始まるパス）で書かれた画像パスを解決するためのルートディレクトリを指定します。相対パスは、ドキュメントのファイルの場所を特定できる場合はそこから、特定できない場合は`documentRoot`から解決します。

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

## コード例

❌ 間違ったコード例

```html
<!-- 画像は100x50だが属性では100x100と指定 -->
<img src="/photo.png" width="100" height="100" alt="写真" />
```

✅ 正しいコード例

```html
<!-- 画像は100x50、属性が2:1の比率に一致 -->
<img src="/photo.png" width="100" height="50" alt="写真" />

<!-- 同じ比率で拡大（2:1のまま） -->
<img src="/photo.png" width="200" height="100" alt="写真" />
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
