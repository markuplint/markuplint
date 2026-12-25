---
id: no-content-after-body
description: body要素を閉じる終了タグの後に、開始タグや空白以外のテキストがないかを検証します。
---

# `no-content-after-body`

[HTML Living Standard §13.2.6.4.17 ("after body"挿入モード)](https://momdo.github.io/html/parsing.html#parsing-main-afterbody)により、パーサーが`</body>`を検出した後に開始タグや空白以外の文字があると、パースエラーになります。"Anything else"のケースでは挿入モードが"in body"に戻されてトークンが再処理されるため、ソース上は`</body>`の後に書かれていても、結果として`<body>`の中に入ります。

`</body>`の後にある改行などの空白は、同じ挿入モードでエラーにならないため、報告しません。

bodyを閉じるのは、最初の`</body>`です。それより前に`</html>`が書かれている場合は、その`</html>`がbodyを閉じます。この終了タグの後にあるコンテンツを報告します。そのすぐ後ろに続く`</body>`は、余分な終了タグです。コンテンツの後ろにある`</body>`はbodyを再び閉じますが、その前のコンテンツはすでにbodyの終わりより後にあります。

`</html>`がbodyを閉じた場合、パーサーは"after body"から["after after body"挿入モード](https://momdo.github.io/html/parsing.html#the-after-after-body-insertion-mode)に進みます。このモードの"Anything else"のケースも同じパースエラーになるため、その`</html>`の後のコンテンツも報告します。このとき、メッセージは`html`要素を示します。

コンテンツは、パーサーがどこに配置しても報告します。bodyを閉じる終了タグの時点でbody内の要素がまだ開いていれば（`<body><div></body><p>x</p>`）、[ノードを挿入する適切な場所](https://momdo.github.io/html/parsing.html#appropriate-place-for-inserting-a-node)は現在のノードです。そのため、再処理されたコンテンツはその要素の中に入り、そこで報告します。

❌ 間違ったコード例

```html
<body></body>
<p>stray paragraph</p>
```

✅ 正しいコード例

```html
<body>
  <p>paragraph</p>
</body>
```
