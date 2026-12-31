# よくある質問

<!-- textlint-disable ja-technical-writing/no-exclamation-question-mark -->

## はじめたい

### 初心者ですが使っても大丈夫ですか？

大丈夫です。VS Codeであれば[拡張機能](https://marketplace.visualstudio.com/items?itemName=markuplint.markuplint-vscode)をインストールするだけですぐに使えます。Node.jsやコマンドラインの知識は不要です。また、[プレイグラウンドサイト](https://playground.markuplint.dev)なら、インストールせずに試せます。

### Reactで使えますか？

もちろん使えます。React（JSX）の他に、Vue、Svelte、Astro、Alpine.js、HTMX、Pug、PHPなどに対応しています。詳しくは[HTML以外で使う](/docs/guides/beyond-html)、またはそのまま使える設定例として[Reactプロジェクトのユースケース](/docs/configuration/usecases/react-project)をご覧ください。

### Angularに対応していないようですが？

公式には用意できておりませんが、有志の方が[`markuplint-angular-parser`](https://www.npmjs.com/package/markuplint-angular-parser)を作ってくださっています。こちらをご利用ください。

### 対応しているエディタはVS Codeだけですか？

公式に対応しているのはVS Codeですが、Cursor、Windsurf、VSCodiumなどVS Codeベースのエディタであれば、VS Code拡張機能をそのまま使えるため、動作するはずです。そのほかのエディタでは、`@markuplint/language-server`を使うと、Markuplintを言語サーバーとして実行できます。[LSP](https://microsoft.github.io/language-server-protocol/)に対応したクライアントであれば、どれからでも使えます。Claude CodeとOpenCodeの設定は[AIと使う](/docs/guides/ai#language-server)、Neovimは[パッケージのREADME](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/language-server)を参照してください。[VS Code拡張のソースコード](https://github.com/markuplint/markuplint/tree/main/vscode)も公開しています。

## 警告を解決したい

### OGPで怒られます

Open GraphプロトコルはHTMLとは異なる仕様のため、標準で対応していません。[対応できる設定例](/docs/rules/no-unknown-attr#the-open-graph-protocol)がありますので参考にしてください。

### `no-unknown-attr`ルールで怒られます

[`no-unknown-attr`](/docs/rules/no-unknown-attr)はHTMLの仕様に存在しない属性が要素に指定されていると警告します。フレームワークを利用していると頻繁に遭遇するかもしれません。[`allowAttrs`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)オプションで許可したい属性を追加できます。

ReactとVueに関してはスペックプラグインにより、各構文固有の属性には警告がでないように定義されています。（参考: [なぜスペックプラグインが必要なのですか](/docs/guides/beyond-html#why-need-the-spec-plugins)）

### `no-unescaped-char`ルールで怒られます

<!-- textlint-disable ja-technical-writing/ja-no-weak-phrase -->

[`no-unescaped-char`](/docs/rules/no-unescaped-char)は、デフォルトではエスケープされていない`<`だけを検出します。HTMLの通常のテキストでは、`<`をエスケープする必要があるためです。[`strict`](/docs/rules/no-unescaped-char#setting-strict-option)オプションを有効にすると、エスケープされていない`>`、`"`、`&`も検出します。これらはエスケープしなくても仕様に準拠しているので、テンプレートエンジンによっては誤検出になることがあります。その場合は、[ルールを無効にする](/docs/guides/ignoring-code)か、[Issueで報告](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix)してください。

<!-- textlint-enable ja-technical-writing/ja-no-weak-phrase -->

### `require-accessible-name`ルールで怒られます

[アクセシブルな名前](https://momdo.github.io/wai-aria-1.2/#dfn-accessible-name)は`aria-label`で解決できますが、最初の解決手段として使うのは避けましょう。[アクセシブルな名前の計算](https://w3c.github.io/accname/)は複雑で、要素によって得られる場所が異なります。

| 要素       | 主な名前が得られる場所 | `aria-label`の使用     |
| ---------- | ---------------------- | ---------------------- |
| `a`        | コンテンツ             | 可能（**推奨しない**） |
| `img`      | `alt`属性              | 可能（**推奨しない**） |
| `h1`〜`h6` | コンテンツ             | 可能（**推奨しない**） |
| `button`   | コンテンツ             | 可能（**推奨しない**） |
| `input`    | `label`要素            | 可能（**推奨しない**） |
| `select`   | `label`要素            | 可能（**推奨しない**） |
| `textarea` | `label`要素            | 可能（**推奨しない**） |

### 警告が出たコードをどうやって修正したらいいのかわかりません

<!-- textlint-disable ja-technical-writing/no-doubled-joshi, ja-technical-writing/ja-no-weak-phrase -->

基本的には、必要と言われた要素や属性は追加し、不要と言われた要素や属性は削除します。スタイルの修正が必要なら、スタイルを修正してください。HTMLの要素や属性にはルールがありますが、スタイルをどの要素に施すかにはルールはありません。ルールに準拠すると、アクセシビリティや互換性など多くのメリットがあります。

修正案を考えるには、HTMLの知識が必須です。Markuplintから警告を受けた要素や属性から少しずつ調べていくと良いでしょう。[HTML Standard](https://momdo.github.io/html/)の仕様を調べることが一番ですが、MDNの「[HTMLの学習: ガイドとチュートリアル](https://developer.mozilla.org/ja/docs/Learn/HTML)」から始めてもよいかもしれません。

<!-- textlint-enable ja-technical-writing/no-doubled-joshi, ja-technical-writing/ja-no-weak-phrase -->

### どう考えてもおかしくないのに警告がでます

バグの可能性が高いですが、まず確認してください。

- タグの出力や別のファイルがないと、マークアップが完結しないテンプレートではありませんか？[テンプレート言語で検査できること](/docs/guides/beyond-html#template-languages)を参照してください。
- ルールのページの「検出できないこと」や「未対応」に書かれていませんか？
- お使いのフレームワークのバージョンは、[サポートしている構文](/docs/guides/beyond-html#supported-syntaxes)の表にありますか？

検出できないことや未対応のことであれば、そのファイルや要素だけルールを無効にしてください。それ以外であれば[ご報告ください](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix)。バグと未対応の違いは、[サポートポリシー](/community/support-policy#bugs-and-unsupported)で説明しています。

## もっと知りたい

### Markuplintはアクセシビリティチェッカーとして機能しますか？

<!-- textlint-disable ja-technical-writing/no-doubled-joshi -->

Markuplintは、コードから静的に検出できるアクセシビリティの問題をチェックします。

- HTMLやSVG、WAI-ARIAが仕様に準拠しているか
- アクセシブルな名前の欠落、不正なARIAロール、不適切なランドマーク構造
- 設定したプロジェクト固有のルール

アクセシビリティは情報設計やビジュアルデザイン、コンテンツ戦略にも関わりますが、これらはコードの静的解析ではチェックできません。コードに関わる部分をMarkuplintに任せて、その他の問題に取り組む余裕が生まれることを期待しています。

<!-- textlint-enable ja-technical-writing/no-doubled-joshi -->

### HTMLHintやeslint-plugin-jsx-a11yと何が違うの？

主な違いは次のとおりです。

- 要素の親子関係（コンテンツモデル）をチェックします。
- ルールを適用する要素を、CSSセレクタ、拡張擬似クラス、正規表現で指定できます。
- HTMLとJSX以外に、17以上の構文に対応しています。

[HTMLHint](https://htmlhint.com/)や[eslint-plugin-jsx-a11y](https://github.com/jsx-eslint/eslint-plugin-jsx-a11y)にもそれぞれ独自の機能があります。すべて併用できます。

### JSONの出力に対応していますか？

CLIで`--format`オプションを使うと、JSONで出力できます。

```shell
markuplint "**/*.html" --format JSON
```

### E2Eテストに利用できますか？

もちろん利用できます。Markuplintは主にコンポーネント単位のチェック向けに設計されていますが、レンダリングされたHTMLもチェックできます。ブラウザのものではなく独自のHTMLパーサーを使うので、HTMLを文字列で渡す必要があります。サーバーが返したHTML文字列か、ブラウザのDOMツリーを変換した文字列を、[MarkuplintのAPI](/docs/api)に渡してください。

### CLIでglob形式が期待通りに動きません

シェルの種類によってはglob形式の挙動が異なります。クォーテーションで囲うのが確実です。

```shell
# ❌ シェルによってはMarkuplint CLIに渡される前にフルパスに展開される
markuplint **/*.html

# ✅ 文字列として渡され、内部でglob形式として処理される
markuplint "**/*.html"
```

### Markuplintがネイティブコードを読み込めません {#the-jsx-parser-cannot-load-its-native-code}

`@markuplint/jsx-parser`と`@markuplint/tagged-template-literal-parser`はネイティブコードで動作します。`@markuplint/pretenders`も、すべてのスキャン（`pretenders.scan`、`pretenders.auto`、`pretenders.globalComponents`、`npx @markuplint/pretenders`）と、`filePath`のあるpretenderの解決でネイティブコードを使います。Vue・Svelte・Astroのプロジェクトでも、これらを使う場合は必要です。ネイティブコードは`@markuplint/js-native-linux-x64-gnu`のように環境ごとのパッケージに分かれていて、パッケージマネージャーが環境に合うものをオプションの依存パッケージとしてインストールします。エラーには、試したパッケージとそれぞれの失敗の理由が表示されます。v5.11まではJavaScriptで書かれていたので、このパッケージはありませんでした。

- インストールされていない場合: Markuplintを実行する環境で、オプションの依存パッケージも含めて（`npm install --omit=optional`を使わずに）インストールし直してください。別の環境で作った`node_modules`には含まれていません。コンテナへコピーした`node_modules`や、CIのキャッシュから復元した`node_modules`がこれにあたります。DebianのイメージとAlpineのイメージも、Cライブラリが違うので別の環境です。それでもインストールされないときは、`package-lock.json`が、11.3.0より前のnpmによって別の環境で作られたものかもしれません（[npm/cli#4828](https://github.com/npm/cli/issues/4828)）。`package-lock.json`と`node_modules`を削除して、新しいnpmでインストールし直してください。
- インストールする環境と実行する環境が違う場合: 実行する環境をパッケージマネージャーに指定してください。npmでは`npm install --os=linux --cpu=x64 --libc=musl`、[pnpm](https://pnpm.io/settings#supportedarchitectures)と[Yarn](https://yarnpkg.com/configuration/yarnrc#supportedArchitectures)では設定の`supportedArchitectures`です。
- 対応していない環境の場合: ネイティブコードがあるのは、macOS、Windows、Linuxのx64とarm64です。Linuxではglibc 2.28以降かmuslが必要です。それ以外の環境では、WebAssembly版をインストールしてください。バージョンはエラーに表示されるもの（`@markuplint/js-native`と同じバージョン）にしてください。

  ```shell npm2yarn
  npm install -D @markuplint/js-native-wasm32@<version>
  ```

  結果はネイティブコードと同じですが、速度は遅くなります。何百段も入れ子になったJSXは、どちらでも`parse-error`になります。上限になる段数は、WebAssembly版のほうが少なくなります。`@markuplint/jsx-parser`、`@markuplint/tagged-template-literal-parser`、`@markuplint/pretenders`のどれかを更新したら、このパッケージも`@markuplint/js-native`と同じバージョンに更新してください。バージョンが違うと読み込まれません。

- Denoを使っている場合: `--allow-ffi`でネイティブコードの読み込みを許可してください。ローカルの`node_modules`ディレクトリも必要です（`deno.json`に`"nodeModulesDir": "auto"`を指定します）。[Denoがネイティブコードに対応している](https://docs.deno.com/runtime/fundamentals/node/)のは、そこにあるパッケージだけです。
- WebContainer（StackBlitzなど）を使っている場合: ネイティブコードを読み込めないので、最初の実行時にWebAssembly版をpnpmでダウンロードします。ダウンロードに失敗するときは、上の手順で`@markuplint/js-native-wasm32`をプロジェクトにインストールしてください。
- インストールしてもエディタのエラーが消えない場合: 言語サーバーは、再起動するまで前の結果を使い続けます。VS Codeでは、コマンド「Markuplint: Restart Language Server」を実行してください。

## バグを発見しました

ご利用ありがとうございます。まず、問題のある[ルールを無効にすれば](/docs/guides/ignoring-code#disable-by-selector)、すぐに対処できます。部分的な問題であれば、セレクタを使ってその要素だけ無効にしてください。他の箇所は引き続きチェックされます。

その後、[Issueを作成](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix)してお知らせください（日本語で構いません）。バグかどうかわからない場合も、そのままお知らせください。こちらで判断します。[X (Twitter)](https://x.com/markuplint)へのDMや「Markuplint」を含むツイートも拾いに行きます。

## 使っているものに対応していません {#not-supported-yet}

お使いの構文、バージョン、セレクタ、環境、提案段階の仕様に今ある機能が対応していない場合は、[未対応のIssueの一覧](https://github.com/markuplint/markuplint/issues?q=is%3Aissue+is%3Aopen+label%3AUnsupported)を探してください。見つかったら、👍を付けるか、お使いの状況をコメントしてください。なければ[Issueを作成](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md)してください。新しいルールやオプションがほしい場合は、代わりに[機能を要望](https://github.com/markuplint/markuplint/issues/new?template=feature.md)してください。

未対応のことはバグではありません。違いは[サポートポリシー](/community/support-policy#bugs-and-unsupported)で説明しています。

<!-- textlint-enable ja-technical-writing/no-exclamation-question-mark -->
