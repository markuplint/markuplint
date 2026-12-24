import { describe, expect, test } from 'vitest';

import ts from 'typescript';

import { analyzeScript, createTemplatePropResolver } from './analyze-script.js';

const locals = (framework: 'vue' | 'svelte' | 'astro', source: string) => [
	...analyzeScript(framework, source).locals.entries(),
];

describe('analyzeScript: Vue <script setup>', () => {
	test.each([
		['a list', 'const render = () => <ul><li>x</li></ul>'],
		['an arrow function in children', 'const render = () => <ul>{items.map(i => <li key={i}>{i}</li>)}</ul>'],
		['a fragment', 'const render = () => <><A /></>'],
	])('reads defineProps after JSX (%s) of a script with lang="tsx" (issue #4322)', (_, jsx) => {
		const props = analyzeScript('vue', `${jsx}\ndefineProps<{ label: string }>()`, ts.ScriptKind.TSX);
		expect([...props.locals.entries()]).toStrictEqual([['label', 'label']]);
	});

	test('reads the declarations that follow JSX in a script of the kind it is given, for `jsx` too', () => {
		const props = analyzeScript('vue', 'const r = () => <><A /></>\ndefineProps(["label"])', ts.ScriptKind.JSX);
		expect([...props.locals.entries()]).toStrictEqual([['label', 'label']]);
	});

	test('the array form of defineProps', () => {
		expect(locals('vue', "defineProps(['label', 'title'])")).toStrictEqual([
			['label', 'label'],
			['title', 'title'],
		]);
	});

	test('the object form of defineProps; a prop with a default is not trusted', () => {
		expect(
			locals('vue', 'defineProps({ label: String, size: { type: Number, default: 1 }, "data-x": String })'),
		).toStrictEqual([
			['label', 'label'],
			['data-x', 'data-x'],
		]);
	});

	test('the type literal form of defineProps', () => {
		expect(locals('vue', 'defineProps<{ label: string; size?: number }>()')).toStrictEqual([
			['label', 'label'],
			['size', 'size'],
		]);
	});

	test('a type that is not a literal says nothing about the names', () => {
		expect(locals('vue', 'defineProps<Props>()')).toStrictEqual([]);
	});

	test('withDefaults: a prop with a default is not trusted', () => {
		expect(
			locals('vue', 'withDefaults(defineProps<{ label?: string; size?: number }>(), { size: 1 })'),
		).toStrictEqual([['label', 'label']]);
	});

	test('the props object', () => {
		const analysis = analyzeScript('vue', "const props = defineProps(['label'])");
		expect([...analysis.objects]).toContain('props');
		expect([...analysis.locals]).toStrictEqual([['label', 'label']]);
	});

	test('destructured props: an alias is the prop of the original name, a default is not trusted, and the rest is a spread of props', () => {
		const analysis = analyzeScript(
			'vue',
			'const { label, size = 1, title: heading, ...rest } = defineProps<{ label: string; size?: number; title: string }>()',
		);
		expect([...analysis.locals]).toStrictEqual([
			['label', 'label'],
			['title', 'title'],
			['heading', 'title'],
		]);
		expect([...analysis.rests]).toContain('rest');
	});

	test('a name that the script declares again is not the prop', () => {
		expect(locals('vue', "defineProps(['label', 'title']); const label = ref('x')")).toStrictEqual([
			['title', 'title'],
		]);
	});

	test('an import declares a name too', () => {
		expect(locals('vue', "import label from './label'; defineProps(['label'])")).toStrictEqual([]);
	});

	test('a script that is missing says nothing', () => {
		expect(locals('vue', '')).toStrictEqual([]);
		// @ts-expect-error the source argument is intentionally omitted
		expect([...analyzeScript('vue').locals]).toStrictEqual([]);
	});

	test('a script that is not a script says nothing and does not throw', () => {
		expect(locals('vue', '<<<>>> {{{')).toStrictEqual([]);
	});
});

describe('analyzeScript: Svelte', () => {
	test('export let: a prop with an initial value is not trusted', () => {
		expect(locals('svelte', "export let label;\nexport let size = 1;\nexport let a, b = 'x';")).toStrictEqual([
			['label', 'label'],
			['a', 'a'],
		]);
	});

	test('$props(): destructured props and the rest', () => {
		const analysis = analyzeScript('svelte', 'let { label, size = 1, ...rest } = $props();');
		expect([...analysis.locals]).toStrictEqual([['label', 'label']]);
		expect([...analysis.rests]).toStrictEqual(expect.arrayContaining(['rest', '$$restProps', '$$props']));
	});

	test('$props() as an object', () => {
		const analysis = analyzeScript('svelte', 'let props = $props();');
		expect([...analysis.objects]).toStrictEqual(expect.arrayContaining(['props', '$$props']));
	});

	test('a typed destructuring', () => {
		expect(locals('svelte', 'let { label }: { label: string } = $props();')).toStrictEqual([['label', 'label']]);
	});
});

describe('analyzeScript: Astro', () => {
	test('Astro.props destructured: the rest is a spread of props', () => {
		const analysis = analyzeScript('astro', 'const { label, size = 1, ...rest } = Astro.props;');
		expect([...analysis.locals]).toStrictEqual([['label', 'label']]);
		expect([...analysis.rests]).toStrictEqual(expect.arrayContaining(['rest', 'Astro.props']));
	});

	test('Astro.props as an object', () => {
		const analysis = analyzeScript('astro', 'const props = Astro.props;');
		expect([...analysis.objects]).toStrictEqual(expect.arrayContaining(['props', 'Astro.props']));
	});
});

describe('analyzeScript: the props that a component declares and takes', () => {
	test.each([
		['nothing', 'const a = 1;', []],
		['an array', "defineProps(['a', 'b'])", ['a', 'b']],
		['an object, a prop with a default included', 'defineProps({ a: String, b: { default: 1 } })', ['a', 'b']],
		[
			'a type literal',
			'const props = withDefaults(defineProps<{ a: string; b?: string }>(), { b: 1 })',
			['a', 'b'],
		],
		['a type that is declared elsewhere', 'defineProps<Props>()', null],
		['a variable', 'defineProps(a)', null],
		['a spread in an array', "defineProps([...a, 'b'])", null],
		['a spread in an object', 'defineProps({ ...a, b: String })', null],
		['a model', 'const model = defineModel()', ['modelValue']],
		['a model with options', 'defineModel({ required: true })', ['modelValue']],
		[
			'a model with a name, beside props',
			"defineProps(['a']); const b = defineModel('b', { type: String })",
			['a', 'b'],
		],
		['a model that code names', 'defineModel(a)', null],
	])('Vue: %s', (_, source, declared) => {
		expect(analyzeScript('vue', source).declared).toStrictEqual(declared);
	});

	test('Vue: the name that a model is bound to is not the prop', () => {
		const { locals, names, others } = analyzeScript('vue', "const title = defineModel('title')");
		expect([[...locals.keys()], [...names.keys()], [...others]]).toStrictEqual([[], [], ['title']]);
	});

	test.each([
		['svelte', 'let { a, b: c = 1, ...rest } = $props()', 'rest', ['a', 'b']],
		['svelte', 'let { ...rest } = $props()', 'rest', []],
		['svelte', "let { 'data-a': a, ...rest } = $props()", 'rest', ['data-a']],
		['svelte', 'let { [a]: b, ...rest } = $props()', 'rest', null],
		['svelte', 'let rest = $props()', 'rest', undefined],
		['svelte', 'export let a; export let b = 1; let c; export { c as class };', '$$restProps', ['a', 'b', 'class']],
		['svelte', 'let a;', '$$restProps', []],
		['svelte', 'export let a;', '$$props', undefined],
		['astro', 'const { a, class: b, ...rest } = Astro.props', 'rest', ['a', 'class']],
		['astro', 'const { a } = Astro.props', 'Astro.props', undefined],
	] as const)('%s: %s leaves out of %s %j', (framework, source, rest, expected) => {
		const { rests, omitted } = analyzeScript(framework, source);
		expect(rests.has(rest)).toBe(true);
		expect(omitted.get(rest)).toStrictEqual(expected);
	});

	test('each name of a prop is told, with whether it has a default', () => {
		const { names } = analyzeScript('svelte', 'let { children, header: top = a } = $props();');
		expect([...names]).toStrictEqual([
			['children', { prop: 'children', hasDefault: false }],
			['top', { prop: 'header', hasDefault: true }],
		]);
	});

	test('a name that the script declares otherwise is no name of a prop', () => {
		const { names, others } = analyzeScript('svelte', 'let { a } = $props(); function a() {}');
		expect([[...names], [...others]]).toStrictEqual([[], ['a']]);
	});
});

describe('createTemplatePropResolver (template)', () => {
	const vue = createTemplatePropResolver(
		'vue',
		analyzeScript('vue', "const props = defineProps(['label', 'myLabel'])"),
	);
	const astro = createTemplatePropResolver('astro', analyzeScript('astro', 'const { label } = Astro.props;'));

	test('a name that is a prop', () => {
		expect(vue('label')).toBe('label');
		expect(astro('label')).toBe('label');
	});

	test('a property of the props object', () => {
		expect(vue('props.label')).toBe('label');
		expect(vue('$props.label')).toBe('label');
		expect(astro('Astro.props.label')).toBe('label');
	});

	test('whitespace around the expression is ignored', () => {
		expect(vue('  label ')).toBe('label');
	});

	test('anything that does more than name the prop is not one', () => {
		expect(vue("label ?? 'x'")).toBeUndefined();
		expect(vue('label.length')).toBeUndefined();
		expect(vue('props?.label')).toBeUndefined();
		expect(vue('other')).toBeUndefined();
		expect(vue('')).toBeUndefined();
		// @ts-expect-error the expression argument is intentionally omitted
		expect(vue()).toBeUndefined();
	});

	test('the children are not an attribute', () => {
		expect(vue('props.children')).toBeUndefined();
	});

	test('Vue camelizes the name of an attribute at the usage site, so a prop written in camelCase is matched there', () => {
		expect(vue('myLabel')).toBe('myLabel');
		expect(vue('props.myLabel')).toBe('myLabel');
	});
});
