---
id: require-datetime
description: Warns when the time element needs a datetime attribute because its content is not a valid date or time.
---

# `require-datetime`

Warns when the `time` element needs a `datetime` attribute because its content is not a valid date or time.

> The time element represents its contents, along with a machine-readable form of those contents in the datetime attribute. The kind of content is limited to various kinds of dates, times, time-zone offsets, and durations, as described below.
>
> The datetime attribute may be present. If present, its value must be a representation of the element's contents in a machine-readable format.

Cite: [HTML Living Standard 4.5.14 The time element](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-time-element:~:text=The%20time%20element%20represents,a%20machine%2Dreadable%20format.)

<!-- prettier-ignore-start -->

❌ Examples of **incorrect** code for this rule

```html
<time>1/5/2023</time>
<time>Today</time>
<time>令和5年1月5日</time>
```

✅ Examples of **correct** code for this rule

```html
<time>2023-01-05</time>
<time datetime="2023-01-05">1/5/2023</time>
<time datetime="2023-01-05">Today</time>
<time datetime="2023-01-05">令和5年1月5日</time>
```

<!-- prettier-ignore-end -->

## Details

The rule doesn't check a `<time>` element when its text is unknown: when it contains a block of a preprocessor language such as an expression (`{value}`), or a component without a matching [pretender](/docs/guides/beyond-html#pretenders), such as `<FormattedDate />` in JSX, or when an attribute gives the text (`v-text`, `v-html`). A component with a matching pretender is checked as the element that it is mapped to, including its content.

When part of the text is in a [branch of a condition](/docs/guides/beyond-html#branches), each text that the element may have is checked: `<time>Jan 5<?php if ($year): ?>, 2024<?php endif; ?></time>` needs the attribute because `Jan 5` does. The rule doesn't know which conditions are met together, so when there are several of them, a branch is a violation only if its text is wrong whatever the others render: `<time>{a && <b>2024</b>}{!a && <b>2025</b>}</time>` is not reported.

When the content can be parsed as a date or a time, the message suggests a value, such as `datetime="2023-01-05"` for `1/5/2023`. It suggests nothing when part of the content would be lost, or when `datetime` has no format for it: a month or a day of the week alone (`May`, `Monday`), a date without a year combined with a time (`Dec 5, 10:00`), or more than one date (`Jan 5 and Jan 7`).

Check the value before you use it. `1/5/2023` is January 5 in English and 1 May in French, and the order of the `langs` option determines which one is suggested. A relative date such as `Today` is based on the day you run Markuplint.
