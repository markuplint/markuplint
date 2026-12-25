---
sidebar_position: 2
title: 'CLI'
---

# CLI

## `--fix-dry-run`

`--fix`で変更される内容を、ファイルに書き込まずにunified diff形式で出力します。`--fix`と`--fix-dry-run`を同時に指定した場合は`--fix-dry-run`が優先され、標準エラー出力に警告が出ます。

```bash
markuplint --fix-dry-run index.html
```

## `--allow-warnings`のデフォルト {#--allow-warnings-default}

v4では、`--allow-warnings`を指定しない限り、警告があると終了コードが0以外になりました。

v5では、デフォルトで警告を許容します。v4の動作に戻すには`--no-allow-warnings`を指定します。

```bash
# v4のデフォルト
markuplint index.html

# v5で同じ動作にする場合
markuplint --no-allow-warnings index.html
```

`--max-warnings=N`は、引き続き警告の数を制限します。

## `--config`はマージしない {#--config-does-not-merge}

v4では、`--config file`で指定したファイルと、自動検出した`.markuplintrc`の**両方**を読み込んでマージしていました。

v5では、`--config file`で指定したファイル**だけ**を読み込みます。

マージが必要な場合は、`--config`に渡すファイルからプロジェクトの設定を`extends`で継承してください。

## 結果を逐次出力 {#progressive-output-by-default}

v4では、すべてのファイルを処理し終えてから結果を出力していました。

v5では、ファイルを1つ処理するたびに結果を出力します。v4の動作に戻すには`--no-progressive-output`を指定します。

```bash
# v4のデフォルト
markuplint --no-progressive-output "**/*.html"

# v5のデフォルト（フラグは不要）
markuplint "**/*.html"
```

JSON出力（`--format json`）には影響しません。常に、すべてのファイルを処理し終えてから出力します。

## `--show-config=details`で解決後の設定を確認する {#diagnosing-config-drift-with---show-configdetails}

報告されるはずの違反が報告されない場合や、改名・分割されたルールのエイリアスが適用されていないように見える場合は、不具合を疑う前に、対象のファイルに対して`--show-config=details`を実行してください。

```bash
markuplint --show-config=details path/to/file.html
```

そのファイルに適用される解決後の設定を、JSONで出力します。主な内容は次のとおりです。

- `computedConfig`：ファイルの検査に使われる、マージ後の最終的な設定です。
- `configurationFile` / `dependencies`：設定のもとになったすべての設定ファイルを、読み込んだ順に示します。プロジェクトに`.markuplintrc`や`markuplint.config.*`が複数あり、どれが適用されているのかわからないときに確認してください。
- `ruleDeprecations`：解決後の設定に含まれる旧ルール名と、その展開先です（[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照）。
- `appliedOverrides`：ファイルにマッチした[`overrides`](/docs/configuration/properties#overrides)のglobを、適用した順に示します。複数ある場合は、最後のものがそれより前の設定をすべて置き換えることがあります。詳しくは[同じファイルに複数のglobが一致する場合](/docs/configuration/properties#when-more-than-one-glob-matches-the-same-file)を参照してください。

このオプションは設定だけを解決し、ルールは解決しません。同じ設定で検査すると`Rule not found`という設定エラーが出る場合でも、ここには表示されません。
