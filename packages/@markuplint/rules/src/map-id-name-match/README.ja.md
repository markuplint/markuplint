---
id: map-id-name-match
description: map要素にidとnameの両方が指定されている場合に、値が一致しているかを検証します。
---

# `map-id-name-match`

[HTML Living Standard §4.8.12 (the map element)](https://momdo.github.io/html/image-maps.html#the-map-element)によれば、`<map>`要素に`id`属性と`name`属性の両方が指定されている場合、それらの値は同じでなければなりません。

比較では大文字と小文字を区別します。仕様の"same value"を文字列の完全一致と解釈するため、`<map id="Foo" name="foo">`も報告します。なお、`<img usemap>`と`<map>`の`name`属性の照合では大文字と小文字を区別しませんが、これはこのルールとは別の規定です。

❌ 間違ったコード例

```html
<map id="foo" name="bar"><area href="a.html" alt="A" /></map>
```

✅ 正しいコード例

```html
<map id="foo" name="foo"><area href="a.html" alt="A" /></map> <map name="foo"><area href="a.html" alt="A" /></map>
```
