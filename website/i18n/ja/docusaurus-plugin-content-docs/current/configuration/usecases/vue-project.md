# Vueプロジェクト

VueのプロジェクトにMarkuplintをセットアップする方法を説明します。

## 必要なもの

Markuplint、Vueパーサー、Vueスペックをインストールします。

```shell npm2yarn
npm install -D markuplint @markuplint/vue-parser @markuplint/vue-spec
```

## 設定

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-vue"],
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

この設定では、次のようになります。

- `recommended-vue`プリセットを適用（すべての基本プリセットと、`no-hard-code-id`などのVue固有のルールを含む）
- `.vue`のファイルをVueパーサーで解析
- Vue固有の属性やディレクティブ（`v-if`、`v-for`、`:key`、`@click`など）をVueスペックで認識

## プリテンダーと併用

スキャンには`@markuplint/pretenders`が必要です。`markuplint`をインストールしても、このパッケージはインストールされません。

```shell npm2yarn
npm install -D @markuplint/pretenders
```

カスタムコンポーネントをネイティブのHTML要素として検証するには、[プリテンダー](/docs/guides/beyond-html#pretenders)の設定を追加します。**自動スキャン**を推奨します。コンポーネントがどの要素をレンダリングするかをソースファイルから検出するため、手で管理する必要がありません。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-vue"],
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  },
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.vue"
      }
    ]
  }
}
```

:::tip
`scan`はv5で導入されました。コンポーネントのディレクトリを指定すれば、コンポーネントを1つずつ手で列挙する必要はありません。
:::
