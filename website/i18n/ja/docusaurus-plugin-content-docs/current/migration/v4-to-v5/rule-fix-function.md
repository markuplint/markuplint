---
sidebar_position: 6
title: 'ルール修正関数'
---

# ルール修正関数

v4には`RuleSeed.fix()`と`--fix`フラグがありましたが、`fix()`を実装した組み込みルールはなく、組み込みルールに対して`--fix`は何もしませんでした。v5では、違反ごとに`report()`へ`fix`コールバックを渡します。`fix`のないルールは変更不要です。

```ts
context.report({
  scope: node,
  message: 'Tag name should be lowercase',
  fix: fixer => fixer.replaceText({ startOffset: nameOffset, raw: node.rawName }, node.rawName.toLowerCase()),
});
```

コールバックは、検証に`fix=true`が渡されたとき（CLIでは`--fix`を指定したとき）だけ呼び出されます。

`IRuleFixer`には、`replaceText`、`replaceRange`、`insertBefore`、`insertAfter`、`remove`、`removeRange`のメソッドがあります。トークンは`{ startOffset, raw }`の形のオブジェクトです。複数の編集をまとめて適用するには、`TextEdit`の配列を返します。そのうち1つでもほかの修正と重なると、まとめた編集はすべてスキップされます。

修正同士が重なった場合は、重なった修正をスキップし、残りを適用します。その結果を解析し直して、最大10パスまで繰り返します。

v5で`fix`を持つ組み込みルールは、`case-sensitive-tag-name`、`case-sensitive-attr-name`、`attr-value-quotes`、`no-boolean-attr-value`、`no-default-value`、`no-duplicate-attr`、`no-ineffective-attr`、`no-orphaned-end-tag`、`no-consecutive-br`、`attr-order`、`head-element-order`です。

型の`IRuleFixer`、`TextEdit`、`FixToken`は、`@markuplint/ml-config`からエクスポートされています。
