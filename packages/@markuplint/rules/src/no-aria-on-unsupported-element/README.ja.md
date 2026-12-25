---
description: ARIA属性をまったくサポートしない要素へのARIA属性の指定を禁止します。
---

# `no-aria-on-unsupported-element`

[ARIA in HTMLの文書適合性要件](https://www.w3.org/TR/html-aria/#docconformance)に基づき、HTML仕様データでARIA属性をまったくサポートしないとされている要素の`role`属性と`aria-*`属性を禁止します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

:::info

旧`wai-aria`ルールから分割されました（#3989）。旧ルールは、ほかのどのチェックよりも先に、無条件でこのチェックを実行していました。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 使用例

このルールは、ARIA属性をまったくサポートしない要素の`role`属性と`aria-*`属性を報告します。Markuplintに組み込まれたHTML・SVG・MathMLの仕様データには、現在、ARIA属性をこのように禁止する要素がないため、間違ったコード例は示せません。将来の仕様更新でそのような要素が追加された場合に備えたルールです。

✅ 正しいコード例

```html
<div role="button" aria-pressed="false"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
