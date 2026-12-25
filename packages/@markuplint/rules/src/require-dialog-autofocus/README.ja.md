---
description: show-modalコマンドで表示されるdialog要素に、autofocus属性を持つ要素を必須とします。
---

# `require-dialog-autofocus`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`show-modal`コマンドで表示される`<dialog>`要素の子孫（または自身）に、`autofocus`属性を必須とします。

[`showModal()`](https://momdo.github.io/html/interactive-elements.html#dom-dialog-showmodal)でモーダルダイアログを表示すると、ブラウザは[ダイアログフォーカスステップ](https://momdo.github.io/html/interactive-elements.html#dialog-focusing-steps)を実行します。`autofocus`がない場合、フォーカスはフォーカス可能な最初の子孫に移り、そのような子孫がなければ`<dialog>`要素自体に移ります。動作に問題はありませんが、アクセシビリティの面では望ましくありません。スクリーンリーダーのユーザーがダイアログの内容を見落とす可能性があり、キーボードユーザーはインタラクティブな要素に到達するまでに余分なタブ操作が必要になります。

> そのため、著者は、ダイアログが開いた後にユーザーがすぐに対話することが期待されるダイアログの子孫要素に対して、autofocus属性を使用すべきである。そのような要素がない場合、著者はdialog要素自体にautofocus属性を使用すべきである。

[HTML Living Standard: dialog要素](https://momdo.github.io/html/interactive-elements.html#the-dialog-element)より引用

このルールは、[Invoker Commands API](https://open-ui.org/components/invokers.explainer/)を使ってモーダルダイアログを静的に検出します。`command="show-modal"`を持つ`<button>`が`commandfor`で参照している`<dialog>`要素を、モーダルとして表示されるものとみなします。

> [!WARNING]
> デフォルトの深刻度は`warning`です。HTML仕様では、`autofocus`の使用は「推奨（should）」であり「必須（must）」ではないためです。`autofocus`がなくても、ダイアログフォーカスステップによって、フォーカス可能な最初の子孫、またはダイアログ要素にフォーカスが移ります。

> [!NOTE]
> このルールは[Invoker Commands API](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API)（`command`/`commandfor`属性）に依存しています。このAPIを使っていない場合（例: JavaScriptで`dialog.showModal()`を呼び出してダイアログを開く場合）、このルールは何も報告しません。Invoker Commands APIは2026年初頭に[Baseline](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API)になりました。

内容が不明な`<dialog>`は、`autofocus`を持つ要素が含まれている可能性があるため検査しません。`{children}`のような式と、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントが、不明な内容に該当します。コンポーネント自身がレンダリングする`<dialog>`では、プリテンダーが内容を宣言していない要素も該当します。コンポーネントが`<dialog>`の中に`autofocus`を持つ要素をレンダリングする場合は、`autofocus`があるものとして扱います。

## ルール詳細

❌ 間違ったコード例

```html
<button command="show-modal" commandfor="my-dialog">開く</button>
<dialog id="my-dialog">
  <p>このダイアログにはautofocus要素がありません。</p>
  <button command="close" commandfor="my-dialog">閉じる</button>
</dialog>
```

✅ 正しいコード例

```html
<!-- 子孫のinputにautofocus -->
<button command="show-modal" commandfor="my-dialog">開く</button>
<dialog id="my-dialog">
  <input type="text" autofocus />
  <button command="close" commandfor="my-dialog">閉じる</button>
</dialog>
```

```html
<!-- 子孫のbuttonにautofocus -->
<button command="show-modal" commandfor="my-dialog">開く</button>
<dialog id="my-dialog">
  <button autofocus command="close" commandfor="my-dialog">閉じる</button>
</dialog>
```

```html
<!-- dialog自身にautofocus -->
<button command="show-modal" commandfor="my-dialog">開く</button>
<dialog id="my-dialog" autofocus>
  <p>インタラクティブ要素のないコンテンツ。</p>
</dialog>
```

## スコープ

このルールは、`command="show-modal"`を持つ`<button>`が参照する`<dialog>`要素だけを検査します。ほかの`command`値（`close`、`toggle-popover`など）は対象外です。

JavaScriptの`showModal()`で開くダイアログと、宣言的なトリガーのないダイアログは検査しません。**Invoker Commands APIを使っていないプロジェクトでは、このルールは何も報告しません。**

`commandfor`が参照する`dialog`以外の要素も検査しません。`command`の値は、HTML仕様に従い、大文字・小文字を区別せずに比較します。

## 既知の制限事項

- Invoker Commands APIを使わず、JavaScriptの`dialog.showModal()`で開くダイアログは、静的解析では検出できません。
- JavaScriptで動的に追加した`autofocus`（例: `element.setAttribute('autofocus', '')`）は検出できません。
- このルールが確認するのは、`autofocus`があるかどうかだけです。最も適切な要素に指定されているかどうかは確認しません。初期フォーカスをどこに置くかについては、[WAI-ARIA APG: モーダルダイアログパターン](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)を参照してください。

## 関連

- [Issue #689](https://github.com/markuplint/markuplint/issues/689)
- [HTML Living Standard: dialog要素](https://momdo.github.io/html/interactive-elements.html#the-dialog-element)
- [HTML Living Standard: ダイアログフォーカスステップ](https://momdo.github.io/html/interactive-elements.html#dialog-focusing-steps)
- [WAI-ARIA APG: モーダルダイアログパターン](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- [Invoker Commands API Explainer](https://open-ui.org/components/invokers.explainer/)
- [MDN: autofocus](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/autofocus)

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
