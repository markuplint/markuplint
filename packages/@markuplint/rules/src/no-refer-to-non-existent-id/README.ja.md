---
description: for、form、aria-*などに指定されたIDまたはIDのリストが、同じツリー内に存在するIDを参照しているかどうかを確認します。
---

# `no-refer-to-non-existent-id`

`for`、`form`、`aria-*`などに指定された**ID**または**IDのリスト**が、同じツリー内に存在するIDを参照しているかどうかを確認します。IDは、文字参照を解決してから比較します。

別のツリーにあるIDは参照できません。ドキュメントは1つのツリーです。`template`要素の内容と宣言的シャドウルートは、それぞれ独立したツリーです。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。

宣言的シャドウルートを付与する`template`要素は、どのツリーにも属さないため、その参照は検査しません。付与する可能性がある`template`要素（親がファイル内にないかコンポーネントである場合、または`shadowrootmode`が動的な値である場合）も同じです。

次のいずれかを含むツリーについては、見つからないIDがそこにある可能性があるため、何も報告しません。

- `id`の値をコードで指定した要素（`<h2 id={x}>`）
- `id`を設定または上書きする可能性があるスプレッド属性を持つ要素。`<h2 {...props}>`、属性の位置にあるテンプレート言語のブロック（`<h2 <?= $attrs ?>>`）、Pugの`&attributes`、名前が式であるVueのバインディング（`:[key]`）が該当します。`id`より前にあるスプレッド属性は、`id`で上書きされるため該当しません
- 子要素をマークアップで置き換える属性を持つ要素（`v-html`、`x-html`、`dangerouslySetInnerHTML`、Astroの`set:html`）
- 対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネント。Vueでは`<my-comp>`のようなケバブケースのタグも含みます。プロジェクトでカスタム要素に指定しない限り、Vueがコンポーネントとして解決するためです。中に書かれた内容をレンダリングするVueの組み込みコンポーネントは含みません
- プリテンダーの`contents`に不明な項目（`{ dynamic: true }`）があるコンポーネント
- JSX・MDX・Svelteで、子要素を書かずに、スプレッドか`children`属性を指定したコンポーネント（`<Card {...props} />`）。どちらも子要素を渡せるためです。プリテンダーが子要素をレンダリングしないコンポーネント（`slots: null`）は含みません
- 宣言されていない属性を持つ可能性がある要素（`dynamicAttrs`）を、プリテンダーが宣言しているコンポーネント
- 不明な内容。`{children}`、インクルードのような条件でも繰り返しでもないテンプレート言語のブロック、Vue・Svelte・Astroの`slot`が該当します

コンポーネントのプリテンダーが`contents`を宣言している場合は、ツリーを検査します。`contents`で宣言した要素とスロットのラッパー要素のIDは、コンポーネントが置かれたツリーに属するため、参照できます。ただし、コンポーネントに宣言的シャドウルートが付与されている場合は、シャドウルートが代わりにレンダリングされるため参照できません。宣言した要素の`id`が動的な値である場合、使用側のスプレッド属性を引き継ぐ場合、要素がコンポーネント名である場合は、上のリストと同じく、そのツリーについては何も報告しません。

ページの一部であるファイル（フレームワークのコンポーネントや、DOCTYPEと`html`要素のないHTMLファイル）は、別のファイルと組み合わされてページになり、そのファイルにIDがある可能性があります。そのため、ドキュメントのツリーについては何も報告しません。文書全体（`<!doctype html><html>`）と、`parserOptions.documentMode`で`document`と宣言したファイルは検査します。

ハイパーリンクの**フラグメント**（`<a href="#…">`、`<area href="#…">`）は、このルールではなく[`no-broken-fragment-link`](/docs/rules/no-broken-fragment-link)が検査します。このルールが対象とする`DOMID`型の属性やARIAのID参照と異なり、HTML Living Standardはフラグメントリンクの参照先がないことを適合性違反としていないため、別のルールになっています。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<label for="foo">Text Field</label><input id="bar" type="text" />
```

✅ 正しいコード例

```html
<label for="foo">Text Field</label><input id="foo" type="text" />
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
