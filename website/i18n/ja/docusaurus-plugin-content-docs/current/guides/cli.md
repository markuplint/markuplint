# コマンドラインインターフェイス

## 使い方

```shell
$ markuplint target.html
$ markuplint target.html target2.html
$ markuplint "**/*.html"
```

対象のHTMLファイルを引数に指定します。複数指定でき、glob形式も使えます。実在するファイルのパスは、`app/[id]/page.html`のようにパターンの記号を含んでいても、そのファイルとして扱われます。パターンの中では、名前の`[`をそれぞれ`[[]`と書きます（`"app/[[]id]/*.html"`）。

`-`を指定すると標準入力からソースを読み込みます。出力をパイプで渡す場合も使えます。ファイルパス、`--search`、`--fix`、`--suppress`、`--suppress-rule`、`--prune-suppressions`とは併用できません。修正後のソースの書き込み先や、抑制の記録対象になるファイルがないためです。Markuplintは入力の終端（端末ではCtrl-D）まで待機します。入力が空の場合は、空のソースとしてチェックします。`-`という名前のファイルをチェックするときは、`./-`と書きます。

引数をまったく指定しない場合、標準入力を読み込むのは出力先が端末のときだけです（例: `cat target.html | markuplint`）。出力もパイプで渡すときは`-`を指定してください。`-`と併用できないオプションは、この場合も使えません。

```shell
$ cat target.html | markuplint - --format JSON | jq
```

エラーがあった場合、`--no-allow-warnings`の指定時に警告があった場合、警告数が`--max-warnings`を超えた場合は、終了コード`1`を返します。それ以外の場合は`0`を返します。深刻度が`info`の違反は終了コードに影響しません。`--format`に何を指定しても（`JSON`でも）、終了コードは変わりません。

`--fix`を指定した場合、終了コードは修正後の出力に残っている違反で決まります。すべての違反が修正された場合は`0`です。`--fix-dry-run`はファイルを変更しないため、終了コードはディスク上のファイルの違反で決まります。

## オプション

| 正規形オプション           | 省略形オプション | 引数                                         | デフォルト値                   | 解説                                                                                                                                                                     |
| -------------------------- | ---------------- | -------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--config`                 | `-c`             | ファイルパス                                 | なし                           | 設定ファイルのパス。自動検索は無効になります                                                                                                                             |
| `--fix`                    | なし             | なし                                         | false                          | ルールが対応していれば対象ファイルを修正します                                                                                                                           |
| `--fix-dry-run`            | なし             | なし                                         | false                          | `--fix`による変更を、ファイルを変更せずに表示します                                                                                                                      |
| `--format`                 | `-f`             | `JSON`、`Simple`、`GitHub`もしくは`Standard` | `Standard`                     | 出力形式                                                                                                                                                                 |
| `--no-search-config`       | なし             | なし                                         | false                          | 設定ファイルを自動で検索しません                                                                                                                                         |
| `--ignore-ext`             | なし             | なし                                         | false                          | 拡張子の種類に関わらずファイルを評価します                                                                                                                               |
| `--no-import-preset-rules` | なし             | なし                                         | false                          | プリセットルールを読み込みません                                                                                                                                         |
| `--locale`                 | なし             | 言語コード（例: `ja`）                       | OS設定による                   | メッセージの言語                                                                                                                                                         |
| `--no-color`               | なし             | なし                                         | false                          | 出力に色を付けません                                                                                                                                                     |
| `--problem-only`           | `-p`             | なし                                         | false                          | 違反のみを出力します                                                                                                                                                     |
| `--allow-warnings`         | なし             | なし                                         | true                           | 警告があってもステータスコード`0`を返します                                                                                                                              |
| `--no-allow-empty-input`   | なし             | なし                                         | false                          | 入力ファイルがない場合にステータスコード`1`を返します                                                                                                                    |
| `--show-config`            | なし             | 値なし、`details`                            | なし                           | 対象ファイルに適用される設定を出力します                                                                                                                                 |
| `--verbose`                | なし             | なし                                         | false                          | 詳細な情報も出力します                                                                                                                                                   |
| `--include-node-modules`   | なし             | なし                                         | false                          | `node_modules`ディレクトリ内のファイルを含めて評価します                                                                                                                 |
| `--severity-parse-error`   | なし             | `error`、`warning`、`info`もしくは`off`      | なし                           | パースエラーの深刻度を指定します。指定しない場合、致命的なエラーは`error`になり、それ以外は出力されません（[`severity`](/docs/configuration/properties#severity)を参照） |
| `--severity-deprecation`   | なし             | `error`、`warning`、`info`もしくは`off`      | `warning`                      | 非推奨のルール名に関する通知の深刻度を指定します（[`severity`](/docs/configuration/properties#severity)を参照）                                                          |
| `--max-count`              | なし             | 数値                                         | `0`                            | 表示する違反数を制限します（終了コードは対象外）。`0`で無制限                                                                                                            |
| `--max-warnings`           | なし             | 数値                                         | `-1`                           | 警告数の上限を設定します。`-1`で無制限                                                                                                                                   |
| `--no-progressive-output`  | なし             | なし                                         | false                          | すべてのファイルを処理してから結果をまとめて出力します                                                                                                                   |
| `--suppress`               | なし             | なし                                         | false                          | 現在のエラーをすべてsuppressionsファイルに記録します（実験的）                                                                                                           |
| `--suppress-rule`          | なし             | ルールID                                     | なし                           | 指定したルールの違反だけを記録します（実験的）                                                                                                                           |
| `--prune-suppressions`     | なし             | なし                                         | false                          | suppressionsファイルから不要なエントリを削除します（実験的）                                                                                                             |
| `--suppressions-location`  | なし             | ファイルパス                                 | `markuplint-suppressions.json` | suppressionsファイルのパスを指定します（実験的）                                                                                                                         |

`--format`、`--severity-parse-error`、`--severity-deprecation`、`--show-config`、`--max-count`、`--max-warnings`に、綴りの間違いなどで受け付けない値を渡すと、その値は無視されます。たとえば、`--max-warnings`に数値でない値を渡すと、警告の数は制限されません。このとき、オプション名と受け付ける値を示す警告が標準エラー出力に出ますが、この警告によって終了コードが変わることはありません。

## オプションの詳細 {#particular-run}

### `--help`

ヘルプを出力します。（省略形オプション: `-h`）

### `--version`

バージョンを出力します。（省略形オプション: `-v`）

### `--init`

対話形式で[設定](configuration/index.md)ファイルを作成し、依存パッケージをインストールします。

```shell
$ npx markuplint --init
```

質問に答えると、必要なモジュールが自動的にインストールされます。

### `--max-count`

出力に表示する違反数を制限します。上限に達すると、残りのファイルの違反は表示されず、出力でそのファイルに「skipped」と表示されます。これらのファイルもチェックされるため、その違反は終了コードに影響します。このオプションは、違反の多い既存プロジェクトにMarkuplintを導入するときに便利です。

```shell
# 最初の10件の違反のみを表示
$ markuplint "**/*.html" --max-count=10

# 最初の違反のみを表示
$ markuplint index.html --max-count=1

# 制限なし（デフォルトの動作）
$ markuplint index.html --max-count=0
```

- スキップされたファイルがある場合は、出力の最後にその件数が表示されます（標準形式とSimple形式のみ）。
- すべての出力形式（`--format=json`、`--format=simple`など）で使えます。
- `--fix`または`--fix-dry-run`と併用すると、すべて修正できるように制限は無視されます。
- 制限で変わるのは表示だけで、終了コードは変わりません。すべてのファイルがチェックされ、表示されない違反や「skipped」と表示されたファイルの違反も終了コードに影響します。
- [suppressions](#suppress)ファイルで抑制された違反は、制限の件数に含まれません。`--suppress`と`--prune-suppressions`は制限を無視するため、suppressionsファイルは実行全体で検出された違反をもとに更新されます。

違反を少しずつ減らすには、次のようにします。

1. `markuplint "**/*.html" --format JSON | jq length`で現在の違反数を確認します。
2. CIで`markuplint "**/*.html" --max-count=50`のように上限を設定します。
3. 違反を修正しながら、上限を下げていきます。
4. すべての違反を修正したら、制限を外します。

制限を設定しても、違反があれば実行は成功になりません。既存の違反があってもCIを通すには、[`--suppress`](#suppress)または[`--max-warnings`](#--max-warnings)を使ってください。

### `--max-warnings`

警告数の上限を設定します。警告数が指定した上限を超えた場合、Markuplintは0以外の終了コードで終了します。このオプションは、既存プロジェクトにMarkuplintを段階的に導入するときに、CIで使うと便利です。

```shell
# 警告を10個まで許可
$ markuplint "**/*.html" --max-warnings=10

# 警告を許可しない（厳密モード）
$ markuplint index.html --max-warnings=0

# 制限なし（デフォルトの動作）
$ markuplint index.html --max-warnings=-1
```

- 警告数は、処理したすべてのファイルの合計です。
- エラーがある場合は、上限に関係なく、終了コードは常に0以外になります。

警告を少しずつ減らすには、次のようにします。

1. `markuplint "**/*.html" --allow-warnings`で現在の警告を確認します。
2. CIで`markuplint "**/*.html" --max-warnings=50`のように最初の上限を設定します。
3. 警告を修正しながら、上限を下げていきます。
4. 警告がなくなったら、`--max-warnings=0`を指定します。

### `--no-progressive-output`

デフォルトでは、1つのファイルの処理が終わるたびに結果を出力します。ファイルが多い場合でも、進み具合を確認できます。以前のバージョンのように、すべてのファイルの処理が終わってからまとめて出力するには、`--no-progressive-output`を指定してください。

```shell
# ファイルの処理が終わるたびに結果を出力（デフォルト）
$ markuplint "**/*.html"

# すべてのファイルの処理が終わってから結果をまとめて出力
$ markuplint "**/*.html" --no-progressive-output
```

- JSON形式では、この設定に関係なく、常にまとめて出力します。
- `--max-count`を指定した場合も、まとめて出力します。上限がファイル単位ではなく、実行全体に適用されるためです。
- 変わるのは出力のタイミングだけです。パフォーマンスには影響しません。

`--no-progressive-output`は、次のような場合に使います。

- まとめて出力された結果をスクリプトで解析する場合
- 出力の順序をv4と同じにしたい場合

### `--suppress` / `--suppress-rule` {#suppress}

:::caution[実験的機能]
この機能は実験的であり、今後のリリースで変更される可能性があります。
:::

既存の違反をsuppressionsファイルに記録し、新しいコードだけにルールを適用します。詳しくは[一括抑制](./ignoring-code.md#bulk-suppressions)を参照してください。

```shell
# 現在のエラーをすべて抑制
$ markuplint "**/*.html" --suppress

# 特定のルールのみ抑制
$ markuplint "**/*.html" --suppress-rule no-duplicate-attr

# suppressionsファイルのパスを指定
$ markuplint "**/*.html" --suppress --suppressions-location .config/suppressions.json
```

### `--prune-suppressions` {#prune-suppressions}

:::caution[実験的機能]
この機能は実験的であり、今後のリリースで変更される可能性があります。
:::

修正済みの違反に対応する不要なエントリをsuppressionsファイルから削除します。

```shell
$ markuplint "**/*.html" --prune-suppressions
```

## 次のステップ

- [除外設定](/docs/guides/ignoring-code): 違反の抑制、特定の要素やファイルでのルールの無効化
- [設定](/docs/configuration): 設定ファイルの形式とプロパティ
- [よくある質問](/docs/guides/faq): よくある質問とトラブルシューティング
