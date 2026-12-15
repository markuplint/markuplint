---
id: no-default-value
description: Warn when it specifies the default value to the attribute.
---

# `no-default-value`

Warn when it specifies the default value to the attribute.

:::info

Not included in any preset: writing an attribute's default value explicitly is redundant but harmless, so flagging it is purely a project style preference.

:::

The value of an SVG presentation attribute whose CSS property is inherited (`fill` and `color`, for example; `fill` of an animation element is the animation attribute, not one of them) is not reported: an element that leaves it out takes its parent's value, not the default value, so writing the default value is not redundant.

The value is compared with the default in the letter case that the attribute's type compares its values in: `xml:space="DEFAULT"` is not the default value `default`, because the values of `xml:space` are matched exactly, while a keyword that matches in any letter case is the default in any letter case.

❌ Examples of **incorrect** code for this rule

```html
<canvas width="300" height="150"></canvas>
```

✅ Examples of **correct** code for this rule

```html
<canvas></canvas>
```
