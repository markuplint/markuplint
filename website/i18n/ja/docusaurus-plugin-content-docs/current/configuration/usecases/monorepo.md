# モノレポ

モノレポのパッケージにMarkuplintをセットアップする方法を説明します。

## 戦略

リポジトリのルートに共通の設定を置き、必要なパッケージでだけ上書きします。Markuplintは対象ファイルから上位へ設定ファイルを検索するため、ルートの`.markuplintrc`がすべてのパッケージに適用されます。

## 設定

### ルート設定（共通）

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  }
}
```

`@markuplint/jsx-parser`など、設定ファイルで指定するパッケージは、そのファイルがある場所にインストールしてください。上の設定ならルートに、独自の`.markuplintrc`を持つワークスペースならそのワークスペースに入れます。pnpmやYarnでは、ワークスペースだけが依存しているパッケージが、ルートからは見つからないことがあります（[パスの解決](/docs/configuration/properties#resolving-specified-paths)を参照）。

### パッケージごとのオーバーライド（任意）

別のルールが必要なパッケージには、独自の`.markuplintrc`を置けます。Markuplintは**最も近い**設定ファイルだけを使うため、ルートの設定ではなくパッケージの設定が適用されます。

```json class=config title="packages/legacy-app/.markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "class-naming": false,
    "no-unescaped-char": false,
    "no-malformed-character-reference": false
  }
}
```

:::info
Markuplintは最も近い設定ファイルを検出すると**検索を終了**します。上位ディレクトリの設定ファイルとはマージしません。パッケージの設定にルートの設定を継承させる場合は、`extends`で参照してください。

```json class=config title="packages/legacy-app/.markuplintrc"
{
  "extends": ["../../.markuplintrc"],
  "rules": {
    "class-naming": false
  }
}
```

:::

## CIでの実行

リポジトリのルートに、リント用のスクリプトを1つ追加します。

```json title="package.json"
{
  "scripts": {
    "lint:html": "markuplint \"packages/*/src/**/*.{html,jsx,tsx,vue}\""
  }
}
```
