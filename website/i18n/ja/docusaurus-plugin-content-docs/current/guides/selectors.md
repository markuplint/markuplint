# セレクタの理解

[特定の要素にルールを適用する](applying-rules#applying-rules-to-specific-elements)場合、`nodeRules`や`childNodeRules`プロパティで**セレクタ**を使います。Markuplintは、CSSセレクタ、拡張擬似クラス、正規表現をサポートしています。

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
| クラス接頭辞セレクタ               | `.class-*`                                                                                | ❌       |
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
| enable擬似クラス                   | `:enabled` `:disabled`                                                                    | ❌       |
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
| Nth-child擬似クラス(`of El`構文)   | `:nth-child(2 of div)` `:nth-last-child(2 of div)`                                        | ❌       |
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

`:heading()`は、[HTMLの計算された見出しレベル](https://momdo.github.io/html/semantics-other.html#selector-heading-functional)を比較します。これは、`h1`–`h6`の数字に、その要素と祖先の`headingoffset`（`headingreset`まで）を加算した値で、上限は9です。`aria-level`と`role="heading"`は対象外です。見出しが取りえないレベル（`:heading(0)`、`:heading(10)`）には何も一致しません。

次の場合、`headingoffset`による加算量はソースコードから判別できません。

- `headingoffset`や`headingreset`の値が実行時に決まる場合（フレームワークの`headingoffset={n}`）
- 祖先の要素がスプレッド属性（`<section {...props}>`）を持つ場合や、対応するプリテンダーのないコンポーネントである場合（どちらも、これらの属性を設定する可能性があります）
- ファイルがページの一部である場合（コンポーネント、パーシャル、JSXファイル、doctypeや`html`要素で始まらないHTMLファイル）。ファイルの外側にある祖先は判別できません
- 見出しが`template`要素の中にある場合。テンプレートの内容を使う側はファイル内にないため、その祖先は判別できません

このとき、見出しは複数のレベルを取りえます。`:heading()`は、取りうるレベルがすべて列挙されている場合にだけ一致します。`<section headingoffset={n}><h3>`は`:heading`と`:heading(3, 4, 5, 6, 7, 8, 9)`に一致しますが、`:heading(3)`には一致しません。`const A = () => <h3 />;`の`h3`も`:heading(3)`に一致しません。これらの見出しのレベルは特定できないため、`:heading(3)`も`:not(:heading(3))`も判定できません（[静的に判定できないセレクタ](#selectors-that-the-markup-does-not-decide)を参照）。

次のセレクタは、構文を解析できないセレクタと同じく、設定のエラーとして報告されます。

- ❌の構文を使ったセレクタ
- 擬似クラスが受け付けない引数を指定したセレクタ（`:aria(foo)`、`:model(foo)`、`:heading(a)`など）。引数を取らない`:scope`、`:root`、`:first-child`に引数を指定した場合と、`:not()`、`:has()`、`:closest()`のリストに空の項目がある場合も含みます
- 仕様で認められていないセレクタ。意図が明らかな場合もエラーになります。次のように書き換えてください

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

名前空間接頭辞は宣言できません。要素には`svg`と`mml`（`svg|a`）、属性には`xlink`（`[xlink|href]`）を使えます。`xml:lang`は、名前全体を`[xml\:lang]`と書いてください。縦棒の前に何も書かないと「名前空間なし」を表します。`|a`はHTMLの`<a>`に一致せず、`[|href]`は`xlink:href`に一致しません。名前空間を問わない場合は、`a`や`[href]`と書いてください。

`:is()`と`:where()`のリストは寛容（forgiving）なセレクタリストです。空の項目は無視され、空のリストは何にも一致しません。有効でない項目はエラーになるため、綴りの誤りは報告されます。

`nodeRules`、`childNodeRules`、`pretenders`、`overrides`に書いたセレクタは、すべて検査の対象です。照合する要素が文書になくても報告されます。`require-element`のように、ルールの値やオプションに書いたセレクタは、ルールがそのセレクタを使うときに報告されます。

:::tip

<!-- textlint-disable ja-technical-writing/max-kanji-continuous-len -->

`:has`セレクタをサポートしています。結合子と組み合わせると、子孫や兄弟の要素を条件にして要素を選べます。

<!-- textlint-enable ja-technical-writing/max-kanji-continuous-len -->

```json class=config title=":hasセレクタと一般兄弟結合子"
{
  "nodeRules": [
    {
      // <picture> の子で <img> より前に現れるすべての要素に適用
      "selector": "picture > :has(~ img)",
      "rules": {
        "require-attr": true
      }
    }
  ]
}
```

:::

### タグ名の大文字小文字

タイプセレクタは、CSSと同じく、HTML要素のタグ名を大文字・小文字を区別せずに比較します。JSX、Svelte、Astro、MDXのように、パーサーがタグ名の大文字・小文字を区別する言語では、書かれたとおりに比較します。`FooBar`は`<FooBar>`に一致しますが`<foobar>`には一致せず、`DIV`は`<div>`に一致しません。[正規表現セレクタ](#regular-expression-selector)の`nodeName`も同様です。セレクタは、タグと同じ大文字・小文字で書いてください。

Vueのテンプレートには独自の規則があります。Vueでは、タグをどの表記で書いてもコンポーネントに解決されるためです（[Component Name Casing](https://vuejs.org/guide/components/registration.html#component-name-casing)）。コンポーネントのタイプセレクタは、どの表記にも一致します。`FooBar`、`fooBar`、`foo-bar`は、`<FooBar>`、`<fooBar>`、`<foo-bar>`のどれにも一致し、`<foobar>`にはどれも一致しません。1語のセレクタは、書かれたとおりの名前か、先頭を大文字にした名前に一致するので、`Transition`は`<transition>`に一致します。

Vueのテンプレートでは、HTML要素を小文字の名前で判別します。`button`は`<button>`に一致しますが`<Button>`には一致せず、`Button`は`<Button>`に一致しますが`<button>`には一致しません。どのタグがHTML要素かは、Vue自身のネイティブタグのリストで決まります。リストにないタグ（`<marquee>`や`<search>`など）はコンポーネントに解決されるので、`Marquee`は`<marquee>`にも一致します。正規表現セレクタは正規化されず、書かれたとおりの名前と照合されます。

### 接頭辞のある名前

HTMLでは、コロンを含む名前は全体で1つの名前です。タイプセレクタにも全体を書きます。`th\:block`は`<th:block>`に一致し、`block`は一致しません。JSXとVueでは、接頭辞のあるSVG・MathML要素は、DOMと同じく接頭辞の後ろの名前で照合されます。`rect`は`<svg:rect>`に一致します。[正規表現セレクタ](#regular-expression-selector)の`nodeName`も、同じ名前と照合されます。

### 文字列で指定した名前

Vue、Svelte、Pugで要素の名前を文字列で指定した場合は、その名前と照合されます。`p`は`<component is="p">`、`<svelte:element this="p">`、`#{"p"}`に一致し、`component`は一致しません。レンダリング時まで名前がわからない場合（`:is="tag"`）は、タグの名前と照合されます。

### 属性名の大文字小文字

属性セレクタは、ブラウザのDOMと同じ方法で名前を比較します。基準になるのはページ上の属性名で、ソースコードでの綴りではありません。

- HTML要素とカスタム要素では、大文字・小文字を区別しません。`[role]`は`<div ROLE>`に、`[DATA-VALUE]`は`<div data-value>`に一致します。
- SVG・MathML要素では、CSSと同じく、DOMでの属性名と完全一致で比較します。
  - HTMLパーサーが名前を処理する場合（HTML、Pug、Astro、Svelteの静的な属性）、DOMでの名前は仕様どおりの綴りになります。`[viewBox]`は`<svg VIEWBOX>`に一致し、`[viewbox]`は一致しません。
  - コードがDOM APIで名前を設定する場合（JSX、MDX、Vue、Svelteの動的な属性）、名前は書かれたとおりに残ります。`[ROLE]`は`<svg ROLE>`に一致し、`[role]`は一致しません。
- コンポーネントのpropsは、書かれたとおりに比較します。Vueでは、`[my-label]`と`[myLabel]`は同じpropです。

属性名に対する[正規表現セレクタ](#regular-expression-selector)は、DOMでの属性名と照合されます（Vueのpropは、どちらの綴りでも一致します）。属性セレクタが大文字・小文字を区別しない場合は、正規表現セレクタも区別しません。

### 属性値

属性セレクタは、DOMでの値を比較します。ソースコード中の文字参照は、HTMLパーサーと同じ方法でデコードされます（JSXとMDXには独自の規則があります）。そのため、`[title="a&b"]`は`<div title="a&amp;b">`に一致します。Astroはコンポーネントの属性を書かれたとおりに渡します。

同じ名前の属性を2つ書いた場合、要素が持つのは1つだけで、セレクタもその属性にだけ一致します。HTMLでは、HTMLパーサーが後の属性を破棄するため、先に書いた属性です。JSXとMDX、Astroのコンポーネントとカスタム要素では、propsオブジェクトの後のキーが前のキーを置き換えるため、後に書いた属性です。フレームワークが同じ名前の属性と統合する属性（Vueの`:class`、Astroの`class:list`）にも一致します。

値の大文字・小文字は、CSSと同じく区別します。ただし、HTMLが定める例外があります。HTML要素とカスタム要素では、[HTMLが一覧にしている属性](https://momdo.github.io/html/semantics-other.html#case-sensitivity-of-selectors)（`type`、`rel`、`lang`、`method`など）の値は、大文字・小文字を区別せずに比較します。そのため`[type=text]`は`<input type="TEXT">`に一致します。コンポーネントのpropsと、SVG・MathML要素の属性は、書かれたとおりに比較します。`[type=text s]`はどの要素でも区別し、`[title=a i]`は区別しません。

### `:has()`

`:has()`のリストにある各セレクタは、その要素を起点にします。先頭に結合子があればその結合子で、なければ子孫結合子で検索します。`li:has(a, + li)`は、中に`<a>`がある`<li>`と、直後に`<li>`が続く`<li>`に一致します。`li:has(+ li a)`は、直後の`<li>`の中に`<a>`がある`<li>`に一致します。

セレクタの途中の要素も、起点の要素の中にある必要があります。`div:has(section p)`は、`<div>`が`<section>`の中にあるというだけでは一致しません。外側の要素を条件にするときは、`div:has(:is(section p))`のように`:is()`を使います。

Svelteの`{#if}`のような、フレームワークの条件ブロックでは、すべての分岐の中を検索します。

### コンポーネント {#components}

対応する[プリテンダー](./beyond-html#pretenders)のあるコンポーネントは、コンポーネントの名前でも、プリテンダーで指定した要素としても選べます。`{ "selector": "MyButton", "as": "button" }`があれば、`MyButton`も`button`も`<MyButton>`に一致します。`:heading`、`:heading()`、`:aria()`、`:role()`、`:model()`、`:display-size()`の結果は、ページの中でどの要素になるかによって決まります。そのため、常にプリテンダーで指定した要素について判定され、`MyButton:role(button)`も一致します。

複合セレクタ（結合子のないセレクタ、または結合子で区切られたひとつひとつの部分）は、タイプ・ID・クラス・属性のいずれかのセレクタを含むときだけ、ソースコードに書かれたコンポーネントについても判定されます。どれも含まないときは、プリテンダーで指定した要素についてだけ判定されます。

- `:not(button)`、`:has(> img)`、`*`は、どれも含みません。そのため、`:not(button)`は`<MyButton>`に一致しません。コンポーネントにも一致させるには、`MyButton, :not(button)`のように名前を加えてください。
- `:not()`と`:has()`の中にあるセレクタは、含むものとして数えません。`button`は`MyButton`ではないため、`:not(MyButton)`と`button:not(MyButton)`は`<MyButton>`に一致します。
- 複合セレクタの各部分は、まとめて同じ方法で判定されます。`[class]:not(button)`は`<MyButton class="a">`に一致します。ソースコードに書かれたコンポーネントには`class`があり、`button`ではないためです。`button[class]`は、プリテンダーに[`inheritAttrs`](../configuration/properties#asinheritattrs)がなければ一致しません。
- `:is()`と`:where()`は、セレクタリストと同じように、リストの項目ごとに判定されます。
- プリテンダーが`#fragment`のコンポーネントのように、ページの中に対応する要素がないコンポーネントもあります。そのコンポーネント自身を選ぶセレクタは、ソースコードに書かれたコンポーネントについても必ず判定されます。ソースコードでの位置とページの中での位置が異なると、`:first-child`と`:not(:first-child)`の両方が一致することもあります。

コンポーネントをルールの対象から外すには、そのコンポーネントの項目を加えて、ルールを無効にしてください。その項目は、ほかの項目より後に書き、[詳細度](#specificity)もほかの項目以上にします。たとえば`button[class]`の項目があるときは、その後に`MyButton[class]`の項目を書きます。

[`permitted-contents`](/docs/rules/permitted-contents#tag-rules-with-the-pretenders-option)のオプションでは、コンポーネントは2つのうち片方の方法だけで判定されます。ルールの`tag`がプリテンダーのあるコンポーネントの名前なら、コンポーネントの名前で判定されます。それ以外の場合は、プリテンダーで指定した要素として判定されます。

祖先や兄弟のコンポーネントも、どちらの名前でも指定できます。`MyCard`のプリテンダーが`section`なら、`MyCard > p`も`section > p`も`<MyCard><p>`の`<p>`に一致します。

対応するプリテンダーのないコンポーネントは、ソースコードからは判別できない要素の中に子要素をレンダリングしている可能性があります。そのような子要素の親は[判定できません](#selectors-that-the-markup-does-not-decide)。`<div><Unknown><p>`の`<p>`には、`div > p`も`:not(div > p)`も一致しません。`div > * > p`も、`*`に当たる要素をコンポーネントがレンダリングしている可能性があるため、判定できません。`<div>`についての`div:has(> p)`も、コンポーネントが`<p>`をほかの要素で囲まずにレンダリングする可能性があるため、判定できません。コンポーネントの名前を含むセレクタ（`Unknown > p`）は一致し、`* > p`、`div p`、`div:has(p)`も一致します。

### 静的に判定できないセレクタ {#selectors-that-the-markup-does-not-decide}

セレクタの判定結果は、「一致する」「一致しない」「判定できない」の3つです。ソースコードの情報だけでは足りない次の場合は、「判定できない」になります。

- 属性の値についての条件で、その値がレンダリング時に決まる場合（フレームワークの`type={t}`。コードは値ではありません）
- 要素に書かれていない属性についての条件で、スプレッド属性（`{...props}`）がその属性を設定する可能性がある場合
- 対応するプリテンダーのないコンポーネントに渡した子要素について、親の要素を特定する場合（[コンポーネント](#components)を参照）
- それぞれに条件が付いた2つの要素が、兄弟かどうかを判定する場合（[テンプレートがレンダリングする要素](#what-a-template-renders)を参照）

たとえば、`<script type={t}>`に対する`[type="module"]`は判定できず、`:not([type="module"])`も判定できません。属性の有無についての条件は、属性が書かれていれば判定できます。`[type]`は`<script type={t}>`に一致します。

セレクタの一部が判定できない場合、全体の結果は次のとおりです。

- 複合セレクタは、一致しない部分が1つでもあれば、ほかの部分に関係なく一致しません。
- `:not()`は、中のセレクタが判定できなければ、判定できません。
- セレクタリスト、`:is()`、`:where()`、`:has()`、`:closest()`は、どれかの項目が一致すれば一致します。

判定できないセレクタの扱いは、セレクタの用途によって異なります。

- ルールは何も報告しません。セレクタに一致する要素を報告するルールも、一致しない要素を報告するルールも同じです。
- `nodeRules`と`childNodeRules`では、一致する場合と一致しない場合の両方でルールを実行し、両方の結果に共通する違反（位置、メッセージ、深刻度が同じもの）だけを報告します。そのため、このようなセレクタの対象になる文書は2回検証されます。
- `pretenders`では、その要素を、対応するプリテンダーのないコンポーネントとして扱います。

### ツリー

`<template>`要素の内容と宣言的シャドウルート（親要素に付与される`<template shadowrootmode>`）は、DOMと同じく独立したツリーです。セレクタは、要素が属するツリーの中で照合されます。`section p`は、`<section>`の中にある`<template>`の内容の`<p>`には一致しません。`:has()`と`:closest()`も、ツリーの境界を越えません。

ReactとVueでは、ディレクティブのない`<template>`の子要素は文書のツリーに属するため、ほかの子要素と同じように照合されます。コードのファイル（JSX、テンプレートリテラル）では、マークアップのまとまりごとに独立したツリーになります。1つのファイルにある2つのコンポーネントの要素どうしは、兄弟ではありません。

### テンプレートがレンダリングする要素 {#what-a-template-renders}

結合子、`:has()`、`:closest()`、`:first-child`は、フレームワークのテンプレートがレンダリングする要素をもとに判定されます。これは、テンプレートに書かれた要素と異なることがあります。

- フレームワークが出力しない要素は無視されます。フラグメント（`<>`、`<Fragment>`）、Vueの`<template v-if>`、プリテンダーでフラグメントを指定したコンポーネントが該当します。`ul > li`は`<ul><template v-if="a"><li>`の`<li>`に一致します。そのような要素の名前を含むセレクタは、書かれた位置の要素に一致します。そのため、`template > li`も同じ`<li>`に一致します。
- コンポーネントに渡した子要素は、コンポーネントがそれをレンダリングする要素の中にあるものとして扱われます。ただし、その要素がプリテンダー（[`slots`](../configuration/properties#pretenders/as-slots)または[`contents`](../configuration/properties#pretenders/as-contents)）で指定されている場合に限ります。`MyNav`が`<nav><ul>{children}</ul></nav>`をレンダリングするなら、`ul > li`は`<MyNav><li>`の`<li>`に一致し、`nav > li`は一致しません。コンポーネント自身がレンダリングする要素にも一致します。`nav:has(ul)`は`<MyNav>`に一致します。
- 条件の別々の分岐にある要素（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）は、同時にレンダリングされないため、兄弟ではありません。`li + li`は`{a ? <li /> : <li />}`の2つ目の`<li>`に一致しません。`a + b`と`a ~ b`は、`b`と同時にレンダリングされない要素を無視します。`:first-child`も、対象の要素より前にあるそのような要素を無視します。
- それぞれに条件が付いた2つの要素（`{a && <li />}{b && <li />}`）が兄弟かどうかは、[判定できません](#selectors-that-the-markup-does-not-decide)。ただし、[両方を件数に含めるルール](/docs/guides/beyond-html#what-the-rules-read)はあります。
- それ以外の場合、条件の中の要素はレンダリングされるものとして扱われます。`li + li`は`{a && <li />}<li />`の最後の`<li>`に一致します。
- ディレクティブの名前を含むセレクタは、ソースコードに対して判定されます。`[v-if] + [v-else]`は`<li v-if="a"></li><li v-else></li>`の2つ目の`<li>`に一致します。対象になるのは、隣り合って書かれた要素です。Svelteの`{#if}`と`{:else}`のように、別々のブロックにある要素は対象になりません。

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

:::info

セレクタが同じ詳細度をもつ場合、設定の**順番**に従って適用されます。

:::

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

## 拡張セレクタ {#extended-selectors}

擬似クラスに似た、Markuplint独自の拡張セレクタを使えます。

- [~~`:closest`~~](./selectors#ex-selector-closest)（非推奨。代わりに`:is()`を使ってください）
- [`:aria`](./selectors#ex-selector-aria)
- [`:role`](./selectors#ex-selector-role)
- [`:model`](./selectors#ex-selector-model)
- [`:display-size`](./selectors#ex-selector-display-size)

| 構文                  | 機能                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `:closest(selectors)` | **非推奨。** 代わりに`:is(selectors *)`を使用。[移行ガイド](#ex-selector-closest)を参照。                                                   |
| `:aria(has name)`     | [ARIA擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-pseudo-class)                      |
| `:role(heading)`      | [ARIAロール擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#aria-role-pseudo-class)           |
| `:model(interactive)` | [コンテンツモデル擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#content-model-pseudo-class) |
| `:display-size(> 1)`  | [表示サイズ擬似クラス](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/selector#display-size-pseudo-class)        |

:::info

このセレクタは**実験的な機能**であり、互換性は保証されません。CSSセレクタと競合した場合は、次のメジャーバージョンで削除される可能性があります。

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

### `:aria` {#ex-selector-aria}

**ARIA擬似クラス**

```
:aria(syntax)
```

| Syntax        | Code                 | Description                                |
| ------------- | -------------------- | ------------------------------------------ |
| `has name`    | `:aria(has name)`    | アクセシブルな名前をもつ要素に一致         |
| `has no name` | `:aria(has no name)` | アクセシブルな名前を**もたない**要素に一致 |

条件ブロックの分岐に名前がある可能性のある要素は、ソースコード上では名前がなくても、レンダリング時には名前をもつ可能性があります。ここでの条件ブロックとは、Svelteの`{#if}`、Alpine.jsの`<template x-if>`、およびVueで`v-if`、`v-else-if`、`v-else`、`v-for`のいずれかをもつ要素のことです。名前をもつ可能性のある要素は`has name`に一致し、`has no name`には一致しません。

`aria-labelledby`が次の要素を参照する可能性がある場合も同様です。

- ソースコードから特定できない要素（`aria-labelledby={id}`や、`<p id={id}>`のあるツリーで、どの要素も参照していないトークン）
- テキストをソースコードから判別できない要素（プリテンダーが`contents`やスロットのラッパーとして宣言した要素や、中身を判別できない要素）

### `:role` {#ex-selector-role}

**ARIAロール擬似クラス**

```
:role(roleName)
:role(roleName|version)
```

たとえば、`:role(button)`は`<button>`と`<div role="button">`に一致します。

WAI-ARIAのバージョンは、`:role(form|1.1)`のようにパイプで区切って指定できます。

そのバージョンのWAI-ARIAで定義されていないロール（`:role(buton)`、`:role(button, link)`）と、どの要素も持たない抽象ロール（`:role(widget)`）は、設定のエラーとして報告されます。有効なロールは文書のリントに使う仕様によって異なるため、報告されるのは文書をリントするときです。この仕様を使って照合されることのないセレクタでは、ロールは検査されません。HTML要素以外にだけ使われる`pretenders`のセレクタが該当します。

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

`size`は、ソースコードに書かれた文字列のまま解析されます。`size`の値がレンダリング時に決まる場合（`size={n}`、`:size="n"`）や、スプレッド属性が`size`や`multiple`を設定する可能性がある場合、`:display-size()`は判定できません（[静的に判定できないセレクタ](#selectors-that-the-markup-does-not-decide)を参照）。

## 正規表現セレクタ {#regular-expression-selector}

**正規表現**で要素を選びます。**ノード名**、**属性名**、**属性値**のいずれかに一致するように指定するか、それぞれを組み合わせて指定します。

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

対応するプリテンダーのあるコンポーネントでは、ほとんどの名前に一致する`nodeName`（`/^[a-z]+$/`、`/^(?!button$)/`など）は、`:not(button)`と同じく、プリテンダーで指定した要素についてだけ判定されます。`attrName`か`attrValue`も指定した場合は、`[class]:not(button)`と同じく、ソースコードに書かれたコンポーネントについても判定されます（[コンポーネント](#components)を参照）。

より複雑なパターンについては、[`regexSelector`プロパティリファレンス](/docs/configuration/properties#regexselector)を参照してください。

:::caution

`regexSelector`と`selector`は同時に使用できません。両方が指定された場合、`selector`が優先されます。

:::

## 次のステップ

- [ルールを適用する](/docs/guides/applying-rules): `nodeRules`と`childNodeRules`でセレクタを使う
- [ユースケース](/docs/configuration/usecases): セレクタや正規表現セレクタを使った実例
- [設定プロパティ](/docs/configuration/properties): `nodeRules`、`childNodeRules`、`regexSelector`のリファレンス
