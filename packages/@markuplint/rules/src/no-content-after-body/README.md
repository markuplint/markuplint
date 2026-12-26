---
id: no-content-after-body
description: Disallows a start tag or non-whitespace text after the end tag that closes the body element.
---

# `no-content-after-body`

Per [HTML Living Standard §13.2.6.4.17 (the "after body" insertion mode)](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-afterbody), once the parser has seen `</body>`, a start tag or any non-whitespace character is a parse error. The "Anything else" case switches the insertion mode back to "in body" and reprocesses the token, so the content ends up inside `<body>` even though it is written after `</body>` in the source.

Whitespace after `</body>`, such as a trailing newline, is not a parse error in the same insertion mode, so it is not reported.

The body is closed by its first `</body>`, or by `</html>` when no `</body>` comes before it. Content after that end tag is reported. A `</body>` that immediately follows that end tag is a surplus end tag. One that comes after the content closes the body again, but the content before it is already after the end of the body.

When `</html>` closes the body, the parser goes through "after body" to [the "after after body" insertion mode](https://html.spec.whatwg.org/multipage/parsing.html#the-after-after-body-insertion-mode), whose "Anything else" case is the same parse error. Content after that `</html>` is therefore reported too, and the message names the `html` element.

The content is reported wherever the parser puts it. If an element inside the body is still open at the end tag that closes the body (`<body><div></body><p>x</p>`), [the appropriate place for inserting a node](https://html.spec.whatwg.org/multipage/parsing.html#appropriate-place-for-inserting-a-node) is the current node. The reprocessed content goes into that element and is reported there.

❌ Examples of **incorrect** code for this rule

```html
<body></body>
<p>stray paragraph</p>
```

✅ Examples of **correct** code for this rule

```html
<body>
  <p>paragraph</p>
</body>
```
