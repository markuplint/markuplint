---
id: element-supports-aria-prop
description: ARIA in HTMLの要素固有の制約によりARIAプロパティ・状態が禁止されている場合に警告します。
---

# `element-supports-aria-prop`

要素の計算されたロールにかかわらず、[ARIA in HTML](https://www.w3.org/TR/html-aria/)が定める要素固有の制約で`aria-*`属性が禁止されている場合に警告します。

1. 特定の状態の要素（`<input type="hidden">`など）では、すべての`aria-*`属性が禁止されています。ほかの属性がある場合や、特定の親要素の中にある場合に、個別の属性が禁止される要素もあります。`<button popovertarget>`と、`command`が`toggle-popover`、`show-popover`、`hide-popover`のいずれかである`<button commandfor>`では、popover APIが状態を自動的に管理するため、`aria-expanded`が禁止されています。`<details>`内の最初の`<summary>`では、展開状態が`open`属性にマッピングされるため、`aria-expanded`と`aria-pressed`が禁止されています。`href`を持つ`<a>`の`aria-disabled="true"`も報告します。ARIA in HTMLが推奨していないためです。無効なリンクには`href`を指定しません。
2. 一部の要素は、限られた`aria-*`属性だけを受け付けます。たとえば、`<br>`と`<wbr>`が受け付けるのは`aria-hidden`だけです。それ以外の`aria-*`属性は報告します。`alt`が空の`<img>`が受け付けるのは`aria-hidden="true"`だけなので、`aria-hidden="false"`も報告します。`aria-label`または`aria-labelledby`で名前が付いている場合は、この制限の対象になりません。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

旧`wai-aria-disallowed-props`ルールから、[`no-prohibited-naming`](/docs/rules/no-prohibited-naming)、[`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop)とともに分割されました。旧ルールの`disallowSetImplicitProps`オプションは、このチェックの有効と無効を切り替えるものでした。現在は、このルール自体を無効にすることでチェックを無効にできます。

❌ 間違ったコード例

```html
<br aria-atomic="true" />
<img src="line.png" alt="" aria-hidden="false" />
<input type="hidden" aria-hidden="true" />
<button popovertarget="p" aria-expanded="false">Toggle</button>
<button command="toggle-popover" commandfor="p" aria-expanded="false">Toggle</button>
<details>
  <summary aria-expanded="false">Summary</summary>
</details>
<a href="/next" aria-disabled="true">Next</a>
```

✅ 正しいコード例

```html
<br aria-hidden="true" />
<img src="line.png" alt="" aria-hidden="true" />
<input type="hidden" />
<button popovertarget="p">Toggle</button>
<button command="toggle-popover" commandfor="p">Toggle</button>
<details>
  <summary>Summary</summary>
</details>
<a role="link" aria-disabled="true">Next</a>
```

## 検出できないこと

`<a>`要素では、制約に当てはまるかどうかがマークアップから分からない場合、`aria-disabled`を報告しません。

- `<a {...props} aria-disabled="true">`のように、スプレッド属性が`href`を指定する可能性がある場合。
- `aria-disabled={isDisabled}`のように、`aria-disabled`の値がページの実行時にしか分からない場合。
