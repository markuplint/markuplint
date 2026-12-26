---
sidebar_position: 0
title: '改名と分割'
---

# ルールの改名と分割

v4の最後の安定版（`v4.18.3`）のルールのうち、改名または分割されたものの一覧です。オプションの形式も変わったルールについては、このセクションの各ルールのページで説明しています。ARIAのバージョンと`wai-aria`のオプションについては、[ARIA](/docs/migration/v4-to-v5/aria)を参照してください。

v5では組み込みルールを再編しました。ルール名の多くは動詞の接頭辞（`no-`、`require-`）で始まり、独立した検査ごとに1つのルールになり、仕様への準拠に関するメタデータが付きました。v4の38の組み込みルールは、v5で112になります。内訳は、改名が12、分割が10、`wai-aria`から独立したルールが21で、残りはv4になかった新しい検査です。

改名または分割されたルールは、旧名もエイリアスとして使えます。Markuplintは非推奨の警告を出し、設定を新しいルールに展開します。エイリアスはv6で削除されます。**名前が変わっていない**ルールには、検査の一部が別のルールに移っていてもエイリアスがありません。[自分で追加する必要がある検査](#known-migration-gap)を参照してください。

## カテゴリ

v4のカテゴリは5つ（`validation`、`a11y`、`naming-convention`、`maintainability`、`style`）でした。v5では、各ルールの`meta.ts`の`category`に基づく9つに分かれます。カテゴリはルール一覧のページでの分類に使うだけで、設定ファイルには書きません。

| カテゴリ          | 内容                                            |
| ----------------- | ----------------------------------------------- |
| `syntax`          | 構文解析レベルの適合性                          |
| `structure`       | コンテンツモデル、祖先、doctype、テーブルモデル |
| `attributes`      | 属性の名前と値の適合性                          |
| `references`      | IDとフラグメントの参照                          |
| `forms`           | フォームコントロールの検査                      |
| `a11y`            | ARIAとアクセシビリティ                          |
| `style`           | 書式や命名の好み                                |
| `maintainability` | マークアップの保守性                            |
| `compat`          | browserslist × BCD、実験的・非標準の機能        |

`naming-convention`（`class-naming`だけ）は`style`に統合しました。

## 1対1の改名 {#11-renames}

安定版v4の次の12ルールは、名前だけが変わりました。

| 旧名（v4）                  | 新名                       |
| --------------------------- | -------------------------- |
| `attr-duplication`          | `no-duplicate-attr`        |
| `id-duplication`            | `no-duplicate-id`          |
| `required-attr`             | `require-attr`             |
| `required-element`          | `require-element`          |
| `ineffective-attr`          | `no-ineffective-attr`      |
| `end-tag`                   | `require-end-tag`          |
| `disallowed-element`        | `no-restricted-element`    |
| `heading-levels`            | `no-skipped-heading-level` |
| `neighbor-popovers`         | `require-adjacent-popover` |
| `no-hard-code-id`           | `no-hardcoded-id`          |
| `no-use-event-handler-attr` | `no-event-handler-attr`    |
| `use-list`                  | `no-pseudo-list`           |

`require-attr`は、`required-attr`と同じく`{ name, value }`による照合ができます。[検査範囲の変更](#scope-changes)を参照してください。

## 分割

安定版v4の次の10ルールは分割されました。分割先のルールは個別に設定できます。

| 旧名（v4）                    | 分割先                             | 検査内容                                                                                                     |
| ----------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `invalid-attr`                | `no-unknown-attr`                  | 仕様で定義されていない属性名                                                                                 |
|                               | `no-disallowed-attr`               | 定義されているが、その場所では許可されない属性名（`noUse`、条件を満たさない場合、自律カスタム要素の`is`）    |
|                               | `no-invalid-attr-value`            | 値の型・文法                                                                                                 |
|                               | `no-restricted-attr`               | ユーザーが指定した`disallowAttrs`だけ。`disallowAttrs`が未設定ならエイリアスに含まれない                     |
| `doctype`                     | `require-doctype`                  | DOCTYPEの欠落                                                                                                |
|                               | `no-obsolete-doctype`              | 旧式の公開識別子・システム識別子（`about:legacy-compat`は引き続き許可）。`denyObsoleteType`が`false`なら除外 |
| `character-reference`         | `no-malformed-character-reference` | 不正な文字参照                                                                                               |
|                               | `no-unescaped-char`                | エスケープされていない`<`、曖昧な`&`                                                                         |
| `deprecated-attr`             | `no-obsolete-attr`                 | HTML LSで廃止された属性（`error`）                                                                           |
|                               | `no-deprecated-attr`               | 仕様またはBCDで非推奨の属性（`warning`）                                                                     |
| `deprecated-element`          | `no-obsolete-element`              | 廃止された要素（`error`）                                                                                    |
|                               | `no-deprecated-element`            | 非推奨の要素（`warning`）                                                                                    |
| `landmark-roles`              | `no-nested-top-level-landmark`     | 入れ子の`banner` / `main` / `contentinfo`（`ignoreRoles`は引き継ぐ）                                         |
|                               | `require-landmark-label`           | アクセシブルな名前のない重複したランドマーク。`labelEachArea`が`false`なら除外                               |
| `no-refer-to-non-existent-id` | `no-refer-to-non-existent-id`      | `DOMID`とARIAのID参照（名前は同じで、[エイリアスなし](#known-migration-gap)）                                |
|                               | `no-broken-fragment-link`          | `a[href]` / `area[href]`のフラグメント（`fragmentRefersNameAttr`はこのルールに移動）                         |
| `permitted-contents`          | `permitted-contents`               | 子要素のコンテンツモデル（名前は同じで、[エイリアスなし](#known-migration-gap)）                             |
|                               | `no-disallowed-ancestor`           | `forbiddenAncestors`                                                                                         |
|                               | `require-ancestor`                 | `descendantOf`                                                                                               |
|                               | `no-duplicate-sibling-attr`        | 兄弟要素の間で一意でなければならない属性（`track[default]`など）                                             |
| `required-h1`                 | `require-h1`                       | `<h1>`の欠落                                                                                                 |
|                               | `no-duplicate-h1`                  | `<h1>`の重複。`expected-once`が`false`なら除外                                                               |
| `table-row-column-alignment`  | `no-table-cell-overlap`            | セルの重なり（`error`）                                                                                      |
|                               | `no-table-span-overflow`           | 行グループや表の範囲を越える結合（`error`）                                                                  |
|                               | `no-empty-table-track`             | 起点になるセルが1つもない行・列（`error`）                                                                   |
|                               | `consistent-table-row-length`      | 列数の不揃い（`warning`）                                                                                    |

`invalid-attr`から分割された4ルールのうち、仕様に基づいて検査する3ルールは、`aria-*`と`role`を対象にしません。これらはARIAのルールが検査します。

### 旧オプションによって分割先が変わるルール {#option-routed-splits}

ほとんどの分割では、エイリアスが旧設定をすべての分割先にコピーします。次のルールは例外です。

- `doctype`：`denyObsoleteType`が`false`の場合、`no-obsolete-doctype`は含まれません。
- `landmark-roles`：`labelEachArea`が`false`の場合、`require-landmark-label`は含まれません。
- `required-h1`：`expected-once`が`false`の場合、`no-duplicate-h1`は含まれません。
- `invalid-attr`：`disallowAttrs`を設定していた場合だけ、`no-restricted-attr`が含まれます。各オプションの移行先は[`invalid-attr`](/docs/migration/v4-to-v5/rules/invalid-attr)を参照してください。

エイリアスはこれを自動で処理します。設定を手作業で書き換える場合も、同じようにしてください。

## v5で追加されたルール（v4に相当するルールなし） {#new-in-v5-no-v4-equivalent}

v4に相当するルールがないため、移行の必要はありません。一部はプリセットで有効になります（[プリセットの変更](#preset-changes)を参照）。

`attr-order`、`form-attr-references-form`、`head-element-order`、`input-list-references-datalist`、`itemprop-requires-itemscope`、`label-for-references-labelable`、`label-no-multiple-controls`、`link-types`、`map-id-name-match`、`meta-charset-position`、`meter-value-bounds`、`no-always-matching-source`、`no-aria-hidden-on-hidden-until-found`、`no-content-after-body`、`no-duplicate-autofocus`、`no-duplicate-visible-main`、`no-experimental-features`、`no-extra-selected-options`、`no-input-file-value`、`no-mismatched-aspect-ratio`、`no-mixed-srcset-descriptors`、`no-nonstandard-features`、`no-redundant-accessible-name`、`no-stray-head-or-body-tag`、`no-stray-start-tag-or-doctype`、`no-unclosed-element-at-eof`、`no-unpaired-srcset-sizes`、`no-unsupported-browser-features`、`progress-value-bounds`、`require-dialog-autofocus`、`sizes-auto-requires-lazy-loading`、`usemap-references-map`、`valid-importmap`、`valid-speculation-rules`。

`label-no-multiple-controls`は新しいルール名ですが、検査そのものはv4の`label-has-control`に含まれていました。[自分で追加する必要がある検査](#known-migration-gap)を参照してください。

ARIAのルールのうち`require-parent-role`と`tab-requires-tabpanel`も、v4の`wai-aria`になかった新しい検査です。ただし、`wai-aria`エイリアスの展開先には含まれます。[ARIA](/docs/migration/v4-to-v5/aria)を参照してください。

## 削除

v4の組み込みルールのうち、削除されたのは`wai-aria`だけです。v6までは、エイリアスが21ルールに展開します。

## 検査範囲の変更 {#scope-changes}

- `require-attr`：検査範囲はv4の`required-attr`と同じです。`{ name, value }`のパターンも使えます。
- `label-has-control`：関連付けられたコントロールがない`<label>`だけを報告します。子孫に2つ目のコントロールがある場合は、`label-no-multiple-controls`が報告します。

## 自分で追加する必要がある検査 {#known-migration-gap}

:::danger
次の表のルールは同じ名前のまま残っているため、**非推奨の警告は出ません**。プリセットを使わずにこれらのルールだけを有効にしていると、新しいルールに移った検査は実行されなくなります。
:::

| 使っているルール              | 追加するルール                                                            |
| ----------------------------- | ------------------------------------------------------------------------- |
| `permitted-contents`          | `no-disallowed-ancestor`、`require-ancestor`、`no-duplicate-sibling-attr` |
| `no-refer-to-non-existent-id` | `no-broken-fragment-link`                                                 |
| `label-has-control`           | `label-no-multiple-controls`                                              |

プリセットを使っている場合、`markuplint:html-standard`は、`label-no-multiple-controls`と、`permitted-contents`から分割された3ルールを有効にします。`markuplint:a11y`は、`no-broken-fragment-link`と`label-has-control`を有効にします。`markuplint:recommended`は、この両方を継承しています。

どちらか一方のプリセットだけを継承している場合は、次の検査が不足します。

- `markuplint:html-standard`だけの場合、`no-refer-to-non-existent-id`は有効になりますが、`no-broken-fragment-link`は有効になりません（`a11y`だけに含まれます）。
- `markuplint:a11y`だけの場合、`label-no-multiple-controls`は有効になりません（`html-standard`だけに含まれます）。v4の`a11y`では、`label-has-control`がこの検査も実行していました。

## 深刻度の変更 {#severity-changes}

デフォルトの深刻度を比較した表です。v4では、`defaultSeverity`を指定していないルールは`error`でした。

| ルール                                                                      | v4                                                  | v5        |
| --------------------------------------------------------------------------- | --------------------------------------------------- | --------- |
| `no-table-cell-overlap` / `no-table-span-overflow` / `no-empty-table-track` | `warning`（`table-row-column-alignment`）           | `error`   |
| `consistent-table-row-length`                                               | `warning`（同上）                                   | `warning` |
| `no-duplicate-dt`                                                           | `error`                                             | `warning` |
| `no-obsolete-attr` / `no-obsolete-element`                                  | `error`（`deprecated-attr` / `deprecated-element`） | `error`   |
| `no-deprecated-attr` / `no-deprecated-element`                              | `error`（同上）                                     | `warning` |
| `no-broken-fragment-link`                                                   | `error`（`no-refer-to-non-existent-id`の一部）      | `warning` |
| `require-h1` / `no-duplicate-h1`                                            | `error`（`required-h1`）                            | `warning` |
| `require-adjacent-popover`                                                  | `error`（`neighbor-popovers`）                      | `warning` |

`no-consecutive-br`は、正当な改行も報告することがあるため、`warning`のままです。

:::caution
`error`になったテーブルモデルの3ルールにより、v4では警告だけだったマークアップでもCIが失敗することがあります。
:::

## プリセットの変更 {#preset-changes}

- `markuplint:code-styles`は、v4では空でした。v5では`case-sensitive-attr-name`と`case-sensitive-tag-name`を有効にします。
- `markuplint:security`は、v4では空でした。v5では`no-event-handler-attr`を有効にします。
- `markuplint:compat`は新しいプリセットです。`no-unsupported-browser-features`と`no-nonstandard-features`を有効にします。`markuplint:recommended`もこれを継承します。`no-experimental-features`は含まれないため、必要な場合は自分で有効にしてください。
- `markuplint:performance`には、`head-element-order`と`no-mismatched-aspect-ratio`が加わりました。`nodeRules`（charset、`defer`、imgの寸法、iframeの`loading`）の検査内容は変わっていません。
- `markuplint:html-standard`は、v4で有効だった`no-duplicate-dt`と`no-ineffective-attr`を有効にしなくなりました。また、`no-unknown-attr`、`no-disallowed-attr`、`no-invalid-attr-value`が加わりました（v4の`html-standard`に`invalid-attr`は含まれていませんでした）。MUST要件の検査も多数加わりました。構文構造、srcset、フォーム、`itemprop-requires-itemscope`、`permitted-contents`から分割されたルールなどです。
- `markuplint:a11y`は、引き続き`wai-aria`の検査を含みますが、名前付きグループに変わりました。v4の`wai-aria`でデフォルト無効だった検査と、v4になかった2つの検査も有効になります。[ARIA](/docs/migration/v4-to-v5/aria)を参照してください。
- `no-refer-to-non-existent-id`と`no-duplicate-id`は、引き続き`a11y`と`html-standard`の両方に含まれます。
- `markuplint:recommended`は、これまでのcode-styles、html-standard、a11y、performance、security、rdfaに加えて、compatも継承します。

次のルールは、意図的にどのプリセットにも含めていません。`attr-order`、`attr-value-quotes`、`class-naming`、`no-boolean-attr-value`、`no-default-value`、`no-empty-palpable-content`、`no-duplicate-dt`、`no-ineffective-attr`、`no-experimental-features`。
