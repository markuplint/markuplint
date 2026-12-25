# 設定

## 何を設定すべきか

[VS Code拡張](/docs/guides#the-quickest-way-vs-code-extension)で素のHTMLを使っている場合、**設定ファイルは不要です**。デフォルトで[推奨プリセット](/docs/guides/presets)が適用されます。

設定ファイルが必要になるのは、次の場合です。

- フレームワーク（React、Vue、Svelteなど）を使う: [`parser`](/docs/configuration/properties#parser)と[`specs`](/docs/configuration/properties#specs)を設定
- 別のプリセットを選ぶ: [`extends`](/docs/configuration/properties#extends)を設定
- ルールをカスタマイズする: [`rules`](/docs/configuration/properties#rules)で上書き
- 特定の要素にルールを適用する: [`nodeRules`](/docs/configuration/properties#noderules)か[`childNodeRules`](/docs/configuration/properties#childnoderules)を使用

最小限の設定ファイルは次のとおりです。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"]
}
```

フレームワークを使うプロジェクト（例: React）では、次のようになります。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.jsx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.jsx$": "@markuplint/react-spec"
  }
}
```

ほかの設定例は[ユースケース](/docs/configuration/usecases)、すべてのオプションは[プロパティリファレンス](/docs/configuration/properties)を参照してください。

## 設定ファイル

Markuplintは、対象ファイルのディレクトリから上位のディレクトリへ順に設定ファイルを検索し、最も近いものを適用します。`markuplint`フィールドのない`package.json`は設定ファイルとみなされず、検索はさらに上位へ続きます。たとえば、モノレポのパッケージからリポジトリのルートまで検索します。

<FileTree>

- 📂 `A`
  - 📄 `.markuplintrc` # ①
  - 📂 `B`
    - 📄 `index.html` # &lt;- ① `A/.markuplintrc`が適用される
    - 📂 `C`
      - 📄 `index.html` # &lt;- ① `A/.markuplintrc`が適用される
      - 📂 `D`
        - 📄 `.markuplintrc` # ②
        - 📄 `index.html` # &lt;- ② `A/B/C/D/.markuplintrc`が適用される

</FileTree>

:::note

Markuplintは最も近い設定ファイルを検出すると**検索を終了**します。上位ディレクトリの設定ファイルとはマージしません。[ESLint](https://eslint.org/docs/latest/use/configure/configuration-files#configuration-file-resolution)の`eslint.config.js`と同じ動作です。

上位ディレクトリの設定ファイルを継承するには、`extends`フィールドを使ってください。

:::

### ファイル形式とファイル名

次のファイル名が認識されます。優先順位の高い順に並べています。

- `package.json`の`markuplint`フィールド
- `.markuplintrc.json`
- `.markuplintrc.jsonc`
- `.markuplintrc.yaml`
- `.markuplintrc.yml`
- `.markuplintrc.js`
- `.markuplintrc.cjs`
- `.markuplintrc.mjs`
- `.markuplintrc.ts`
- `markuplint.config.js`
- `markuplint.config.cjs`
- `markuplint.config.mjs`
- `markuplint.config.ts`
- `markuplint.config.jsonc`

`.markuplintrc`（拡張子なし）は、JSON（コメント可）とYAMLに対応しています。

#### JSON

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

#### YAML

```yaml class=config
extends:
  - markuplint:recommended
```

#### JavaScript

```js class=config
module.exports = {
  extends: ['markuplint:recommended'],
};
```

#### TypeScript

```ts class=config
import type { Config } from '@markuplint/ml-config';

const config: Config = {
  extends: ['markuplint:recommended'],
};

export default config;
```

## 次のステップ

- [プロパティ](/docs/configuration/properties): すべての設定プロパティのリファレンス
- [ユースケース](/docs/configuration/usecases): 設定例
- [プリセットを使う](/docs/guides/presets): プロジェクトに合ったプリセットの選び方
