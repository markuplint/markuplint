---
description: time要素の内容が日付や時刻として無効で、datetime属性が必要な場合に警告します。
---

# `require-datetime`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`time`要素の内容が日付や時刻として無効で、`datetime`属性が必要な場合に警告します。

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

`<time>`要素のテキストが不明な場合は検査しません。式（`{value}`）のようなプリプロセッサ言語のブロックや、JSXの`<FormattedDate />`のように対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントを含む場合と、属性がテキストを与える場合（`v-text`、`v-html`）です。対応するプリテンダーがあるコンポーネントは、マッピング先の要素として、内容も検査します。

テキストの一部が[条件の分岐](/docs/guides/beyond-html#branches)にある場合は、要素が取りうるテキストをそれぞれ検査します。`<time>Jan 5<?php if ($year): ?>, 2024<?php endif; ?></time>`は、`Jan 5`に属性が必要なため警告します。どの条件が同時に成り立つかは判別できません。そのため、条件が複数あるときは、ほかの条件がどうレンダリングされてもテキストが正しくならない分岐だけを違反とします。`<time>{a && <b>2024</b>}{!a && <b>2025</b>}</time>`は報告しません。

内容を日付や時刻として解析できた場合は、メッセージで値を提案します（`1/5/2023`なら`datetime="2023-01-05"`）。内容の一部が失われる場合や、`datetime`属性に該当する形式がない場合は提案しません。月だけ・曜日だけの内容（`May`、`Monday`）、年のない日付と時刻（`Dec 5, 10:00`）、複数の日付（`Jan 5 and Jan 7`）が該当します。

提案された値は、確認してから使ってください。`1/5/2023`は英語では1月5日、フランス語では5月1日で、どちらになるかは`langs`オプションの順序で決まります。`Today`のような相対的な日付は、Markuplintを実行した日を基準に計算します。

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
