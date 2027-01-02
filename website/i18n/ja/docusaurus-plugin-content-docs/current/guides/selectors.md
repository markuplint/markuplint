# セレクタの理解

[特定の要素にルールを適用する](applying-rules#applying-rules-to-specific-elements)場合、`nodeRules`や`childNodeRules`プロパティで**セレクタ**を使います。Markuplintでは、次のセレクタを使えます。

- [CSSセレクタ](#css-selectors)（`ul > li`など）
- [拡張セレクタ](#extended-selectors)（`:role(button)`など、Markuplintが追加した擬似クラス）
- [正規表現セレクタ](#regular-expression-selector)（`selector`の代わりに`regexSelector`に書きます）

## CSSセレクタ {#css-selectors}

[Selectors Level 4](https://www.w3.org/TR/selectors-4/)の一部と、[Selectors Level 5](https://drafts.csswg.org/selectors-5/)の`:heading`をサポートしています。どちらの仕様もまだ草案です。それぞれのセレクタに対応しているかどうかと、定義している仕様を次の表に示します。

### 対応しているセレクタ {#supported-selectors}

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

#### 基本のセレクタ {#basic-selectors}

| セレクタ    | 一致する要素                                          | 仕様                                                   | 対応 |
| ----------- | ----------------------------------------------------- | ------------------------------------------------------ | ---- |
| `div`       | タグ名が一致する要素                                  | Selectors 4                                            | ✅   |
| `*`         | すべての要素                                          | Selectors 4                                            | ✅   |
| `.class`    | クラスをもつ要素                                      | Selectors 4                                            | ✅   |
| `#id`       | IDをもつ要素                                          | Selectors 4                                            | ✅   |
| `svg\|a`    | 名前空間に属する要素（[名前空間](#namespaces)を参照） | Selectors 4                                            | ✅   |
| `div, span` | リストのどれかのセレクタに一致する要素                | Selectors 4                                            | ✅   |
| `.prefix-*` | 接頭辞で始まるクラスをもつ要素                        | Selectors 5                                            | ❌   |
| `&` `& > p` | 入れ子にしたCSSの、親のルールの要素                   | [CSS Nesting](https://drafts.csswg.org/css-nesting-1/) | ❌   |

#### 属性セレクタ {#attribute-selectors}

| セレクタ                       | 一致する要素                                                                           | 仕様        | 対応 |
| ------------------------------ | -------------------------------------------------------------------------------------- | ----------- | ---- |
| `[title]`                      | 属性をもつ要素                                                                         | Selectors 4 | ✅   |
| `[title="a"]`                  | 値が`a`である                                                                          | Selectors 4 | ✅   |
| `[rel~="a"]`                   | 値が空白区切りのリストで、`a`を含む                                                    | Selectors 4 | ✅   |
| `[lang\|="a"]`                 | 値が`a`であるか、`a-`で始まる                                                          | Selectors 4 | ✅   |
| `[href^="a"]`                  | 値が`a`で始まる                                                                        | Selectors 4 | ✅   |
| `[href$="a"]`                  | 値が`a`で終わる                                                                        | Selectors 4 | ✅   |
| `[href*="a"]`                  | 値が`a`を含む                                                                          | Selectors 4 | ✅   |
| `[title="a" i]` `[type="a" s]` | 値の大文字・小文字を区別しない（`i`）、または区別する（`s`）。上のどの演算子とも使える | Selectors 4 | ✅   |

引用符を省略できるのは、`[lang=ja]`のように、値がCSSの識別子である場合だけです。

:::warning[次のメジャーバージョンでエラーになる書き方]

次の書き方はCSSとして無効ですが、Markuplintは現在受け付けます。次のメジャーバージョンからは、エラーとして報告します。

- 識別子でない値を、引用符なしで書く。`[tabindex=0]`は`[tabindex="0"]`、`[src$=.svg]`は`[src$=".svg"]`と書いてください。
- 識別子でない属性名を書く。`[@click]`は`[\@click]`と書いてください。ただし、フレームワークのテンプレートでは、どちらも目的の属性に一致しないことがあります（[フレームワークのディレクティブと属性](#directives)を参照）。

:::

#### 結合子 {#combinators}

| セレクタ            | 一致する要素                      | 仕様        | 対応 |
| ------------------- | --------------------------------- | ----------- | ---- |
| `ul a`              | `ul`の中にある`a`                 | Selectors 4 | ✅   |
| `ul > li`           | `ul`の子である`li`                | Selectors 4 | ✅   |
| `dt + dd`           | `dt`の直後にある`dd`              | Selectors 4 | ✅   |
| `h2 ~ p`            | 同じ親をもつ`h2`より後ろにある`p` | Selectors 4 | ✅   |
| `col \|\| td`       | `col`の列に属する`td`             | Selectors 5 | ❌   |
| `label /for/ input` | `label`の属性が参照する`input`    | Selectors 5 | ❌   |

#### 論理結合 {#logical-combinations}

| セレクタ                              | 一致する要素                                                                   | 仕様        | 対応 |
| ------------------------------------- | ------------------------------------------------------------------------------ | ----------- | ---- |
| `:is(h1, h2)`                         | リストのどれかのセレクタに一致する要素                                         | Selectors 4 | ✅   |
| `:where(h1, h2)`                      | `:is()`と同じ（[詳細度](#specificity)はゼロ）                                  | Selectors 4 | ✅   |
| `:not(h1, h2)`                        | リストのどのセレクタにも一致しない要素                                         | Selectors 4 | ✅   |
| `:has(img)` `:has(> img)` `:has(+ p)` | 中や後ろに、リストのセレクタに一致する要素がある要素（[`:has()`](#has)を参照） | Selectors 4 | ✅   |

#### 位置と構造 {#position-and-structure}

| セレクタ                                                                                  | 一致する要素                                                         | 仕様        | 対応 |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------- | ---- |
| `:root`                                                                                   | `html`要素                                                           | Selectors 4 | ✅   |
| `:scope`                                                                                  | 照合の対象になっている要素自身（そのため、どの要素も一致する）       | Selectors 4 | ✅   |
| `:first-child`                                                                            | 親の最初の子である要素                                               | Selectors 4 | ✅   |
| `:heading` `:heading(1, 2)`                                                               | 見出し、または指定したレベルの見出し（[`:heading`](#heading)を参照） | Selectors 5 | ✅   |
| `:last-child` `:only-child` `:nth-child(2)` `:nth-last-child(2)` `:nth-child(2 of p)`     | 兄弟の中での位置が一致する要素                                       | Selectors 4 | ❌   |
| `:first-of-type` `:last-of-type` `:only-of-type` `:nth-of-type(2)` `:nth-last-of-type(2)` | 同じタグ名の兄弟の中での位置が一致する要素                           | Selectors 4 | ❌   |
| `:nth-col(2)` `:nth-last-col(2)`                                                          | 表の列の位置が一致するセル                                           | Selectors 5 | ❌   |
| `:empty`                                                                                  | 内容のない要素                                                       | Selectors 4 | ❌   |
| `:defined`                                                                                | 組み込みの要素と、登録済みのカスタム要素                             | Selectors 4 | ❌   |

#### 言語・リンク・状態 {#language-links-and-states}

Markuplintが検査するのはソースコードなので、次の状態のほとんどは存在しません。

:::tip[ソースコードに書かれた内容で選ぶ]

`[disabled]`、`[checked]`、`[open]`、`[lang="ja"]`のような属性セレクタを使ってください。

:::

| セレクタ                                                                                              | 一致する要素                                               | 仕様        | 対応 |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------- | ---- |
| `:lang(en)` `:dir(ltr)`                                                                               | 言語や書字方向が一致する要素                               | Selectors 4 | ❌   |
| `:any-link` `:link` `:visited` `:target`                                                              | リンクと、ページのURLが指す要素                            | Selectors 4 | ❌   |
| `:local-link`                                                                                         | 同じページへのリンク                                       | Selectors 5 | ❌   |
| `:hover` `:active` `:focus` `:focus-visible` `:focus-within`                                          | ユーザーがポインターで指す、作動させる、フォーカスする要素 | Selectors 4 | ❌   |
| `:interest-source` `:interest-target`                                                                 | ユーザーが関心を示している要素                             | Selectors 5 | ❌   |
| `:enabled` `:disabled` `:read-only` `:read-write` `:placeholder-shown` `:autofill` `:default`         | フォームコントロールの状態                                 | Selectors 4 | ❌   |
| `:checked` `:unchecked` `:indeterminate`                                                              | コントロールの選択状態                                     | Selectors 4 | ❌   |
| `:valid` `:invalid` `:in-range` `:out-of-range` `:required` `:optional` `:user-valid` `:user-invalid` | 入力の検証結果と、入力が必須かどうか                       | Selectors 4 | ❌   |
| `:blank`                                                                                              | 値が空のフォームコントロール                               | Selectors 5 | ❌   |
| `:open` `:popover-open` `:modal` `:fullscreen` `:picture-in-picture`                                  | 要素の表示状態                                             | Selectors 4 | ❌   |
| `:playing` `:paused` `:seeking` `:buffering` `:stalled` `:muted` `:volume-locked`                     | メディア要素の状態                                         | Selectors 4 | ❌   |
| `:current` `:current(p)` `:past` `:future`                                                            | 字幕などの、時間軸上の位置                                 | Selectors 5 | ❌   |
| `:state(loading)`                                                                                     | カスタム要素が独自に定義した状態                           | Selectors 5 | ❌   |

#### シャドウツリーと擬似要素 {#shadow-trees-and-pseudo-elements}

| セレクタ                                                       | 一致する要素                                             | 仕様                                                          | 対応 |
| -------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------- | ---- |
| `:host` `:host(.a)` `:host-context(.a)` `:has-slotted`         | シャドウホストと、内容のあるスロット                     | [CSS Shadow](https://drafts.csswg.org/css-shadow-1/)          | ❌   |
| `::slotted(p)` `::part(label)`                                 | スロットに入った要素と、シャドウツリーが公開している要素 | [CSS Shadow](https://drafts.csswg.org/css-shadow-1/)          | ❌   |
| `::before` `::after` `::first-line` `::placeholder` `::marker` | 擬似要素（ソースコードには存在しない）                   | [CSS Pseudo-Elements](https://drafts.csswg.org/css-pseudo-4/) | ❌   |

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

[拡張セレクタ](#extended-selectors)を除き、この表にない擬似クラスと擬似要素もサポートしていません。

❌のセレクタには2種類あります。ただし`&`は、ルールを入れ子にできない設定ファイルでは意味を持たないため、どちらでもありません。

- 次のものは、ソースコードに答えがないため[検出できないこと](/community/support-policy#bugs-and-unsupported)です。`:defined`、`:visited`、`:target`、`:local-link`、`:hover`、`:active`、`:focus`、`:focus-visible`、`:focus-within`、`:interest-source`、`:interest-target`、`:autofill`、`:user-valid`、`:user-invalid`、`:popover-open`、`:modal`、`:fullscreen`、`:picture-in-picture`、`:playing`、`:paused`、`:seeking`、`:buffering`、`:stalled`、`:volume-locked`、`:current`、`:past`、`:future`、`:state()`と、`::slotted()`・`::part()`以外の擬似要素。
- `:last-child`、`:empty`、`:disabled`など、そのほかのものは未対応です。必要な場合は[Issueの一覧](https://github.com/markuplint/markuplint/issues?q=is%3Aissue+is%3Aopen+label%3AUnsupported)を探し、なければ[作成](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md)してください。

### 無効なセレクタ {#invalid-selectors}

サポートしていないセレクタと、仕様で認められていないセレクタは、設定のエラーとして報告されます。意図が明らかな場合も同じです。例外は、次のメジャーバージョンまで受け付ける、[属性セレクタ](#attribute-selectors)の2つの書き方だけです。

:::info[セレクタが検査される時点]

- `nodeRules`、`childNodeRules`、`pretenders`、`overrides`に書いたセレクタは、すべて検査の対象です。照合する要素が文書になくても報告されます。
- `require-element`のように、ルールの値やオプションに書いたセレクタは、ルールがそのセレクタを使うときに報告されます。

:::

無効なセレクタは、次のように書き換えてください。

| 無効なセレクタ                                                             | 書き換え                                      |
| -------------------------------------------------------------------------- | --------------------------------------------- |
| `.a,` `.a,, .b`（空の項目がある）                                          | `.a` `.a, .b`                                 |
| `p >`（結合子の後に何もない）                                              | `p > *`                                       |
| `:not(> p)`（`:has()`の外で結合子から始まる）                              | `:not(div > p)`（親を明記する）               |
| `p:not`（括弧がない）                                                      | `p:not(.a)`                                   |
| `p..a` `a#` `.1a`（名前がCSSの識別子でない）                               | `p.a` `a` `.\31 a`                            |
| `:not(.a)(.b)` `[title*x]` `[title=x y]`（CSSとして意味をなさない）        | `:not(.a, .b)` `[title*="x"]` `[title="x y"]` |
| `[title]div` `:not(.a)p` `div*`（タグ名や`*`が先頭にない）                 | `div[title]` `p:not(.a)` `div`                |
| `ul:has(li:has(a))` `h1:has(~ p:has(~ hr))`（`:has()`の入れ子）            | `ul:has(li a)` `h1:has(~ p ~ hr)`             |
| `foo\|div` `[foo\|id]` `svg\|.a`（名前空間接頭辞が未知、または位置が誤り） | `div` `[id]` `svg\|*.a`                       |

次のセレクタもエラーになります。

- 擬似クラスが受け付けない引数を指定したセレクタ（`:aria(foo)`、`:model(foo)`、`:heading(a)`など）。`:scope`、`:root`、`:first-child`は、どの引数を指定してもエラーになります
- `:not()`、`:has()`、`:closest()`のリストに空の項目があるセレクタ

:::caution[CSSと異なる点]

CSSでは、`:is()`と`:where()`の無効な項目は無視されます。Markuplintでは、綴りの誤りに気づけるように、エラーとして報告します。無視されるのは空の項目だけです。空のリストは、CSSと同じく何にも一致しません。

:::

### 名前空間 {#namespaces}

名前空間接頭辞は宣言できません。次の書き方を使えます。

| セレクタ             | 一致する対象                                                           |
| -------------------- | ---------------------------------------------------------------------- |
| `svg\|a`             | SVGの`a`要素                                                           |
| `mml\|mi`            | MathMLの`mi`要素                                                       |
| `a` `*\|a`           | 名前空間を問わず、`a`要素                                              |
| `\|a`                | 名前空間のない`a`要素（HTML文書の要素は、`a`も含めてどれも一致しない） |
| `[xlink\|href]`      | SVGまたはMathMLの要素の`xlink:href`属性                                |
| `[xml\|lang]`        | SVGまたはMathMLの要素の`xml:lang`属性                                  |
| `[href]` `[*\|href]` | 名前空間を問わず、`href`（`xlink:href`も含む）                         |
| `[\|href]`           | 名前空間のない`href`（`xlink:href`は一致しない）                       |

属性が名前空間をもつのは、HTMLパーサーが与える場合だけです。SVGとMathMLの要素の`xlink:href`、`xml:lang`、`xmlns`など、一部の属性が当てはまります。HTML要素の`xlink:href`は、コロンを含むだけのただの名前なので、`[xlink|href]`にも`[href]`にも一致しません。名前全体を書いた`[xlink\:href]`や`[xml\:lang]`は、どちらの場合も一致します。

`[lang]`は`xml:lang`に一致しません。接頭辞のないセレクタがローカル名で一致するのは、`[href]`だけです。`[title]`は`xlink:title`に一致しません。

### `:has()` {#has}

`:has()`のリストにある各セレクタは、その要素を起点にします。先頭に結合子があればその結合子で、なければ子孫結合子で検索します。`li:has(a, + li)`は、中に`<a>`がある`<li>`と、直後に`<li>`が続く`<li>`に一致します。`li:has(+ li a)`は、次の`<li>`の中に`<a>`がある`<li>`に一致します。`p:has(~ img)`は、後ろに`<img>`がある`<p>`に一致します。

```json class=config title="キャプションのあるfigureの画像にだけaltを要求する"
{
  "nodeRules": [
    {
      "selector": "figure:has(> figcaption) img",
      "rules": {
        "require-attr": "alt"
      }
    }
  ]
}
```

:::caution[途中の要素]

セレクタの途中の要素も、起点の要素の中にある必要があります。`div:has(section p)`は、`<div>`が`<section>`の中にあるというだけでは一致しません。外側の要素を条件にするときは、`div:has(:is(section p))`のように`:is()`を使います。

:::

### `:heading`と`:heading()` {#heading}

`:heading`は`h1`–`h6`に、`:heading(1, 2)`はリストにあるレベルの見出しに一致します。`aria-level`と`role="heading"`は対象外です。`:heading(0)`や`:heading(10)`のように、どの見出しも取りえないレベルは、エラーにはならず、何にも一致しません。

レベルは、HTMLの[計算された見出しレベル](https://momdo.github.io/html/semantics-other.html#selector-heading-functional)です。タグ名の数字に、その要素と祖先の`headingoffset`（`headingreset`まで）を加算した値で、上限は9です。

:::caution[コンポーネントやパーシャルでの使用]

ファイルの外側にある祖先を判別できないため、`:heading(2)`は何にも一致しないことがあります。代わりに`h2`や`:heading`を使ってください（[静的に判定できないセレクタ](#selectors-that-the-markup-does-not-decide)を参照）。

:::

## 拡張セレクタ {#extended-selectors}

Markuplint独自の擬似クラスです。多くは、HTMLやARIAでの意味によって要素を選びます。CSSセレクタと組み合わせて使えます。

| セレクタ                                            | 一致する要素                           |
| --------------------------------------------------- | -------------------------------------- |
| [`:aria(has name)`](#ex-selector-aria)              | アクセシブルな名前をもつ要素           |
| [`:role(button)`](#ex-selector-role)                | そのARIAロールをもつ要素               |
| [`:model(interactive)`](#ex-selector-model)         | そのコンテンツカテゴリに属する要素     |
| [`:display-size(> 1)`](#ex-selector-display-size)   | 表示サイズが条件を満たす`<select>`要素 |
| [`:allowed-in-body`](#ex-selector-allowed-in-body)  | `body`内に置ける`<link>`要素           |
| [`:ml-blank-attr(alt)`](#ex-selector-ml-blank-attr) | 属性値が空か空白文字だけの要素         |
| [`:closest(nav)`](#ex-selector-closest)             | **非推奨。** 一致する祖先をもつ要素    |

:::caution[実験的機能]

このセレクタは**実験的な機能**であり、互換性は保証されません。CSSセレクタと競合した場合は、次のメジャーバージョンで削除される可能性があります。

:::

### `:aria` {#ex-selector-aria}

**ARIA擬似クラス**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                |
| ------------- | -------------------- | ------------------------------------------ |
| `has name`    | `:aria(has name)`    | アクセシブルな名前をもつ要素に一致         |
| `has no name` | `:aria(has no name)` | アクセシブルな名前を**もたない**要素に一致 |

:::info[レンダリング時にだけ名前をもつ可能性がある要素]

条件ブロックの分岐に名前がある可能性のある要素は、ソースコード上では名前がなくても、レンダリング時には名前をもつ可能性があります。ここでの条件ブロックとは、Svelteの`{#if}`、Alpine.jsの`<template x-if>`、およびVueで`v-if`、`v-else-if`、`v-else`、`v-for`のいずれかをもつ要素のことです。名前をもつ可能性のある要素は`has name`に一致し、`has no name`には一致しません。

`aria-labelledby`が次の要素を参照する可能性がある場合も同様です。

- ソースコードから特定できない要素（`aria-labelledby={id}`や、`<p id={id}>`のあるツリーで、どの要素も参照していないトークン）
- テキストをソースコードから判別できない要素（プリテンダーが`contents`やスロットのラッパーとして宣言した要素や、中身を判別できない要素）

:::

### `:role` {#ex-selector-role}

**ARIAロール擬似クラス**

```
:role(roleName)
:role(roleName|version)
```

たとえば、`:role(button)`は`<button>`と`<div role="button">`に一致します。

WAI-ARIAのバージョンは、`:role(form|1.1)`のようにパイプで区切って指定できます。

そのバージョンのWAI-ARIAで定義されていないロール（`:role(buton)`、`:role(button, link)`）と、どの要素も持たない抽象ロール（`:role(widget)`）は、設定のエラーとして報告されます。

:::info[ロールが検査される時点]

有効なロールは文書のリントに使う仕様によって異なるため、ロールは文書をリントするときに検査されます。この仕様を使って照合されることのないセレクタでは、ロールは検査されません。HTML要素以外にだけ使われる`pretenders`のセレクタが該当します。

:::

### `:model` {#ex-selector-model}

**コンテンツモデル擬似クラス**

```
:model(contentModel)
```

たとえば、`:model(interactive)`は`<a>`（`href`属性あり）や`<button>`などに一致します。

`flow`、`phrasing`、`palpable`のように、HTML Standardがカスタム要素を含むと定めているカテゴリは、カスタム要素（`<x-foo>`）やコンポーネント（`<Foo />`）にも一致します。対応するプリテンダーのあるコンポーネントは、プリテンダーで指定した要素の名前にハイフンが含まれるときだけ、カスタム要素とみなされます。

HTML Standardが「親の最初の子」の場合に限って認めている要素は、その位置にあるときだけ一致します。`:model(flow)`が`<style>`に一致するのは、親の最初の子のときだけです。「最初の子」の判定はHTML Standardに従い、前に空白以外のテキストがあれば最初の子とはみなしません（コメントと要素間の空白は無視します）。そのため、`<div>text<style>`の`<style>`は一致しません。前にあるテンプレートの式（`{{ msg }}`）は、出力が実行時に決まるため無視します。条件ブロックの中のテキストや要素は、存在するものとして扱います。セレクタに直接書いた`:first-child`は、Selectorsの定義どおり要素だけを対象にします。

### `:display-size` {#ex-selector-display-size}

**表示サイズ擬似クラス**

```
:display-size(演算子 数値)
```

演算子は`=`、`>`、`>=`、`<`、`<=`のいずれか、数値は0以上の整数です。たとえば、`select:is([multiple], :display-size(> 1))`は、`multiple`属性をもつ、または表示サイズが1より大きい`<select>`に一致します。

HTML名前空間の`<select>`要素にだけ一致し、その[表示サイズ（display size）](https://momdo.github.io/html/form-elements.html#concept-select-size)を比較します。表示サイズは、`size`属性を「非負整数の解析規則」で解析した数です。属性がない場合や解析できない場合は、`multiple`属性があれば4、なければ1になります。先頭の空白、`+`符号、先頭のゼロ、末尾の余分な文字は許容されるため、`size="01"`は1、`size="2abc"`は2、`size="0"`は0です。属性セレクタではこれらを区別できません。たとえば`[size]:not([size="1"])`は、`size="01"`を1以外とみなします。

`size`は、ソースコードに書かれた文字列のまま解析されます。

:::caution[レンダリング時に決まる表示サイズ]

`size`の値がレンダリング時に決まる場合（`size={n}`、`:size="n"`）や、スプレッド属性が`size`や`multiple`を設定する可能性がある場合、`:display-size()`は[判定できません](#selectors-that-the-markup-does-not-decide)。

:::

### `:allowed-in-body` {#ex-selector-allowed-in-body}

**body内配置擬似クラス**

引数は取りません。HTML名前空間の`<link>`要素のうち、HTML Standardが[`body`内に置ける](https://momdo.github.io/html/semantics.html#allowed-in-the-body)とするものに一致します。`itemprop`属性をもつか、`rel`にキーワードが1つ以上あってすべてが[body-okのキーワード](https://momdo.github.io/html/links.html#body-ok)（`dns-prefetch`、`modulepreload`、`pingback`、`preconnect`、`prefetch`、`preload`、`stylesheet`）の要素です。これは属性セレクタでは書けません。`link[rel="preload"]`は`rel="preload modulepreload"`に一致しないためです。コンテンツモデルがこの疑似クラスを使うので、`:model(flow)`と`:model(phrasing)`も同じ`<link>`要素に一致します。

:::caution[レンダリング時に決まる値]

`itemprop`属性が書かれていれば、`:allowed-in-body`は一致します。スプレッド属性に上書きされない`rel`がbody-okのキーワードだけで書かれている場合も一致します。それ以外で、スプレッド属性が`rel`や`itemprop`を設定する可能性がある場合や、`rel`の値がレンダリング時に決まり（`rel={r}`、`:rel="r"`）、書かれているキーワードだけでは条件を満たさないと言えない場合は、[判定できません](#selectors-that-the-markup-does-not-decide)。

:::

### `:ml-blank-attr` {#ex-selector-ml-blank-attr}

**空白属性擬似クラス**

```
:ml-blank-attr(属性名)
```

指定した属性をもち、その値が空か[ASCII空白文字](https://infra.spec.whatwg.org/#ascii-whitespace)だけの要素に一致します。これは属性セレクタでは書けません。`[alt=""]`は`alt="  "`に一致しないためです。ノーブレークスペースを含む値（`alt="&nbsp;"`）は空とみなさず、属性のない要素には一致しません。属性名は属性セレクタと同じ方法で比較します。

:::caution[レンダリング時に決まる値]

属性の値がレンダリング時に決まり（`alt={x}`、`:alt="x"`）、書かれている部分に文字がない場合や、スプレッド属性がその属性を設定する可能性がある場合、`:ml-blank-attr()`は[判定できません](#selectors-that-the-markup-does-not-decide)。

:::

### `:closest` {#ex-selector-closest}

:::caution[非推奨]
`:closest()`は非推奨です。次のメジャーバージョンで削除されます。代わりに標準の`:is()`擬似クラスと子孫結合子を使ってください。
:::

[`Element.closest`](https://dom.spec.whatwg.org/#ref-for-dom-element-closest%E2%91%A0)メソッドの擬似クラス版です。

```
:closest(selectors)
```

セレクタに一致する祖先を持つ要素に適用されます。

移行するには、`:closest(X)`を`:is(X *)`に置き換えてください。

| 変更前                              | 変更後                        |
| ----------------------------------- | ----------------------------- |
| `:closest(nav)`                     | `:is(nav *)`                  |
| `:closest(.wrapper)`                | `:is(.wrapper *)`             |
| `div:closest(nav):closest(section)` | `div:is(nav *):is(section *)` |

## 正規表現セレクタ {#regular-expression-selector}

`regexSelector`を使うと、**ノード名**、**属性名**、**属性値**を**正規表現**と照合して要素を選べます。要素が一致するのは、指定した項目のすべてに一致したときです。

```json class=config title="data-openかdata-closeの値がフラグメントのボタンにaria-controlsを要求する"
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "button",
        "attrName": "/^data-(?:open|close)$/",
        "attrValue": "/^#/"
      },
      "rules": {
        "require-attr": "aria-controls"
      }
    }
  ]
}
```

:::caution[`selector`とは併用できません]

`regexSelector`と`selector`は同時に使用できません。両方が指定された場合、`selector`が優先されます。

:::

キャプチャした文字列をルールの設定で使う方法と、親や兄弟の条件を組み合わせる方法は、[`regexSelector`プロパティリファレンス](/docs/configuration/properties#regexselector)を参照してください。

:::info[名前の照合]

- `nodeName`は、タイプセレクタと同じ名前と照合されます（[タグ名](#case-of-tag-names)を参照）。Vueでは、タグに書かれた表記のまま比較されます。`FooBar`は`<FooBar>`に一致しますが、`<foo-bar>`には一致しません。
- `attrName`は、DOMでの属性名と照合されます。属性セレクタが大文字・小文字を区別しない場合は、`attrName`も区別しません（[属性名](#case-of-attribute-names)を参照）。Vueのコンポーネントのpropsは、書かれたとおりの名前とキャメルケースの名前の両方と照合されます。そのため`myLabel`は`<MyCard my-label>`にも一致します。
- 対応するプリテンダーのあるコンポーネントでは、ほとんどの名前に一致する`nodeName`（`/^[a-z]+$/`、`/^(?!button$)/`など）は、`:not(button)`と同じく、プリテンダーで指定した要素についてだけ判定されます。`attrName`か`attrValue`も指定した場合は、`[class]:not(button)`と同じく、ソースコードに書かれたコンポーネントについても判定されます（[コンポーネント](#components)を参照）。

:::

## 詳細度 {#specificity}

CSSセレクタと同じく**詳細度**が適用されるため、ルールを適用する優先順位を制御できます。詳細度は、要素に関係なく、書かれたセレクタから計算されます。`:is()`、`:not()`、`:has()`、`:closest()`の詳細度は、リストにあるセレクタの詳細度のうち最も高いものです。`:where()`の詳細度はゼロです。そのほかの[拡張セレクタ](#extended-selectors)は、1つの擬似クラスとして計算されます。セレクタリスト（`h1, #id`）では、要素に一致したもののうち最も高い詳細度になります。

```json class=config title="優先順位の制御"
{
  "nodeRules": [
    {
      // 適用される
      "selector": "#id.class-name", // 詳細度: 1-1-0
      "rules": {
        "require-attr": true
      }
    },
    {
      // 適用されない(除外される)
      "selector": ".class-name", // 詳細度: 0-1-0
      "rules": {
        "require-attr": false
      }
    }
  ]
}
```

セレクタが同じ詳細度をもつ場合、設定の**順番**に従って適用されます。

:::tip

`:where`セレクタをサポートしています。このセレクタの詳細度は常にゼロになります。

```json class=config title="優先順位の制御"
{
  "nodeRules": [
    {
      // 適用されない
      "selector": ":where(#id.class-name)", // 詳細度: 0-0-0
      "rules": {
        "require-attr": true
      }
    },
    {
      // 適用される（上書き）
      "selector": ".class-name", // 詳細度: 0-1-0
      "rules": {
        "require-attr": false
      }
    }
  ]
}
```

:::

## 照合のしくみ {#how-elements-are-matched}

セレクタは、ソースコードの文字列ではなく、DOMの要素と属性に対して照合されます。たとえば`tbody > tr`は、`<tbody>`を省略した`<table><tr>`の`<tr>`に一致します。名前や値を書かれたとおりに比較する場合については、以下の各項目で説明します。

### タグ名 {#case-of-tag-names}

タイプセレクタは、CSSと同じく、HTML要素のタグ名を大文字・小文字を区別せずに比較します。

JSX、Svelte、Astro、MDXのように、パーサーがタグ名の大文字・小文字を区別する言語では、書かれたとおりに比較します。`FooBar`は`<FooBar>`に一致しますが`<foobar>`には一致せず、`DIV`は`<div>`に一致しません。セレクタは、タグと同じ大文字・小文字で書いてください。Vueには[独自の規則](#case-of-tag-names-in-vue)があります。

HTMLのパーサーが別の名前に変える要素が1つあります。HTMLの`<image>`は`img`要素になるため、`img`が一致し、`image`は一致しません。`image`は、SVGの要素と、JSX、Vue、Svelteの`<image>`に一致します。

#### 接頭辞のある名前 {#names-with-a-prefix}

HTMLでは、コロンを含む名前は全体で1つの名前です。セレクタにも全体を書きます。`th\:block`は`<th:block>`に一致し、`block`は一致しません。JSXとVueでは、接頭辞のあるSVG・MathML要素は、DOMと同じく接頭辞の後ろの名前で照合されます。`rect`は`<svg:rect>`に一致します。

### 属性名 {#case-of-attribute-names}

属性セレクタには、DOMでの属性名を書きます。

- HTML要素とカスタム要素では、大文字・小文字を区別しません。`[role]`は`<div ROLE>`に、`[DATA-VALUE]`は`<div data-value>`に一致します。
- SVG・MathML要素では、CSSと同じく、DOMでの属性名と完全一致で比較します。
  - HTMLパーサーが名前を処理する場合（HTML、Pug、Astro、Svelteの静的な属性）、DOMでの名前は仕様どおりの綴りになります。`[viewBox]`は`<svg VIEWBOX>`に一致し、`[viewbox]`は一致しません。
  - コードがDOM APIで名前を設定する場合（JSX、MDX、Vue、Svelteの動的な属性）、名前は書かれたとおりに残ります。`[ROLE]`は`<svg ROLE>`に一致し、`[role]`は一致しません。
- Vueの`@click`のように、フレームワーク独自の構文で書く属性については、[フレームワークのディレクティブと属性](#directives)を参照してください。

### 属性値 {#attribute-values}

属性セレクタは、DOMでの値を比較します。ソースコード中の文字参照は、HTMLパーサーと同じ方法でデコードされます（JSXとMDXには独自の規則があります）。そのため、`[title="a&b"]`は`<div title="a&amp;b">`に一致します。Astroはコンポーネントの属性を書かれたとおりに渡します。

同じ名前の属性を2つ書いた場合、要素が持つのは1つだけで、セレクタもその属性にだけ一致します。HTMLでは、HTMLパーサーが後の属性を破棄するため、先に書いた属性です。JSXとMDX、Astroのコンポーネントとカスタム要素では、propsオブジェクトの後のキーが前のキーを置き換えるため、後に書いた属性です。フレームワークが同じ名前の属性と統合する属性（Vueの`:class`、Astroの`class:list`）にも一致します。

値の大文字・小文字は、CSSと同じく区別します。ただし、HTMLが定める例外があります。HTML要素とカスタム要素では、[HTMLが一覧にしている属性](https://momdo.github.io/html/semantics-other.html#case-sensitivity-of-selectors)（`type`、`rel`、`lang`、`method`など）の値は、大文字・小文字を区別せずに比較します。そのため`[type=text]`は`<input type="TEXT">`に一致します。コンポーネントのpropsと、SVG・MathML要素の属性は、書かれたとおりに比較します。`[type=text s]`はどの要素でも区別し、`[title=a i]`は区別しません。

### ツリー {#trees}

`<template>`要素の内容と宣言的シャドウルート（親要素に付与される`<template shadowrootmode>`）は、DOMと同じく独立したツリーです。セレクタは、要素が属するツリーの中で照合されます。`section p`は、`<section>`の中にある`<template>`の内容の`<p>`には一致しません。`:has()`と`:closest()`も、ツリーの境界を越えません。

ReactとVueでは、ディレクティブのない`<template>`の子要素は文書のツリーに属するため、ほかの子要素と同じように照合されます。コードのファイル（JSX、テンプレートリテラル）では、マークアップのまとまりごとに独立したツリーになります。1つのファイルにある2つのコンポーネントの要素どうしは、兄弟ではありません。

## フレームワークのテンプレートでの照合 {#frameworks}

フレームワークのテンプレートでは、要素や属性の書き方がレンダリング結果と異なることがよくあります。セレクタは、ソースコードからわかる範囲で、レンダリング結果と照合されます。

### フレームワークのディレクティブと属性 {#directives}

**属性は、ディレクティブの名前ではなく、DOMでの属性名で選びます**。Vueの`<button @click="f">`に一致するのは`[onclick]`です。`[\@click]`は一致しません。

| ソースコード                                                     | セレクタ                           |
| ---------------------------------------------------------------- | ---------------------------------- |
| Vueの`@click` `v-on:click`、Alpine.jsの`@click` `x-on:click`     | `[onclick]`                        |
| Vueの`:title` `v-bind:title`、Alpine.jsの`:title` `x-bind:title` | `[title]`                          |
| htmxの`hx-on:click` `data-hx-on:click`                           | `[onclick]`                        |
| Reactの`className` `htmlFor`                                     | `[class]`（または`.name`） `[for]` |
| Svelteの`class:name` `bind:value`                                | `[class]` `[value]`                |
| Astroの`class:list`                                              | `[class]`                          |

:::warning[スペックプラグインが必要]

Markuplintは、`@markuplint/vue-spec`のような、フレームワークのスペックプラグインからDOMでの属性名を判断します。[`specs`](/docs/configuration/properties#specs)プロパティに追加してください。追加しない場合は、書かれたとおりの名前と照合されます。そのため`[onclick]`は`@click`に一致せず、エラーも報告されません。Astroの属性名には、スペックプラグインは必要ありません。

:::

DOMの属性にならないディレクティブは、書かれたとおりの名前で選びます。`[v-if]`、`[v-model]`、`[x-show]`、`[hx-get]`のほか、Svelteの`on:click`は`[on\:click]`です。

- `:`、`.`、`@`、`|`は、バックスラッシュでエスケープしてください（JSONでは`\\`）。
- htmxのイベントの省略記法は、省略しない名前で選びます。`hx-on::before-request`と`data-hx-on::before-request`は`[hx-on\:htmx\:before-request]`です。そのほかの属性の名前は変わりません。`[hx-get]`は`data-hx-get`に一致しません。
- `[v-bind]`は`v-bind="obj"`に、`[x-bind]`は`x-bind="obj"`に一致します。設定される属性は、ほかの[スプレッド属性](#selectors-that-the-markup-does-not-decide)と同じく判別できません。

:::caution[引数と修飾子]

引数と修飾子も、書かれたとおりの名前の一部です。`[v-model]`は`v-model.trim`に一致しません。`[v-model\.trim]`と書いてください。Svelteの`on:click|once`は`[on\:click\|once]`です。一方、DOMでの属性名には修飾子がないため、`[onclick]`は`@click.prevent`にも一致します。

:::

値についての条件の結果は、値の種類によって異なります。

- コードの値は[判定できません](#selectors-that-the-markup-does-not-decide)。`<p :title="t">`には、`[title="a"]`も`:not([title="a"])`も一致しません。文字列リテラルは、その値と比較します。`[title="a"]`は`<p :title="'a'">`に一致します。
- Svelteでは、式を含む文字列は、式以外の部分で比較します。`<p class="btn {size}">`には、`.btn`と`[class^="btn"]`が一致し、`[class^="a"]`は一致しません。式によって結果が変わる条件は判定できません。`.large`も`:not(.large)`も一致しません。`regexSelector`の正規表現は、式の結果にかかわらず式以外の部分に見つかる場合に一致します。`/^btn/`は一致し、`/^btn$/`は判定できません。EJSなどのテンプレートエンジンでは、このような値（`class="btn <%= size %>"`）についての条件はすべて判定できません。
- Astroの`class:list`とSvelteの`class:name`のクラスは、リテラルであっても判定できません。`[class]`は一致しますが、`.a`も`:not(.a)`も一致しません。
- `hx-get`や`x-show`のように、値を書かれたとおりに比較するディレクティブもあります。`[hx-get="/a"]`は`<p hx-get="/a">`に一致します。

Reactの属性名がHTMLと異なるpropsは、コンポーネントでもHTMLの属性名で選びます。`[class]`は`<Foo className="a">`に、`[tabindex]`は`<Foo tabIndex="1">`に一致します。そのほかのpropsは、書かれたとおりに比較します。`[onClick]`は`<Foo onClick={f}>`に一致し、`[onclick]`は一致しません。Vueでは、`[my-label]`と`[myLabel]`は同じpropです。

### Vueのタグ名 {#case-of-tag-names-in-vue}

Vueでは、タグをどの表記で書いてもコンポーネントに解決されます（[Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)）。そのため、コンポーネントのタイプセレクタは、どの表記にも一致します。`FooBar`、`fooBar`、`foo-bar`は、`<FooBar>`、`<fooBar>`、`<foo-bar>`のどれにも一致し、`<foobar>`にはどれも一致しません。1語のセレクタは、書かれたとおりの名前か、先頭を大文字にした名前に一致するので、`Transition`は`<transition>`に一致します。

HTML要素は、小文字の名前で判別します。`button`は`<button>`に一致しますが`<Button>`には一致せず、`Button`は`<Button>`に一致しますが`<button>`には一致しません。どのタグがHTML要素かは、Vue自身のネイティブタグのリストで決まります。リストにないタグ（`<marquee>`や`<search>`など）はコンポーネントに解決されるので、`Marquee`は`<marquee>`にも一致します。

### 文字列で指定した名前 {#names-given-by-a-string}

Vue、Svelte、Pugで要素の名前を文字列で指定した場合は、その名前と照合されます。`p`は`<component is="p">`、`<svelte:element this="p">`、`#{"p"}`に一致し、`component`は一致しません。レンダリング時まで名前がわからない場合（`:is="tag"`）は、タグの名前と照合されます。

### コンポーネント {#components}

対応する[プリテンダー](./beyond-html#pretenders)のあるコンポーネントは、コンポーネントの名前でも、プリテンダーで指定した要素としても選べます。`{ "selector": "MyButton", "as": "button" }`があれば、`MyButton`も`button`も`<MyButton>`に一致します。`:heading`、`:heading()`、`:aria()`、`:role()`、`:model()`、`:display-size()`、`:allowed-in-body`の結果は、ページの中でどの要素になるかによって決まります。そのため、常にプリテンダーで指定した要素について判定され、`MyButton:role(button)`も一致します。

複合セレクタ（結合子のないセレクタ、または結合子で区切られたひとつひとつの部分）は、タイプ・ID・クラス・属性のいずれかのセレクタを含むときだけ、ソースコードに書かれたコンポーネントについても判定されます。どれも含まないときは、プリテンダーで指定した要素についてだけ判定されます。

- `:not()`と`:has()`の中にあるセレクタは、含むものとして数えません。`button`は`MyButton`ではないため、`:not(MyButton)`と`button:not(MyButton)`は`<MyButton>`に一致します。
- 複合セレクタの各部分は、まとめて同じ方法で判定されます。`[class]:not(button)`は`<MyButton class="a">`に一致します。ソースコードに書かれたコンポーネントには`class`があり、`button`ではないためです。`button[class]`は、プリテンダーに[`inheritAttrs`](../configuration/properties#asinheritattrs)がなければ一致しません。
- `:is()`と`:where()`は、セレクタリストと同じように、リストの項目ごとに判定されます。
- プリテンダーが`#fragment`のコンポーネントのように、ページの中に対応する要素がないコンポーネントもあります。そのコンポーネント自身を選ぶセレクタは、ソースコードに書かれたコンポーネントについても必ず判定されます。ソースコードでの位置とページの中での位置が異なると、`:first-child`と`:not(:first-child)`の両方が一致することもあります。

:::caution[コンポーネントに一致しないセレクタ]

`:not(button)`、`:has(> img)`、`*`は、タイプ・ID・クラス・属性のどのセレクタも直接は含みません。そのため、`:not(button)`は`<MyButton>`に一致しません。コンポーネントにも一致させるには、`MyButton, :not(button)`のように名前を加えてください。

:::

[`permitted-contents`](/docs/rules/permitted-contents#tag-rules-with-the-pretenders-option)のオプションでも、子のコンポーネントは両方の方法で判定されます。ただし、ルールの`tag`がプリテンダーのあるコンポーネントの名前なら、子はコンポーネントの名前だけで判定されます。

祖先や兄弟のコンポーネントも、どちらの名前でも指定できます。`MyCard`のプリテンダーが`section`なら、`MyCard > p`も`section > p`も`<MyCard><p>`の`<p>`に一致します。

:::tip[コンポーネントをルールの対象から外す]

コンポーネントの項目を加えて、ルールを無効にしてください。その項目は、ほかの項目より後に書き、[詳細度](#specificity)もほかの項目以上にします。たとえば`button[class]`の項目があるときは、その後に`MyButton[class]`の項目を書きます。

:::

対応するプリテンダーのないコンポーネントは、ソースコードからは判別できない要素の中に子要素をレンダリングしている可能性があります。そのような子要素の親は[判定できません](#selectors-that-the-markup-does-not-decide)。`<div><Unknown><p>`の`<p>`には、`div > p`も`:not(div > p)`も一致しません。`div > * > p`も、`*`に当たる要素をコンポーネントがレンダリングしている可能性があるため、判定できません。`<div>`についての`div:has(> p)`も、コンポーネントが`<p>`をほかの要素で囲まずにレンダリングする可能性があるため、判定できません。

:::tip[そのような子要素を選ぶ]

コンポーネントの名前を書くか（`Unknown > p`）、親を特定しないセレクタを使ってください。`* > p`、`div p`、`div:has(p)`も一致します。

:::

### テンプレートがレンダリングする要素 {#what-a-template-renders}

結合子、`:has()`、`:closest()`、`:first-child`は、フレームワークのテンプレートがレンダリングする要素をもとに判定されます。これは、テンプレートに書かれた要素と異なることがあります。

- フレームワークが出力しない要素は無視されます。フラグメント（`<>`、`<Fragment>`）、Vueの`<template v-if>`、Alpine.jsの`x-if`・`x-for`が付いた`<template>`、プリテンダーでフラグメントを指定したコンポーネントが該当します。`ul > li`は`<ul><template v-if="a"><li>`の`<li>`に一致します。そのような要素の名前を含むセレクタは、書かれた位置の要素に一致します。そのため、`template > li`も同じ`<li>`に一致します。`template + p`や`ul:has(template)`も同様に一致します。ただし、Alpine.jsの`x-if`・`x-for`が付いた`<template>`は、要素ではなく条件ブロックやループとして扱われるため、セレクタでは指定できません。
- フレームワークが別の場所にレンダリングする内容は、書かれた位置の要素の中にはないものとして扱われます。Alpine.jsの`<template x-teleport>`の内容と、JSXの`createPortal()`の第1引数が該当します。`<section><template x-teleport="body"><p>`では、`section p`も`section:has(p)`も一致しません。この内容は文書のツリーに属しますが、親と祖先は、`<template>`要素の内容の最上位と同じく不明で、セレクタの対象になりません。この`<p>`に`p:not(section p)`は一致し、`template > p`は一致しません。
- JSXでは、同じファイルの中で変数に代入した要素や関数が返す要素は、レンダリングされる場所で判定されます。`const item = <li />;`があれば、`ul > li`は`<ul>{item}</ul>`の`<li>`に一致します。
- ほかのコードに渡したマークアップ（JSXの`{wrap(<p />)}`、Nunjucksの`{% call item() %}`など）の親は、プリテンダーのないコンポーネントの子要素と同じく[判定できません](#selectors-that-the-markup-does-not-decide)。`<ul>{wrap(<p />)}</ul>`では、`ul p`は一致し、`ul > p`は判定できません。
- Astroでは、式の中の引数の既定値、変数に代入した要素、関数が返す要素の親も、同じく判定できません。ただし、式がその引数、変数、または関数の結果をそのまま返す場合を除きます。`<ul>{items.map(({ icon = <p /> }) => <li>{icon}</li>)}</ul>`の`<p>`に、`ul p`は一致し、`ul > p`は判定できません。
- コンポーネントに渡した子要素は、コンポーネントがそれをレンダリングする要素の中にあるものとして扱われます。ただし、その要素がプリテンダー（[`slots`](../configuration/properties#pretenders/as-slots)または[`contents`](../configuration/properties#pretenders/as-contents)）で指定されている場合に限ります。`MyNav`が`<nav><ul>{children}</ul></nav>`をレンダリングするなら、`ul > li`は`<MyNav><li>`の`<li>`に一致し、`nav > li`は一致しません。コンポーネント自身がレンダリングする要素にも一致します。`nav:has(ul)`は`<MyNav>`に一致します。コンポーネントがレンダリングしない子要素（`"slots": null`）も、コンポーネントの中にあるものとして扱われます。`Hidden`がそのようなコンポーネントなら、`<main><Hidden><p>`では`main p`と`main:has(p)`が一致します。
- 条件の別々の分岐にある要素（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）は、同時にレンダリングされないため、兄弟ではありません。`li + li`は`{a ? <li /> : <li />}`の2つ目の`<li>`に一致しません。`a + b`と`a ~ b`は、`b`と同時にレンダリングされない要素を無視します。`:first-child`も、対象の要素より前にあるそのような要素を無視します。
- それぞれに条件が付いた2つの要素（`{a && <li />}{b && <li />}`）が兄弟かどうかは、[判定できません](#selectors-that-the-markup-does-not-decide)。ただし、[両方を件数に含めるルール](/docs/guides/beyond-html#what-the-rules-read)はあります。
- それ以外の場合、条件の中の要素はレンダリングされるものとして扱われます。`li + li`は`{a && <li />}<li />`の最後の`<li>`に一致します。
- `:has()`は、Svelteの`{#if}`のような条件ブロックの、すべての分岐の中を検索します。
- ディレクティブの名前を含むセレクタは、ソースコードに対して判定されます。`[v-if] + [v-else]`は`<li v-if="a"></li><li v-else></li>`の2つ目の`<li>`に一致します。対象になるのは、隣り合って書かれた要素です。Svelteの`{#if}`と`{:else}`のように、別々のブロックにある要素は対象になりません。

### 静的に判定できないセレクタ {#selectors-that-the-markup-does-not-decide}

ソースコードの情報だけでは足りない場合、セレクタの結果は**判定できない**になります。そのセレクタも、それを`:not()`で否定したセレクタも一致しません。

| ソースコード                                                        | 判定できない      | 一致する                                   | わからないこと                                                         |
| ------------------------------------------------------------------- | ----------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| `<script type={t}>`                                                 | `[type="module"]` | `[type]`                                   | レンダリング時に決まる値                                               |
| `<p {...props}>`                                                    | `[title]`         | `p`                                        | スプレッド属性が`title`を設定するか                                    |
| `<div><Unknown><p>`の`<p>`                                          | `div > p`         | `div p`                                    | 親の要素（`Unknown`に対応する[プリテンダー](#components)がないため）   |
| `<ul>{wrap(<p />)}</ul>`の`<p>`                                     | `ul > p`          | `ul p`                                     | 親の要素（`wrap()`がほかの要素をレンダリングする可能性があるため）     |
| `<ul>{a.map(({ b = <p /> }) => <li>{b}</li>)}</ul>`の`<p>`（Astro） | `ul > p`          | `ul p`                                     | 親の要素（`<p>`はそこで用意されるだけのため）                          |
| `{a && <li />}{b && <li />}`の2つ目の`<li>`                         | `li + li`         | `li`                                       | 両方が[レンダリングされる](#what-a-template-renders)か                 |
| `<section headingoffset={n}><h3>`の`<h3>`                           | `:heading(3)`     | `:heading` `:heading(3, 4, 5, 6, 7, 8, 9)` | 見出しの[レベル](#heading)（取りうるレベルをすべて列挙すれば一致する） |

次の場所にある見出しのレベルも判定できません。不明な祖先に`headingoffset`がある可能性があるためです。

- スプレッド属性のある要素や、対応するプリテンダーのないコンポーネントの中
- ページの一部であるファイル（コンポーネント、パーシャル、JSXファイル、doctypeや`html`要素で始まらないHTMLファイル）
- `template`要素の中

#### 一部だけ判定できない場合 {#in-a-part-of-a-selector}

| 判定できない部分を含むセレクタ                              | 全体の結果                                    |
| ----------------------------------------------------------- | --------------------------------------------- |
| 複合セレクタ（`div[title]`）                                | ほかの部分が1つでも一致しなければ、一致しない |
| セレクタリスト、`:is()`、`:where()`、`:has()`、`:closest()` | ほかの項目が1つでも一致すれば、一致する       |
| `:not()`                                                    | 判定できない                                  |

#### Markuplintでの扱い {#what-markuplint-does}

| セレクタの用途                | 判定できない場合                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| ルールの値やオプション        | ルールは何も報告しない                                                                                    |
| `nodeRules`、`childNodeRules` | 一致する場合と一致しない場合の2回、文書を検証する。位置、メッセージ、深刻度が両方で同じ違反だけを報告する |
| `pretenders`                  | 対応するプリテンダーのないコンポーネントとして扱う                                                        |

## 次のステップ

- [ルールを適用する](/docs/guides/applying-rules): `nodeRules`と`childNodeRules`でセレクタを使う
- [ユースケース](/docs/configuration/usecases): セレクタや正規表現セレクタを使った実例
- [設定プロパティ](/docs/configuration/properties): `nodeRules`、`childNodeRules`、`regexSelector`のリファレンス
