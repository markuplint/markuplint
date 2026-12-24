---
description: time要素に無効なコンテンツが含まれている場合、datetime属性が必要であることを警告します。
---

# `require-datetime`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`time`要素に無効なコンテンツが含まれている場合、`datetime`属性が必要であることを警告します。

> time要素は、datetime属性でコンテンツの機械可読形式に沿って、そのコンテンツを表す。コンテンツの種類は、以下に説明するような、日付、時刻、タイムゾーンのオフセット、および期間のさまざまな種類に限定される。
>
> datetime属性は存在してもよい。存在する場合、その値は、機械可読形式での要素コンテンツの表現でなければならない。

[HTML Living Standard 4.5.14 time要素](https://momdo.github.io/html/text-level-semantics.html#the-time-element:~:text=time%E8%A6%81%E7%B4%A0%E3%81%AF,%E3%81%A7%E3%81%AA%E3%81%91%E3%82%8C%E3%81%B0%E3%81%AA%E3%82%89%E3%81%AA%E3%81%84%E3%80%82)より引用

<!-- prettier-ignore-start -->

❌ 間違ったコード例

```html
<time>1/5/2023</time>
<time>Today</time>
<time>令和5年1月5日</time>
```

✅ 正しいコード例

```html
<time>2023-01-05</time>
<time datetime="2023-01-05">1/5/2023</time>
<time datetime="2023-01-05">Today</time>
<time datetime="2023-01-05">令和5年1月5日</time>
```

<!-- prettier-ignore-end -->

## 詳細

`<time>`要素のテキストがわからない場合は、検査を行いません。式（`{value}`）のようなプリプロセッサ言語のブロックや、JSXの`<FormattedDate />`のように[pretender](/docs/guides/beyond-html#pretenders)が解決しなかったコンポーネントを含むときです。pretenderが解決したコンポーネントは、それが表す要素として内容を検査します。

テキストの一部が[条件の分岐](/docs/guides/beyond-html#branches)にある場合は、要素が持ちうるテキストをそれぞれ検査します。`<time>Jan 5<?php if ($year): ?>, 2024<?php endif; ?></time>`は、`Jan 5`に属性が必要なので警告します。

コンテンツを日付や時刻として読み取れた場合は、メッセージで値を提案します（`1/5/2023`なら`datetime="2023-01-05"`）。コンテンツの一部が失われる場合や、`datetime`属性に該当する形式がない場合は提案しません。月だけ・曜日だけ（`May`、`Monday`）、年のない日付と時刻（`Dec 5, 10:00`）、複数の日付（`Jan 5 and Jan 7`）などです。

提案された値は、確認してから使ってください。`1/5/2023`は英語では1月5日、フランス語では5月1日で、どちらになるかは`langs`オプションの順序で決まります。`Today`のような相対的な日付は、markuplintを実行した日を基準に読み取ります。

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
