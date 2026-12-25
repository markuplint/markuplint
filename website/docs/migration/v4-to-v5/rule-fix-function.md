---
sidebar_position: 6
title: 'Rule fix function'
---

# Rule fix function

v4 had `RuleSeed.fix()` and a `--fix` flag, but no built-in rule implemented `fix()`, so `--fix` did nothing for built-in rules. In v5, you pass a `fix` callback to `report()` for each violation. Rules without `fix` need no change.

```ts
context.report({
  scope: node,
  message: 'Tag name should be lowercase',
  fix: fixer => fixer.replaceText({ startOffset: nameOffset, raw: node.rawName }, node.rawName.toLowerCase()),
});
```

The callback is called only when `fix=true` is passed to the verification (`--fix` in the CLI).

`IRuleFixer` has the methods `replaceText`, `replaceRange`, `insertBefore`, `insertAfter`, `remove` and `removeRange`. A token is an object `{ startOffset, raw }`. To apply several edits as a unit, return an array of `TextEdit`. If any of them overlaps another fix, the whole group is skipped.

If fixes overlap, Markuplint skips the overlapping ones and applies the rest. It then parses the result again and repeats, up to 10 passes.

These built-in rules have a `fix` in v5: `case-sensitive-tag-name`, `case-sensitive-attr-name`, `attr-value-quotes`, `no-boolean-attr-value`, `no-default-value`, `no-duplicate-attr`, `no-ineffective-attr`, `no-orphaned-end-tag`, `no-consecutive-br`, `attr-order`, `head-element-order`.

The types `IRuleFixer`, `TextEdit` and `FixToken` are exported from `@markuplint/ml-config`.
