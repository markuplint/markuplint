import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTestFile } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

const COMPONENTS = {
	Group: '<g fill="red"><path d="M0 0" /></g>',
	GroupSlot: '<g><slot /></g>',
	Gradient:
		'<linearGradient id="a" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="red" /></linearGradient>',
	Link: '<a href="/"><path d="M0 0" /></a>',
	Paragraph: '<p>a</p>',
};

const LANGUAGES = {
	svelte: {
		parser: '@markuplint/svelte-parser',
		specs: { '\\.svelte$': '@markuplint/svelte-spec' },
		component: (code: string) => code,
		app: (imports: string, code: string) => `<script>\n${imports}\n</script>\n${code}`,
	},
	vue: {
		parser: '@markuplint/vue-parser',
		specs: { '\\.vue$': '@markuplint/vue-spec' },
		component: (code: string) => `<template>${code}</template>`,
		app: (imports: string, code: string) => `<script setup>\n${imports}\n</script>\n<template>${code}</template>`,
	},
	astro: {
		parser: '@markuplint/astro-parser',
		specs: {},
		component: (code: string) => code,
		app: (imports: string, code: string) => `---\n${imports}\n---\n${code}`,
	},
	tsx: {
		parser: '@markuplint/jsx-parser',
		specs: { '\\.tsx$': '@markuplint/react-spec' },
		component: (code: string) =>
			`export default ({ children }) => ${code.replace('<slot />', '{children}').replace('stop-color', 'stopColor')};`,
		app: (imports: string, code: string) => `${imports}\nexport const App = () => ${code};`,
	},
} as const;

describe.each(Object.keys(LANGUAGES) as (keyof typeof LANGUAGES)[])(
	'pretenders.auto: a component whose root is an element of SVG (%s)',
	language => {
		const { parser, specs, component, app } = LANGUAGES[language];
		const imports = Object.keys(COMPONENTS)
			.map(name => `import ${name} from './${name}${language === 'tsx' ? '' : `.${language}`}';`)
			.join('\n');
		let directory: string;

		beforeEach(async () => {
			directory = await mkdtemp(path.join(os.tmpdir(), 'pretenders-auto-svg-root-'));
			for (const [name, code] of Object.entries(COMPONENTS)) {
				await writeFile(path.join(directory, `${name}.${language}`), component(code));
			}
		});

		afterEach(async () => {
			await rm(directory, { recursive: true, force: true });
		});

		async function lint(code: string) {
			const file = path.join(directory, `App.${language}`);
			await writeFile(file, app(imports, code));
			const { violations } = await mlTestFile(file, {
				parser: { [`\\.${language}$`]: parser },
				specs,
				pretenders: { auto: true },
				rules: {
					'permitted-contents': true,
					'no-unknown-attr': true,
					'no-invalid-attr-value': true,
					'case-sensitive-tag-name': true,
					'case-sensitive-attr-name': true,
				},
			});
			return violations.map(({ ruleId, message }) => `${ruleId}: ${message}`);
		}

		test.each([
			'<svg><Group /></svg>',
			'<svg><defs><Gradient /></defs></svg>',
			'<svg><Link /></svg>',
			'<svg><GroupSlot><path d="M0 0" /></GroupSlot></svg>',
			'<GroupSlot><path d="M0 0" /></GroupSlot>',
		])('%s is valid', async code => {
			expect(await lint(code)).toStrictEqual([]);
		});

		test.each([
			['<ul><Group /></ul>', 'g', 'ul'],
			['<svg><GroupSlot><div></div></GroupSlot></svg>', 'div', 'g'],
			['<ul><Paragraph /></ul>', 'p', 'ul'],
		])('%s is reported', async (code, child, parent) => {
			expect(await lint(code)).toStrictEqual([
				`permitted-contents: The "${child}" element is not allowed in the "${parent}" element in this context`,
			]);
		});
	},
);
