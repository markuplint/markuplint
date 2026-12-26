---
id: no-orphaned-end-tag
description: Warns when an end tag appears without a corresponding start tag, which is a parse error in the HTML Standard.
---

# `no-orphaned-end-tag`

Warns when an end tag appears without a corresponding start tag, which is a parse error in the HTML Standard.

Some tags (e.g., `</br>`) have special behavior, but this rule reports them without exception.

The end tag of an element whose start tag may be omitted in the HTML Standard (e.g., `</body>` after an omitted `<body>`) is not reported, because it closes the element that the parser inserted.

An end tag that has no `>` before the end of the file (`<div>text</div`, `<p>text</`) is reported as an unclosed end tag. The auto-fix doesn't remove it, because what is missing is the `>`.

There is no auto-fix in these cases. In the first two, removing the end tag would leave the start tag on its own.

- The start tag is in the source but is also ignored (`<div><td>text</td></div>`).
- The element was closed before the end tag, for example the `</h1>` of `<h1>text<h2>text</h2></h1>` or the `</head>` of `<head><p>text</p></head>`.
- The text around the tag would become markup without it (`<</b>img src="a">`).

[`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype) does not report a start tag when a template language determines what is rendered. The end tag of such a start tag is not reported either.

In a template language, [the branches of a condition](/docs/guides/beyond-html#branches) are checked one at a time, so each branch can have an end tag for the same element. The conditions of two statements are not compared with each other. An end tag in a condition is therefore not reported when the end tag that closes the element before it is in another condition (`<div><?php if ($a): ?></div><?php endif; ?><?php if (!$a): ?></div><?php endif; ?>`).

An end tag after the condition is reported, but without an auto-fix, because it closes the element when the condition is not met. An end tag whose start tag is in only one branch (`<?php if ($a): ?><div><?php endif; ?>text</div>`) is also reported without an auto-fix. It closes nothing when another branch is rendered.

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
