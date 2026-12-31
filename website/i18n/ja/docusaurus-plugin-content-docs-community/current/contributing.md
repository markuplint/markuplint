# コントリビュート

ご興味をもっていただきありがとうございます。

以下の事項でご貢献いただけます。

- [バグの報告](https://github.com/markuplint/markuplint/issues/new?template=bug_report.md)
- [未対応のものの報告](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md)（今ある機能がまだ対応していない構文、バージョン、セレクタ、環境、提案段階の仕様。バグとの違いは[サポートポリシー](/community/support-policy#bugs-and-unsupported)を参照）
- W3C/WHATWGの仕様変更に伴う[スキーマ](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)の更新
- [新機能の要望・提案](https://github.com/markuplint/markuplint/issues/new?template=feature.md)
- APIやCLIの改善
- 仕様に沿ったリント設計の見直し
- ドキュメントや[ウェブサイト](https://markuplint.dev/)の改善
- 運用方法の再設計と改善
- [テスト](https://github.com/markuplint/markuplint/actions?query=workflow%3ATest)や[カバレッジ](https://coveralls.io/github/markuplint/markuplint?branch=main)の改善
- プラグインの開発

目的は、すべての開発者がより良いマークアップをできるようにすることと、多様なプロジェクトのそれぞれに適合することです。そのため、みなさんの協力が必要です。あなたの思いが、多様性につながります。

## プルリクエストを送る前に

以下の条件を満たさないプルリクエストは、レビューせずに閉じることがあります。短期間に多数のリポジトリへ大量のプルリクエストを送る行為はスパムとみなし、内容にかかわらず閉じます。

### プルリクエストを受け付けるIssue

プルリクエストを送るのは、`Pull Request Wanted`ラベルが付いているIssueだけにしてください。

それ以外のIssueは、すでにメンテナーが作業していることが多く、プルリクエストを送っても作業が重複します。変更に対応するIssueがない場合は、先にIssueを立ててください。例外は、誤字の修正など、動作を変えない変更だけです。

### プルリクエストの本文に書くこと {#what-the-pull-request-body-must-contain}

1. Issue: `Fixes #N`と書きます。対応するIssueがない変更（上記の例外）では、動作を変えない変更であることを書いてください。
2. 原因: 問題が起きた理由を、自分の言葉で書いてください。差分の内容の説明は、原因の説明になりません。
3. 検証: 変更前に問題を再現した方法と、変更後に実行したテストを書いてください。
4. AIの利用: AIツールを使ったかどうかを書いてください。使った場合は、用途（コード、テスト、本文）と、変更をAIにどのようにレビューさせたかも書いてください。使っていない場合は「None」と書きます。

### AIツールの利用

AIツールを使ってもかまいませんが、変更の責任はあなたにあります。変更のすべての行を理解し、レビューの質問に自分の言葉で答えられるようにしてください。作成者が変更を説明できないプルリクエストは閉じます。

## コードへの貢献

以下が必要です。

- Node.js v24以降
- Rustの最新の安定版（[rustup](https://rustup.rs/)でインストールしてください）。JSXとタグ付きテンプレートリテラルのパーサーはRustで書かれていて、テストでは手元でビルドしたものを実行します
- Yarn 4.x

これらをインストールせずに、クローンしたリポジトリからビルドしたMarkuplintをDockerで実行できます。[Dockerfile](https://github.com/markuplint/markuplint/blob/dev/Dockerfile)で、CLIをイメージとしてビルドできます。

コードを書いた際は、次のことをお願いしています。

- `yarn lint`でコードの整形とリントチェックをしてください
- `yarn build`でビルドが正常に行われることを確認してください。ネイティブコードは別のコマンド`yarn build:js-native`でビルドします。最初のテストの前と、`crates/`の中が変わったときに実行してください
- `yarn test`でテストが成功することを確認してください。specファイルの型チェックも同時に行われます。プルリクエストのCIは、LinuxとNode.js 26だけでテストします。ネイティブコードを変えた場合は、その部分をプルリクエストではLinux x64とWebAssemblyで、マージキューではほかのプラットフォームでもテストします（macOS arm64での実行だけはマージ後です）。macOS、Windows、Node.js 24、Bun、Deno、パッケージマネージャーごとの検証環境は、`.github/workflows/nightly.yml`が1日1回`dev`でテストします。変更がこれらに影響する場合は、自分で確認してください。Dockerイメージは、イメージそのもの（`Dockerfile`など）を変えた場合はプルリクエストで、イメージの中でインストールやビルドをするもの（`yarn.lock`など）を変えた場合はマージキュー（`v6`へのプルリクエストではそのプルリクエスト）でビルドします。それ以外の変更では、1日1回`dev`でビルドします
- トピックブランチにプッシュし、`dev`に対してプルリクエストを作成してください（Issueに付いているバージョンのラベルが`v6`だけの場合は`v6`に対して作成します）。本文には[プルリクエストの本文に書くこと](#what-the-pull-request-body-must-contain)の内容を書いてください。レビュアーは自動で割り当てられます
