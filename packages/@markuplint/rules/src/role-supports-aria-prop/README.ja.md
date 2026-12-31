---
id: role-supports-aria-prop
description: 要素の計算されたロールがサポートしていないARIAプロパティ・ステートが指定されている場合に警告します。
---

# `role-supports-aria-prop`

[WAI-ARIA](https://w3c.github.io/aria/)のロールの定義に基づき、要素の計算されたロールがサポートしていないARIAプロパティ・ステートが指定されている場合に警告します（例: `role="heading"`の`aria-pressed`）。

`none`と`presentation`が禁止している属性は、どちらかのロールが書かれたすべての要素で報告します。その属性がある、またはフォーカスできるという理由で、ブラウザーがそのロールを無視する場合も同じです。WAI-ARIA 1.3は、これらのロールですべてのグローバルな`aria-*`属性を禁止しているため、`<div role="none" aria-hidden="true">`を報告します。`role`属性と`aria-*`属性のどちらかを削除してください。WAI-ARIA 1.2が禁止しているのは`aria-label`と`aria-labelledby`だけで、1.1が禁止している属性はありません。それ以外の属性は、ブラウザーが使うロールに基づいて検査します。

> Authors MUST NOT specify a prohibited state or property.

[WAI-ARIA 1.3, Prohibited States and Properties](https://w3c.github.io/aria/#prohibitedattributes)より引用

[ARIA in HTML](https://www.w3.org/TR/html-aria/)は、`<img alt="">`、`<br>`、`<wbr>`、`<picture>`が受け付ける`aria-*`属性を定めています。これらの要素が装飾として扱われる場合は、このルールではなく[`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop)が属性を検査します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します（同ルールの「属性名の大文字・小文字」を参照）。DOMが属性名の大文字・小文字を区別しない場合（HTML要素など）、`ARIA-LABEL`と`aria-label`は同じ属性です。区別する場合（JSXの`<svg>`要素など）は、別の属性です。

レンダリングされるまでロールが確定しない要素は報告しません。暗黙のロールに基づく検査も行いません。次の場合が該当します。

- `role`属性の値がコードで指定されている（`role={props.role}`）
- `role`属性の後ろにスプレッド属性（`{...props}`）がある
- `role`属性がなく、スプレッド属性がある

名前を必要とするランドマークロール（`role="region"`）は、`aria-labelledby`の参照先の要素がない場合、`generic`とみなします。[プリテンダー](/docs/guides/beyond-html#pretenders)が`contents`またはスロットのラッパー要素として宣言した要素も、参照先になります。ただし、`id`をソースコードから判別できない要素（`<h2 {...props}>`や、対応するプリテンダーがないコンポーネント）がツリーにある場合は、`generic`とみなしません。詳しくは[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)を参照してください。

旧`wai-aria-disallowed-props`ルールから、[`no-prohibited-naming`](/docs/rules/no-prohibited-naming)、[`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop)とともに分割されました。

❌ 間違ったコード例

```html
<div role="heading" aria-pressed="true"></div>
<div role="none" aria-hidden="true"></div>
```

✅ 正しいコード例

```html
<div role="button" aria-pressed="true"></div>
<div aria-hidden="true"></div>
```
