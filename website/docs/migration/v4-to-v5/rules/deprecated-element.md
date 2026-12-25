---
sidebar_position: 3
title: 'deprecated-element'
---

# `deprecated-element`

`deprecated-element` is split into two rules. Until v6, the alias copies the old setting to both.

- `no-obsolete-element` (`error`): elements removed from HTML LS
- `no-deprecated-element` (`warning`): elements deprecated in the specifications or BCD

In v4, the default severity was `error` for both kinds. In v5, only obsolete elements stay `error`.

`deprecated-element` never checked non-standard elements. The new rule `no-nonstandard-features` does. See [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names).
