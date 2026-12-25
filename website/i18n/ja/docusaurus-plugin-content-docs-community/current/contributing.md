# コントリビュート

ご興味をもっていただきありがとうございます。

以下の事項でご貢献いただけます。

- [問題やバグを報告する](https://github.com/markuplint/markuplint/issues)
- W3C/WHATWGの仕様変更に伴う[スキーマ](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)の更新
- [新機能の要望・提案](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Features%3A+Proposal&template=feature.md&title=Supporting+for)
- APIやCLIの改善
- 仕様に沿ったリント設計の見直し
- ドキュメントや[ウェブサイト](https://markuplint.dev/)の改善
- 運用方法の再設計と改善
- [テスト](https://github.com/markuplint/markuplint/actions?query=workflow%3ATest)や[カバレッジ](https://coveralls.io/github/markuplint/markuplint?branch=main)の改善
- プラグインの開発

目的は、すべての開発者により良いマークアップができることと、多様なプロジェクトそれぞれに適合することです。そのため、みなさんの協力が必要です。あなたの思いが、多様性につながります。

## コードへの貢献

以下が必要です。

- Node.js v24以降
- Rustの最新の安定版（[rustup](https://rustup.rs/)でインストールしてください）: JSXパーサがRustで書かれていて、テストは手元でビルドしたものを実行します
- Yarn 4.x

リポジトリをクローンした後、これらをインストールせずに、そのリポジトリからビルドした markuplint を Docker で実行することも可能です。[Dockerfile](https://github.com/markuplint/markuplint/blob/dev/Dockerfile)が CLI をイメージとしてビルドします。

コードを書いた際は、次のことをお願いしています。

- `yarn lint`でコードの整形とリントチェックをしてください
- `yarn build`でビルドが正常に行われることを確認してください。ネイティブコードは別のコマンド`yarn build:js-native`でビルドします。最初のテストの前と、`crates/`の中が変わったときに実行してください
- `yarn test`でテストが成功することを確認してください
- トピックブランチにプッシュし、プルリクエストを作成してください
- 以下のレビュアーをアサインします。
  - コード全般、コードの改善の場合: @yusukehirao
  - プラグイン開発の場合: @yusukehirao
  - ドキュメントおよびウェブサイト関連の場合: @yusukehirao, @kagankan
