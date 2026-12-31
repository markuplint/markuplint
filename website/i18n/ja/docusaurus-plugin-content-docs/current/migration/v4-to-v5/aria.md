---
sidebar_position: 4
title: 'ARIA'
---

# ARIA

v5はARIA 1.3に対応し、これをデフォルトにしました（v4のデフォルトは1.2）。v4の`wai-aria`ルールは、21の独立したルールに置き換わりました。

## 何が変わったか {#what-changed}

| 変更                                                 | 影響を受ける人・マークアップ                               |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| デフォルトのARIAバージョンが`"1.3"`                  | 全員                                                       |
| 1.3では`generic`要素を無視する                       | 必須の子ロールを`<div>`や`<span>`で囲んだコンテンツ        |
| 1.3では`<aside>`の暗黙のロールが条件によって変わる   | 入れ子の`<aside>`                                          |
| 1.3では`image`と`img`が同義のロール                  | `img`が許可される要素の`role="image"`                      |
| 1.3では`none`でグローバルな`aria-*`属性を禁止        | `aria-*`属性を指定した`role="none"`と`role="presentation"` |
| ロールが許可されない要素では`role`を一切指定できない | 暗黙のロールと同じ値を明示した`role`                       |
| ルール名`wai-aria`の削除                             | `wai-aria`を指定した設定                                   |

バージョンを全ルール共通で指定する方法は[設定](/docs/migration/v4-to-v5/config#rulecommonsettings)を、ルールの一覧は[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照してください。

## ARIAのバージョン {#aria-version}

デフォルトは`"1.3"`です。1.2のままにするには、次のように設定します。

```json
{
  "ruleCommonSettings": {
    "ariaVersion": "1.2"
  }
}
```

ルールごとに`options.ariaVersion`を指定できるのは、`require-accessible-name`と`no-refer-to-non-existent-id`だけです。`wai-aria`から分割された21ルールにはオプションがありません。v4の`wai-aria`の`options.version`の代わりに、`ruleCommonSettings.ariaVersion`を使ってください。

## 間にある`generic`要素を無視（ARIA 1.3） {#generic-role-transparency-aria-13}

必須の親ロールや子ロールを検索するとき、暗黙または明示的なロールが`generic`の要素（素の`<div>`や`<span>`など）は無視します。

```html
<!-- ARIA 1.2: list → listitemの関係が違反になる。ARIA 1.3: 違反にならない。 -->
<ul>
  <div>
    <li>item</li>
  </div>
</ul>
```

| 動作                                          | `1.1` / `1.2` | `1.3` |
| --------------------------------------------- | ------------- | ----- |
| 子ロールの検索で`generic`を無視               | いいえ        | はい  |
| 親ロールの検索で`generic`を無視               | いいえ        | はい  |
| 子ロールの検索で`presentation` / `none`を無視 | はい          | はい  |
| 親ロールの検索で`presentation` / `none`を無視 | はい          | はい  |

## `<aside>`の条件付きロール（ARIA 1.3） {#aside-conditional-role-mapping-aria-13}

- `<article>`、`<aside>`、`<blockquote>`、`<details>`、`<dialog>`、`<fieldset>`、`<figure>`、`<nav>`、`<section>`、`<td>`のいずれの子孫でもない場合 → `complementary`
- いずれかの子孫の場合 → `generic`。ただし、`<aside>`にアクセシブルな名前があれば`complementary`のまま

`no-nested-top-level-landmark`は、`complementary`をトップレベルのランドマークとして扱いません。ロールが`generic`の`<aside>`と`complementary`の`<aside>`を、セレクタでは区別できないためです。

## `image`と`img`は同義（ARIA 1.3） {#image--img-synonym-aria-13}

許可されるロールに`img`が含まれる要素（`<embed>`、`<iframe>`）では、`image`も指定できます。`<img>`の暗黙のロールは、もともと`img`です。

```html
<embed src="chart.svg" role="image" />
```

## `none`と`presentation`のグローバルな`aria-*`属性（ARIA 1.3） {#none-prohibits-global-attributes}

ARIA 1.3は、`role="none"`と`role="presentation"`ですべてのグローバルな`aria-*`属性を禁止しています。そのため、[`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop)が報告します。ARIA 1.2が禁止しているのは、`aria-label`と`aria-labelledby`だけです。

```html
<div role="none" aria-hidden="true"></div>
```

`role`属性と`aria-*`属性のどちらかを削除してください。ARIA 1.2に基づいて検査するには、`ariaVersion`を`"1.2"`に設定します。

## ロールが許可されない要素の`role` {#no-role-permitted-is-strict}

[ARIA in HTML](https://www.w3.org/TR/html-aria/)でロールが許可されていない要素に`role`を明示すると、暗黙のロールと同じ値であっても、v5は違反として報告します。v4では、同じ値なら許容していました。

```html
<figure role="figure">
  <img src="graph.png" alt="月ごとの売上" />
  <figcaption>売上</figcaption>
</figure>
```

`role`属性を削除してください。HTML-AAMで定められた暗黙のロールは、そのまま適用されます。5.0から5.11までのバージョンは、`<img src="spacer.png" alt="" role="presentation">`のように、名前のない`<img>`に指定した`role="none"`と`role="presentation"`も報告します。ARIA in HTMLはこの2つのロールを認めているため、それより後のバージョンの[`permitted-roles`](/docs/rules/permitted-roles)は報告しません。`alt`が空の場合、`role="presentation"`は暗黙のロールと同じなので、[`no-redundant-role`](/docs/rules/no-redundant-role)は引き続き警告します。

## `wai-aria`は21ルールに分割 {#umbrella-rule-removed}

v4の`wai-aria`は多くの検査を実行し、そのうちいくつかは真偽値のオプションで有効・無効を切り替えられました。

`wai-aria: true`はv6まで使えます。非推奨の警告を出したうえで、同じ深刻度と理由（`reason`）で21ルールすべてに展開されます。**旧オプションの値は引き継がれません**。検査を無効にするには、対応するルールを無効にしてください。

### v4オプションとv5ルールの対応 {#map-of-v4-options--v5-rules}

| v4のオプション                   | v4のデフォルト | v5のルール                                             |
| -------------------------------- | -------------- | ------------------------------------------------------ |
| `checkingValue`                  | `true`         | `no-invalid-aria-prop-value`                           |
| `checkingDeprecatedRole`         | `true`         | `no-deprecated-role`                                   |
| `checkingDeprecatedProps`        | `true`         | `no-deprecated-aria-prop`                              |
| `permittedAriaRoles`             | `true`         | `permitted-roles`                                      |
| `checkingRequiredOwnedElements`  | `true`         | `require-owned-elements`                               |
| `checkingPresentationalChildren` | `false`        | `no-aria-on-presentational-children`                   |
| `checkingInteractionInHidden`    | `false`        | `no-focusable-in-aria-hidden`                          |
| `disallowSetImplicitRole`        | `true`         | `no-redundant-role`                                    |
| `disallowSetImplicitProps`       | `true`         | `no-redundant-aria-prop`、`no-contradictory-aria-prop` |
| `disallowDefaultValue`           | `false`        | `no-default-aria-value`                                |
| `version`                        | `"1.2"`        | `ruleCommonSettings.ariaVersion`                       |

次の検査にはオプションがなく、v4では常に実行されていました。

- ARIA属性に対応していない要素（`#ARIAAttrs: false`）のARIA属性 → `no-aria-on-unsupported-element`
- 未知のロールと抽象ロール → `no-unknown-role`、`no-abstract-role`
- 必須のARIAプロパティ → `require-aria-prop`
- 許可されていないプロパティ → `no-prohibited-naming`、`element-supports-aria-prop`、`role-supports-aria-prop`
- ロールのない要素のグローバルプロパティ → `aria-prop-requires-role`

`require-parent-role`と`tab-requires-tabpanel`の検査は、v4の`wai-aria`にはありませんでした。それでも、エイリアスと`markuplint:a11y`では有効になります。

### 21ルールの一覧 {#all-21-successor-rules}

`markuplint:a11y`（または`markuplint:recommended`）を継承している場合、この一覧は不要です。`"a11y/wai-aria/*": false`で、すべてまとめて無効にできます（[プリセット内の名前付きルール](/docs/guides/presets#named-rules)を参照）。

プリセットを使わずに`wai-aria: true`を設定している場合は、21ルールをそれぞれの名前で無効にする必要があります。プリセットの検査を1つだけ無効にするときにも、このルール名を使えます（[ベースルール名による無効化](/docs/configuration/properties#disable-by-base-rule-name)を参照）。

| ルール名                             | `markuplint:a11y`のグループ名              |
| ------------------------------------ | ------------------------------------------ |
| `no-aria-on-unsupported-element`     | `a11y/wai-aria/unsupported-element`        |
| `no-unknown-role`                    | `a11y/wai-aria/non-existent-role`          |
| `no-abstract-role`                   | `a11y/wai-aria/abstract-role`              |
| `require-parent-role`                | `a11y/wai-aria/required-parent-role`       |
| `require-aria-prop`                  | `a11y/wai-aria/required-props`             |
| `no-deprecated-role`                 | `a11y/wai-aria/deprecated-role`            |
| `no-redundant-role`                  | `a11y/wai-aria/implicit-role`              |
| `permitted-roles`                    | `a11y/wai-aria/permitted-roles`            |
| `no-prohibited-naming`               | `a11y/wai-aria/prohibited-naming`          |
| `element-supports-aria-prop`         | `a11y/wai-aria/element-supports-aria-prop` |
| `role-supports-aria-prop`            | `a11y/wai-aria/disallowed-props`           |
| `no-deprecated-aria-prop`            | `a11y/wai-aria/deprecated-props`           |
| `no-redundant-aria-prop`             | `a11y/wai-aria/implicit-props`             |
| `no-contradictory-aria-prop`         | `a11y/wai-aria/contradictory-props`        |
| `no-invalid-aria-prop-value`         | `a11y/wai-aria/value`                      |
| `no-default-aria-value`              | `a11y/wai-aria/default-value`              |
| `aria-prop-requires-role`            | `a11y/wai-aria/no-global-prop`             |
| `require-owned-elements`             | `a11y/wai-aria/required-owned-elements`    |
| `no-aria-on-presentational-children` | `a11y/wai-aria/presentational-children`    |
| `no-focusable-in-aria-hidden`        | `a11y/wai-aria/interaction-in-hidden`      |
| `tab-requires-tabpanel`              | `a11y/wai-aria/tab-requires-tabpanel`      |

```json
{
  "rules": {
    "no-aria-on-unsupported-element": false,
    "no-unknown-role": false,
    "no-abstract-role": false,
    "require-parent-role": false,
    "require-aria-prop": false,
    "no-deprecated-role": false,
    "no-redundant-role": false,
    "permitted-roles": false,
    "no-prohibited-naming": false,
    "element-supports-aria-prop": false,
    "role-supports-aria-prop": false,
    "no-deprecated-aria-prop": false,
    "no-redundant-aria-prop": false,
    "no-contradictory-aria-prop": false,
    "no-invalid-aria-prop-value": false,
    "no-default-aria-value": false,
    "aria-prop-requires-role": false,
    "require-owned-elements": false,
    "no-aria-on-presentational-children": false,
    "no-focusable-in-aria-hidden": false,
    "tab-requires-tabpanel": false
  }
}
```

`no-aria-hidden-on-hidden-until-found`（`a11y/wai-aria/hidden-until-found`）は、v5で追加された関連する検査です。`wai-aria`エイリアスの展開先ではないため、この一覧には含めていません。

### v4ではデフォルトで実行されなかった検査 {#extra-reports-vs-v4-defaults}

旧オプションの値は引き継がれないため、`wai-aria: true`と`markuplint:a11y`では次のルールも実行されます。

- `no-aria-on-presentational-children`（v4ではデフォルトで無効）
- `no-focusable-in-aria-hidden`（v4ではデフォルトで無効）
- `no-default-aria-value`（v4ではデフォルトで無効）
- `require-parent-role`（新規）
- `tab-requires-tabpanel`（新規）

個別に無効にできます。

```json
{
  "rules": {
    "no-aria-on-presentational-children": false,
    "no-focusable-in-aria-hidden": false,
    "no-default-aria-value": false,
    "require-parent-role": false,
    "tab-requires-tabpanel": false
  }
}
```

`markuplint:a11y`では`a11y/wai-aria/*`の名前付きグループになっているため、`a11y/wai-aria/presentational-children`などのグループ名でも無効にできます。

`landmark-roles`と`required-h1`の分割は、`wai-aria`エイリアスには含まれません。[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照してください。

## 用語（カスタムルールの作者向け） {#terminology-custom-rule-authors}

`ARIARole`の次のプロパティは、ARIA 1.3に合わせて改名されました。旧名は`@deprecated`のエイリアスとして残っています。

| ARIA 1.3                          | 旧名                    |
| --------------------------------- | ----------------------- |
| `requiredAccessibilityParentRole` | `requiredContextRole`   |
| `allowedAccessibilityChildRoles`  | `requiredOwnedElements` |
