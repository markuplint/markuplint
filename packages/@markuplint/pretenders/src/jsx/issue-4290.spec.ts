import type { Pretender } from '@markuplint/ml-config';

import path from 'node:path';

import { describe, test, expect } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { jsxScanner } from './index.js';

const testDir = path.resolve(import.meta.dirname, '..', '..', 'test', 'fixtures');

/** Scans `source` as the content of `fileName`, which need not exist on disk. */
function scan(source: string, fileName = 'ClassComponent.tsx'): Promise<Pretender[]> {
	const filePath = path.resolve(testDir, fileName);
	return jsxScanner([filePath], { sources: new Map([[normalizePath(filePath), source]]) });
}

const named = (result: readonly Pretender[], selector: string) => result.filter(p => p.selector === selector);

const IMG = { element: 'img', attrs: [{ name: 'src', value: 'x.png' }], slots: null };

/**
 * A class that extends `Component` / `PureComponent` (or `React.` one) and has a `render` is a
 * component; what it renders is read from the returns of `render`, as for a function component.
 * It is decided by syntax, as the scanner does not type-check.
 */
describe('a class component', () => {
	test.each([
		['a named export', 'export class Cls extends Component { render() { return <img src="x.png" />; } }'],
		['`React.Component`', 'export class Cls extends React.Component { render() { return <img src="x.png" />; } }'],
		['`PureComponent`', 'export class Cls extends PureComponent { render() { return <img src="x.png" />; } }'],
		[
			'`React.PureComponent`',
			'export class Cls extends React.PureComponent { render() { return <img src="x.png" />; } }',
		],
		[
			'type arguments of the base class',
			'export class Cls extends Component<Props, State> { render() { return <img src="x.png" />; } }',
		],
		['a class that is not exported', 'class Cls extends Component { render() { return <img src="x.png" />; } }'],
		[
			'a `render` that is an arrow function property',
			'export class Cls extends Component { render = () => <img src="x.png" />; }',
		],
		[
			'a `render` with a block body that returns',
			'export class Cls extends Component { render() { const x = 1; return <img src="x.png" />; } }',
		],
		[
			'an overload signature of `render` before the implementation',
			'export class Cls extends Component { render(): JSX.Element; render() { return <img src="x.png" />; } }',
		],
		[
			'a `render` whose name is a string literal',
			'export class Cls extends Component { \'render\'() { return <img src="x.png" />; } }',
		],
		[
			'a `render` that is a function expression property',
			'export class Cls extends Component { render = function () { return <img src="x.png" />; }; }',
		],
		[
			'a `render` property that a type assertion wraps',
			'export class Cls extends Component { render = (() => <img src="x.png" />) as () => JSX.Element; }',
		],
		[
			'a decorated class',
			'@observer\nexport class Cls extends Component { render() { return <img src="x.png" />; } }',
		],
		[
			'a class expression assigned to a variable',
			'export const Cls = class extends Component { render() { return <img src="x.png" />; } };',
		],
		[
			'a named class expression assigned to a variable',
			'export const Cls = class Inner extends Component { render() { return <img src="x.png" />; } };',
		],
		[
			'a class that a call wraps',
			'export const Cls = connect(map)(class extends Component { render() { return <img src="x.png" />; } });',
		],
	])('is a component for %s', async (_, source) => {
		expect(named(await scan(source), 'Cls')).toMatchObject([{ as: IMG, localName: 'Cls' }]);
	});

	test('is a component through `export default Name`', async () => {
		const source =
			'class Pure extends PureComponent { render() { return <img src="x.png" />; } }\nexport default Pure;';
		expect(named(await scan(source), 'Pure')).toMatchObject([{ as: IMG, localName: 'Pure' }]);
	});

	test('is a component for a default export that has a name', async () => {
		const source =
			'export default class DefCls extends React.Component { render() { return <img src="x.png" />; } }';
		expect(named(await scan(source), 'DefCls')).toMatchObject([{ as: IMG, localName: 'DefCls' }]);
	});

	test('is named after its file for a default export without a name', async () => {
		const source = 'export default class extends Component { render() { return <img src="x.png" />; } }';
		expect(named(await scan(source, 'AnonClass.tsx'), 'AnonClass')).toMatchObject([
			{ as: IMG, localName: 'default' },
		]);
	});

	test('keeps a function component of the same file', async () => {
		const source = [
			'export const Fn = () => <img src="x.png" />;',
			'export class Cls extends Component { render() { return <img src="y.png" />; } }',
		].join('\n');
		const result = await scan(source);
		expect(named(result, 'Fn')).toMatchObject([{ as: { element: 'img' } }]);
		expect(named(result, 'Cls')).toMatchObject([
			{ as: { element: 'img', attrs: [{ name: 'src', value: 'y.png' }] } },
		]);
	});

	describe('what it renders', () => {
		test('the children of the component are the slot of `this.props.children`', async () => {
			const source =
				'export class Cls extends Component { render() { return <div>{this.props.children}</div>; } }';
			expect(named(await scan(source), 'Cls')).toMatchObject([{ as: { element: 'div', slots: true } }]);
		});

		test('an attribute that is a prop through `this.props` is the attribute the usage site writes', async () => {
			const source =
				'export class Cls extends Component { render() { return <button aria-label={this.props.label} />; } }';
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'button',
						attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } }],
						slots: null,
					},
				},
			]);
		});

		test('an attribute that is a prop destructured from `this.props` is the same', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		const { label: text } = this.props;',
				'		return <button aria-label={text} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'button',
						attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } }],
						slots: null,
					},
				},
			]);
		});

		test('an attribute that is a prop of another object stays dynamic', async () => {
			const source =
				'export class Cls extends Component { render() { return <button aria-label={other.props.label} />; } }';
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'button',
						attrs: [{ name: 'aria-label', value: { expression: 'other.props.label' } }],
					},
				},
			]);
		});

		test('an attribute of a prop with a default value stays dynamic', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				"		const { label = 'x' } = this.props;",
				'		return <button aria-label={label} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{ as: { element: 'button', attrs: [{ name: 'aria-label', value: { expression: 'label' } }] } },
			]);
		});

		test('a name that a nested function takes from its own `this.props` is not a prop of the component', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		const read = function () {',
				'			const { label } = this.props;',
				'			return label;',
				'		};',
				'		return <button aria-label={label} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{ as: { element: 'button', attrs: [{ name: 'aria-label', value: { expression: 'label' } }] } },
			]);
		});

		test('a name that an arrow function in `render` takes from `this.props` is not a prop outside the arrow function', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		const read = () => {',
				'			const { label } = this.props;',
				'			return label;',
				'		};',
				'		return <button aria-label={label} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{ as: { element: 'button', attrs: [{ name: 'aria-label', value: { expression: 'label' } }] } },
			]);
		});

		test('a name that a block declares from `this.props` is not a prop outside the block', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		if (a) {',
				'			const { label } = this.props;',
				'		}',
				'		return <div title={label} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{ as: { element: 'div', attrs: [{ name: 'title', value: { expression: 'label' } }] } },
			]);
		});

		test('a name that a block declares from `this.props` is a prop inside the block', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		if (a) {',
				'			const { label } = this.props;',
				'			return <div title={label} />;',
				'		}',
				'		return null;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'div',
						attrs: [{ name: 'title', value: { fromAttr: 'label', omitIfMissing: true } }],
					},
				},
			]);
		});

		test('a `var` that a block declares from `this.props` is not known to be the prop outside of the block', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		if (a) {',
				'			var { label } = this.props;',
				'		}',
				'		return <div title={label} />;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'div',
						attrs: [{ name: 'title', value: { expression: 'label' } }],
					},
				},
			]);
		});

		test.each([
			['the rest of a destructuring stays dynamic', 'const { a, ...rest } = this.props;', 'rest'],
			['a nested pattern stays dynamic', 'const { a: { b } } = this.props;', 'b'],
		])('%s', async (_, body, attr) => {
			const source = `export class Cls extends Component {\n	render() {\n		${body}\n		return <button aria-label={${attr}} />;\n	}\n}`;
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{ as: { element: 'button', attrs: [{ name: 'aria-label', value: { expression: attr } }] } },
			]);
		});

		test.each([
			['a string-literal property name', "const { 'data-x': dx } = this.props;", 'dx', 'data-x'],
			[
				'a name that `render` declares again in a block',
				'const { label } = this.props;\n{ const label = 1; }',
				'label',
				'label',
			],
			['an optional chain', '', 'this.props?.label', 'label'],
			['a type assertion on `this.props`', '', '(this.props as Props).label', 'label'],
		])('a prop through %s is the attribute the usage site writes', async (_, body, attr, prop) => {
			const source = `export class Cls extends Component {\n	render() {\n		${body}\n		return <button aria-label={${attr}} />;\n	}\n}`;
			expect(named(await scan(source), 'Cls')).toMatchObject([
				{
					as: {
						element: 'button',
						attrs: [{ name: 'aria-label', value: { fromAttr: prop, omitIfMissing: true } }],
					},
				},
			]);
		});

		test('`children` destructured from `this.props` is the slot, not an attribute', async () => {
			const source = [
				'export class Cls extends Component {',
				'	render() {',
				'		const { children } = this.props;',
				'		return <div>{children}</div>;',
				'	}',
				'}',
			].join('\n');
			expect(named(await scan(source), 'Cls')).toMatchObject([{ as: { element: 'div', slots: true } }]);
		});

		test('branches of `render` that are different elements give no pretender', async () => {
			const source =
				'export class Cls extends Component { render() { return this.props.a ? <img /> : <input />; } }';
			expect(named(await scan(source), 'Cls')).toStrictEqual([]);
		});
	});

	describe('is no component', () => {
		test.each([
			['a class that extends nothing', 'export class Cls { render() { return <img src="x.png" />; } }'],
			[
				'a class that extends a class of the project',
				'export class Cls extends BaseWidget { render() { return <img src="x.png" />; } }',
			],
			[
				'a class that extends another library’s `Component`',
				'export class Cls extends Preact.Component { render() { return <img src="x.png" />; } }',
			],
			[
				'a class that extends `Component` under another name',
				'import { Component as C } from \'react\';\nexport class Cls extends C { render() { return <img src="x.png" />; } }',
			],
			[
				'a class that extends a member of a namespace import of react',
				'import * as R from \'react\';\nexport class Cls extends R.Component { render() { return <img src="x.png" />; } }',
			],
			[
				'a `static render`',
				'export class Cls extends Component { static render() { return <img src="x.png" />; } }',
			],
			['a `render` that is only a signature', 'export class Cls extends Component { render(): JSX.Element; }'],
			['an abstract `render`', 'export abstract class Cls extends Component { abstract render(): JSX.Element; }'],
			[
				'a class without `render`',
				'export class Cls extends Component { view() { return <img src="x.png" />; } }',
			],
			[
				'a `render` that returns no element',
				"export class Cls extends Component { render() { return 'text'; } }",
			],
			['a `render` that returns nothing', 'export class Cls extends Component { render() {} }'],
			[
				'a class that is no component and holds a `styled` template',
				'export class Cls { static Box = styled.section`margin: 0;`; }',
			],
			[
				'a class that opts out with `@pretends null`',
				'/** @pretends null */\nexport class Cls extends Component { render() { return <img src="x.png" />; } }',
			],
		])('for %s', async (_, source) => {
			expect(named(await scan(source), 'Cls')).toStrictEqual([]);
		});
	});
});
