# Reactプロジェクト

React（JSX/TSX）のプロジェクトにMarkuplintをセットアップする方法を説明します。

## 必要なもの

Markuplint、JSXパーサー、Reactスペックをインストールします。

```shell npm2yarn
npm install -D markuplint @markuplint/jsx-parser @markuplint/react-spec
```

## 設定

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  }
}
```

この設定では、次のようになります。

- `recommended-react`プリセットを適用（すべての基本プリセットと、`no-hard-code-id`などのReact固有のルールを含む）
- `.jsx`と`.tsx`のファイルをJSXパーサーで解析
- React固有の属性（`key`、`className`、`htmlFor`など）をReactスペックで認識

## Reactが`<head>`に移動する要素 {#elements-that-react-moves-to-the-head}

Reactは、[`<title>`](https://react.dev/reference/react-dom/components/title)、[`<meta>`](https://react.dev/reference/react-dom/components/meta)、[`<link>`](https://react.dev/reference/react-dom/components/link)、[`<style>`](https://react.dev/reference/react-dom/components/style)を、書かれた位置に関係なくドキュメントの`<head>`に移動します。移動の条件は、それぞれのリファレンスに書かれています（`<style>`なら`precedence`と`href`など）。そのためReactスペックでは、これらの要素を、親要素のコンテンツモデルに基づく検査の対象から外しています。また、Reactに移動を指示する属性も定義しています。

使っているReactが、すべての要素を書かれた位置にそのまま出力する場合は、そのためのスペックを指定します。使っているReactが要素を移動するかどうかは、上記の各要素のリファレンスで確認できます。このスペックには、検査の除外も属性の定義も含まれません。スペックの名前は、要素を移動しない最後のメジャーバージョンに由来します。

```json class=config title=".markuplintrc"
{
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec/react-18"
  }
}
```

## プリテンダーと併用

スキャンには`@markuplint/pretenders`が必要です。`markuplint`をインストールしても、このパッケージはインストールされません。

```shell npm2yarn
npm install -D @markuplint/pretenders
```

カスタムコンポーネントをネイティブのHTML要素として検証するには、[プリテンダー](/docs/guides/beyond-html#pretenders)の設定を追加します。**自動スキャン**を推奨します。コンポーネントがどの要素をレンダリングするかをソースファイルから検出するため、手で管理する必要がありません。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  },
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ]
  }
}
```

:::tip
`scan`はv5で導入されました。コンポーネントのディレクトリを指定すれば、コンポーネントを1つずつ手で列挙する必要はありません。
:::
