---
id: require-landmark-label
description: ページ内で複数回使用されるランドマークロールに一意のアクセシブルネームがない場合に警告します。
---

# `require-landmark-label`

[APG の Landmark Regions プラクティス](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/) に基づき、ランドマークロール(`banner`、`main`、`complementary`、`contentinfo`、`form`、`navigation`、`region`)が1つのツリー内で複数回出現し、いずれかに一意のアクセシブルネーム(`aria-label`または`aria-labelledby`)がない場合に警告します。ロールが`heading`になる子孫と`aria-labelledby`があるランドマークも、ラベルがあるとみなします（ID参照は、マークアップだけでは解決しません）。テンプレート言語が名前を出力する要素（`<h<%= level %>>`）は見出しかもしれないため、ここでは見出しとみなします。

ドキュメントは1つのツリーで、`template`要素の内容と宣言的シャドウルートは独立したツリーです。どこに挿入されるかはマークアップからはわからないため、ランドマークはツリーごとに数えます。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーにあります。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にあるランドマークは、同時に描画されないため、合わせて数えません。コンポーネント自身が描画するランドマークも数え、コンポーネントの位置に報告します。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

旧`landmark-roles`ルールから、[`no-nested-top-level-landmark`](/docs/rules/no-nested-top-level-landmark)とともに分割されました。

❌ 間違ったコード例

```html
<!doctype html>
<html>
  <body>
    <nav>...</nav>
    <main>
      <nav>ラベルのない重複したnavランドマーク</nav>
    </main>
  </body>
</html>
```

✅ 正しいコード例

```html
<!doctype html>
<html>
  <body>
    <nav aria-label="main">...</nav>
    <main>
      <nav aria-label="sub">...</nav>
    </main>
  </body>
</html>
```
