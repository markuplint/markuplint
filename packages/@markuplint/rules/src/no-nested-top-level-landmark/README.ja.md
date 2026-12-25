---
id: no-nested-top-level-landmark
description: banner、main、contentinfoが他のランドマーク内に入れ子になっている場合に警告します。
---

# `no-nested-top-level-landmark`

[APGのLandmark Regionsプラクティス](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)に基づき、`banner`、`main`、`contentinfo`のランドマークが他のランドマーク内に入れ子になっている場合に警告します。これらのロールはトップレベルのランドマークであるべきです。

入れ子になっているかどうかは、同じツリーの中で判定します。`template`要素の内容と宣言的シャドウルートは、それぞれ独立したツリーです。そのため、その中のランドマークは、外側のランドマークの入れ子とはみなしません。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。

旧`landmark-roles`ルールから、[`require-landmark-label`](/docs/rules/require-landmark-label)とともに分割されました。

APGは`complementary`もトップレベルであることを求めていますが、このルールでは意図的に検査していません。ARIA 1.3では`<aside>`の暗黙のロールが条件付きで、特定のセクショニング要素の内側では`complementary`ではなく`generic`になります。このルールはセレクタでランドマークを検出するため、両者を区別できません。経緯は[ARIA移行ガイド](/docs/migration/v4-to-v5/aria#aside-conditional-role-mapping-aria-13)を参照してください。

❌ 間違ったコード例

```html
<!doctype html>
<html>
  <body>
    <header></header>
    <main>
      <main>入れ子になったmainランドマーク</main>
    </main>
  </body>
</html>
```

✅ 正しいコード例

```html
<!doctype html>
<html>
  <body>
    <header></header>
    <main>...</main>
    <aside>...</aside>
  </body>
</html>
```

## `ignoreRoles`

型: `("banner" | "main" | "complementary" | "contentinfo" | "form" | "navigation" | "region")[]`
デフォルト: `[]`

指定したランドマークロールを検査の対象から除外します。このルールが検査するのは`banner`、`main`、`contentinfo`だけなので、それ以外の値を指定しても効果はありません。
