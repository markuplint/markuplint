---
description: イベントハンドラー属性を指定すると警告します。
---

# `no-event-handler-attr`

イベントハンドラー属性を指定すると警告します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div onclick="() => doSomething()">Click</div>
```

✅ 正しいコード例

```html
<div id="foo">Click</div>

<script>
  document.getElementById('foo').addEventListener('click', () => doSomething());
</script>
```

## 詳細

### 設定値

型: `boolean` | `string[]`

- `true`（デフォルト）: すべてのイベントハンドラー属性を禁止します。
- `string[]`: 指定したイベントのみ禁止します。配列にないイベントハンドラーは許可されます。イベント名は`on`接頭辞なしの小文字で指定します（例: `"onclick"`ではなく`"click"`）。正規表現パターン（例: `/^mouse/`。フラグは`d`、`g`、`i`、`m`、`s`、`u`、`v`、`y`）も指定できます。

```json class=config
{
  "rules": {
    "no-event-handler-attr": true
  }
}
```

特定のイベントのみ禁止する場合:

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["click"]
  }
}
```

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["click", "mousedown"]
  }
}
```

正規表現パターンを使う場合:

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["/^mouse/"]
  }
}
```

### `ignore`オプション {#ignore-option}

`ignore`オプションには、除外する属性を**完全な属性名**（`on`接頭辞付き。例: `"onclick"`）で指定します。`value`より先に評価されます。文字列と正規表現パターンを指定できます。

```json class=config
{
  "rules": {
    "no-event-handler-attr": {
      "value": ["click", "mousedown"],
      "options": {
        "ignore": "onclick"
      }
    }
  }
}
```

上記の例では`onclick`が`ignore`で除外されるため、`onmousedown`のみ報告されます。

### フレームワークのディレクティブ属性

Vueの`@click`、Alpine.jsの`x-on:click`、htmxの`hx-on:click`や`data-hx-on:click`、Svelteの`on:click`のようなイベントバインディングのディレクティブは、`onXxx`という名前に解決される場合でも報告しません。各フレームワークのspecパッケージがこれらをディレクティブとして定義しており、このルールはディレクティブを対象外としています。

```html
<!-- HTML属性ではなくVueのディレクティブであるため、報告されない -->
<button @click="doSomething">Click</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
