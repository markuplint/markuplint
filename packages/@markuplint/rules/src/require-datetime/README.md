---
id: require-datetime
description: Warn to need the datetime attribute if the time element has invalid content.
---

# `require-datetime`

Warn to need the datetime attribute if the time element has invalid content.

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

The rule does not check a `<time>` element when what its text is cannot be known: it contains a block of a preprocessor language such as an expression (`{value}`), or a component that no [pretender](/docs/guides/beyond-html#pretenders) resolved, such as `<FormattedDate />` in JSX. A component that a pretender resolved is the element it stands for, so its content is checked.

When a part of the text is in a [branch of a condition](/docs/guides/beyond-html#branches), each text that the element may have is checked: `<time>Jan 5<?php if ($year): ?>, 2024<?php endif; ?></time>` needs the attribute, as `Jan 5` does.

When the content can be read as a date or a time, the message suggests the value, such as `datetime="2023-01-05"` for `1/5/2023`. It suggests none when a part of the content would be lost, or when `datetime` has no such value: a month or a day of the week alone (`May`, `Monday`), a time on a date without a year (`Dec 5, 10:00`), or more than one date (`Jan 5 and Jan 7`).

Check the value before you use it. `1/5/2023` is January 5 in English and 1 May in French, and the order of the `langs` option decides between them. A relative date such as `Today` is read as of the day markuplint runs.
