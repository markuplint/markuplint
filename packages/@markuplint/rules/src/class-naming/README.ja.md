---
description: 指定された規則に則ったクラス名でなければ警告します。
---

# `class-naming`

指定された規則に則ったクラス名でなければ警告します。

:::info

いずれのプリセットにも含まれません。このルールにはデフォルトのパターンがなく、`class-naming: true`だけでは何も報告しません。使うときは、パターンを設定してください。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<!-- "class-naming": "/[a-z]+(?:__[a-z]+(?:--[a-z]+))?/" -->
<div class="Block"></div>
```

✅ 正しいコード例

```html
<!-- "class-naming": "/[a-z]+(?:__[a-z]+(?:--[a-z]+))?/" -->
<div class="block"></div>
```

Svelteでは、式と並べて書かれたクラスは検証し、式を含むクラスは検証しません。`class="card {x} b-{c}"`では、`card`だけを検証します。

---

## 設定例

BEM系のCSS設計の例:

```json class=config
{
  "rules": {
    // childNodeRulesで使うために、class-namingルールを有効にする
    "class-naming": "/.+/"
  },
  "childNodeRules": [
    {
      "regexSelector": {
        // class属性だけを対象にする
        "attrName": "class",
        // クラス名のパターンを指定し、
        // ブロック名をキャプチャする
        // キャプチャは番号でも名前でも参照できる
        // ここでは`BlockName`という名前でキャプチャしている
        "attrValue": "/^(?<BlockName>[A-Z][a-z0-9]+)(?:__[a-z][a-z0-9-]+)?$/"
      },
      "rules": {
        "class-naming": {
          "value": [
            // ブロックに属する要素を許可する
            // `{{BlockName}}`はキャプチャした値に置き換えられる
            "/^{{BlockName}}__[a-z][a-z0-9-]+$/",
            // ほかのブロックを許可する
            "/^([A-Z][a-z0-9]+)$/"
          ]
        }
      }
    }
  ]
}
```

```html
<section class="Card">
  <div class="Card__header">
    <div class="Heading"><h3 class="Heading__lv3">Title</h3></div>
  </div>
  <div class="Card__body">
    <div class="List">
      <ul class="List__group">
        <li>...</li>
        <li>...</li>
        <li>...</li>
      </ul>
    </div>
  </div>
</section>

<section class="Card">
  <div class="Card__header">
    <!-- ❌ ここは"Card"のスコープなので、"Heading"に属する要素は使えない -->
    <h3 class="Heading__lv3">Title</h3>
  </div>
  <div class="Card__body">
    <div class="Card__body-el">...</div>
    <!-- ❌ ここは"Card"のスコープなので、"List"に属する要素は使えない -->
    <ul class="List__group">
      <li>...</li>
      <li>...</li>
      <li>...</li>
    </ul>
    <div class="List">
      <!-- ❌ ここは"Card"ではなく"List"のスコープ -->
      <ul class="Card__list">
        <li>...</li>
        <li>...</li>
        <li>...</li>
      </ul>
    </div>
  </div>
</section>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
