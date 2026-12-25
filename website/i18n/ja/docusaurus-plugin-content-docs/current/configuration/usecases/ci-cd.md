# CI/CD連携

CIパイプラインでMarkuplintを実行する方法を説明します。

## GitHub Actions

```yaml title=".github/workflows/lint.yml"
name: Lint HTML
on: [push, pull_request]

jobs:
  markuplint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npm ci
      - run: npx markuplint "src/**/*.html"
```

## 出力フォーマット

`--format`フラグで、CIシステムに合った出力形式を選べます。

```shell
# デフォルトの人間向け出力
markuplint "src/**/*.html"

# GitHub Actionsアノテーション（PRのdiffにインライン表示）
markuplint "src/**/*.html" --format GitHub

# カスタム処理用のJSON
markuplint "src/**/*.html" --format JSON
```

## 段階的な導入

既存のプロジェクトに多くの違反がある場合は、次の方法で段階的に導入できます。

### 報告する違反数を制限

```shell
# 最初の50件の違反のみ表示
markuplint "src/**/*.html" --max-count=50
```

制限されるのは表示だけです。終了コードにはすべての違反が反映されるため、CIを成功させるには次の方法を使います。

### 警告のしきい値を設定

```shell
# 警告は30件まで許可し、エラーが1件でもあれば失敗
markuplint "src/**/*.html" --max-warnings=30
```

### 一括抑制

現在の違反をすべて抑制し、新しいコードにだけルールを適用します。

```shell
# 現在の違反を記録
markuplint "src/**/*.html" --suppress

# suppressionsファイルをコミット
git add markuplint-suppressions.json

# 以降、新しい違反のみ報告される
markuplint "src/**/*.html"
```

詳しくは[一括抑制](/docs/guides/ignoring-code#bulk-suppressions)を参照してください。
