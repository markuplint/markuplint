import { describe, test, expect } from 'vitest';

import { MLEngine } from './api/index.js';
import { setGlobal } from './global-settings.js';
import { mlTest } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

async function execWithSelector(selector: string) {
	const engine = await MLEngine.fromCode('<div></div><span></span>', {
		name: 'a.html',
		noSearchConfig: true,
		config: {
			nodeRules: [
				{ selector, rules: { 'require-attr': 'title' } },
				{ selector: 'span', rules: { 'require-attr': 'title' } },
			],
		},
	});
	return engine.exec();
}

describe('nodeRules selector with an extended pseudo-class', () => {
	test('applies the rule to the elements :model() matches, after the config validation has parsed the selector', async () => {
		const { violations } = await mlTest('<a href="/">link</a><a>placeholder</a>', {
			nodeRules: [
				{
					selector: ':model(interactive)',
					rules: {
						'require-attr': 'title',
					},
				},
			],
		});
		expect(violations.map(v => [v.ruleId, v.line, v.col, v.raw])).toStrictEqual([
			['require-attr', 1, 1, '<a href="/">'],
		]);
	});
});

describe('nodeRules selector with `:has()`, for a component that stands for a `template`', () => {
	test.each([
		[[]],
		// These match nothing. To know that, each looks for what the `template` has
		[[':has(b)']],
		[['template:has(audio)']],
	])('applies whatever the other nodeRules look for: %j', async others => {
		const { violations } = await mlTest('<x-tree><audio></audio></x-tree>', {
			pretenders: [{ selector: 'x-tree', as: 'template' }],
			nodeRules: [
				...others.map(selector => ({ selector, rules: { 'require-attr': 'lang' } })),
				{ selector: 'x-tree:has(audio)', rules: { 'require-attr': 'title' } },
			],
		});
		expect(violations.map(v => [v.ruleId, v.line, v.col, v.message])).toStrictEqual([
			['require-attr', 1, 1, 'The "template" element expects the "title" attribute'],
		]);
	});
});

describe('nodeRules selector that the selector engine does not support', () => {
	test.each([
		'div || span',
		'div:hover',
		'div:lang(en)',
		'div:nth-child(2)',
		'div:nth-last-child(2)',
		':not(div:hover)',
		':display-size(> a)',
		':aria(foo)',
		':role(button|9.9)',
		':model(foo)',
	])('%s is reported as the parse-error of the configuration', async selector => {
		const result = await execWithSelector(selector);
		expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
		expect(result?.violations[0]?.message).toContain('in the configuration');
	});

	test('a selector the engine does not support is reported for a document that has no element it would meet', async () => {
		const engine = await MLEngine.fromCode('<span></span>', {
			name: 'a.html',
			noSearchConfig: true,
			config: { nodeRules: [{ selector: 'td:hover', rules: { 'require-attr': 'title' } }] },
		});
		const result = await engine.exec();
		expect(result?.violations.map(v => v.ruleId)).toStrictEqual(['parse-error']);
	});

	test('an unparsable selector of a pretender is reported as the parse-error of the configuration when it meets an element', async () => {
		const engine = await MLEngine.fromCode('<x-foo></x-foo>', {
			name: 'a.html',
			noSearchConfig: true,
			config: { pretenders: [{ selector: 'div[', as: { element: 'div' } }] },
		});
		const result = await engine.exec();
		expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
		expect(result?.violations[0]?.message).toContain('in the configuration');
	});

	test('an unparsable selector of a pretender that has a file names that file', async () => {
		const engine = await MLEngine.fromCode('<x-foo></x-foo>', {
			name: 'a.html',
			noSearchConfig: true,
			config: { pretenders: [{ selector: 'div[', as: { element: 'div' }, filePath: 'src/Foo.tsx:3:1' }] },
		});
		const result = await engine.exec();
		expect(result?.violations.map(v => v.ruleId)).toStrictEqual(['parse-error']);
		// The merge of the configuration resolves a relative `filePath` against the working directory
		expect(result?.violations[0]?.message).toMatch(/ in \S*src[/\\]Foo\.tsx:3:1$/);
	});

	test('an unparsable selector of a pretender is reported by the check of the configuration when no element meets it', async () => {
		const engine = await MLEngine.fromCode('<div></div>', {
			name: 'a.html',
			noSearchConfig: true,
			config: { pretenders: [{ selector: 'div[', as: { element: 'div' } }] },
		});
		const result = await engine.exec();
		expect(result?.violations.map(v => v.ruleId)).toStrictEqual(['config-error']);
		expect(result?.violations[0]?.message).toContain('Invalid selector: "div["');
	});

	test.each(['& div', ':is(&)'])(
		'%s is reported as the parse-error of the configuration, as an unparsable selector is',
		async selector => {
			const result = await execWithSelector(selector);
			expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
			expect(result?.violations[0]?.message).toContain('in the configuration');
		},
	);

	test.each([
		':first-child(2)',
		':scope(x)',
		':root(x)',
		':not()',
		':has(,div)',
		':aria(has, name)',
		':model(flow, phrasing)',
		':role(buton)',
		':role(button, link)',
		':role(widget)',
	])(
		'%s, an argument that the pseudo-class does not accept, is reported as the parse-error of the configuration',
		async selector => {
			const result = await execWithSelector(selector);
			expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
			expect(result?.violations[0]?.message).toContain('in the configuration');
		},
	);

	test.each(['.a,, .b', 'p >', ':not(> p)', 'div*', ':has(:has(p))', 'foo|div > ul', '[foo|id]'])(
		'%s, which is not valid, is reported as the parse-error of the configuration, whatever the document has',
		async selector => {
			const result = await execWithSelector(selector);
			expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
			expect(result?.violations[0]?.message).toContain('in the configuration');
		},
	);

	test('an unparsable selector is reported the same way, so the file is not linted with the rest of nodeRules', async () => {
		const result = await execWithSelector('div[');
		expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
		expect(result?.violations[0]?.message).toContain('in the configuration');
	});
});

describe('nodeRules selector with :heading()', () => {
	test('does not apply the rule to the headings of a fragment, whose level the usage site may change', async () => {
		const { violations } = await mlTest('<h2>a</h2><section headingoffset="1"><h1>b</h1></section><h1>c</h1>', {
			nodeRules: [{ selector: ':heading(2)', rules: { 'require-attr': 'title' } }],
		});
		expect(violations.map(v => [v.ruleId, v.line, v.col, v.raw])).toStrictEqual([]);
	});

	test('applies the rule to the headings of the level that headingoffset gives in a document', async () => {
		const { violations } = await mlTest(
			'<!doctype html><html><body><h2>a</h2><section headingoffset="1"><h1>b</h1></section><h1>c</h1></body></html>',
			{
				nodeRules: [{ selector: ':heading(2)', rules: { 'require-attr': 'title' } }],
			},
		);
		expect(violations.map(v => [v.ruleId, v.line, v.col, v.raw])).toStrictEqual([
			['require-attr', 1, 28, '<h2>'],
			['require-attr', 1, 65, '<h1>'],
		]);
	});

	test('does not take a level for a heading under a headingoffset that is known only at run time, nor for one of a fragment', async () => {
		const engine = await MLEngine.fromCode(
			'const A = () => <><h3>a</h3><section headingoffset={n}><h3>b</h3></section></>;',
			{
				name: 'a.jsx',
				noSearchConfig: true,
				config: {
					parser: { '.*': '@markuplint/jsx-parser' },
					nodeRules: [{ selector: ':heading(3)', rules: { 'require-attr': 'title' } }],
				},
			},
		);
		const result = await engine.exec();
		expect(result?.violations.map(v => [v.ruleId, v.line, v.col, v.raw])).toStrictEqual([]);
	});

	test.each([
		{
			name: 'a heading of a fragment, whose usage site may have an offset',
			code: 'const A = () => <h2>a</h2>;',
			selector: ':heading(2)',
			expected: [],
		},
		{
			name: 'a heading of a fragment when every level it may have is listed',
			code: 'const A = () => <h2>a</h2>;',
			selector: ':heading(2, 3, 4, 5, 6, 7, 8, 9)',
			expected: [['require-attr', 1, 17, '<h2>']],
		},
		{
			name: 'a heading under a spread attribute, which may give an offset',
			code: 'const A = () => <section {...p}><h2>a</h2></section>;',
			selector: ':heading(2)',
			expected: [],
		},
		{
			name: 'a heading under a component that no pretender resolved',
			code: 'const A = () => <Section><h2>a</h2></Section>;',
			selector: ':heading(2)',
			expected: [],
		},
	])('does not take a level for $name', async ({ code, selector, expected }) => {
		const engine = await MLEngine.fromCode(code, {
			name: 'a.jsx',
			noSearchConfig: true,
			config: {
				parser: { '.*': '@markuplint/jsx-parser' },
				nodeRules: [{ selector, rules: { 'require-attr': 'title' } }],
			},
		});
		const result = await engine.exec();
		expect(result?.violations.map(v => [v.ruleId, v.line, v.col, v.raw])).toStrictEqual(expected);
	});

	test('an argument that is not a list of integers is reported as the parse-error of the configuration', async () => {
		const result = await execWithSelector(':heading(a)');
		expect(result?.violations.map(v => [v.ruleId, v.severity])).toStrictEqual([['parse-error', 'error']]);
		expect(result?.violations[0]?.message).toContain('in the configuration');
	});
});

describe('a selector in the options of a rule that is not valid', () => {
	test.each([
		['require-element', ['.a,']],
		['no-restricted-element', ['div[']],
		['permitted-contents', [{ tag: 'x-a', contents: [{ require: 'p >' }] }]],
	])('is reported as a config-error that names %s, and the other rules go on', async (rule, value) => {
		const { violations } = await mlTest('<x-a title="t"><p></p></x-a>', {
			// It does not turn off what is no parse error
			severity: { parseError: 'off' },
			rules: { [rule]: value, 'require-attr': 'title' },
		});
		const errors = violations.filter(v => v.ruleId === 'config-error');
		expect(errors.map(v => v.severity)).toStrictEqual(['error']);
		expect(errors[0]?.message).toMatch(new RegExp(`^Invalid selector: .+ in the "${rule}" rule$`));
		expect(violations.filter(v => v.ruleId !== 'config-error').map(v => [v.ruleId, v.raw])).toStrictEqual([
			['require-attr', '<p>'],
		]);
	});
});

describe('nodeRules selector for an element that the output does not have', () => {
	test.each([
		['ul:has(template)', ['<ul>']],
		['li + template', ['<template v-if="a">']],
		['template + p', ['<p>']],
		['template:has(~ p)', ['<template v-if="b">']],
	])('applies in both directions of a selector: %s', async (selector, expected) => {
		const { violations } = await mlTest(
			'<template><ul><li></li><template v-if="a"><b></b></template></ul><template v-if="b"><i></i></template><p></p></template>',
			{
				parser: { '.*': '@markuplint/vue-parser' },
				specs: { '.*': '@markuplint/vue-spec' },
				nodeRules: [{ selector, rules: { 'require-attr': 'title' } }],
			},
		);
		expect(violations.map(({ ruleId, raw }) => [ruleId, raw])).toStrictEqual(
			expected.map(raw => ['require-attr', raw]),
		);
	});
});
