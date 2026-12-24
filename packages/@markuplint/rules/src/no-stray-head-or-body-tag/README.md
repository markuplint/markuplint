---
id: no-stray-head-or-body-tag
description: Disallow a stray head end tag or a duplicate body start tag left behind by an implicit head closure.
---

# `no-stray-head-or-body-tag`

Content the [HTML Living Standard](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead) doesn't permit in `<head>` (e.g. `<math>`) implicitly closes `head` and reprocesses the offending token in `<body>`. That closure is not itself a parse error, but if the source still contains a literal `</head>` tag afterward, or a second `<body>` start tag, those tokens now arrive too late:

- Per [§13.2.6.4.7 (the "in body" insertion mode, "Any other end tag")](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody), an end tag that no longer matches the current open element is a parse error.
- Per the same section's "A start tag whose tag name is 'body'", a second `<body>` start tag is a parse error.

A second `<body>` is not reported when a block of a template language other than a comment or a tag of a condition or a loop is before it in the same parent, or when the first one is in another [branch](/docs/guides/beyond-html#branches), as the source does not tell which of the two is rendered. The other start tags that the parser ignores are reported by [`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype).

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
