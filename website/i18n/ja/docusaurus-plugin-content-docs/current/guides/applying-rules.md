# ルールを適用する

Markuplintは[設定ファイル](/docs/configuration)が見つからない場合、デフォルトで[推奨プリセット](/docs/guides/presets)を適用します。設定ファイルを作れば、有効にするルールやルールの動作をカスタマイズできます。

## プリセットルールのカスタマイズ {#customizing-preset-rules}

[プリセット](/docs/guides/presets)を使っていても、個別のルールの設定を上書きできます。プリセットは、`namespace/rule-name`形式の名前付きルール（例: `a11y/html-lang`）を定義しています。名前付きルールは、無効にしたり、深刻度を変えたりできます。ワイルドカードを使えば、名前空間内のルールをまとめて設定できます。

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // 特定の名前付きルールを無効化
    "a11y/html-lang": false,

    // 名前付きルールの深刻度を変更
    "a11y/no-autofocus-outside-dialog": { "severity": "warning" },

    // 名前空間内のすべての名前付きルールを無効化
    "a11y/*": false,

    // ベースルール名で無効化（それを含むすべてのプリセットに影響）
    "no-duplicate-id": false
  }
}
```

複数のプリセットが同じベースルールを含む場合（例: `a11y/id-duplication`と`html-standard/id-duplication`）、それぞれ独立して実行されます。ベースルール名を`false`に設定すると、すべての名前付きルールグループでそのルールが無効になります。詳細は[ベースルール名による無効化](/docs/configuration/properties#disable-by-base-rule-name)を参照してください。

独自の[名前付きルールグループ](/docs/configuration/properties#named-rule-groups)も定義できます。名前付きルールの一覧は[プリセット内の名前付きルール](/docs/guides/presets#named-rules)を参照してください。

## 個別のルールを有効にする

設定ファイルの`rules`プロパティにルールを追加します。`false`以外の値を指定するとルールが有効になります。

```json class=config
{
  "rules": {
    "no-duplicate-attr": true,
    "class-naming": "/[a-z]+/",
    "require-attr": {
      "value": "true"
    }
  }
}
```

`false`を指定するとルールが無効になります。値の形式の詳細は[`rules`プロパティリファレンス](/docs/configuration/properties#rules)を参照してください。

使用できるルールの一覧は[ルールページ](/docs/rules/)にあります。

## 特定の要素にルールを適用する {#applying-rules-to-specific-elements}

特定の要素にのみルールを適用するには、`nodeRules`または`childNodeRules`プロパティで[セレクタ](./selectors)を使います。

`nodeRules`は、マッチした要素だけにルールを適用します。

```json class=config
{
  "nodeRules": [
    {
      "selector": "main",
      "rules": {
        "class-naming": "/[a-z]+(__[a-z]+)?/"
      }
    }
  ]
}
```

`childNodeRules`は、マッチした要素の子要素にルールを適用します。`inheritance`を`true`にすると、すべての子孫要素に適用されます。

```json class=config
{
  "childNodeRules": [
    {
      "selector": ".legacy-section",
      "inheritance": true,
      "rules": {
        // a11y/wai-aria/non-existent-roleなどの名前付きルールも無効になります
        "no-unknown-role": false
      }
    }
  ]
}
```

セレクタで指定した設定は、`rules`の設定より優先されます。複数のセレクタが同じ要素にマッチする場合は、[詳細度](./selectors#specificity)がもっとも高いものが適用されます。詳細度が同じ場合は、後に書いたものが適用されます。

違反には、報告される要素の設定が適用されます。ルールが別の要素をチェックして検出した違反でも同じです。例えば`no-duplicate-dt`は、`<dl>`をチェックして`<dt>`を報告します。`<dt>`に`"no-duplicate-dt": false`を指定すると、その`<dt>`は報告されません。テキストとコメントには、それを含む要素の設定が適用されます。ただし、その要素の`childNodeRules`でテキストやコメントに別の設定を指定している場合は、その設定が適用されます。

例外は2つあります。[`permitted-contents`](/docs/rules/permitted-contents)は、内容をチェックされる要素に対して設定します。無効にするときは、報告された子要素ではなく、親要素（`ul`など）に指定してください。`<a>`や`<video>`がどの深さでも許可しない要素が報告された場合は、その`<a>`や`<video>`に指定します。文書そのものに対する違反（`require-doctype`、`no-obsolete-doctype`、`require-h1`、`rules`に書いた`require-element`）には、`rules`の設定が適用されます。

`nodeRules`と`childNodeRules`では、ベースルール名（例: `"no-unknown-role"`）や名前空間のワイルドカード（例: `"a11y/*": false`）も使えます。これらは、プリセットが定義する名前付きルールにも適用されます。詳細は[nodeRulesリファレンス](/docs/configuration/properties#noderules)を参照してください。

## カスタムルールを使う {#using-custom-rules}

サードパーティ製のルールや、[自作のルール](./custom-rule)を使えます。プラグイン名とルール名をスラッシュで区切って指定します。

```json class=config
{
  "plugins": ["./my-plugin.js"],
  "rules": {
    "my-plugin/my-rule": true
  }
}
```

## 次のステップ

- [セレクタ](/docs/guides/selectors): 特定の要素を対象にするセレクタの構文
- [プリセットを使う](/docs/guides/presets): 各プリセットの内容と組み合わせ方
- [設定プロパティ](/docs/configuration/properties): すべての設定オプションのリファレンス
