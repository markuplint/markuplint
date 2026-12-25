# 一貫した画像ファイル名

img要素とsource要素のファイル名をそろえるための設定です。

## ルール

次のようなルールを定義したとします。

- img要素のファイル名をベースとする
- ベースとなるファイル名に`@`で解像度を付加したファイル名をsource要素のファイル名に設定する
- img要素のファイル名が`logo.png`の場合、source要素には`logo@2x.png`のような名前を設定する
- `logo-2x.png`などの形式は認めない

```html
<picture>
  <!-- ✅ 正しいファイル名 -->
  <source srcset="logo@3x.png 3x" />
  <source srcset="logo@2x.png 2x" />

  <!-- ❌ 間違ったファイル名: 形式が違う -->
  <source srcset="logo-3x.png 3x" />

  <!-- ❌ 間違ったファイル名: 名前が違う -->
  <source srcset="symbol@2x.png 2x" />

  <!-- ベースとなるファイル名 -->
  <img src="logo.png" alt="logo" />
</picture>
```

## 設定

[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)ルールと[`regexSelector`](/docs/configuration/properties#regexselector)を使います。

<!-- prettier-ignore -->
```json class=config
{
  "rules": {
    "no-invalid-attr-value": true
  },
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "img",
        "attrName": "src",
        "attrValue":
          // img要素からファイル名と拡張子をキャプチャします
          "/^(?<FileName>.+)\\.(?<Exp>png|jpg|webp|gif)$/",
        // 結合子と組み合わせて、前方にある兄弟のsource要素を選択します
        "combination": {
          "combinator": ":has(~)",
          "nodeName": "source"
        }
      },
      "rules": {
        "no-invalid-attr-value": {
          "options": {
            "allowAttrs": [
              {
                "name": "srcset",
                "value": {
                  // ファイル名と拡張子をMustache形式で展開します
                  "enum": ["{{FileName}}@2x.{{Exp}} 2x", "{{FileName}}@3x.{{Exp}} 3x"]
                }
              }
            ]
          }
        }
      }
    }
  ]
}
```
