# セレクタの理解

[特定の要素にルールを適用する](applying-rules#applying-rules-to-specific-elements)場合、`nodeRules` や `childNodeRules` プロパティで**セレクタ**を使います。Markuplintのセレクタ構文は **CSSセレクタ**、拡張擬似クラス、正規表現をサポートしており、ルール適用対象の要素を柔軟に制御できます。

## CSSセレクタ

[**W3C Selectors Level 4**](https://www.w3.org/TR/selectors-4/)の一部をサポートしています。

<details>
<summary>対応しているセレクタとオペレータ</summary>

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

| 種類                               | サンプルコード                                                                            | サポート |
| ---------------------------------- | ----------------------------------------------------------------------------------------- | -------- |
| 全称セレクタ                       | `*`                                                                                       | ✅       |
| 要素型セレクタ                     | `div`                                                                                     | ✅       |
| IDセレクタ                         | `#id`                                                                                     | ✅       |
| クラスセレクタ                     | `.class`                                                                                  | ✅       |
| 属性セレクタ                       | `[data-attr]`                                                                             | ✅       |
| 属性セレクタ（完全一致）           | `[data-attr=value]`                                                                       | ✅       |
| 属性セレクタ（スペース区切り一致） | `[data-attr~=value]`                                                                      | ✅       |
| 属性セレクタ（サブコード一致）     | <code>[data-attr\|=value]</code>                                                          | ✅       |
| 属性セレクタ（部分一致）           | `[data-attr*=value]`                                                                      | ✅       |
| 属性セレクタ（先頭一致）           | `[data-attr^=value]`                                                                      | ✅       |
| 属性セレクタ（末尾一致）           | `[data-attr$=value]`                                                                      | ✅       |
| not擬似クラス                      | `:not(div)`                                                                               | ✅       |
| is擬似クラス                       | `:is(div)`                                                                                | ✅       |
| where擬似クラス                    | `:where(div)`                                                                             | ✅       |
| has擬似クラス                      | `:has(div)` `:has(> div)`                                                                 | ✅       |
| dir擬似クラス                      | `:dir(ltr)`                                                                               | ❌       |
| lang擬似クラス                     | `:lang(en)`                                                                               | ❌       |
| any-link擬似クラス                 | `:any-link`                                                                               | ❌       |
| リンク擬似クラス                   | `:link` `:visited`                                                                        | ❌       |
| local-link擬似クラス               | `:local-link`                                                                             | ❌       |
| target擬似クラス                   | `:target`                                                                                 | ❌       |
| target-within擬似クラス            | `:target-within`                                                                          | ❌       |
| scope擬似クラス                    | `:scope`                                                                                  | ✅       |
| current擬似クラス                  | `:current` `:current(div)`                                                                | ❌       |
| past擬似クラス                     | `:past`                                                                                   | ❌       |
| future擬似クラス                   | `:future`                                                                                 | ❌       |
| インタラクティブ擬似クラス         | `:active` `:hover` `:focus` `:focus-within` `:focus-visible`                              | ❌       |
| enable擬似クラス                   | `:enable` `:disable`                                                                      | ❌       |
| read-write擬似クラス               | `:read-write` `:read-only`                                                                | ❌       |
| placeholder-shown擬似クラス        | `:placeholder-shown`                                                                      | ❌       |
| default擬似クラス                  | `:default`                                                                                | ❌       |
| checked擬似クラス                  | `:checked`                                                                                | ❌       |
| indeterminate擬似クラス            | `:indeterminate`                                                                          | ❌       |
| valid擬似クラス                    | `:valid` `:invalid`                                                                       | ❌       |
| in-range擬似クラス                 | `:in-range` `:out-of-range`                                                               | ❌       |
| required擬似クラス                 | `:required` `:optional`                                                                   | ❌       |
| blank擬似クラス                    | `:blank`                                                                                  | ❌       |
| user-invalid擬似クラス             | `:user-invalid`                                                                           | ❌       |
| root擬似クラス                     | `:root`                                                                                   | ✅       |
| heading擬似クラス                  | `:heading` `:heading(2, 3)`                                                               | ✅       |
| empty擬似クラス                    | `:empty`                                                                                  | ❌       |
| Nth-child擬似クラス                | `:first-child`                                                                            | ✅       |
| Nth-child擬似クラス                | `:nth-child(2)` `:nth-last-child(2)` `:last-child` `:only-child`                          | ❌       |
| Nth-child擬似クラス (`of El`構文)  | `:nth-child(2 of div)` `:nth-last-child(2 of div)`                                        | ❌       |
| Nth-of-type擬似クラス              | `:nth-of-type(2)` `:nth-last-of-type(2)` `:first-of-type` `:last-of-type` `:only-of-type` | ❌       |
| Nth-col擬似クラス                  | `:nth-col(2)` `:nth-last-col(2)`                                                          | ❌       |
| 疑似要素                           | `::before` `::after`                                                                      | ❌       |
| 子孫結合子                         | `div span`                                                                                | ✅       |
| 子結合子                           | `div > span`                                                                              | ✅       |
| 後方隣接兄弟結合子                 | `div + span`                                                                              | ✅       |
| 後方兄弟結合子                     | `div ~ span`                                                                              | ✅       |
| 列結合子                           | <code>div \|\| span</code>                                                                | ❌       |
| ネストセレクタ                     | `&` `& div`                                                                               | ❌       |
| セレクタリスト                     | `div, span`                                                                               | ✅       |

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

</details>

`:heading()`が比較するのは[HTMLの計算された見出しレベル](https://momdo.github.io/html/semantics-other.html#selector-heading-functional)です。`h1`–`h6`の数字に、その要素と祖先の`headingoffset`（`headingreset`まで）を足し、9を上限とします。`aria-level`と`role="heading"`は数えません。見出しが取りえないレベル（`:heading(0)`、`:heading(10)`）には何もマッチしません。マークアップから offset が分からないのは、`headingoffset`や`headingreset`の値が実行時にしか分からない場合（フレームワークの`headingoffset={n}`）、祖先の要素がスプレッド属性（`<section {...props}>`）を持つ場合や、どのプリテンダーにも解決されなかったコンポーネントである場合（どちらもそれらの属性を与えるかもしれません）、ページの一部であるファイル（コンポーネント、パーシャル、JSXファイル、doctypeや`html`要素で始まらないHTMLファイル）の最上位より上の場合と、`template`要素の中身より上の場合です（使用側はファイルの中にありません）。このとき見出しが取りうるレベルは複数になり、`:heading()`はそのすべてが列挙されているときだけマッチします。`<section headingoffset={n}><h3>`は`:heading`と`:heading(3, 4, 5, 6, 7, 8, 9)`にマッチしますが、`:heading(3)`にはマッチしません。`const A = () => <h3 />;`の`h3`も`:heading(3)`にマッチしません。この見出しがどのレベルかはマークアップから分からないため、`:heading(3)`は決められず（[マークアップが決められないセレクタ](#マークアップが決められないセレクタ)を参照）、`:not(:heading(3))`も決められません。

❌の構文を使ったセレクタや、擬似クラスに受け付けない引数（例: `:aria(foo)`、`:model(foo)`、`:heading(a)`、引数を取らない`:scope`・`:root`・`:first-child`への引数、`:not()`・`:has()`・`:closest()`のリストの空の項目）を与えたセレクタは、構文を解釈できないセレクタと同じく、設定のエラーとして報告されます。寛容（forgiving）なリストである`:is()`と`:where()`では、空の項目は捨てられ、空のリストは何にもマッチしません。解釈できない項目はエラーのままで、綴りを誤った項目は報告されます。`nodeRules`、`childNodeRules`、`pretenders`、`overrides`のどこに書いたセレクタでも同じで、マッチする要素が文書にあるかどうかは関係ありません。

:::tip

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

**`:has`セレクタ**をサポートしています。一般兄弟結合子とつかうことでより柔軟に要素を選択できます。

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

```json class=config title=":hasセレクタと一般兄弟結合子"
{
  "nodeRules": [
    {
      // <picture> の子で <img> より前に現れるすべての要素に適用
      "selector": "picture img:has(~)",
      "rules": {
        "require-attr": true
      }
    }
  ]
}
```

:::

### タグ名の大文字小文字

タイプセレクタは、CSSと同じくHTML要素のタグ名を大文字小文字を区別せずに比較します。JSX・Svelte・Astro・MDXのように、パーサーがタグ名の大文字小文字を区別する言語では、書かれたとおりに比較します。`FooBar`は`<FooBar>`に一致しますが`<foobar>`には一致せず、`DIV`は`<div>`に一致しません。[正規表現セレクタ](#正規表現セレクタ)の`nodeName`も同様です。セレクタはタグと同じ大文字小文字で書いてください。

Vueのテンプレートには独自の規則があります。Vueはタグをどの表記でもコンポーネントに解決するためです（[Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)）。コンポーネントのタイプセレクタは、どの表記にも一致します。`FooBar`・`fooBar`・`foo-bar`は、`<FooBar>`・`<fooBar>`・`<foo-bar>`のどれにも一致し、`<foobar>`にはどれも一致しません。1語のセレクタは、書かれたとおりの名前か、先頭を大文字にした名前に一致するので、`Transition`は`<transition>`に一致します。HTML要素は小文字の名前で判別します。`button`は`<button>`に一致しますが`<Button>`には一致せず、`Button`は`<Button>`に一致しますが`<button>`には一致しません。何がHTML要素かは、Vue自身のネイティブタグのリストで決まります。リストにないタグ（`<marquee>`や`<search>`など）はコンポーネントに解決されるので、`Marquee`は`<marquee>`にも一致します。正規表現セレクタは正規化せず、書かれたとおりの名前に照合します。

### 接頭辞のある名前

HTMLでは、コロンを含む名前は全体で1つの名前です。タイプセレクタにも全体を書きます。`th\:block`は`<th:block>`に一致し、`block`は一致しません。JSXとVueでは、接頭辞のあるSVG・MathML要素は、DOMと同じく接頭辞の後ろの名前で照合します。`rect`は`<svg:rect>`に一致します。[正規表現セレクタ](#正規表現セレクタ)の`nodeName`も、同じ名前に照合します。

### 属性名の大文字小文字

属性セレクタは、ブラウザのDOMと同じ名前で比較します。ソースの綴りではなく、ページが持つ属性に対してセレクタが働くということです。HTML要素とカスタム要素では大文字小文字を区別しません。`[role]`は`<div ROLE>`に、`[DATA-VALUE]`は`<div data-value>`に一致します。SVG・MathML要素では、DOMが属性に与える名前を、CSSと同じく完全一致で比較します。ブラウザのHTMLパーサーが名前を読む場合（HTML・Pug・Astro・Svelteの静的な属性）、DOMは仕様の綴りを持つので、`[viewBox]`は`<svg VIEWBOX>`に一致し、`[viewbox]`は一致しません。コードがDOM APIで名前を設定する場合（JSX・MDX・Vue・Svelteの動的な属性）、SVG・MathML要素は書かれたとおりの名前のままなので、`[ROLE]`は`<svg ROLE>`に一致し、`[role]`は一致しません。コンポーネントのpropsは書かれたとおりに比較します。Vueでは`[my-label]`と`[myLabel]`は同じpropです。属性名に対する[正規表現セレクタ](#正規表現セレクタ)は、DOMが属性に与える名前（Vueのpropは、どちらの綴りでも）に照合し、属性セレクタが大文字小文字を区別しない場合は区別しません。

### 属性値

属性セレクタは、DOMが持つ値と比較します。マークアップに書かれた値は、HTMLパーサーと同じく文字参照を解決した値です（JSXとMDXはそれぞれの規則で解決します）。そのため`[title="a&b"]`は`<div title="a&amp;b">`に一致します。Astroはコンポーネントの属性を書かれたとおりに渡します。同じ名前の属性が2つあるとき、要素が持つのは1つだけで、その属性にだけ一致します。HTMLでは前のもの（HTMLパーサーは後のものを捨てます）、JSXとMDX、Astroのコンポーネントとカスタム要素では後のもの（後のキーが前のキーを置き換えるpropsオブジェクトのため）です。フレームワークが同じ名前の属性と統合する属性（Vueの`:class`、Astroの`class:list`）にも一致します。

値の大文字小文字は、CSSと同じく区別します。ただし、HTMLが定める例外があります。HTML要素とカスタム要素では、[HTMLが一覧にしている属性](https://momdo.github.io/html/semantics-other.html#case-sensitivity-of-selectors)（`type`、`rel`、`lang`、`method`など）の値は、大文字小文字を区別せずに比較します。そのため`[type=text]`は`<input type="TEXT">`に一致します。コンポーネントのpropsと、SVG・MathML要素の属性は、書かれたとおりに比較します。`[type=text s]`はどの要素でも区別し、`[title=a i]`は区別しません。

### `:has()`

`:has()`のリストにある各セレクタは、その要素を起点にします。先頭に結合子があればその結合子で、なければ子孫として探します。`li:has(a, + li)`は、中に`<a>`がある`<li>`と、直後に`<li>`が続く`<li>`に一致します。`li:has(+ li a)`は、直後の`<li>`の中に`<a>`がある`<li>`に一致します。セレクタの途中の要素も、起点の要素の中にあるものに限ります。`div:has(section p)`は、`<section>`の中にある`<div>`には一致しません。外側の要素を条件にするときは、`div:has(:is(section p))`のように`:is()`を使います。

Svelteの`{#if}`のような、フレームワークの条件ブロックの中は、すべての分岐を探します。

### コンポーネント

[プリテンダー](./beyond-html#pretenders)が解決したコンポーネントは、書かれたとおりのコンポーネントとしても、それが表す要素としても照合します。`{ "selector": "MyButton", "as": "button" }`があれば、`MyButton`も`button`も`<MyButton>`に一致します。`:heading`、`:heading()`、`:aria()`、`:role()`、`:model()`、`:display-size()`は、その要素がページの中で何であるかを問うものなので、どちらの場合もコンポーネントが表す要素に問います。そのため`MyButton:role(button)`も一致します。

祖先や兄弟であるコンポーネントも、どちらの名前でも見つかります。`MyCard`が`section`を表すなら、`MyCard > p`も`section > p`も`<MyCard><p>`の`<p>`に一致します。

どのプリテンダーにも解決されなかったコンポーネントは、マークアップからは分からない要素の中に子要素を描画しているかもしれません。そのような子要素の親は[決められません](#マークアップが決められないセレクタ)。`<div><Unknown><p>`の`<p>`には、`div > p`も`:not(div > p)`も成立しません。コンポーネントを名指しするセレクタ（`Unknown > p`）は成立し、`* > p`と`div p`も成立します。

### マークアップが決められないセレクタ

セレクタの結果は2つではなく3つあります。成立する、成立しない、マークアップからは決められない、です。決められないのは、描画されるまで値が分からない属性（フレームワークの`type={t}`。コードは値ではありません）の値に対する条件と、書かれていない属性をスプレッド属性（`{...props}`）が与えうる場合のその属性に対する条件、どのプリテンダーにも解決されなかったコンポーネントに渡した子要素の親がどの要素か（[コンポーネント](#コンポーネント)を参照）、そしてそれぞれに条件が付いた2つの要素が兄弟かどうか（[テンプレートが描画するもの](#what-a-template-renders)を参照）です。`<script type={t}>`に対する`[type="module"]`は決められず、`:not([type="module"])`も決められません。属性が書かれているかどうかの条件は書かれたとおりに成立します（`<script type={t}>`に`[type]`は成立します）。複合セレクタは、どれかの部分が成立しなければ、ほかの部分に関係なく成立しません。決められないセレクタの`:not()`も決められません。セレクタのリスト、`:is()`、`:where()`、`:has()`、`:closest()`は、どれかの項目が成立すれば成立します。

決められないセレクタをどう読むかは、そのセレクタの用途によります。セレクタが成立すると報告するルールも、成立しないと報告するルールも、報告しません。マークアップが語らないことは報告しないためです。`nodeRules`と`childNodeRules`では、ある要素に対してセレクタが決められないとき、markuplintは両方の読み方でルールを実行し、両方が同一に（同じ位置・メッセージ・重大度で）報告した違反だけを残します。そのため、そのようなセレクタを持つ文書は2回検証されます。`pretenders`では、セレクタが決められない要素は、どのプリテンダーにも解決されなかったコンポーネントのままです。

### ツリー

`<template>`要素の内容と宣言的シャドウルート（親要素に付与される`<template shadowrootmode>`）は、DOMと同じく独立したツリーです。セレクタは要素のツリーの中で照合します。`section p`は、`<section>`の中にある`<template>`の内容の`<p>`には一致せず、`:has()`と`:closest()`も境界をまたぎません。ReactとVueでは、ディレクティブのない`<template>`の子要素はドキュメントのツリーにあるため、他の子要素と同じように照合します。コードであるファイル（JSX、テンプレートリテラル）では、マークアップのひとまとまりごとに独立したツリーです。1つのファイルにある2つのコンポーネントの要素どうしは兄弟ではありません。

### テンプレートが描画するもの {#what-a-template-renders}

結合子、`:has()`、`:closest()`、`:first-child`は、フレームワークのテンプレートが描画する要素に従います。それはテンプレートに書かれた要素と異なることがあります。

- **フレームワークが出力しない要素**は素通りします。フラグメント（`<>`、`<Fragment>`）、Vueの`<template v-if>`、プリテンダーがフラグメントに解決したコンポーネントがそうです。`ul > li`は`<ul><template v-if="a"><li>`の`<li>`に一致します。そのような要素を名指しするセレクタは、書かれた場所でその要素を見つけます。そのため`template > li`も同じ`<li>`に一致します。
- **コンポーネントに渡した子要素**は、コンポーネントがそれを描画する要素の中にあります。その要素がどれかは、プリテンダー（[`slots`](../configuration/properties#pretenders/as-slots)または[`contents`](../configuration/properties#pretenders/as-contents)）が示している場合に分かります。`MyNav`が`<nav><ul>{children}</ul></nav>`を描画するなら、`ul > li`は`<MyNav><li>`の`<li>`に一致し、`nav > li`は一致しません。コンポーネント自身が描画するものも見つかります。`nav:has(ul)`は`<MyNav>`に一致します。
- **条件の別々の分岐**（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）**にある要素**は同時に描画されることがないため、兄弟ではありません。`li + li`は`{a ? <li /> : <li />}`の2つ目の`<li>`に一致しません。`a + b`と`a ~ b`は、`b`と同時に描画されることがない要素を飛ばします。`:first-child`も、その要素より前にあるそのような要素を飛ばします。それぞれに条件が付いた2つの要素（`{a && <li />}{b && <li />}`）が兄弟かどうかは[決められません](#マークアップが決められないセレクタ)（[両方を数えるルール](/docs/guides/beyond-html#what-the-rules-read)はあります）。それ以外では、条件の中の要素は描画されるものとして扱います。`li + li`は`{a && <li />}<li />`の最後の`<li>`に一致します。ディレクティブを名指しするセレクタはソースについてのものなので、`[v-if] + [v-else]`は`<li v-if="a"></li><li v-else></li>`の2つ目の`<li>`に一致します。

## 詳細度

**CSSセレクタ**と同じく**詳細度**が適用されます。これにより、ルールを適用する優先順位を制御できます。詳細度は、要素に関係なく、書かれたセレクタから計算します。`:is()`・`:not()`・`:has()`・`:closest()`は、リストの中で最も詳細度の高いセレクタとして数え、`:where()`は数えません。そのほかの[拡張セレクタ](#拡張セレクタ)は、1つの擬似クラスとして数えます。セレクタのリスト（`h1, #id`）では、要素に一致したもののうち最も高い詳細度になります。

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
      // 適用されない (除外される)
      "selector": ".class-name", // 詳細度: 0-1-0
      "rules": {
        "require-attr": false
      }
    }
  ]
}
```

:::info

セレクタが同じ詳細度をもつ場合、設定の**順番**に従って適用されます。

:::

:::tip

**`:where`セレクタ**をサポートしています。このセレクタの詳細度は常にゼロになります。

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

## 拡張セレクタ

Markuplint独自の擬似クラスに似た拡張セレクタをつかうことができます。

- [~~`:closest`~~](./selectors#ex-selector-closest)（**非推奨** — 代わりに `:is()` を使用）
- [`:aria`](./selectors#ex-selector-aria)
- [`:role`](./selectors#ex-selector-role)
- [`:model`](./selectors#ex-selector-model)
- [`:display-size`](./selectors#ex-selector-display-size)

| 構文                  | 機能                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `:closest(selectors)` | **非推奨。** 代わりに `:is(selectors *)` を使用。[移行ガイド](#ex-selector-closest)を参照。                                                 |
| `:aria(has name)`     | [ARIA擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)                      |
| `:role(heading)`      | [ARIAロール擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)                |
| `:model(interactive)` | [コンテンツモデル擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#content-model-pseudo-class) |
| `:display-size(> 1)`  | [表示サイズ擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#display-size-pseudo-class)        |

:::info

このセレクタは**実験的な機能**であり、互換性は保証されません。CSSセレクタと競合した場合は、次のメジャーバージョンで削除される可能性があります。

:::

### `:closest` {#ex-selector-closest}

:::caution 非推奨
`:closest()` は非推奨です。次のメジャーバージョンで削除されます。代わりに標準の `:is()` 擬似クラスと子孫結合子を使用してください。
:::

**[`Element.closest`](https://dom.spec.whatwg.org/#ref-for-dom-element-closest%E2%91%A0)メソッドの擬似クラス版**

```
:closest(selectors)
```

セレクタにマッチする祖先を持つ要素に適用されます。

**移行方法:** `:closest(X)` を `:is(X *)` に置き換えてください:

| 変更前                              | 変更後                        |
| ----------------------------------- | ----------------------------- |
| `:closest(nav)`                     | `:is(nav *)`                  |
| `:closest(.wrapper)`                | `:is(.wrapper *)`             |
| `div:closest(nav):closest(section)` | `div:is(nav *):is(section *)` |

### `:aria` {#ex-selector-aria}

**ARIA擬似クラス**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                |
| ------------- | -------------------- | ------------------------------------------ |
| `has name`    | `:aria(has name)`    | アクセシブルな名前をもつ要素に適用         |
| `has no name` | `:aria(has no name)` | アクセシブルな名前を**もたない**要素に適用 |

条件ブロック(Svelteの`{#if}`、Alpine.jsの`<template x-if>`、Vueの`v-if`・`v-else-if`・`v-else`・`v-for`をもつ要素)の分岐に名前があるかもしれない要素は、書かれたままでは名前がありませんが、名前をもつ可能性があるため、`has name`に適用され、`has no name`には適用されません。マークアップからは分からない要素を参照しうる`aria-labelledby`(`aria-labelledby={id}`、または`<p id={id}>`のあるツリーで、どの要素も参照しないトークン)や、テキストがマークアップからは分からない要素(プリテンダーが`contents`やスロットのラッパーとして宣言した要素、または中身が分からない要素)を参照する`aria-labelledby`をもつ要素も同様です。

### `:role` {#ex-selector-role}

**ARIAロール擬似クラス**

```
:role(roleName)
:role(roleName|version)
```

たとえば、`:role(button)`は`<button>`と`<div role="button">`にマッチします。

WAI-ARIAのバージョンは`:role(form|1.1)`のようにパイプで区切って指定ができます。

そのバージョンのWAI-ARIAが定義していないロール（`:role(buton)`、`:role(button, link)`）と、どの要素も持たない抽象ロール（`:role(widget)`）は、文書をlintするときに設定のエラーとして報告されます。ロールの一覧は、その文書をlintする仕様のものです。仕様とともに要素と照合されることのないセレクタ（HTMLの要素以外にだけ読まれる`pretenders`のセレクタ）は、ロールを確かめません。

### `:model` {#ex-selector-model}

**コンテンツモデル擬似クラス**

```
:model(contentModel)
```

たとえば、`:model(interactive)`は`<a>`（`href`属性あり）や`<button>`などにマッチします。

`flow`、`phrasing`、`palpable`のように、HTML Standardがカスタム要素を含むと定めているカテゴリは、カスタム要素（`<x-foo>`）やコンポーネント（`<Foo />`）にもマッチします。コンポーネントが別の要素になりすましている場合は、なりすまし先の名前で判定し、その名前にハイフンが含まれるときだけマッチします。

HTML Standardが「親の最初の子」の場合に限って認めている要素は、その位置にあるときだけマッチします。`:model(flow)`は`<style>`にマッチしますが、それは親の最初の子のときだけです。このときの「最初の子」はHTML Standardの数え方に従い、前にある空白以外のテキストも数えます（コメントと要素間の空白は数えません）。そのため`<div>text<style>`の`<style>`はマッチしません。前にあるテンプレートの式（`{{ msg }}`）は、何を出力するかが実行時にしか分からないため数えません。条件ブロックの中のテキストや要素は、ブロックの中身があるものとして数えます。セレクタに直接書いた`:first-child`は、Selectorsの定義どおり要素だけを数えます。

### `:display-size` {#ex-selector-display-size}

**表示サイズ擬似クラス**

```
:display-size(演算子 数値)
```

演算子は`=`、`>`、`>=`、`<`、`<=`のいずれか、数値は0以上の整数です。たとえば、`select:is([multiple], :display-size(> 1))`は、`multiple`属性をもつ、または表示サイズが1より大きい`<select>`にマッチします。

HTML名前空間の`<select>`要素にだけマッチし、その[表示サイズ（display size）](https://momdo.github.io/html/form-elements.html#concept-select-size)を比較します。表示サイズは、`size`属性を「非負整数の解析規則」で解析した数です。属性がない、または解析できないときは、`multiple`属性があれば4、なければ1になります。先頭の空白、`+`符号、先頭のゼロ、末尾の余分な文字は許されるため、`size="01"`は1、`size="2abc"`は2、`size="0"`は0です。属性セレクタではこれらを区別できません。たとえば`[size]:not([size="1"])`は、`size="01"`を1以外とみなします。

`size`は書かれたとおりの文字列として読みます。描画されるまで値が分からない`size`（`size={n}`、`:size="n"`）や、スプレッド属性が与えうる`size`・`multiple`は決められません。表示サイズがマークアップから分からないため、`:display-size()`も決められません（[マークアップが決められないセレクタ](#マークアップが決められないセレクタ)を参照）。

## 正規表現セレクタ

**正規表現**を使用して要素を選択します。**ノード名**、**属性名**、**属性値**のいずれかにマッチするように指定するか、それぞれを組み合わせて指定します。

```json class=config
{
  "childNodeRules": [
    {
      "regexSelector": {
        "nodeName": "/^[a-z]+$/",
        "attrName": "/^[a-z]+$/",
        "attrValue": "/^[a-z]+$/"
      },
      "rules": {
        "require-attr": "true"
      }
    }
  ]
}
```

より複雑なマッチングパターンについては、[`regexSelector` プロパティリファレンス](/docs/configuration/properties#regexselector)を参照してください。

:::caution

`regexSelector` と `selector` は同時に使用できません。両方が指定された場合、`selector` が優先されます。

:::

## 次のステップ

- **[ルールを適用する](/docs/guides/applying-rules)** — `nodeRules` と `childNodeRules` でセレクタを使う
- **[ユースケース](/docs/configuration/usecases)** — セレクタや正規表現セレクタを使った実例
- **[設定プロパティ](/docs/configuration/properties)** — `nodeRules`、`childNodeRules`、`regexSelector` のリファレンス
