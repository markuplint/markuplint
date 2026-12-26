import Hero from '@site/src/components/Hero';
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import Layout from '@theme/Layout';
import React from 'react';

export default function Home(): React.JSX.Element {
	return (
		<Layout
			title="Markuplint - すべてのマークアップ開発者のためのHTMLリンター"
			description="あなたのマークアップに安寧を。すべてのマークアップ開発者のためのHTMLリンター。"
		>
			<Hero
				tagLine="あなたのマークアップに安寧を"
				description="すべてのマークアップ開発者のためのHTMLリンター"
				getStarted="はじめる"
				rules="ルールを見る"
				faq="よくある質問を確認する"
			/>
			<main>
				<HomepageFeatures
					heading="主な機能"
					features={[
						{
							title: '適合性チェック',
							symbol: '🚨',
							description: (
								<>
									HTML
									Standard、WAI-ARIAなどの仕様に照らしてHTMLをチェックします。HTMLの誤りの多くはブラウザでは無視されますが、支援技術や検索エンジンでは問題になることがあります。
								</>
							),
						},
						{
							title: 'プロジェクトのルールに使う',
							symbol: '🛡',
							description: (
								<>
									仕様だけでなく、プロジェクトのコーディング規約もチェックできます。アクセシビリティ、セキュリティ、パフォーマンス、命名規則のルールを設定すれば、チームで決めた規約を自動でチェックできます。
								</>
							),
						},
						{
							title: 'デザインシステムに使う',
							symbol: '📐',
							description: (
								<>
									コンポーネントがデザインシステムの定義どおりに使われているかをチェックします。対象は、要素の属性、プロパティ、親子関係です。
								</>
							),
						},
						{
							title: 'セレクタごとに適用する',
							symbol: '🆔',
							description: (
								<>
									CSSセレクタ、拡張擬似クラス、正規表現を使って、特定の要素にルールを適用できます。あるセクションでは厳しいルールを適用し、別のセクションでは緩めるといった設定ができます。
								</>
							),
						},
						{
							title: 'HTML以外にも対応',
							symbol: '📝',
							description: (
								<>
									JSX（React）、Vue、Svelte、Astro、Alpine.js、HTMX、Pug、PHP、Smarty、eRuby、EJS、Mustache/Handlebars、Nunjucks、Liquid、Markdown、MDX、タグ付きテンプレートリテラル（lit-html）に公式パーサープラグインで対応しています。
								</>
							),
						},
						{
							title: 'VS Code拡張',
							symbol: '🧩',
							description: (
								<>
									Visual Studio
									CodeのMarkuplint拡張を使うと、入力中に違反を確認できます。拡張をインストールしてHTMLファイルを開くだけで、リントが始まります。プロジェクトのセットアップは不要です。
								</>
							),
						},
					]}
				/>
			</main>
		</Layout>
	);
}
