---
description: ARIA in HTMLの仕様において要素に許可されていないロールが指定された場合に警告します。
---

# `permitted-roles`

ARIA in HTMLの仕様において要素に許可されていないロールが指定された場合に警告します。

`role`属性の値がコードで指定されている場合（`role={props.role}`）と、`role`属性の後ろにスプレッド属性（`{...props}`）がある場合は、レンダリングされるまでロールが確定しないため検査しません。許可されるロールが、コードで指定された属性や、スプレッド属性で設定される可能性がある属性によって変わる場合（`<input type={t}>`）は、要素が取りうるすべての種類について、許可されるロールと照合します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<select role="textbox"></select>
```

[ARIA in HTML](https://www.w3.org/TR/html-aria/)が要素にロールを認めていない場合は、暗黙のロールと一致する値でも報告します。たとえば、`<figcaption>`がある`<figure>`の暗黙のロールは`figure`ですが、`role`属性は指定できません。

```html
<figure role="figure">
  <img src="graph.png" alt="月ごとの売上" />
  <figcaption>売上</figcaption>
</figure>
```

名前のない`<img>`（`alt`が空のもの、または`alt`がないもの）に指定できるロールは、`none`と`presentation`だけです。`alt`がない場合は`img`も指定できます。それ以外のロールは報告します。

```html
<img src="spacer.png" alt="" role="button" />
```

✅ 正しいコード例

```html
<a href="path/to" role="button">text</a> <img src="spacer.png" alt="" />
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
