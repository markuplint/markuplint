/** A project of a user, and what markuplint is to say of it. */
export interface Case {
	readonly name: string;
	/** What the user installs. The packages that these depend on are not listed: a declaration that is missing has to show */
	readonly packages: readonly string[];
	/** The files by their paths in the project */
	readonly files: Readonly<Record<string, string>>;
	readonly config: Readonly<Record<string, unknown>>;
	/** Whether the project is a workspace of a monorepo, which is then what depends on the packages, and not the root */
	readonly isWorkspace?: true;
	/** The pages that are linted */
	readonly pages: readonly string[];
	/** The violations, as the file, the rule and the line */
	readonly violations: readonly string[];
	/** What the scan is given, and the elements that the components in it are. None without components */
	readonly components?: {
		readonly files: string;
		readonly elements: Readonly<Record<string, string>>;
	};
}

/** `@/` is an alias, for the resolution of modules to be asked. */
const TSCONFIG = JSON.stringify({ compilerOptions: { paths: { '@/*': ['./ui/*'] } } });

/** How a language writes a component that is a `p`, and a page that has it in a list. */
interface Language {
	readonly name: string;
	readonly packages: readonly string[];
	readonly extension: string;
	readonly specs?: Readonly<Record<string, string>>;
	readonly component: string;
	/** Its list is on the last line, and has what is a violation without the specification of the language */
	readonly page: string;
}

const LANGUAGES: readonly Language[] = [
	{
		name: 'jsx',
		packages: ['@markuplint/jsx-parser', '@markuplint/react-spec'],
		extension: 'tsx',
		specs: { [String.raw`\.tsx$`]: '@markuplint/react-spec' },
		component:
			'type Props = { readonly text: string };\nexport const JsxNote = (props: Props) => <p>{props.text}</p>;\n',
		page: 'import { JsxNote } from "@/JsxNote";\nexport const Page = () => <ul key="a"><JsxNote text="a" /></ul>;\n',
	},
	{
		name: 'vue',
		packages: ['@markuplint/vue-parser', '@markuplint/vue-spec'],
		extension: 'vue',
		specs: { [String.raw`\.vue$`]: '@markuplint/vue-spec' },
		component:
			'<script setup lang="ts">\ndefineProps<{ text: string }>();\n</script>\n<template><p>{{ text }}</p></template>\n',
		page: '<script setup lang="ts">\nimport VueNote from "@/VueNote.vue";\n</script>\n<template><ul ref="a"><VueNote text="a" /></ul></template>\n',
	},
	{
		name: 'svelte',
		packages: ['@markuplint/svelte-parser', '@markuplint/svelte-spec'],
		extension: 'svelte',
		specs: { [String.raw`\.svelte$`]: '@markuplint/svelte-spec' },
		component: '<script lang="ts">\n\tlet { text }: { text: string } = $props();\n</script>\n<p>{text}</p>\n',
		page: '<script lang="ts">\n\timport SvelteNote from "@/SvelteNote.svelte";\n</script>\n<input aria-label="a" defaultValue="a" /><ul><SvelteNote text="a" /></ul>\n',
	},
	{
		name: 'astro',
		packages: ['@markuplint/astro-parser'],
		extension: 'astro',
		component: '---\ninterface Props { text: string }\nconst { text } = Astro.props;\n---\n<p>{text}</p>\n',
		page: '---\nimport AstroNote from "@/AstroNote.astro";\n---\n<ul><AstroNote text="a" /></ul>\n',
	},
];

const EXTENDS = ['markuplint:recommended'];

function componentOf(language: Language): string {
	return `${language.name[0]!.toUpperCase()}${language.name.slice(1)}Note`;
}

function lineOfList(page: string): number {
	return page.trimEnd().split('\n').length;
}

function caseOf(name: string, languages: readonly Language[]): Case {
	return {
		name,
		packages: ['markuplint', '@markuplint/pretenders', ...languages.flatMap(({ packages }) => packages)],
		files: {
			'tsconfig.json': TSCONFIG,
			...Object.fromEntries(
				languages.flatMap(language => [
					[`ui/${componentOf(language)}.${language.extension}`, language.component],
					[`Page.${language.extension}`, language.page],
				]),
			),
		},
		config: {
			extends: EXTENDS,
			parser: Object.fromEntries(
				languages.map(({ name: parser, extension }) => [
					String.raw`\.${extension}$`,
					`@markuplint/${parser}-parser`,
				]),
			),
			specs: Object.assign({}, ...languages.map(({ specs }) => specs)),
		},
		pages: languages.map(({ extension }) => `Page.${extension}`),
		violations: languages.map(({ extension, page }) => `Page.${extension} permitted-contents ${lineOfList(page)}`),
		components: {
			files: 'ui/*',
			elements: Object.fromEntries(languages.map(language => [componentOf(language), 'p'])),
		},
	};
}

const JSX = LANGUAGES[0]!;
const MDX_PAGE = 'import { JsxNote } from "@/JsxNote";\n\n<ul><JsxNote text="a" /></ul>\n';

/** A page of MDX has the components of JSX. */
function withMdx(base: Case): Case {
	return {
		...base,
		packages: [...base.packages, '@markuplint/mdx-parser'],
		files: { ...base.files, 'Page.mdx': MDX_PAGE },
		config: {
			...base.config,
			parser: { ...(base.config['parser'] as object), [String.raw`\.mdx$`]: '@markuplint/mdx-parser' },
		},
		pages: [...base.pages, 'Page.mdx'],
		violations: [...base.violations, `Page.mdx permitted-contents ${lineOfList(MDX_PAGE)}`],
	};
}

/** The parsers of the languages that have no components, with a list in each. */
const TEMPLATES: readonly { readonly parser: string; readonly extension: string; readonly page: string }[] = [
	...['alpine', 'ejs', 'erb', 'liquid', 'markdown', 'mustache', 'nunjucks', 'php', 'smarty'].map(parser => ({
		parser,
		extension: parser,
		page: '<ul><p>a</p></ul>\n',
	})),
	{ parser: 'pug', extension: 'pug', page: 'ul: p a\n' },
];
const LITERAL = {
	parser: 'tagged-template-literal',
	extension: 'ts',
	page: 'export const page = html`<ul><p>a</p></ul>`;\n',
};

function caseOfTemplates(name: string, templates: typeof TEMPLATES, specs: readonly string[]): Case {
	const pages = templates.map(({ extension }) => `page.${extension}`);
	return {
		name,
		packages: ['markuplint', ...templates.map(({ parser }) => `@markuplint/${parser}-parser`), ...specs],
		files: Object.fromEntries(templates.map(({ page }, i) => [pages[i]!, page])),
		config: {
			extends: EXTENDS,
			parser: Object.fromEntries(
				templates.map(({ parser, extension }) => [String.raw`\.${extension}$`, `@markuplint/${parser}-parser`]),
			),
			specs: Object.fromEntries(specs.map(spec => [String.raw`\.alpine$`, spec])),
		},
		pages,
		violations: pages.map(page => `${page} permitted-contents 1`),
	};
}

/**
 * The projects: HTML with nothing but markuplint, each language with components by itself and all of them in one, the
 * other languages, and a workspace of a monorepo.
 *
 * Each page has a violation that is there only when the presets, the rules, the parser and the scan of the components are,
 * and nothing else that is one: without the specification of a language, there would be more.
 */
export const CASES: readonly Case[] = [
	{
		name: 'html',
		packages: ['markuplint'],
		files: { 'page.html': '<ul><p>a</p></ul>\n' },
		config: { extends: EXTENDS },
		pages: ['page.html'],
		violations: ['page.html permitted-contents 1'],
	},
	...LANGUAGES.map(language => caseOf(language.name, [language])),
	withMdx(caseOf('mdx', [JSX])),
	withMdx(caseOf('all', LANGUAGES)),
	caseOfTemplates('templates', TEMPLATES, ['@markuplint/alpine-spec']),
	caseOfTemplates('literal', [LITERAL], []),
	{
		...caseOfTemplates(
			'monorepo',
			TEMPLATES.filter(({ parser }) => parser === 'pug' || parser === 'alpine'),
			['@markuplint/alpine-spec'],
		),
		isWorkspace: true,
	},
];
