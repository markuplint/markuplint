---
sidebar_position: 1
title: 'v4からv5'
---

# v4からv5へのマイグレーション

v4の最後の安定版（`v4.18.3`）からv5へ移行するためのガイドです。

:::caution[はじめに]
Markuplint v5のパッケージは、すべてNode.js **v24.0.0以降**が必要です。先にNode.jsを更新してください。詳しくは[Node.js](/docs/migration/v4-to-v5/nodejs)を参照してください。
:::

:::danger[非推奨の警告が出ない変更]
改名または分割されたルールは、ほぼすべてv6まで旧名のまま使え、非推奨の警告が出ます。ただし、次の変更には**警告が出ません**。

- `permitted-contents`、`no-refer-to-non-existent-id`、`label-has-control`は、名前はそのままで、検査の一部が新しいルールに移りました。プリセットを使わずにこれらのルールを有効にしている場合、移った検査は実行されなくなります。また、プリセットを片方だけ継承すると、足りない検査があります。`html-standard`だけの場合は`no-broken-fragment-link`、`a11y`だけの場合は`label-no-multiple-controls`が含まれません。
- テーブルモデルを検査する3つのルール（`no-table-cell-overlap`、`no-table-span-overflow`、`no-empty-table-track`）は、デフォルトの深刻度が`warning`から`error`に変わりました。

詳しくは[改名と分割](/docs/migration/v4-to-v5/rules/rule-names#known-migration-gap)を参照してください。
:::

:::info[v5で追加された検査（設定の変更は不要、非推奨の警告なし）]
v5では、属性値以外の検査もいくつか厳しくなりました（属性値については[`invalid-attr`](/docs/migration/v4-to-v5/rules/invalid-attr#additional-patterns-not-covered-above)を参照してください）。これらは設定を変えなくても実行されます。v4には対応する検査がなかったため、非推奨の警告も出ません。

- `no-prohibited-naming`：明示的な`role`のない自律カスタム要素（`<x-y>`、`is=`なし）には、`aria-label`、`aria-labelledby`、`aria-braillelabel`を指定できなくなりました。名前付けのできるロールを追加するか、属性を削除してください。
- `element-supports-aria-prop`：要素や文脈によるARIA属性の制約が3つ追加されました（[#3735](https://github.com/markuplint/markuplint/issues/3735)）。html-specで`properties: false`と定義されている要素（`<input type="hidden">`など）には、`aria-*`属性を一切指定できません。`button[popovertarget]`は開閉状態が暗黙的に決まるため、`aria-expanded`を指定できません。`details`の中の`summary`にも`aria-expanded`を指定できません。
- `permitted-contents`：MathML要素の子要素の数を厳密に検査します（たとえば`mfrac`には子要素がちょうど2つ必要です）。SVGの`<a>`は入れ子にできません（SVG2 §17.6）。`<dl>`の中の`<div>`に入れられる`dt`+/`dd`+のグループは1つだけです。グループが複数ある場合は、`<dl>`の直下に、グループごとに`<div>`を1つずつ置いてください。
:::

## 手順

1. Node.js v24以降をインストールし、CIの設定も更新します。[Node.js](/docs/migration/v4-to-v5/nodejs)を参照してください。
2. `markuplint`とすべての`@markuplint/*`パッケージを、同じバージョンのv5に上げます。
3. htmxかAlpine.jsを使っている場合は、[フレームワークパーサー](/docs/migration/v4-to-v5/framework)に従ってパッケージを変更します。
4. Markuplintを一度実行します。改名または分割されたルールについて、置き換え先が報告されます。

   ```
   Rule "table-row-column-alignment" is deprecated and will be removed in v6.
   Use no-table-cell-overlap, no-table-span-overflow, no-empty-table-track, consistent-table-row-length instead.
   ```

   このメッセージに従って設定を書き換えます。上で挙げた「警告が出ない変更」は報告されないので、[改名と分割](/docs/migration/v4-to-v5/rules/rule-names#known-migration-gap)を見て手作業で確認してください。

   書き換えたあとにルールが期待どおりに動作しない場合は、不具合を疑う前に、対象のファイルに対して`markuplint --show-config=details`を実行してください。詳しくは[CLI](/docs/migration/v4-to-v5/cli#diagnosing-config-drift-with---show-configdetails)を参照してください。

5. v4と同じように、警告があるときにCIを失敗させたい場合は、`--no-allow-warnings`を追加します。[CLI](/docs/migration/v4-to-v5/cli)を参照してください。
6. `--config`を使っている場合は、`.markuplintrc`とのマージを前提にしていないか確認します。v5ではマージされません。
7. `extends`を使っていて、ルールの値が配列の場合や`options`がネストしている場合は、[設定](/docs/migration/v4-to-v5/config)を参照してください。

:::tip[AIによるマイグレーション支援]
[Claude Code](https://claude.com/claude-code)を使う場合は、次のコマンドを実行します。

```bash
npx skills add markuplint/markuplint@migrations/v4-v5
```

:::

## ユーザー向け

| 領域                                                         | 概要                                                                                                                                                                                     | 影響を受ける人           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| [Node.js](/docs/migration/v4-to-v5/nodejs)                   | 最小バージョンはv24.0.0（v4のドキュメントではv18.18.0）。JSXパーサーの対応環境。TypeScriptのターゲットはES2022。                                                                         | 全員                     |
| [CLI](/docs/migration/v4-to-v5/cli)                          | `--fix-dry-run`の追加。警告をデフォルトで許容（`--no-allow-warnings`でv4の動作に戻る）。`--config`はマージしない。`--show-config=details`で解決後の設定を確認できる。                    | CLI、CI                  |
| [設定](/docs/migration/v4-to-v5/config)                      | `ruleCommonSettings`、名前付きnodeRules、配列の上書き、オプションの浅いマージ、標準タグへのプリテンダーの無効化、`:closest()`の非推奨化、`overrides`の複数のglobがマッチしたときの順序。 | 設定を書く人             |
| [ARIA](/docs/migration/v4-to-v5/aria)                        | デフォルトがARIA 1.3になる。`wai-aria`は21ルールに展開され、v4でデフォルト無効だった検査やv4になかった検査も実行される。                                                                 | 全員                     |
| [フレームワークパーサー](/docs/migration/v4-to-v5/framework) | `@markuplint/htmx-parser`の削除。Alpine.jsのスペックは`@markuplint/alpine-spec`。                                                                                                        | htmx、Alpine.jsの利用者  |
| [AST](/docs/migration/v4-to-v5/ast)                          | 同梱のパーサー（html、vue、ejs、astro、mdx、jsx、svelte）は、引用符なしの属性値を`/`で区切らず、値の一部として扱う。`pug`には影響しない。                                                | 該当するパーサーの利用者 |

### ルール

| ページ                                                                                  | 概要                                                                                                   | 影響を受ける人                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| [改名と分割](/docs/migration/v4-to-v5/rules/rule-names)                                 | **まずここから。** 改名12件、分割10件、`wai-aria` → 21ルール、自分で追加する検査、深刻度、プリセット。 | 全員                                  |
| [invalid-attr](/docs/migration/v4-to-v5/rules/invalid-attr)                             | 4ルールに分割。`{ type: X }`ラッパーの廃止。                                                           | `allowAttrs`、`disallowAttrs`の利用者 |
| [required-element](/docs/migration/v4-to-v5/rules/required-element)                     | `require-element`に改名。ソースコードで省略された要素は、デフォルトでは要件を満たさない。              | `required-element`の利用者            |
| [deprecated-element](/docs/migration/v4-to-v5/rules/deprecated-element)                 | `no-obsolete-element`（`error`）と`no-deprecated-element`（`warning`）。                               | `deprecated-element`の利用者          |
| [table-row-column-alignment](/docs/migration/v4-to-v5/rules/table-row-column-alignment) | 4ルールに分割。うち3つは`error`になる。                                                                | `colspan`、`rowspan`、`<col>`のある表 |
| [parse-error](/docs/migration/v4-to-v5/rules/parse-error)                               | 致命的でないHTMLパースエラーを`severity.parseError`で報告できる。デフォルトは無効。                    | パースエラーも検査したい人            |
| [textlint](/docs/migration/v4-to-v5/rules/textlint)                                     | `@markuplint/rule-textlint`の削除。                                                                    | 旧`textlint`ルールの利用者            |

## 開発者向け

| 領域                                                         | 概要                                                                       | 影響を受ける人           |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------ |
| [ルール修正関数](/docs/migration/v4-to-v5/rule-fix-function) | 違反ごとに`fix`を指定する。v4の組み込みルールでは`--fix`は何もしなかった。 | カスタムルールの作者     |
| [API](/docs/migration/v4-to-v5/api)                          | 旧`exec()`のエクスポートを削除。`FixSummary`の追加。                       | Node.js APIの利用者      |
| [AST](/docs/migration/v4-to-v5/ast)                          | トークンのフィールドを改名。パーサーの型を削除。                           | パーサープラグインの作者 |

:::tip
MarkuplintをCLIやCIだけで使っている場合、「開発者向け」は読まなくてもかまいません。
:::
