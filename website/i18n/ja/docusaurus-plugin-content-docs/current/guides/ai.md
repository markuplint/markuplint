# AIと使う

AIコーディングアシスタントには、Markuplintの警告の説明、設定ファイルの作成、Markuplintの実行を任せられます。

## 警告を理解する

Markuplintが違反を報告したら、エラーメッセージをAIアシスタントに貼り付けて、説明と修正方法を聞けます。各違反にはルール名（例: `no-duplicate-attr`）が含まれているので、AIはそこから内容を調べられます。

```
The attribute name is duplicated Markuplint(no-duplicate-attr) [Ln 11, Col 45]
```

AIアシスタントに聞いてみましょう。

- 「このMarkuplintの警告はどういう意味？」
- 「`permitted-contents`を解消するにはHTMLをどう修正すればいい？」

## 設定ファイルを書く

プロジェクトに合わせたMarkuplintの設定ファイルを、AIアシスタントに書いてもらえます。環境とやりたいことを説明してください。

- 「Reactプロジェクト用の`.markuplintrc`を作って」
- 「BEMクラス命名を強制するルールをMarkuplintの設定に追加して」
- 「`data-testid`属性を許可するようにMarkuplintを設定して」

## AIコーディングエージェント

[Claude Code](https://claude.ai/claude-code)、[Cursor](https://www.cursor.com/)、[GitHub Copilot](https://github.com/features/copilot)などのAIコーディングエージェントは、Markuplintを自分で実行できます。

- HTMLを生成したら`npx markuplint`を実行するように、エージェントに頼んでください。
- エージェントは、Markuplintの出力をもとに違反を修正できます。
- フレームワークに合わせた`.markuplintrc`ファイルの作成も任せられます。

:::info
`npx markuplint --init`は対話形式で、手動での入力が必要です。AIエージェントには、設定ファイルを直接書かせてください。指定するパーサーとスペックのパッケージは[HTML以外で使う](/docs/guides/beyond-html)を参照してください。
:::

## 言語サーバー {#language-server}

エージェントの中には、言語サーバーをバックグラウンドで起動し、編集のたびに診断結果を取得するものがあります。CLIを実行しなくても、エージェントが違反を把握できます。このようなエージェントでは`@markuplint/language-server`を使います。

```shell
npm install --save-dev @markuplint/language-server
```

サーバーを起動するコマンドは`markuplint-language-server --stdio`です。サーバーの設定は不要です。CLIと同じく、プロジェクトの設定ファイルを使用し、設定ファイルがなければ`markuplint:recommended`を適用します。どのファイルをサーバーに渡すかはクライアントが決定するため、リントする拡張子をクライアントの設定に列挙してください。

### Claude Code

Claude Codeでは、言語サーバーをプラグインで登録します。`.lsp.json`を置いたディレクトリを作り、`claude --plugin-dir <ディレクトリ>`で読み込みます。

```json title=".lsp.json"
{
  "markuplint": {
    "command": "npx",
    "args": ["markuplint-language-server", "--stdio"],
    "extensionToLanguage": { ".html": "html" }
  }
}
```

Claude Codeは拡張子ごとに1つのサーバーしか使いません。ほかの言語サーバーがすでに対応している拡張子は含めないでください。

### OpenCode

OpenCodeがモデルに渡すのは`error`の診断だけです。`severityMap`を使うと、Markuplintの警告をエラーとして報告できます。

```json title="opencode.json"
{
  "lsp": {
    "markuplint": {
      "command": ["npx", "markuplint-language-server", "--stdio"],
      "extensions": [".html"],
      "initialization": { "severityMap": { "warning": "error" } }
    }
  }
}
```

Neovimやそのほかのオプションは[パッケージのREADME](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/language-server)を参照してください。

## Claude Code向けスキル {#skills-for-claude-code}

[Claude Code](https://claude.ai/claude-code)向けに、Markuplintの[スキル](https://github.com/markuplint/markuplint/tree/dev/skills)をインストールできます。よくある作業の手順をエージェントに指示するものです。

### インストール

```shell
npx skills add markuplint/markuplint@markuplint
npx skills add markuplint/markuplint@markuplint-setup
npx skills add markuplint/markuplint@markuplint-configure
npx skills add markuplint/markuplint@migrations/v4-v5
```

### スキルの一覧 {#available-skills}

| スキル                 | タイプ             | 説明                                                                                                                                                                |
| ---------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markuplint`           | 自動読み込み       | 違反メッセージの解釈のしかた、CLIの使い方、よく使う設定。HTMLファイルを扱うときに、Claudeが自動的に参照します。                                                     |
| `markuplint-setup`     | スラッシュコマンド | Markuplintの新規セットアップ。フレームワークの検出、プリセットの選択、初回のリントを実行し、一括抑制を使ったルールごとの導入を支援します。                          |
| `markuplint-configure` | スラッシュコマンド | ルールの追加・削除・調整。適切な適用範囲（プロジェクト、ファイル、要素）を判定し、設定の変更を提案します。                                                          |
| `migrate4-5`           | 自動読み込み       | Markuplint v4からv5への移行。破壊的変更を確認し、パッケージと設定を段階的に更新します。インストールパスは`@migrations/v4-v5`です（以前の`@migrate4-5`も使えます）。 |

### 使い方

自動読み込みのスキル（`markuplint`）は、インストールするだけで使えます。HTMLやMarkuplintの設定ファイルを扱うときにClaudeが自動的に参照し、違反の解釈、修正の提案、設定の作成に使います。

スラッシュコマンドのスキルは対話形式です。Claude Codeでコマンドを入力すると始まります。

- `/markuplint-setup`: プロジェクトにMarkuplintを導入
- `/markuplint-setup "src/**/*.tsx"`: 対象のglobを指定して導入
- `/markuplint-configure`: Markuplintのルールを変更
- `/markuplint-configure src/components/Header.tsx:15`: 特定のファイルと行のルールを調整

## 次のステップ

- [はじめる](/docs/guides): VS Code拡張をインストールしてリントを始める
- [HTML以外で使う](/docs/guides/beyond-html): フレームワーク用のパーサーを設定する
- [設定](/docs/configuration): 使用できるすべての設定オプション
