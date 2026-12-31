---
id: no-contradictory-aria-prop
description: ARIAプロパティの値が、相当するネイティブHTML属性と矛盾している場合に警告します。
---

# `no-contradictory-aria-prop`

[ARIA in HTML §4.2](https://www.w3.org/TR/html-aria/#docconformance-attr)では、ネイティブのHTML属性が、それに相当するARIA属性より優先されなければならないとされています。このルールは、ARIAプロパティの値が、相当するネイティブHTML属性の現在の値または暗黙の値と矛盾している場合に警告します。

要素が真偽値のネイティブ属性（`required`・`disabled`・`readonly`・`checked`）を持つ場合、それと矛盾するのは`aria-*="false"`だけです（後述の`aria-checked="mixed"`を除きます）。`aria-colspan`と`aria-rowspan`は、値が異なる場合に`colspan`や`rowspan`と矛盾します。値は、ネイティブ属性の値の型に合わせて比較します。数値は数値として、キーワードはASCIIの大文字・小文字を区別せずに、それ以外の値は書かれたとおりに比較します。ネイティブ属性の値が実行時にしかわからない場合（`disabled={a}`、`colSpan={a}`）は、その属性との矛盾を報告しません。

`aria-placeholder`、`aria-valuemax`、`aria-valuemin`は、それぞれ`placeholder`、`max`、`min`と同じ要素に指定されている場合、値が同じであっても報告します。

> Authors MUST NOT use the aria-placeholder attribute on any element which also has a placeholder attribute.

[ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)より引用

編集可能な要素（自身の`contenteditable`、または`contenteditable`を持つ最も近い祖先による）に`aria-readonly="true"`を指定した場合も報告します。

> Authors MUST NOT set aria-readonly="true" on an element that has isContentEditable="true".

[ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)より引用

要素にネイティブ属性がない場合、`aria-required`・`aria-disabled`・`aria-readonly`は`required`・`disabled`・`readonly`の代わりに使えるので、`<input type="text" aria-required="true">`は報告しません。`aria-checked`は例外です。チェックボックスやラジオボタンで`checked`なしに`aria-checked="true"`か、ロールが取れる場合の`"mixed"`（`radio`と`switch`は取れません）を指定すると、暗黙の`checked`と矛盾するものとして報告します。要素のチェック状態が`aria-checked`と食い違う場合があるためです。`"mixed"`は、`checked`がある場合も、`defaultindeterminate`がなければ報告します。Reactの`defaultChecked`、Vueの`v-model`、要素への参照（`ref`、`use:`、カスタムディレクティブ）、スプレッド属性など、コードが状態を決める可能性がある場合は、書かれていないことを根拠にした報告はしません。

> Authors MAY use the aria-required attribute on any element that is allowed the required attribute in HTML, or any element with a WAI-ARIA role which allows the aria-required attribute.

[ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)より引用

> Authors MUST NOT use the aria-checked attribute on any element where the checkedness, or the indeterminate checked value of the element can be in opposition to the current value of the aria-checked attribute.

[ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)より引用

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します。DOMが属性名の大文字と小文字を区別しない場合（HTML要素など）は、`ARIA-LABEL`と`aria-label`を同じ属性として扱います。区別する場合（JSXの`<svg>`要素など）は、別の属性として扱います。

旧`wai-aria-implicit-props`ルールから、[`no-redundant-aria-prop`](/docs/rules/no-redundant-aria-prop)とともに分割されました。このルールは`must`レベル（`error`）、`no-redundant-aria-prop`は`should`レベル（`warning`）です。

❌ 間違ったコード例

```html
<input type="checkbox" checked aria-checked="false" />
```

```html
<input type="checkbox" aria-checked="true" />
```

✅ 正しいコード例

```html
<input type="checkbox" checked />
```

```html
<input type="text" aria-required="true" />
```
