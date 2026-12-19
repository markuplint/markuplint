---
id: form-attr-references-form
description: フォーム関連要素の `form` 属性は、実在する form 要素の ID を参照しなければならないことを強制します。
---

# `form-attr-references-form`

[HTML Living Standard §4.10.18.3](https://momdo.github.io/html/form-control-infrastructure.html#attr-fae-form) によれば、フォーム関連要素 (`button`, `fieldset`, `input`, `label`, `meter`, `object`, `output`, `progress`, `select`, `textarea`) の `form` 属性は、指定された場合、ツリー内の `<form>` 要素の ID でなければなりません。

ID の存在自体は [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) ルールが扱います。本ルールは ID が存在し、かつ参照先が `<form>` 以外の要素の場合にのみ発火します。

宣言的シャドウルートの `template` の `shadowrootreferencetarget` 属性([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、HTML Standard にまだない提案)は、ホストへの参照を、その値が指すシャドウルート内の要素へ転送します。そのようなホストについては、参照が解決される先の要素を判定し、マークアップから分からないとき(描画されるまで値が分からない、シャドウルートにその ID の要素がない)は報告しません。

❌ このルールに適合しない**誤った**コードの例

```html
<div id="notaform">Not a form</div>
<input type="text" form="notaform" />
```

✅ このルールに適合する**正しい**コードの例

```html
<form id="form1"><!-- ... --></form>
<input type="text" form="form1" />
```
