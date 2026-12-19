---
id: label-for-references-labelable
description: '`label` 要素の `for` 属性は、実在するラベル付け可能要素の ID を参照しなければならないことを強制します。'
---

# `label-for-references-labelable`

[HTML Living Standard §4.10.4](https://momdo.github.io/html/forms.html#attr-label-for) によれば、`<label>` 要素の `for` 属性はラベル対象のコントロールを指すために用いられ、指定された場合、その値は同じツリー内の[ラベル付け可能要素](https://momdo.github.io/html/forms.html#category-label) — `button`、`input`（ただし `type="hidden"` を除く）、`meter`、`output`、`progress`、`select`、`textarea` — の ID でなければなりません。

ID の存在自体は [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) ルールが扱います。本ルールは ID が存在し、かつ参照先がラベル付け可能要素以外の場合にのみ発火します。

宣言的シャドウルートの `template` の `shadowrootreferencetarget` 属性([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、HTML Standard にまだない提案)は、ホストへの参照を、その値が指すシャドウルート内の要素へ転送します。そのようなホストについては、参照が解決される先の要素を判定し、マークアップから分からないとき(描画されるまで値が分からない、シャドウルートにその ID の要素がない)は報告しません。

❌ このルールに適合しない**誤った**コードの例

```html
<label for="notaformcontrol">Label</label>
<div id="notaformcontrol">Just a div</div>
```

✅ このルールに適合する**正しい**コードの例

```html
<label for="username">Username</label> <input type="text" id="username" />
```
