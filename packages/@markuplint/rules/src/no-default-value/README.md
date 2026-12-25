---
id: no-default-value
description: Warns when an attribute is explicitly set to its default value.
---

# `no-default-value`

Warns when an attribute is explicitly set to its default value.

:::info

Not included in any preset: writing an attribute's default value explicitly is redundant but harmless, so whether to report it is a matter of project style.

:::

An SVG presentation attribute whose CSS property is inherited is not reported (`fill` and `color`, for example; the `fill` of an animation element is an animation attribute, so this doesn't apply to it). An element without such an attribute takes its parent's value, not the default value, so writing the default value isn't redundant.

Whether the comparison is case-sensitive depends on the type of the attribute. The values of `xml:space` must match exactly, so `xml:space="DEFAULT"` isn't the default value `default`. A case-insensitive keyword is the default value in any letter case.

An attribute whose condition isn't met on the element is not reported, whatever kind of default it has (`<input type="checkbox" size="20">`). It has no meaning there, so there is no default to compare it with, and `no-disallowed-attr` reports it. An attribute that has no effect on the element (`<template shadowrootslotassignment="named">` without `shadowrootmode`) isn't reported either, because `no-ineffective-attr` reports it. A condition that can't be determined from the source (a dynamic `type`, a spread attribute) is treated as met. If it can't be determined whether the attribute is ineffective, it is treated as effective.

For an enumerated attribute, the keyword of the missing value default is also the default value. `<input type="text">`, `<form method="get">`, `<img loading="eager">` and `<track kind="subtitles">` are reported, and the fix removes the attribute. A keyword for the same state as the default is the default value too (`<p autocorrect="">`, which is the same state as `on`).

An attribute is not reported when its missing value default is:

- a state with no keyword. The default of `<button type="submit">` is the Auto state, which is a submit button only when there is no `command` or `commandfor` and the parent is not a `select`. The default of `<img crossorigin="anonymous">` is the No CORS state
- the empty string
- a keyword of an attribute in a proposal whose values are still open (`button[priority]`, `time[datefields]`, ...), because that keyword may stop being the default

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
<!-- The default is the Auto state, not `submit`: with `command`, or directly inside a `select`, the button isn't a submit button -->
<button type="submit">Send</button>
```
