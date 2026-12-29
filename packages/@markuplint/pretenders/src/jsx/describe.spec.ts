import type { OriginalNode, PretenderContent } from '@markuplint/ml-config';

import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { normalizePath } from '../import-resolver/resolve-module-file.js';

import { jsxScanner } from './index.js';

/** What the component `X` is, which is written as an expression, or as a declaration */
async function scan(code: string): Promise<unknown> {
	const file = path.resolve(import.meta.dirname, 'x.tsx');
	const declared = /^(?:class|function|const) /.test(code) ? code : `const X = ${code};`;
	const source = `import { Children } from 'react'; export ${declared}`;
	const pretenders = await jsxScanner([file], { sources: new Map([[normalizePath(file), source]]) });
	return pretenders.find(({ selector }) => selector === 'X')?.as;
}

type Case = readonly [code: string, as: OriginalNode];

const slot = { slot: true } as const;
const dynamic = { dynamic: true } as const;
const text = (content: string): PretenderContent => ({ text: content });
const b = (content: string): PretenderContent => ({ element: 'b', contents: [text(content)] });
const i = { element: 'i', contents: [] };
const key = [{ name: 'key', value: 'a' }];
const className = [{ name: 'className', value: 'b' }];
const html = {
	element: 'b',
	attrs: [{ name: 'dangerouslySetInnerHTML', value: { expression: 'x' } }],
	contents: [dynamic],
};

describe('the text that a component renders by itself', () => {
	test.each<Case>([
		['() => <p>a</p>', { element: 'p', slots: null, contents: [text('a')] }],
		['() => <p>\n\ta &amp; b\n\tc&nbsp;\n</p>', { element: 'p', slots: null, contents: [text('a & b c\u00A0')] }],
		['() => <p>a{" "}{\'b\'}{1}{`c`}{0x10}</p>', { element: 'p', slots: null, contents: [text('a b1c16')] }],
		['() => <p>{("a" as string)!}</p>', { element: 'p', slots: null, contents: [text('a')] }],
		[
			'({ children }) => <p>a{children}b</p>',
			{ element: 'p', slots: true, contents: [text('a'), slot, text('b')] },
		],
		['() => <><b>a</b>c</>', { element: '#fragment', slots: null, contents: [b('a'), text('c')] }],
		['() => <>a</>', { element: '#fragment', slots: null, contents: [text('a')] }],
	])('is as it is rendered: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['({ x }) => <p>{`a${x}b${1}`}</p>', { element: 'p', slots: null, contents: [text('a'), dynamic, text('b1')] }],
		['({ children }) => <p>{`a${children}`}</p>', { element: 'p', slots: true, contents: [text('a'), slot] }],
		['({ x }) => <p>{"a" + x + "b"}</p>', { element: 'p', slots: null, contents: [text('a'), dynamic, text('b')] }],
		['({ x }) => <p>{x + 1}</p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p>{t("a")}</p>', { element: 'p', slots: null, contents: [dynamic] }],
	])('is what is known of a string that code makes: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test('is none for a value that React renders nothing for, a comment and white space with a line break', async () => {
		expect(await scan('() => <p>\n\t{null}{undefined}{true}{false}\n\t{/* a */}\n</p>')).toStrictEqual({
			element: 'p',
			slots: null,
		});
	});
});

describe('the elements that a component renders by itself', () => {
	test.each<Case>([
		[
			'() => <button><span title="a"><img alt="b" /></span></button>',
			{
				element: 'button',
				slots: null,
				contents: [
					{
						element: 'span',
						attrs: [{ name: 'title', value: 'a' }],
						contents: [{ element: 'img', attrs: [{ name: 'alt', value: 'b' }] }],
					},
				],
			},
		],
		['() => <p><i /><i></i><br /></p>', { element: 'p', slots: null, contents: [i, i, { element: 'br' }] }],
		['() => <p><><i />a</></p>', { element: 'p', slots: null, contents: [i, text('a')] }],
		['() => <p><Fragment><i /></Fragment></p>', { element: 'p', slots: null, contents: [i] }],
		['() => <p><React.Fragment key="a"><i /></React.Fragment></p>', { element: 'p', slots: null, contents: [i] }],
		['() => <p><A.Provider value={1}><i /></A.Provider></p>', { element: 'p', slots: null, contents: [i] }],
		// A provider under another name, either of which says so
		['() => <p><Provider><i /></Provider></p>; const Provider = Q', { element: 'p', slots: null, contents: [i] }],
		['() => <p><P><i /></P></p>; const P = Q.Provider', { element: 'p', slots: null, contents: [i] }],
		['() => <Provider><i /></Provider>; const Provider = Q', { element: 'i', slots: null }],
		['() => <Provider><i /></Provider>; const Provider = "b"', { element: 'b', slots: null, contents: [i] }],
		[
			'() => <p>{[<i key="a" />, "a"]}</p>',
			{ element: 'p', slots: null, contents: [{ ...i, attrs: key }, text('a')] },
		],
		['() => <p>{<i />}</p>', { element: 'p', slots: null, contents: [i] }],
	])('are a tree: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		[
			'() => <React.Fragment><i />a</React.Fragment>',
			{ element: '#fragment', slots: null, contents: [i, text('a')] },
		],
		['() => <Fragment><i /></Fragment>', { element: 'i', slots: null }],
	])('are the roots of the component in a named fragment: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['() => <p><Icon /></p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p><Icon><i /></Icon></p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p>{xs.map(x => <i />)}</p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p>{a && <i />}</p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p>{a ? <i /> : <u />}</p>', { element: 'p', slots: null, contents: [dynamic] }],
		['() => <p><b dangerouslySetInnerHTML={x} /></p>', { element: 'p', slots: null, contents: [html] }],
		['() => <b dangerouslySetInnerHTML={x} />', { ...html, slots: null }],
	])('are not known for a component, for a condition or a loop, and for a source of HTML: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['() => <p>{a ? <i /> : <i />}</p>', { element: 'p', slots: null, contents: [i] }],
		[
			'() => <p>{a ? <hr {...x} /> : <hr id="a" />}</p>',
			{
				element: 'p',
				slots: null,
				contents: [{ element: 'hr', attrs: [{ name: 'id', value: dynamic }], dynamicAttrs: true }],
			},
		],
		[
			'() => <p>{a ? <b>a</b> : <b>c</b>}</p>',
			{ element: 'p', slots: null, contents: [{ element: 'b', contents: [dynamic] }] },
		],
		[
			'() => <p>{a ? <img alt="a" src="a" /> : <img alt="b" />}</p>',
			{
				element: 'p',
				slots: null,
				contents: [
					{
						element: 'img',
						attrs: [
							{ name: 'alt', value: dynamic },
							{ name: 'src', value: dynamic },
						],
					},
				],
			},
		],
	])('are what the branches of a condition have in common: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});
});

describe('the attributes of an element that a component renders by itself', () => {
	test.each<readonly [code: string, input: object]>([
		['props => <p><input {...props} /></p>', { inheritAttrs: true }],
		['({ id, ...rest }) => <p><input {...rest} /></p>', { inheritAttrs: true, omitInheritedAttrs: ['id'] }],
		['({ a }) => <p><input {...a} /></p>', { dynamicAttrs: true }],
		['props => <p><input {...props} {...a} /></p>', { inheritAttrs: true, dynamicAttrs: true }],
		[
			'class X extends React.Component { render() { return <p><input {...this.props} /></p>; } }',
			{ inheritAttrs: true },
		],
	])('are those that the component passes on, or not known, with a spread: %s', async (code, input) => {
		expect(await scan(code)).toStrictEqual({
			element: 'p',
			slots: null,
			contents: [{ element: 'input', ...input }],
		});
	});
});

describe('where a component renders the children given to it', () => {
	test.each<Case>([
		[
			'({ children }) => <div><h2>a</h2><p className="b">{children}</p>c</div>',
			{
				element: 'div',
				slots: [{ element: 'p', attrs: className }],
				contents: [
					{ element: 'h2', contents: [text('a')] },
					{ element: 'p', attrs: className, contents: [slot] },
					text('c'),
				],
			},
		],
		[
			'({ children }) => <div><section><i /><p>{children}</p></section></div>',
			{
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [{ element: 'section', contents: [i, { element: 'p', contents: [slot] }] }],
			},
		],
		[
			'({ children }) => <div>{children}<p>a{children}</p></div>',
			{
				element: 'div',
				slots: [
					{ element: 'div', contents: [slot, { element: 'p', contents: [text('a'), slot] }] },
					{ element: 'p', contents: [text('a'), slot] },
				],
				contents: [slot, { element: 'p', contents: [text('a'), slot] }],
			},
		],
		[
			'({ children }) => <><h2>a</h2><div>{children}</div></>',
			{
				element: '#fragment',
				slots: [{ element: 'div' }],
				contents: [
					{ element: 'h2', contents: [text('a')] },
					{ element: 'div', contents: [slot] },
				],
			},
		],
		[
			'({ children }) => <div><Box title="a"><i />{children}</Box></div>',
			{
				element: 'div',
				slots: [{ element: 'Box' }],
				contents: [{ element: 'Box', contents: [dynamic, i, slot] }],
			},
		],
		[
			'({ children }) => <Box><p>{children}</p></Box>',
			{ element: 'Box', slots: [{ element: 'p' }], contents: [{ element: 'p', contents: [slot] }] },
		],
	])('is told with what is around: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['props => <p>{props.children}</p>', { element: 'p', slots: true }],
		[
			'class X extends Component { render() { return <p>{this.props.children}</p>; } }',
			{ element: 'p', slots: true },
		],
		['({ children: content }) => <p>{content}</p>', { element: 'p', slots: true }],
		['props => { const { children: content } = props; return <p>{content}</p>; }', { element: 'p', slots: true }],
		['({ children }) => <p children={children} />', { element: 'p', slots: true }],
		['() => <p children="a" />', { element: 'p', slots: null, contents: [text('a')] }],
		['() => <p children="a &amp;\n b" />', { element: 'p', slots: null, contents: [text('a &\n b')] }],
		['() => <p children={"a &amp; b"} />', { element: 'p', slots: null, contents: [text('a &amp; b')] }],
		['({ children }) => <p children={children}>a</p>', { element: 'p', slots: null, contents: [text('a')] }],
		['({ children }) => <p>{render(children)}</p>', { element: 'p', slots: true }],
		['({ children }) => <p>{Children.toArray(children).filter(Boolean)}</p>', { element: 'p', slots: true }],
	])('is where its code refers to them: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['({ children }) => <p>{children ?? "a"}</p>', { element: 'p', slots: true, contents: [dynamic, slot] }],
		['({ children = "a" }) => <p>{children}</p>', { element: 'p', slots: true, contents: [dynamic, slot] }],
		['({ children = null }) => <p>{children}</p>', { element: 'p', slots: true }],
		['({ children }) => <p>{children || <i />}</p>', { element: 'p', slots: true, contents: [dynamic, slot] }],
		['({ children }) => <p>{a ? children : null}</p>', { element: 'p', slots: true }],
		['({ children }) => <p>{a && children}</p>', { element: 'p', slots: true }],
		[
			'({ children }) => <div>{children && <p>{children}</p>}</div>',
			{
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [{ element: 'p', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <div>{a ? children : <p>{children}</p>}</div>',
			{
				element: 'div',
				slots: [
					{ element: 'div', contents: [slot, { element: 'p', optional: true, contents: [slot] }] },
					{ element: 'p' },
				],
				contents: [slot, { element: 'p', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <div>{a ? <b>{children}</b> : <u>{children}</u>}</div>',
			{
				element: 'div',
				slots: [{ element: 'b' }, { element: 'u' }],
				contents: [
					{ element: 'b', optional: true, contents: [slot] },
					{ element: 'u', optional: true, contents: [slot] },
				],
			},
		],
		[
			'({ children }) => <div>{a ? <b>{children}</b> : <b><i />{children}</b>}</div>',
			{
				element: 'div',
				slots: [{ element: 'b', contents: [dynamic, slot] }],
				contents: [{ element: 'b', contents: [dynamic, slot] }],
			},
		],
		[
			'({ children }) => <div>{a ? <><i />{children}</> : <><i /><b>{children}</b></>}</div>',
			{
				element: 'div',
				slots: [
					{ element: 'div', contents: [dynamic, slot, { element: 'b', optional: true, contents: [slot] }] },
					{ element: 'b' },
				],
				contents: [dynamic, slot, { element: 'b', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <div>{a ? <p>{b && <b>{children}</b>}</p> : <p><b>{children}</b></p>}</div>',
			{
				element: 'div',
				slots: [{ element: 'b' }],
				contents: [{ element: 'p', contents: [{ element: 'b', optional: true, contents: [slot] }] }],
			},
		],
		// It is in every branch
		[
			'({ children }) => <div>{a ? <p>{children}</p> : <><p>{children}</p>c</>}</div>',
			{ element: 'div', slots: [{ element: 'p' }], contents: [dynamic, { element: 'p', contents: [slot] }] },
		],
	])('is in an element that a condition may leave out: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		[
			'({ children }) => <div>{(() => <p>{children}</p>)()}</div>',
			{ element: 'div', slots: [{ element: 'p' }], contents: [{ element: 'p', contents: [slot] }] },
		],
		[
			'({ children }) => <div>{(() => { if (a) { return <p>{children}</p>; } })()}</div>',
			{
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [{ element: 'p', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <div>{(function () { if (a) { return <p>{children}</p>; } return <i />; })()}</div>',
			{
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [dynamic, { element: 'p', optional: true, contents: [slot] }],
			},
		],
	])('is in what a function called where it is written returns: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		[
			'({ children }) => <div>{wrap(<p>{children}</p>)}</div>',
			{
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [dynamic, { element: 'p', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <div>{wrap(<p>{children}</p>, children)}</div>',
			{
				element: 'div',
				slots: [
					{ element: 'div', contents: [dynamic, { element: 'p', optional: true, contents: [slot] }, slot] },
					{ element: 'p' },
				],
				contents: [dynamic, { element: 'p', optional: true, contents: [slot] }, slot],
			},
		],
	])('is in an element that is given to a function, which may leave it out: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		[
			'({ children }) => <ul>{Children.map(children, c => <li>{c}</li>)}</ul>',
			{
				element: 'ul',
				slots: [{ element: 'li' }],
				contents: [{ element: 'li', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <ul>{children.map((c, i) => { return <li>{c}</li>; })}</ul>',
			{
				element: 'ul',
				slots: [{ element: 'li' }],
				contents: [{ element: 'li', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children }) => <ul>{Children.toArray(children).filter(Boolean).map(c => <li>{c}</li>)}</ul>',
			{
				element: 'ul',
				slots: [{ element: 'li' }],
				contents: [{ element: 'li', optional: true, contents: [slot] }],
			},
		],
		[
			'({ children, xs }) => <ul>{xs.map(x => <li>{x}{children}</li>)}</ul>',
			{
				element: 'ul',
				slots: [{ element: 'li', contents: [dynamic, slot] }],
				contents: [{ element: 'li', optional: true, contents: [dynamic, slot] }],
			},
		],
		[
			'({ children }) => <ul>{Children.map(children, c => cloneElement(c, { a }))}</ul>',
			{ element: 'ul', slots: true },
		],
		['({ children }) => <ul>{children.filter(c => c.type === A)}</ul>', { element: 'ul', slots: true }],
		[
			'({ children }) => <ul>{f(children, () => a, () => <li />)}</ul>',
			{ element: 'ul', slots: null, contents: [dynamic] },
		],
		[
			'({ children }) => <ul>{Children.map(children, c => <Item {...c.props} />)}</ul>',
			{ element: 'ul', slots: null, contents: [dynamic] },
		],
	])('is in what a function makes of each of them: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});
});

describe('the element that the children are in', () => {
	test('is told once when several branches of a condition have the same', async () => {
		const optional = (element: string) => ({ element, optional: true, contents: [slot] });
		expect(
			await scan(
				'({ a, children }) => <ul>{a ? <li>{children}</li> : b ? <b>{children}</b> : <li>{children}</li>}</ul>',
			),
		).toStrictEqual({
			element: 'ul',
			slots: [{ element: 'li' }, { element: 'b' }],
			contents: [optional('li'), optional('b')],
		});
	});

	test('has not all of the attributes when the component takes some for itself, which a slot cannot tell', async () => {
		expect(
			await scan('({ a, children, ...rest }) => <div><p {...rest}>{children}</p><b {...rest} /></div>'),
		).toStrictEqual({
			element: 'div',
			slots: [{ element: 'p', dynamicAttrs: true }],
			contents: [
				{ element: 'p', inheritAttrs: true, omitInheritedAttrs: ['a'], contents: [slot] },
				{ element: 'b', inheritAttrs: true, omitInheritedAttrs: ['a'], contents: [] },
			],
		});
	});
});

describe('a component that has an element only when nothing is given to it', () => {
	const passThrough: Case[1] = { element: '#fragment', slots: true, contents: [dynamic, slot] };

	test.each<Case>([
		['({ children }) => children ?? <p>a</p>', passThrough],
		['({ children }) => children || <p>a</p>', passThrough],
		['({ children }) => (children ? children : <p>a</p>)', passThrough],
		['({ children }) => <>{children ?? <p>a</p>}</>', passThrough],
		['function X({ children }) { if (children) { return children; } return <p>a</p>; }', passThrough],
		['props => props.children ?? <p>a</p>', passThrough],
		['({ children, a }) => children ?? (a ? <p>a</p> : <div>b</div>)', passThrough],
	])('does not hold what is given in that element: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['({ children, a }) => (a ? <p>{children}</p> : children)', { element: 'p', slots: true }],
		['({ children }) => (children ? <p>{children}</p> : null)', { element: 'p', slots: true }],
		['({ a }) => (a ? <p>a</p> : null)', { element: 'p', slots: null, contents: [text('a')] }],
		['({ a }) => a ?? <p>a</p>', { element: 'p', slots: null, contents: [text('a')] }],
	])('is the element when that holds what is given, or nothing does: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});
});

describe('the children given to a component that spreads its props', () => {
	test.each<Case>([
		['props => <p {...props} />', { element: 'p', slots: true, inheritAttrs: true }],
		['props => <p {...props}></p>', { element: 'p', slots: true, inheritAttrs: true }],
		['props => <p {...props}>{/* a */}</p>', { element: 'p', slots: true, inheritAttrs: true }],
		['forwardRef((props, ref) => <p {...props} />)', { element: 'p', slots: true, inheritAttrs: true }],
		[
			'({ id, ...rest }) => <p {...rest} />',
			{ element: 'p', slots: true, inheritAttrs: true, omitInheritedAttrs: ['id'] },
		],
		[
			'props => { const { id, ...rest } = props; return <p {...rest} />; }',
			{ element: 'p', slots: true, inheritAttrs: true, omitInheritedAttrs: ['id'] },
		],
		[
			'class X extends Component { render() { return <p {...this.props} />; } }',
			{ element: 'p', slots: true, inheritAttrs: true },
		],
		['props => <Box {...props} />', { element: 'Box', slots: true, inheritAttrs: true }],
		[
			'props => <p {...(a ? props : {})} />',
			{ element: 'p', slots: true, dynamicAttrs: true, contents: [dynamic, slot] },
		],
		[
			'props => <p {...{ ...props, id: "a" }} />',
			{ element: 'p', slots: true, inheritAttrs: true, attrs: [{ name: 'id', value: 'a' }] },
		],
		[
			'props => <p children="a" {...props} />',
			{ element: 'p', slots: true, inheritAttrs: true, contents: [dynamic, slot] },
		],
		[
			'props => <p><b {...props} /></p>',
			{
				element: 'p',
				slots: [{ element: 'b', inheritAttrs: true }],
				contents: [{ element: 'b', inheritAttrs: true, contents: [slot] }],
			},
		],
		[
			'props => <p><Box {...props} /></p>',
			{ element: 'p', slots: [{ element: 'Box' }], contents: [{ element: 'Box', contents: [dynamic, slot] }] },
		],
	])('are in the element that takes them: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		['props => <input {...props} />', { element: 'input', slots: null, inheritAttrs: true }],
		['({ children, ...rest }) => <p {...rest} />', { element: 'p', slots: null, inheritAttrs: true }],
		['props => <p {...props}>a</p>', { element: 'p', slots: null, inheritAttrs: true, contents: [text('a')] }],
		[
			'props => <p {...props} children="a" />',
			{ element: 'p', slots: null, inheritAttrs: true, contents: [text('a')] },
		],
		['() => <p {...{ id: "a" }} />', { element: 'p', slots: null, attrs: [{ name: 'id', value: 'a' }] }],
		['({ a }) => <p {...(a ? { "aria-label": a } : {})} />', { element: 'p', slots: null, dynamicAttrs: true }],
		['({ a }) => <p {...(a && { "aria-label": a })} />', { element: 'p', slots: null, dynamicAttrs: true }],
	])('are not rendered when the element has no children, or has others: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});

	test.each<Case>([
		[
			'() => { const p = useP(); return <p {...p} />; }',
			{ element: 'p', slots: null, dynamicAttrs: true, contents: [dynamic] },
		],
		['({ a }) => <p {...a} />', { element: 'p', slots: null, dynamicAttrs: true, contents: [dynamic] }],
		['() => <p {...{ children: a }} />', { element: 'p', slots: null, contents: [dynamic] }],
		[
			'props => <p {...props} {...a} />',
			{ element: 'p', slots: true, inheritAttrs: true, dynamicAttrs: true, contents: [dynamic, slot] },
		],
	])('are not known to be the only ones when another object may have some: %s', async (code, as) => {
		expect(await scan(code)).toStrictEqual(as);
	});
});
