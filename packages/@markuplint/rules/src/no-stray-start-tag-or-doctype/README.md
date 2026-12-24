---
id: no-stray-start-tag-or-doctype
description: Disallow a start tag or a doctype that the HTML parser ignores where it is written.
---

# `no-stray-start-tag-or-doctype`

The HTML parser ignores some tags because of where they are written. Such a tag makes no element: neither the element nor its attributes are in the document, although the source looks as if they were. Each of them is a [parse error](https://html.spec.whatwg.org/multipage/parsing.html#parse-errors).

This rule reports:

- A start tag that is not allowed where it is, per [the "in body" insertion mode](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody) and the ones for tables: `<td>`, `<tr>`, `<caption>` and the other parts of a table outside a `table`, a `form` in a `form`, a `head` or a `frameset` in the `body`. Of a second `<html>`, only the attributes that the first one lacks are kept.
- A doctype that is not at the start of the document.
- A start tag that has no `>` until the end of the file, often because a quotation mark of an attribute is not closed ([`eof-in-tag`](https://html.spec.whatwg.org/multipage/parsing.html#parse-error-eof-in-tag)). Everything after it is lost.

A second `<body>` is reported by [`no-stray-head-or-body-tag`](/docs/rules/no-stray-head-or-body-tag), and an end tag that closes nothing by [`no-orphaned-end-tag`](/docs/rules/no-orphaned-end-tag).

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

A file that is not a whole document may be placed anywhere. So a part of a table at the top level of such a file (a file that starts with `<tr>`) is not reported, nor is `<frame>` or `<frameset>` there.

### Template languages

A template language decides what is rendered, which the source does not tell. So a tag is not reported, nor is its end tag by `no-orphaned-end-tag`, when one of these is there:

- A block of the template language before the tag in the same parent. For a `form` in a `form`, it may be anywhere between the two. A comment, and the tags of a condition or a loop that Markuplint [reads](/docs/guides/beyond-html#branches), do not count.
- An element whose name HTML does not have (`<cfset>`), other than a custom element, before the tag in the same parent, or around the tag. It may be a tag of a template language.

<!-- prettier-ignore -->
```php
<div>
  <?php table_start(); ?>
  <tr><td>text</td></tr>
  <?php table_end(); ?>
</div>
```

[The branches of a condition](/docs/guides/beyond-html#branches) are read one at a time, so a tag is not a stray one because of a tag in another branch:

<!-- prettier-ignore -->
```php
<?php if ($search): ?>
  <form action="/search">
<?php else: ?>
  <form action="/login">
<?php endif; ?>
  </form>
```

A start tag that has no `>` is reported in any case.

### Other syntaxes

In a syntax that does not go by the HTML parser (Vue, Svelte, Pug, JSX, …), such a tag is an element, which [`permitted-contents`](/docs/rules/permitted-contents) reports.

### Front matter

Without [`parserOptions.ignoreFrontMatter`](/docs/configuration/properties#ignorefrontmatter), a front matter is a text of the document, so the doctype, `<html>` and `<head>` after it are reported. Set the option for such files.
