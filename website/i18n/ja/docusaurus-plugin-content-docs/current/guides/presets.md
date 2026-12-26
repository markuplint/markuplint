# プリセットを使う

プリセットは、1行の設定で適用できるルールのセットです。ルールをひとつずつ有効にする代わりに、`extends`プロパティにプリセットを指定します。

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

## どのプリセットを選ぶべきか

プロジェクトの種類に合わせて選んでください。

| プロジェクトの種類             | 推奨プリセット                       |
| ------------------------------ | ------------------------------------ |
| 静的HTML（フレームワークなし） | `markuplint:recommended-static-html` |
| React / Next.js / Preact       | `markuplint:recommended-react`       |
| Vue / Nuxt                     | `markuplint:recommended-vue`         |
| Svelte / SvelteKit             | `markuplint:recommended-svelte`      |
| その他・汎用                   | `markuplint:recommended`             |

すべての推奨プリセットは同じ基本プリセット（`a11y`、`html-standard`、`performance`、`rdfa`、`security`）を含みます。フレームワーク向けのものには、さらに固有のルールが追加されています。

## プリセットの適用

### 推奨プリセット

- `markuplint:recommended`
- `markuplint:recommended-static-html`
- `markuplint:recommended-react`
- `markuplint:recommended-vue`
- `markuplint:recommended-svelte`

推奨プリセットには、すべての[基本プリセット](#base-presets)が含まれています。`markuplint:recommended`以外は、それぞれ独自のルールも含みます（例: [`markuplint:recommended-static-html`](#preset-static-html)、[`markuplint:recommended-react`](#preset-react)）。

### 基本プリセット {#base-presets}

必要な基本プリセットだけを選んで使うこともできます。

- `markuplint:a11y`
- `markuplint:html-standard`
- `markuplint:performance`
- `markuplint:rdfa`
- `markuplint:security`

```json class=config
{
  "extends": ["markuplint:html-standard", "markuplint:a11y"]
}
```

各プリセットに含まれるルールは[ルールセット](#rulesets-of-base-presets)を参照してください。

## プリセット内の名前付きルール {#named-rules}

プリセットのチェックの一部は、名前付きルールとして定義されています。名前付きルールは`namespace/rule-name`形式の名前を持ち、違反レポートに表示されます（例: `a11y/html-lang`）。

`rules`プロパティで、名前付きルールを無効にしたり、深刻度を変えたりできます。ワイルドカードを使えば、名前空間内の名前付きルールをまとめて無効にできます。

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // 特定の名前付きルールを無効化
    "a11y/html-lang": false,

    // 名前付きルールの深刻度を変更
    "a11y/no-autofocus-outside-dialog": { "severity": "warning" },

    // 名前空間内のすべての名前付きルールを無効化
    "a11y/*": false
  }
}
```

複数のプリセットが同じベースルールを含む場合（例: `a11y/id-duplication`と`html-standard/id-duplication`）、それぞれ独立して実行され、個別に違反を報告します。設定も個別に指定できます。

名前付きルールの一覧は、以下の[ルールセットの表](#rulesets-of-base-presets)を参照してください。

## プリセットのルールセット {#rulesets-of-base-presets}

### `markuplint:a11y` {#preset-a11y}

| 名前付きルール                                       | 解説                                                                                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a11y/id-duplication`                                | `id`属性値が同じツリー内で重複している場合に警告します。IDが重複していると機械可読性が損なわれ、支援技術で問題が起きます。                         |
| `a11y/no-refer-to-non-existent-id`                   | `for`、`form`、`aria-*`などに指定されたIDが同じツリー内に存在することを確認します。                                                                |
| `a11y/no-broken-fragment-link`                       | ハイパーリンクに指定されたフラグメントが同じドキュメント内に存在するIDを参照していることを確認します。                                             |
| `a11y/wai-aria/unsupported-element`                  | ARIA属性をまったくサポートしない要素に、ARIA属性を指定することを禁止します。                                                                       |
| `a11y/wai-aria/non-existent-role`                    | WAI-ARIA仕様に存在しないロールが指定された場合に警告します。                                                                                       |
| `a11y/wai-aria/abstract-role`                        | 抽象ロールが使用された場合に警告します。                                                                                                           |
| `a11y/wai-aria/permitted-roles`                      | ARIA in HTMLで要素に許可されていないロールが指定された場合に警告します。                                                                           |
| `a11y/wai-aria/implicit-role`                        | 要素の暗黙のロールと同じロールが明示的に指定された場合に警告します。                                                                               |
| `a11y/wai-aria/implicit-props`                       | ARIAプロパティが等価なネイティブHTML属性と同じ意味を重複して指定している場合に警告します。                                                         |
| `a11y/wai-aria/contradictory-props`                  | ARIAプロパティの値が等価なネイティブHTML属性と矛盾している場合に警告します。                                                                       |
| `a11y/wai-aria/required-props`                       | ロールに必須のARIAプロパティが指定されていない場合に警告します。                                                                                   |
| `a11y/wai-aria/disallowed-props`                     | 要素の計算されたロールで許可されていないARIAプロパティ・ステートが使われている場合に警告します。                                                   |
| `a11y/wai-aria/prohibited-naming`                    | 名前の指定が禁止されている要素に`aria-label`、`aria-labelledby`、`aria-braillelabel`が使われている場合に警告します。                               |
| `a11y/wai-aria/element-supports-aria-prop`           | ARIA in HTMLの要素ごとの制約で禁止されているARIAプロパティ・ステートが使われている場合に警告します。                                               |
| `a11y/wai-aria/deprecated-role`                      | 非推奨（廃止予定）のロールが使用された場合に警告します。                                                                                           |
| `a11y/wai-aria/deprecated-props`                     | ロールに対して非推奨のARIAプロパティ・ステートが使用された場合に警告します。                                                                       |
| `a11y/wai-aria/value`                                | ARIAプロパティ・ステートの値が期待される型に適合しない場合に警告します。                                                                           |
| `a11y/wai-aria/required-owned-elements`              | ロールが必要とする子ロールを含んでいない場合に警告します。                                                                                         |
| `a11y/wai-aria/required-parent-role`                 | 明示的なロールを持つ要素が必須の親コンテキストの外に配置された場合に警告します。                                                                   |
| `a11y/wai-aria/tab-requires-tabpanel`                | アクティブな`tab`ロールの要素に対応する`tabpanel`ロールの要素がない場合に警告します。                                                              |
| `a11y/wai-aria/hidden-until-found`                   | `hidden`属性がHidden Until Found状態である要素に`aria-hidden="true"`を指定することを禁止します。                                                   |
| `a11y/wai-aria/aria-owns-duplicate-owner`            | 同じ要素を複数の要素の`aria-owns`属性から参照することを禁止します。                                                                                |
| `a11y/wai-aria/aria-owns-circular-reference`         | 要素を自分自身の祖先にしてしまう`aria-owns`属性を禁止します。                                                                                      |
| `a11y/wai-aria/aria-owns-on-presentational-children` | 子孫がプレゼンテーショナルになるロールの要素に`aria-owns`属性を指定することを禁止します。                                                          |
| `a11y/wai-aria/presentational-children`              | 子孫がプレゼンテーショナルになるロールの子孫要素にARIA属性が指定された場合に警告します。                                                           |
| `a11y/wai-aria/no-global-prop`                       | 明示的なロールを持たない要素にグローバルでないARIAプロパティが指定された場合に警告します。                                                         |
| `a11y/wai-aria/default-value`                        | ARIAプロパティに仕様で定義されたデフォルト値が明示的に指定された場合に警告します。                                                                 |
| `a11y/wai-aria/interaction-in-hidden`                | `aria-hidden`で非表示にされたサブツリー内にフォーカス可能なインタラクティブ要素がある場合に警告します。                                            |
| `a11y/require-accessible-name`                       | 要素のARIAロールに必要なアクセシブルな名前がない場合に警告します。                                                                                 |
| `a11y/redundant-accessible-name`                     | アクセシブルな名前が複数の方法で指定され、優先度の高いものが低いものを上書きしている要素を検出します。                                             |
| `a11y/label-has-control`                             | `<label>`要素が関連するコントロール要素を持たない場合に警告します。                                                                                |
| `a11y/landmark-roles`                                | `banner`、`main`、`contentinfo`がトップレベルのランドマークであることを確認します。                                                                |
| `a11y/require-landmark-label`                        | ロールが重複するランドマークが一意のアクセシブルな名前を持つことを確認します。                                                                     |
| `a11y/required-h1`                                   | ドキュメント内にレベル1の見出しがない場合に警告します。HTMLの計算されたレベル、アクセシビリティのレベル、プリテンダーの`h1`のいずれも対象です。    |
| `a11y/no-duplicate-h1`                               | ドキュメント内にレベル1の見出しが複数ある場合に警告します。                                                                                        |
| `a11y/heading-levels-match-aria`                     | HTMLの計算された見出しレベルとアクセシビリティの見出しレベルが異なる場合に警告します。                                                             |
| `a11y/html-lang`                                     | 支援技術がドキュメントの言語を識別できるよう、`<html>`要素に`lang`属性を必須とします。                                                             |
| `a11y/abbr-title`                                    | 略語の元の語句を示すため、`<abbr>`要素に`title`属性を必須とします。                                                                                |
| `a11y/media-track`                                   | キャプションと説明のため、`<audio>`や`<video>`に`<track>`要素を必須とします。                                                                      |
| `a11y/video-autoplay-muted`                          | 予期しない音声を防ぐため、`autoplay`属性を持つ`<video>`要素に`muted`属性を必須とします。                                                           |
| `a11y/no-accesskey`                                  | 支援技術のショートカットと競合する可能性があるため、`accesskey`属性を禁止します。                                                                  |
| `a11y/tabindex-restrict`                             | 自然なタブ順序を壊さないよう、`tabindex`属性を`-1`または`0`のみに制限します。                                                                      |
| `a11y/no-autofocus-outside-dialog`                   | フォーカスを強制的に奪う`autofocus`属性を禁止します。ただし、`dialog`要素とその子孫では許可されます。                                              |
| `a11y/viewport-no-user-scalable`                     | 低視力ユーザーのズーム操作を妨げることがあるため、viewportメタタグの`user-scalable=no`を禁止します。                                               |
| `a11y/no-consecutive-br`                             | `<br>`タグが連続している場合に警告します。代わりにCSSのマージンや適切なブロック要素を使ってください。                                              |
| `a11y/no-ambiguous-navigable-target-names`           | リンクで、`_blank`などの特別なキーワードが、タイプミスで無効なターゲット名になるのを防ぎます。                                                     |
| `a11y/use-list`                                      | テキストノードの先頭に箇条書き文字がある場合、リスト要素の使用を促します。                                                                         |
| `a11y/table-row-column-alignment`                    | `colspan`と`rowspan`を考慮して、テーブルの行と列の数が一貫していることを確認します。                                                               |
| `a11y/no-table-cell-overlap`                         | 2つのセルが同じスロットを覆うことになる`rowspan`、`colspan`の値を禁止します。                                                                      |
| `a11y/no-table-span-overflow`                        | `<thead>`、`<tbody>`、`<tfoot>`の末尾を越えて伸びる`rowspan`を禁止します。                                                                         |
| `a11y/no-empty-table-track`                          | セルがひとつも開始しないテーブルの行または列を禁止します。                                                                                         |
| `a11y/no-merge-cells`                                | 結合されたセルは支援技術での扱いが難しいため、テーブルセルの`colspan`と`rowspan`属性を禁止します。                                                 |
| `a11y/neighbor-popovers`                             | ポップオーバートリガーと対応するターゲットがDOM上で隣接していない場合に警告します。                                                                |
| `a11y/summary-no-interactive`                        | `<summary>`の中のインタラクティブコンテンツを禁止します。支援技術がアクセスできない場合や、マウスイベントが`<summary>`に伝播しない場合があります。 |
| `a11y/require-dialog-autofocus`                      | `showModal()`メソッドで表示されるダイアログの中に、`autofocus`属性を持つ要素があることを必須とします。                                             |

### `markuplint:html-standard` {#preset-html-standard}

このプリセットは、属性が仕様に準拠しているかをチェックするため、ベースルールの[`no-unknown-attr`](/docs/rules/no-unknown-attr)、[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)、[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)も有効にします。特定の属性を制限する名前付きルール（例: `a11y/no-accesskey`）は、代わりに[`no-restricted-attr`](/docs/rules/no-restricted-attr)を使用します。このルールは、設定で指定された属性だけを報告し、仕様に準拠しているかはチェックしません。

| 名前付きルール                                   | 解説                                                                                                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `html-standard/id-duplication`                   | `id`属性値が同じツリー内で重複している場合に警告します。                                                                                                                                                    |
| `html-standard/no-duplicate-autofocus`           | 同じ自動フォーカスのスコープ起点要素の中で、複数の要素に`autofocus`属性を指定することを禁止します。                                                                                                         |
| `html-standard/no-duplicate-visible-main`        | ドキュメント内に表示状態の`<main>`が複数存在することを禁止します。                                                                                                                                          |
| `html-standard/no-refer-to-non-existent-id`      | `for`、`form`、`aria-*`などに指定されたIDが同じツリー内に存在することを確認します。                                                                                                                         |
| `html-standard/attr-duplication`                 | 重複した属性を禁止します。パーサーは2つ目以降の属性を無視します。                                                                                                                                           |
| `html-standard/deprecated-attr`                  | 仕様から完全に削除された（廃止された、非準拠の）属性を使用してはなりません。                                                                                                                                |
| `html-standard/no-deprecated-attr`               | 仕様またはBCDが非推奨（まだ定義されているが、使用が推奨されない）とする属性に警告します。                                                                                                                   |
| `html-standard/deprecated-element`               | 仕様から完全に削除された（廃止された、非準拠の）要素を使用してはなりません。                                                                                                                                |
| `html-standard/no-deprecated-element`            | 仕様またはBCDが非推奨（まだ定義されているが、使用が推奨されない）とする要素に警告します。                                                                                                                   |
| `html-standard/doctype`                          | 後方互換モードを回避するため、DOCTYPEを必須とします。                                                                                                                                                       |
| `html-standard/no-obsolete-doctype`              | 廃止されたDOCTYPE（公開識別子を持つもの、または仕様が例外として許容するレガシー文字列以外のシステム識別子を持つもの）を使用してはなりません。                                                               |
| `html-standard/permitted-contents`               | HTML仕様で親要素に許可されていない子要素がある場合に警告します。                                                                                                                                            |
| `html-standard/no-disallowed-ancestor`           | コンテンツモデルが禁止する祖先要素の子孫として要素が出現した場合、またはコンテンツモデルが限定する祖先要素以外を祖先に持つ場合に警告します（例: `<address>`の中の`<address>`、`<section>`の中の`<main>`）。 |
| `html-standard/require-ancestor`                 | 要素が必須の祖先要素の外に出現した場合に警告します（例: `<map>`の外の`<area>`）。                                                                                                                           |
| `html-standard/no-duplicate-sibling-attr`        | コンテンツモデルが兄弟間で一意とする属性が、同じ親内の同種の要素に複数出現した場合に警告します。                                                                                                            |
| `html-standard/required-attr`                    | HTML仕様で定義された必須属性が要素に存在しない場合に警告します。                                                                                                                                            |
| `html-standard/script-content`                   | `<script type="importmap">`の内容を検証します。                                                                                                                                                             |
| `html-standard/valid-speculation-rules`          | `<script type="speculationrules">`の内容を検証します。                                                                                                                                                      |
| `html-standard/no-orphaned-end-tag`              | 対応する開始タグのない終了タグが現れた場合に警告します。これは構文解析エラーです。                                                                                                                          |
| `html-standard/no-stray-head-or-body-tag`        | `head`が暗黙的に終了したために余った`</head>`や、2つ目の`<body>`を禁止します。                                                                                                                              |
| `html-standard/no-stray-start-tag-or-doctype`    | 書かれた場所が原因でHTMLパーサーに無視される開始タグとDOCTYPEを禁止します（例: `<div>`の中の`<td>`）。                                                                                                      |
| `html-standard/no-content-after-body`            | `<body>`を閉じる終了タグの後の開始タグやテキストを禁止します。                                                                                                                                              |
| `html-standard/no-unclosed-element-at-eof`       | 終了タグを必要とする要素が、ファイルの終わりまで開いたままになることを禁止します。                                                                                                                          |
| `html-standard/meta-charset-position`            | 文字エンコーディング宣言がドキュメントの先頭1024バイト以内にあることを必須とします。                                                                                                                        |
| `html-standard/heading-levels`                   | 各見出しは前の見出しと同じか1レベル大きい必要があります。                                                                                                                                                   |
| `html-standard/placeholder-label-option`         | `<select>`要素がプレースホルダーラベルオプション（空の値を持つ最初の`<option>`）を必要とするかどうかを確認します。                                                                                          |
| `html-standard/require-datetime`                 | `<time>`要素の内容が有効な日時文字列でない場合、`datetime`属性が必要であると警告します。                                                                                                                    |
| `html-standard/srcset-sizes-constraint`          | `srcset`が幅ディスクリプタを使用する場合は`sizes`を、またその逆も必須とします。                                                                                                                             |
| `html-standard/no-mixed-srcset-descriptors`      | `srcset`属性内で幅ディスクリプタとピクセル密度ディスクリプタを混在させることを禁止します。                                                                                                                  |
| `html-standard/sizes-auto-requires-lazy-loading` | `sizes="auto"`を使用する箇所では`loading="lazy"`を必須とします。                                                                                                                                            |
| `html-standard/no-always-matching-source`        | `srcset`付きの後続兄弟を持つ`<source>`に`media`または`type`属性を必須とします。                                                                                                                             |
| `html-standard/link-types`                       | `rel`属性のリンクタイプキーワードを検証します。                                                                                                                                                             |
| `html-standard/form-attr-references-form`        | `form`属性が、実在する`<form>`のIDを参照することを必須とします。                                                                                                                                            |
| `html-standard/input-list-references-datalist`   | `<input>`の`list`属性が、実在する`<datalist>`のIDを参照することを必須とします。                                                                                                                             |
| `html-standard/label-for-references-labelable`   | `<label>`の`for`属性が、実在するラベル付け可能要素のIDを参照することを必須とします。                                                                                                                        |
| `html-standard/label-no-multiple-controls`       | `<label>`の中の複数のコントロールと、`for`属性が参照していないコントロールを禁止します。                                                                                                                    |
| `html-standard/map-id-name-match`                | `<map>`に`id`と`name`の両方があるとき、同じ値であることを必須とします。                                                                                                                                     |
| `html-standard/usemap-references-map`            | `usemap`属性が、`<map>`への有効なハッシュ名参照であることを必須とします。                                                                                                                                   |
| `html-standard/meter-value-bounds`               | `<meter>`の値（`min`、`max`、`value`、`low`、`high`、`optimum`）が、定められた大小関係にあることを必須とします。                                                                                            |
| `html-standard/progress-value-bounds`            | `<progress>`の`value`が`max`（ないときは`1`）以下であることを必須とします。                                                                                                                                 |
| `html-standard/no-extra-selected-options`        | `multiple`属性のない`<select>`の中で、複数の`<option>`に`selected`属性を指定することを禁止します。                                                                                                          |
| `html-standard/itemprop-requires-itemscope`      | `itemprop`が必ずアイテムに属することを必須とします。                                                                                                                                                        |
| `html-standard/head-charset-utf8`                | ドキュメントの`head`に`<meta charset="UTF-8">`要素を必須とします。                                                                                                                                          |
| `html-standard/no-duplicate-charset`             | ドキュメント内に`<meta charset>`が複数存在することを禁止します。                                                                                                                                            |
| `html-standard/no-duplicate-description`         | ドキュメント内に`<meta name="description">`が複数存在することを禁止します。                                                                                                                                 |
| `html-standard/no-charset-http-equiv-coexist`    | `<meta charset>`と`<meta http-equiv="content-type">`の併用を禁止します。                                                                                                                                    |
| `html-standard/no-base-after-link-or-script`     | `<base>`が`<link>`と`<script>`より前にあることを必須とします。                                                                                                                                              |
| `html-standard/no-small-in-heading`              | `<h1>`〜`<h6>`内で`<small>`を使用すべきではありません。                                                                                                                                                     |
| `html-standard/figure-no-caption`                | `<figure>`内で`<table>`が`<figcaption>`以外の唯一のコンテンツである場合、`<caption>`を省略して`<figcaption>`を使用すべきです。                                                                              |
| `html-standard/input-pattern-title`              | `<input>`要素に`pattern`属性が指定されている場合、パターンの説明として`title`属性を含めるべきです。                                                                                                         |
| `html-standard/no-nested-details-name`           | 同じ名前グループ内の別の`<details>`要素の子孫である`<details>`要素をドキュメント内に含めることはできません。                                                                                                |
| `html-standard/no-shortcut-icon`                 | `<link rel>`の`shortcut`キーワードは不要です。代わりに`rel="icon"`を使用してください。                                                                                                                      |

### `markuplint:performance` {#preset-performance}

| 名前付きルール                    | 解説                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `performance/head-charset-utf8`   | ドキュメントの`head`に`<meta charset="UTF-8">`要素を必須とします。                                         |
| `performance/script-defer`        | レンダリングブロッキングを避けるため、スクリプトを遅延読み込み・解析すべきです。                           |
| `performance/img-aspect-ratio`    | Cumulative Layout Shiftを避けるため、`<img>`に`width`と`height`属性を必須とします。                        |
| `performance/iframe-lazy-loading` | ビューポート外の要素によるレンダリングブロッキングを避けるため、`<iframe>`に`loading=lazy`を必須とします。 |

### `markuplint:rdfa` {#preset-rdfa}

このプリセットは、`<meta property>`の`property`と`content`属性を許可するように、`no-unknown-attr`、`no-disallowed-attr`、`no-invalid-attr-value`を設定します。これにより、Open GraphなどのRDFaベースのメタデータが違反として報告されなくなります。同じ要素に対する`require-attr`も無効にします。

このプリセットに名前付きルールはありません。

### `markuplint:recommended-static-html` {#preset-static-html}

すべての[基本プリセット](#base-presets)に加えて、以下のルールが含まれます。

| 名前付きルール                                 | 解説                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `static-html/character-reference`              | テキストノードまたは属性値で`<`が文字参照でエスケープされていない場合に警告します。                           |
| `static-html/no-malformed-character-reference` | `&...;`の形をした文字参照が不正な形式（未知の名前、セミコロンの欠落、不正な数値参照）である場合に警告します。 |
| `static-html/end-tag`                          | 終了タグを省略できるかどうかを人が判断するのは難しいため、常に終了タグを書くことを推奨します。                |

### `markuplint:recommended-react` {#preset-react}

すべての[基本プリセット](#base-presets)に加えて、以下のルールが含まれます。

| 名前付きルール          | 解説                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `react/no-hard-code-id` | IDをハードコーディングしたコンポーネントは、ドキュメント内でIDが一意でなければならないため、重複してマウントできません。動的なIDを使用してください。 |

### `markuplint:recommended-vue` {#preset-vue}

すべての[基本プリセット](#base-presets)に加えて、以下のルールが含まれます。

| 名前付きルール        | 解説                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue/no-hard-code-id` | IDをハードコーディングしたコンポーネントは、ドキュメント内でIDが一意でなければならないため、重複してマウントできません。動的なIDを使用してください。 |

### `markuplint:recommended-svelte` {#preset-svelte}

すべての[基本プリセット](#base-presets)に加えて、以下のルールが含まれます。

| 名前付きルール           | 解説                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `svelte/no-hard-code-id` | IDをハードコーディングしたコンポーネントは、ドキュメント内でIDが一意でなければならないため、重複してマウントできません。動的なIDを使用してください。 |

## 次のステップ

- [ルールを適用する](/docs/guides/applying-rules): プリセットのルールをカスタマイズしたり、個別のルールを追加したりする
- [HTML以外で使う](/docs/guides/beyond-html): JSX、Vue、Svelteなどのパーサーを設定する
- [設定](/docs/configuration): 設定ファイルの形式とプロパティ
