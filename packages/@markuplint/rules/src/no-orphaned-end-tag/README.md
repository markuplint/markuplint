---
id: no-orphaned-end-tag
description: Warns when an end tag appears without a corresponding start tag, which constitutes an inner parse error in HTML Standard.
---

# `no-orphaned-end-tag`

Warns when an end tag appears without a corresponding start tag, which constitutes an inner parse error in HTML Standard.

Note that while some tags (e.g., `</br>`) exhibit special behaviors, this rule uniformly warns without exceptions.

The end tag of an element whose start tag the HTML Standard lets the author omit (e.g., `</body>` after an omitted `<body>`) is not warned about, because it closes the element that the parser inserted.

An end tag that has no `>` until the end of the file (`<div>text</div`, `<p>text</`) is reported as an unclosed one. It is not removed by a fix, as it is the `>` that is missing.

No fix is given when the start tag is in the source and is ignored as well (`<div><td>text</td></div>`), or when its element was closed before the end tag (the `</h1>` of `<h1>text<h2>text</h2></h1>`, the `</head>` of `<head><p>text</p></head>`), as the start tag would be left alone. Nor is one when the text around the tag would become markup without it (`<</b>img src="a">`).

The end tag of a start tag that [`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype) does not report, because a template language decides what is rendered, is not reported either.

In a template language, [the branches of a condition](/docs/guides/beyond-html#branches) are read one at a time, so each of them can have the end tag of one element. The conditions of two statements are not compared, so an end tag in a condition is not reported when the one before it that closes the element is in another condition (`<div><?php if ($a): ?></div><?php endif; ?><?php if (!$a): ?></div><?php endif; ?>`). An end tag after the condition is reported, but has no fix, as it closes the element when the condition is not met. So is an end tag whose start tag is in one branch only (`<?php if ($a): ?><div><?php endif; ?>text</div>`): it closes nothing when another branch is rendered.

<!-- prettier-ignore-end -->

❌ Examples of **incorrect** code for this rule

```html
<div>
  paragraph</br>with break</p>
</div>
```

✅ Examples of **correct** code for this rule

```html
<div>
  <p>paragraph<br />with break</p>
</div>
```
