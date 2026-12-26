---
id: no-ambiguous-navigable-target-names
description: Warns about target names that look like a typo of a special navigation keyword (`_blank`, `_self`, `_parent`, `_top`), such as `blank` for `_blank`.
---

# `no-ambiguous-navigable-target-names`

Warns about target names that look like a typo of a special navigation keyword (`_blank`, `_self`, `_parent`, `_top`), such as `blank` for `_blank`. A browser treats such a name as an ordinary target name, so links and other navigations don't behave as intended.

<!-- prettier-ignore-end -->

❌ Examples of **incorrect** code for this rule

```html
<a href="path/to" target="blank">Link</a>

<iframe src="path/to" name="top"></iframe>
```

✅ Examples of **correct** code for this rule

```html
<a href="path/to" target="_blank">Link</a>
<a href="path/to" target="another-keyword">Link</a>

<iframe src="path/to" name="another-keyword"></iframe>
```
