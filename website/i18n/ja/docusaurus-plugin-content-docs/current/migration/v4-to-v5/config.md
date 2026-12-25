---
sidebar_position: 3
title: '設定'
---

# 設定

追加された機能の多くは、指定しない限り影響しません。`extends`によるマージのしかたの変更は、破壊的変更です。

| 変更                                                             | 影響を受ける人                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| `ruleCommonSettings`                                             | ARIAのバージョンを共通で指定する人                       |
| 名前付きnodeRules                                                | プリセットの利用者と作者                                 |
| `specConformance`メタデータ                                      | プリセットの作者、違反の表示                             |
| 名前付き`nodeRules` / `childNodeRules`は`name`が同じなら置き換え | `extends`の利用者                                        |
| ルールの配列の値は上書き（連結しない）                           | `extends`で配列の値を使う人                              |
| ルールの`options`は浅いマージ                                    | `extends`でネストしたオプションを使う人                  |
| プリテンダーの`data`は追加                                       | `extends`でプリテンダーを使う人                          |
| 標準のHTML/SVGタグへのプリテンダーは無視                         | 組み込みのタグにプリテンダーを指定している人             |
| `--config`は指定したファイルだけを読み込む                       | CLIの利用者（[CLI](/docs/migration/v4-to-v5/cli)を参照） |
| `:closest()`は非推奨                                             | nodeRulesのセレクタを書く人                              |
| 1つのファイルに複数の`overrides`のglobがマッチする場合           | `overrides`を使う人                                      |

## `ruleCommonSettings` {#rulecommonsettings}

現在指定できるのは`ariaVersion`だけです。

```json
{
  "ruleCommonSettings": {
    "ariaVersion": "1.2"
  }
}
```

ARIAのバージョンは、次の優先順位で決定します。

1. `require-accessible-name`または`no-refer-to-non-existent-id`の`options.ariaVersion`
2. `ruleCommonSettings.ariaVersion`
3. 組み込みの推奨バージョン（v5では`1.3`）

`wai-aria`から分割された21ルールには、v4の`options.version`に当たるオプションはありません。

カスタムルールでバージョンが必要な場合は、次のように取得できます。

```ts
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';

const ariaVersion =
  el.rule.options?.ariaVersion ?? document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
```

`document.ruleCommonSettings`は`verify()`の中で参照できます。

## 名前付きnodeRules {#named-noderules}

プリセットの`nodeRules`のエントリには、`a11y/html-lang`のような`name`が付いています。この名前を使うと、ベースルールは有効のまま、その検査だけを無効にしたり、深刻度を変えたりできます。

```json
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/html-lang": false,
    "a11y/*": false
  }
}
```

違反には`ruleId`（ベースルール）と`name`（グループ）が含まれます。`specConformance`（`normative` / `non-normative`）は単なるメタデータで、深刻度には影響しません。

ある検査をすべての場所で無効にしたいとき、それを含む名前付きグループを1つずつ指定する必要はありません。ベースルール名を`false`にすると（例：`"no-broken-fragment-link": false`）、単独で指定したルールも、名前付きグループに含まれるルールも、すべて無効になります。詳しくは[ベースルール名による無効化](/docs/configuration/properties#disable-by-base-rule-name)を参照してください。

## マージ {#merge-behavior}

- 名前付きの`nodeRules` / `childNodeRules`：`name`が同じエントリは、子の設定で置き換えます。名前のないエントリは、これまでどおり連結します。
- 配列のルールの値：子の配列で親の配列を置き換えます（v4では連結していました）。例：`no-restricted-element`（旧`disallowed-element`）
- ルールの`options`：トップレベルだけをマージします。ネストしたオブジェクトは、中身をマージせずに丸ごと置き換えます。
- プリテンダーの`data`：連結します（v4では置き換えていました）。`files` / `imports`はこれまでどおり上書きします。

## `nodeRules`のセレクタはHTML属性名の大文字と小文字を区別しない {#noderules-selectors-match-html-attribute-names-case-insensitively}

HTML LSとSelectors Level 4では、HTML名前空間の要素の属性名は、ASCIIの大文字と小文字を区別しません。v4は区別して比較していましたが、v5はHTML要素では区別しません。そのため、`[charset]`は`<meta CHARSET="utf-8">`にもマッチします。

この変更により、自分で書いた`nodeRules`のセレクタにマッチする要素が増えることがあります。マッチしないことを利用して要素を除外していた場合は、減ることもあります。SVG要素とMathML要素には影響しません。これらの属性名は、引き続き大文字と小文字を区別します（`[viewBox]`は`viewbox`にマッチしません）。

## 標準タグへのプリテンダー {#pretenders-no-longer-apply-to-standard-html-tags}

セレクタが標準のHTML、SVG、MathML要素を指すプリテンダーは無視されます（[issue #3740](https://github.com/markuplint/markuplint/issues/3740)）。組み込みのタグに対する報告を止めたい場合は、ルールを無効にするか、深刻度を変えてください。Vueのドキュメントでは、Vueのネイティブタグのリストにないタグ（`<marquee>`、`<search>`）はコンポーネントとみなされるため、プリテンダーが適用されます。

## 複数のglobがマッチする`overrides` {#overrides-with-multiple-matching-globs}

v5での変更ではありませんが、設定を書き換えるついでに確認してください。同じファイルに[`overrides`](/docs/configuration/properties#overrides)の複数のglobがマッチする場合、デフォルトの`overrideMode: 'reset'`ではエントリ同士をマージしません。最後にマッチしたエントリが、それより前のエントリをすべて置き換えます。詳しくは[同じファイルに複数のglobが一致する場合](/docs/configuration/properties#when-more-than-one-glob-matches-the-same-file)を参照してください。

v5の不具合を疑う前に、`--show-config=details`（[CLI](/docs/migration/v4-to-v5/cli#diagnosing-config-drift-with---show-configdetails)を参照）を実行して、どのglobがどの順でファイルにマッチしたかを確認してください。

## `:closest()`の非推奨化 {#closest-deprecated}

`:closest()`はv6で削除されます。`:is(… *)`に置き換えてください。

| 変更前             | 変更後          |
| ------------------ | --------------- |
| `:closest(nav)`    | `:is(nav *)`    |
| `div:closest(nav)` | `div:is(nav *)` |
