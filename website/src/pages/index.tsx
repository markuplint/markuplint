import Hero from '@site/src/components/Hero';
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import Layout from '@theme/Layout';
import React from 'react';

export default function Home(): React.JSX.Element {
	return (
		<Layout
			title="Markuplint - An HTML linter for all markup developers."
			description="Peace of mind in your markup. An HTML linter for all markup developers."
		>
			<Hero getStarted="Get Started" rules="See rules" faq="Check FAQ" />
			<main>
				<HomepageFeatures
					heading="Main features"
					features={[
						{
							title: 'Conformance checking',
							symbol: '🚨',
							description: (
								<>
									Markuplint checks your HTML against the HTML Standard, WAI-ARIA, and other
									specifications. Browsers silently ignore many errors in HTML, but assistive
									technologies and search engines may not.
								</>
							),
						},
						{
							title: 'Your own coding rules',
							symbol: '🛡',
							description: (
								<>
									Check your project's coding conventions as well as the specifications. Configure
									rules for accessibility, security, performance, and naming, and Markuplint
									automatically checks what your team has agreed on.
								</>
							),
						},
						{
							title: 'For design systems',
							symbol: '📐',
							description: (
								<>
									Check that components are used the way your design system defines. Markuplint checks
									the attributes, properties, and parent-child relationships of elements.
								</>
							),
						},
						{
							title: 'Applying by selector',
							symbol: '🆔',
							description: (
								<>
									Apply rules to specific elements with CSS selectors, extended pseudo-classes, or
									regular expressions. You can enforce strict rules in one section and relax them in
									another.
								</>
							),
						},
						{
							title: 'Beyond HTML',
							symbol: '📝',
							description: (
								<>
									With the official parser plugins, you can lint JSX (React), Vue, Svelte, Astro,
									Alpine.js, HTMX, Pug, PHP, Smarty, eRuby, EJS, Mustache/Handlebars, Nunjucks,
									Liquid, Markdown, MDX, and tagged template literals (lit-html).
								</>
							),
						},
						{
							title: 'VS Code extension',
							symbol: '🧩',
							description: (
								<>
									See violations as you type with the Markuplint extension for Visual Studio Code.
									Install the extension and open an HTML file to start linting. No project setup is
									required.
								</>
							),
						},
					]}
				/>
			</main>
		</Layout>
	);
}
