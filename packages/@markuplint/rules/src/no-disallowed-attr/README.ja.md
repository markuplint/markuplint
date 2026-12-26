---
id: no-disallowed-attr
description: 属性が仕様で定義されているものの、この文脈では許可されていない場合に警告します。
---

# `no-disallowed-attr`

属性が仕様で定義されているものの、この文脈では許可されていない場合に警告します。次の場合が該当します。

- その要素での使用が明示的に禁止されている（`noUse`）
- 条件付き属性の条件を満たしていない。ただし、親や祖先に関する条件は、その要素がファイルからわからない場合は検査しません。コンポーネントやパーシャル、`template`要素の内容の最上位（単独のファイルに書かれた`<li value="2">`など）と、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントの中が該当します
- 自律カスタム要素に`is`属性が指定されている

このルールは[HTML Living Standard](https://html.spec.whatwg.org/)に基づいています。設定は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

属性名がそもそも存在するかどうかは[`no-unknown-attr`](/docs/rules/no-unknown-attr)が、許可されている属性の値が正しいかどうかは[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)が検査します。

❌ 間違ったコード例

```html
<a target="_blank">The Anchor</a>
```

✅ 正しいコード例

```html
<a href="/" target="_blank">The Anchor</a>
```

:::note

このルールは、条件によっては、スプレッド属性（JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置に書かれたテンプレート言語のブロック）を持つ要素を評価しません。たとえば、`href`属性を持たない`a`要素に`target`属性を指定することは禁止していますが、スプレッド属性に`href`が含まれるかどうかを判別できない場合は評価できません。

```jsx
const Component = (props) => {
  return <a target="_blank" {...props}>;
}
```

:::

---

## 詳細

属性名は、DOMと同じ方法で比較します。比較の方法は構文と要素によって異なります。HTML構文では、`TABINDEX`は`tabindex`と同じ属性で、自律カスタム要素の`IS`は`is`属性です。詳しくは[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照してください。オプション（`allowAttrs`、`ignoreAttrNamePrefix`）の名前と接頭辞も同じ方法で比較します。

### `allowAttrs`オプションの設定 {#setting-allow-attrs-option}

[`no-unknown-attr`](/docs/rules/no-unknown-attr#setting-allow-attrs-option)の同名のオプションと同じ形式です。詳細はそちらを参照してください。両方のルールに同じ`allowAttrs`を設定してください。

### `ignoreAttrNamePrefix`オプションの設定

[`no-unknown-attr`](/docs/rules/no-unknown-attr#ignoreattrnameprefixオプションの設定)の同名のオプションと同じ形式です。
