# 除外設定

## ファイルの除外 {#ignoring-file}

設定の[`excludeFiles`](/docs/configuration/properties#excludefiles)プロパティを使います。

## ルールの無効化

### セレクタによる無効化 {#disable-by-selector}

設定の[`nodeRules`](/docs/configuration/properties#noderules)もしくは[`childNodeRules`](/docs/configuration/properties#childnoderules)プロパティを使います。
[特定の要素にルールを適用する](./applying-rules/#applying-rules-to-specific-elements)を参考にしてください。

```json class=config
{
  "rules": {
    "[[target-rule-id]]": true
  },
  "nodeRules": [
    {
      "selector": ".ignore",
      "rules": {
        "[[target-rule-id]]": false
      }
    }
  ]
}
```

`[[target-rule-id]]`の部分は、無効にしたい[ルールのID](/docs/rules/)に変えてください。

名前付きルールも同じ方法で無効にできます。ベースルール名や、名前空間のワイルドカードも使えます。

```json class=config
{
  "extends": ["markuplint:recommended"],
  "nodeRules": [
    {
      "selector": ".legacy",
      "rules": {
        // ベースルール名で無効化（a11y/wai-aria/non-existent-roleも無効になります）
        "no-unknown-role": false,

        // この要素のすべての名前付きルール（a11y/*）を無効化
        "a11y/*": false
      }
    }
  ]
}
```

### 名前付きルールの無効化 {#disable-named-rules}

プリセットが定義する名前付きルールを無効にするには、`rules`プロパティで`false`を指定します。名前空間のワイルドカードを使うと、その名前空間のすべての名前付きルールが無効になります。ベースルール名を`false`に設定すると、それを含むすべての名前付きルールグループでそのルールが無効になります。詳細は[ベースルール名による無効化](/docs/configuration/properties#disable-by-base-rule-name)を参照してください。

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // 特定の名前付きルールを無効化
    "a11y/html-lang": false,

    // 名前空間内のすべての名前付きルールを無効化
    "a11y/*": false,

    // ベースルール名で無効化（詳細はプロパティリファレンス参照）
    "no-duplicate-id": false
  }
}
```

これらの指定は、`nodeRules`と`childNodeRules`でも使えます。詳細は[nodeRulesリファレンス](/docs/configuration/properties#noderules)を参照してください。

使用できる名前付きルールの一覧は[プリセット内の名前付きルール](/docs/guides/presets#named-rules)を参照してください。

### ルールを上書きして無効化 {#overriding-to-disable-rules}

設定の[`overrides`](/docs/configuration/properties#overrides)プロパティと[`overrideMode`](/docs/configuration/properties#overridemode)を使います。

```json class=config
{
  "rules": {
    "[[target-rule-id]]": true
  },
  "overrideMode": "merge",
  "overrides": {
    "./path/to/**/*": {
      "rules": {
        "[[target-rule-id]]": false
      }
    }
  }
}
```

`[[target-rule-id]]`の部分は、無効にしたい[ルールのID](/docs/rules/)に変えてください。

## 一括抑制（Bulk Suppressions） {#bulk-suppressions}

:::caution[実験的機能]
この機能は実験的であり、今後のリリースで変更される可能性があります。
:::

既存プロジェクトに新しいルールを導入する際、現在の違反をすべて抑制し、新しいコードだけにルールを適用できます。既存の違反を一度に修正できない場合に便利です。

### ワークフロー

```shell
# 1. 設定ファイルで新しいルールを有効化した後、現在のエラーをすべて抑制
$ markuplint --suppress "src/**/*.html"

# 2. 生成されたsuppressionsファイルをリポジトリにコミット
$ git add markuplint-suppressions.json

# 3. 以降は新規の違反のみが報告される
$ markuplint "src/**/*.html"

# 4. 既存の違反を修正したら、不要なエントリを削除
$ markuplint --prune-suppressions "src/**/*.html"
```

### 仕組み

`--suppress`オプションは、現在の`error`の違反を`markuplint-suppressions.json`ファイルに記録します。以降の実行では、Markuplintがこのファイルを読み込み、記録された違反を抑制します。あるファイルで、あるルールの違反数が記録された件数を超えると、新しい違反を見落とさないように、そのルールの違反がすべて報告されます。

エントリには、抑制の対象を特定のDOMサブツリーに限定するスコープセレクタ（`scope`）が付くことがあります。スコープは、違反のあるすべてのノードの[最小共通祖先（LCA: Lowest Common Ancestor）](https://en.wikipedia.org/wiki/Lowest_common_ancestor)から自動的に計算されます。

```json title="markuplint-suppressions.json"
{
  "src/index.html": {
    "no-duplicate-attr": { "count": 3, "scope": "#main-nav > ul" }
  }
}
```

### 動作の詳細 {#key-behaviors}

- 抑制されるのは`error`の違反だけです。`warning`と`info`は常に報告されます
- `--suppress`は常に終了コード0（成功）を返します
- `--suppress`をもう一度実行すると、ファイルが更新されます。記録し直されたエントリのスコープは、新しく計算されたものになります。件数は、スコープが同じなら大きいほう、スコープが変わった場合は新しい件数になります。今回記録されなかったルールやファイルのエントリは、スコープも含めてそのまま残ります
- 以前のバージョンでスコープが失われたエントリは、同じファイルに対して`--suppress`をもう一度実行すると、スコープが復元されます。`--suppress-rule`で実行した場合は、そのルールのエントリだけが復元されます
- `--suppress`と`--prune-suppressions`は同時に使えません
- `--prune-suppressions`が整理するのは、チェックしたファイルのエントリだけです。ほかのファイルのエントリはそのまま残ります。通常の実行で未使用のエントリが報告されるのも、チェックしたファイルだけです
- 解析できないsuppressionsファイルや、適用できないエントリがあると、出力形式やオプションにかかわらず実行は失敗します
- suppressionsファイルはリポジトリにコミットしてください

### CLIオプション

| オプション                       | 説明                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `--suppress`                     | 現在のエラーをすべて記録                                                       |
| `--suppress-rule <rule>`         | 指定ルールの違反のみ記録                                                       |
| `--prune-suppressions`           | 修正済みの違反のエントリを削除                                                 |
| `--suppressions-location <path>` | suppressionsファイルのパスを指定（デフォルト: `markuplint-suppressions.json`） |

### スコープセレクタ

スコープセレクタは、抑制の対象をドキュメントの特定の部分に限定します。次のいずれかの形式で自動的に生成されます。番号の小さいものが優先されます。

1. `#id`: 祖先に`id`属性がある場合
2. `tag.class`: 祖先にCSSクラスがある場合
3. `tag[role="..."]`: 祖先に`role`属性がある場合（`<input>`の場合は`type`も対象）
4. `tag:nth-of-type(n)`: 同じタグ名の兄弟要素を区別する場合

タグ名、クラス名、`id`は、CSSの識別子として記録されます。[`CSS.escape()`](https://drafts.csswg.org/cssom/#serialize-an-identifier)と同じ方法でエスケープされるため、名前がセレクタの構文として解釈されることはありません。英字、数字、`-`、`_`、非ASCII文字のどれでもない文字には、前に`\`が付きます。先頭の数字は、16進数のエスケープになります。

| ソースコード         | スコープ           |
| -------------------- | ------------------ |
| `<Tabs.Root>`        | `Tabs\.Root`       |
| `class="py-1.5"`     | `div.py-1\.5`      |
| `class="hover:bg-x"` | `div.hover\:bg-x`  |
| `id="a > b"`         | `#a\ \>\ b`        |
| `class="2xl:flex"`   | `div.\32 xl\:flex` |

スコープを解析するときも、CSSのエスケープに従います。`\`の後ろは、1〜6桁の16進数（終わりを示す空白を1つ付けられます）か、その文字そのものです。ファイル内の`\`を含まないスコープは、書かれたとおりに解釈されます。`role`や`type`の値に、`"`か、前後に空白のある`>`が含まれる場合、その値はスコープに使われません。

タグ名に接頭辞がある場合は、接頭辞も含めて記録されます（`<th:block>`は`th\:block`）。以前のバージョンが接頭辞なしで記録したスコープ（`block`）は、どの要素にもマッチしなくなりました。そのファイルに対して`--suppress`をもう一度実行すると、更新されます。

スコープを限定できない場合（違反がドキュメント全体に分散している場合や、どの要素にも属さない位置で違反が報告された場合など）、抑制はファイル全体に適用されます。

リファクタリングなどでスコープセレクタがどの要素にもマッチしなくなった場合、エントリはファイルに残り、未使用として報告されます。対象のファイルにそのルールのエラーが残っていなければ、`--prune-suppressions`で削除できます。エラーが残っている場合は、`--suppress`をもう一度実行して、新しいスコープで記録し直してください。どの要素にもマッチしないスコープによって、新しい違反が抑制されることはありません。

## 次のステップ

- [CLI](/docs/guides/cli): `--suppress`や`--prune-suppressions`を含むCLIオプション一覧
- [ルールを適用する](/docs/guides/applying-rules): 完全に無効にする代わりにルールを調整する
- [設定プロパティ](/docs/configuration/properties): `excludeFiles`、`nodeRules`、`childNodeRules`、`overrides`のリファレンス
