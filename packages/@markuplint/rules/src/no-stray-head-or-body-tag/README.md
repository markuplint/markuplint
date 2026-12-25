---
id: no-stray-head-or-body-tag
description: Disallow a stray head end tag or a duplicate body start tag left behind by an implicit head closure.
---

# `no-stray-head-or-body-tag`

Content that the [HTML Living Standard](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead) doesn't permit in `<head>` (e.g. `<math>`) implicitly closes `head`, and the parser reprocesses the offending token in `<body>`. That is not itself a parse error, but a literal `</head>` tag or a second `<body>` start tag after it is:

- An end tag that no longer matches the current open element is a parse error, per [§13.2.6.4.7 (the "in body" insertion mode, "Any other end tag")](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody).
- A second `<body>` start tag is a parse error, per "A start tag whose tag name is 'body'" in the same section.

A second `<body>` is not reported when it can't be determined from the source which of the two is rendered. That is the case when the first one is in another [branch](/docs/guides/beyond-html#branches), or when a template language block comes before the second one in the same parent (a comment and the tags of a condition or a loop don't count). [`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype) reports the other start tags that the parser ignores.

❌ Examples of **incorrect** code for this rule

```html
<head>
  <title>math in head</title>
  <math><mi>x</mi></math>
</head>
<body></body>
```

✅ Examples of **correct** code for this rule

```html
<head>
  <title>ordinary head content</title>
</head>
<body>
  <math><mi>x</mi></math>
</body>
```
