# アクセシビリティルールのカスタマイズ

推奨プリセットには、基本プリセット`markuplint:a11y`のアクセシビリティルールがすべて含まれています。このページでは、そのカスタマイズ方法を説明します。

## a11yルールのみを使う

HTML適合性やスタイルをチェックせず、アクセシビリティルールだけを使う場合の設定です。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:a11y"]
}
```

アクセシビリティとHTML適合性をチェックし、スタイルとパフォーマンスはチェックしない場合の設定です。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"]
}
```

## 導入時の深刻度の調整

既存のプロジェクトにMarkuplintを導入するときは、まずアクセシビリティの違反を警告として扱い、段階的に厳しくしていく方法があります。深刻度は名前付きルールごとに指定します。ワイルドカードの`"a11y/*"`に指定できるのは`false`だけです。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/require-accessible-name": { "severity": "warning" },
    "a11y/html-lang": { "severity": "warning" }
  }
}
```

## 特定のルールを無効にする

特定のアクセシビリティルールだけを無効にし、残りは有効のままにする設定です。

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/no-accesskey": false
  }
}
```

## a11yプリセットのチェック内容

`markuplint:a11y`プリセットは、次の項目をチェックします。

- WAI-ARIA適合性: `role`と`aria-*`属性が妥当か
- アクセシブルな名前: 名前が必要な要素に名前があるか（フォームコントロール、画像、ランドマークなど）
- ランドマーク構造: `banner`、`main`、`complementary`、`contentinfo`がトップレベルのランドマークか
- 見出し構造: `<h1>`があるか、見出しレベルを飛ばしていないか
- ラベルの関連付け: `<label>`要素がコントロールに正しく関連付けられているか
- メディアのアクセシビリティ: `<audio>`と`<video>`に`<track>`要素があるか
- インタラクティブコンテンツ: `accesskey`の禁止、`tabindex`の制限、自動再生の制約

ルールの一覧は[プリセットルールセット](/docs/guides/presets#preset-a11y)を参照してください。
