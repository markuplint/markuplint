---
id: no-stray-start-tag-or-doctype
description: Disallow a start tag or a doctype that the HTML parser ignores because of its position.
---

# `no-stray-start-tag-or-doctype`

The HTML parser ignores some tags because of where they are written. An ignored tag creates no element. Neither the element nor its attributes are in the document, although they appear in the source. Each of these is a [parse error](https://html.spec.whatwg.org/multipage/parsing.html#parse-errors).

This rule reports:

- A start tag that is not allowed in its position, per [the "in body" insertion mode](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody) and the insertion modes for tables. Examples are `<td>`, `<tr>`, `<caption>` and the other parts of a table outside a `table`, a `form` in a `form`, and a `head` or a `frameset` in the `body`. The parser keeps only those attributes of a second `<html>` that the first one lacks.
- A doctype that is not at the start of the document.
- A start tag that has no `>` before the end of the file, often because the closing quotation mark of an attribute is missing ([`eof-in-tag`](https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag)). Everything after it is lost.

[`no-stray-head-or-body-tag`](/docs/rules/no-stray-head-or-body-tag) reports a second `<body>`, and [`no-orphaned-end-tag`](/docs/rules/no-orphaned-end-tag) reports an end tag that closes nothing.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore -->
```html
<div>
  <td>Price</td>
</div>
```

<!-- prettier-ignore -->
```html
<form action="/search">
  <form action="/login"></form>
</form>
```

<!-- prettier-ignore -->
```html
<p>text</p>
<div class="note>text</div>
```

✅ Examples of **correct** code for this rule

```html
<table>
  <tr>
    <td>Price</td>
  </tr>
</table>
```

```html
<form action="/search"></form>
<form action="/login"></form>
```

---

## Details

### Fragments

A file that is not a whole document may be inserted anywhere. The rule therefore doesn't report a part of a table at the top level of such a file (a file that starts with `<tr>`), or a `<frame>` or `<frameset>` there.

### Template languages

In a template language, what is rendered can't always be determined from the source. The rule doesn't report a tag, and `no-orphaned-end-tag` doesn't report its end tag, in either of these cases:

- A template language block comes before the tag in the same parent. For a `form` in a `form`, it may be anywhere between the two. Comments don't count, and neither do the tags of a condition or a loop that Markuplint [recognizes](/docs/guides/beyond-html#branches).
- An element whose name doesn't exist in HTML (`<cfset>`) comes before the tag in the same parent, or contains the tag. It may be a tag of a template language. Custom elements don't count. If a [pretender](/docs/guides/beyond-html#pretenders) matches the element, the rule goes by what it renders: a `<tr>` in one that renders a `div` is reported, and a `<tr>` in one that renders a `table` isn't.

<!-- prettier-ignore -->
```php
<div>
  <?php table_start(); ?>
  <tr><td>text</td></tr>
  <?php table_end(); ?>
</div>
```

[The branches of a condition](/docs/guides/beyond-html#branches) are checked one at a time, so a tag in one branch doesn't make a tag in another branch a stray one:

<!-- prettier-ignore -->
```php
<?php if ($search): ?>
  <form action="/search">
<?php else: ?>
  <form action="/login">
<?php endif; ?>
  </form>
```

A start tag that has no `>` is always reported.

### Other syntaxes

In a syntax that doesn't follow the HTML parser (Vue, Svelte, Pug, JSX, …), such a tag creates an element, and [`permitted-contents`](/docs/rules/permitted-contents) reports it.

### Front matter

Without [`parserOptions.ignoreFrontMatter`](/docs/configuration/properties#ignorefrontmatter), front matter is treated as text in the document, so the doctype, `<html>` and `<head>` after it are reported. Set the option for files that have front matter.
