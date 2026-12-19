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

An attribute whose condition does not hold on the element is not reported, whatever kind of default it has (`<input type="checkbox" size="20">`): it has no meaning there, so there is no default to be the same as, and `no-disallowed-attr` reports it. Nor is an attribute that has no effect on the element (`<template shadowrootslotassignment="named">` without `shadowrootmode`), which `no-ineffective-attr` reports. A condition that the markup does not decide (a dynamic `type`, a spread attribute) counts as holding, and an ineffectiveness that it does not decide does not count.

The keyword of the missing value default of an enumerated attribute is the default value too: `<input type="text">`, `<form method="get">`, `<img loading="eager">` and `<track kind="subtitles">` are reported, and the fix removes the attribute. A keyword that is the same state as the default is the default value too (`<p autocorrect="">`, as `on`). A missing value default that is a state with no keyword is not (`<button type="submit">`, where the Auto state is a submit button only without `command` and `commandfor` and outside a `select`; `<img crossorigin="anonymous">`, where the No CORS state has no keyword), nor is a missing value default that is the empty string. The missing value default of an attribute of a proposal whose values are still open (`button[priority]`, `time[datefields]`, ...) is not read, because a keyword that the proposal calls the default may stop being one.

> These special states are the invalid value default, the missing value default, and the empty value default.

Cite: [HTML Living Standard: Keywords and enumerated attributes](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute)

❌ Examples of **incorrect** code for this rule

```html
<canvas width="300" height="150"></canvas>
<form method="get"></form>
```

✅ Examples of **correct** code for this rule

```html
<canvas></canvas>
<form></form>
<!-- The Auto state is not `submit`: with `command`, or inside a `select`, the button is no submit button -->
<button type="submit">Send</button>
```
