import type { CreateTestOptions } from '@markuplint/ml-core';

import { parser as jsxParser } from '@markuplint/jsx-parser';
import { createTestDocument, dummySchemas } from '@markuplint/ml-core';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { getShownContent } from './shown-content.js';
import { addMark, readCodeBlock, readContainer, readItem, readMark } from './structure.js';

const pretenders: CreateTestOptions['pretenders'] = [
	{ selector: 'Link', as: 'a' },
	{ selector: 'Forwards', as: { element: 'a', inheritAttrs: true } },
	{ selector: 'Omits', as: { element: 'a', inheritAttrs: true, omitInheritedAttrs: ['href'] } },
	{ selector: 'Renames', as: { element: 'a', attrs: [{ name: 'href', value: { fromAttr: 'to' } }] } },
	{ selector: 'Fixed', as: { element: 'a', attrs: [{ name: 'href', value: '/fixed' }] } },
	{ selector: 'Item', as: { element: 'li', inheritAttrs: true } },
	{ selector: 'Pre', as: { element: 'pre', contents: [{ slot: true }] } },
	{ selector: 'WithMore', as: { element: 'pre', contents: [{ slot: true }, { dynamic: true }] } },
];

/** The first element with the name. */
function find(name: string, source: string, options?: CreateTestOptions) {
	const element = createTestDocument(source, options).querySelector(name);
	if (!element) {
		throw new Error(`No element is a ${name}: ${source}`);
	}
	return element;
}

const findInJSX = (name: string, source: string) =>
	find(name, `const a = ${source};`, { parser: jsxParser, pretenders });

describe('readMark', () => {
	test.each([
		['em', { type: 'emphasis' }],
		['strong', { type: 'strong' }],
		['code', { type: 'code' }],
		['del', { type: 'deletion' }],
		['s', { type: 'deletion' }],
		['b', null],
		['ins', null],
		['mark', null],
		['q', null],
	])('%s', (name, mark) => {
		expect(readMark(find(name, `<p><${name}>一</${name}></p>`))).toStrictEqual(mark);
	});

	test.each([
		['<a href="/a?b=1&amp;c=2">一</a>', { type: 'link', url: '/a?b=1&c=2' }],
		['<a href="#a" title="二&amp;三">一</a>', { type: 'link', url: '#a', title: '二&三' }],
		['<a href="">一</a>', { type: 'link', url: '' }],
		['<a href>一</a>', { type: 'link', url: '' }],
		['<a>一</a>', null],
		['<a name="b">一</a>', null],
	])('%s', (source, mark) => {
		expect(readMark(find('a', source))).toStrictEqual(mark);
	});

	test.each([
		['<a href={"/a"}>一</a>', { type: 'link', url: '/a' }],
		['<a href={null}>一</a>', null],
		['<a href={b}>一</a>', 'unknown'],
		['<a href={c ? "/a" : "/b"}>一</a>', 'unknown'],
		['<a {...b}>一</a>', 'unknown'],
		['<a href="/a" {...b}>一</a>', 'unknown'],
		['<a href="/a" title={b}>一</a>', { type: 'link', url: '/a' }],
		// The last one of two is the one that counts
		['<a {...b} href="/a">一</a>', { type: 'link', url: '/a' }],
	])('%s in JSX', (source, mark) => {
		expect(readMark(findInJSX('a', source))).toStrictEqual(mark);
	});

	test.each([
		['<Link href="/a">一</Link>', 'unknown'],
		['<Forwards href="/a">一</Forwards>', { type: 'link', url: '/a' }],
		['<Forwards href={b}>一</Forwards>', 'unknown'],
		['<Forwards to="/a">一</Forwards>', 'unknown'],
		['<Omits href="/a">一</Omits>', 'unknown'],
		['<Renames to="/a">一</Renames>', { type: 'link', url: '/a' }],
		['<Renames to={b}>一</Renames>', 'unknown'],
		['<Renames>一</Renames>', 'unknown'],
		['<Fixed>一</Fixed>', { type: 'link', url: '/fixed' }],
	])('%s, a component that renders a link', (source, mark) => {
		expect(readMark(findInJSX('a', source))).toStrictEqual(mark);
	});
});

describe('addMark', () => {
	const link = addMark({ type: 'link', url: '/' }, null);
	const code = addMark({ type: 'code' }, link);

	test('puts a mark in another one', () => {
		expect(link).toStrictEqual({ type: 'link', url: '/', isInLink: true, outer: null, depth: 1 });
		expect(code).toStrictEqual({ type: 'code', isInLink: true, outer: link, depth: 2 });
	});

	test('has nothing in a code', () => {
		expect(addMark({ type: 'strong' }, code)).toBe(code);
	});

	test('has no link in a link', () => {
		const strong = addMark({ type: 'strong' }, link);
		expect(addMark({ type: 'link', url: '/b' }, strong)).toBe(strong);
	});
});

describe('readContainer', () => {
	test.each([
		['ul', '<ul><li>一</ul>', { isOrdered: false }],
		['menu', '<menu><li>一</menu>', { isOrdered: false }],
		['ol', '<ol><li>一</ol>', { isOrdered: true, start: 1 }],
		['ol', '<ol></ol>', { isOrdered: true, start: 1 }],
		['ol', '<ol start="3"><li>一</ol>', { isOrdered: true, start: 3 }],
		['ol', '<ol start="-3"><li>一</ol>', { isOrdered: true, start: -3 }],
		['ol', '<ol start=" 3a"><li>一</ol>', { isOrdered: true, start: 3 }],
		['ol', '<ol start="a"><li>一</ol>', { isOrdered: true, start: 1 }],
		['ol', '<ol reversed start="3"><li>一</ol>', { isOrdered: true, start: 3 }],
		['ol', '<ol reversed><li>一</ol>', { isOrdered: true }],
	])('%s: %s', (name, source, list) => {
		expect(readContainer(find(name, source), null)).toStrictEqual({ type: 'list', ...list, outer: null, depth: 1 });
	});

	test.each([
		['<ol start={a}><li>一</li></ol>'],
		['<ol {...a}><li>一</li></ol>'],
		['<ol reversed={a}><li>一</li></ol>'],
	])('%s: the number is not told', source => {
		expect(readContainer(findInJSX('ol', source), null)).not.toHaveProperty('start');
	});

	test('a list or a quotation directly in a list is not in it', () => {
		const list = readContainer(find('ul', '<ul></ul>'), null);
		expect(readContainer(find('ul', '<ul></ul>'), list)?.outer).toBeNull();
		expect(readContainer(find('ol', '<ol></ol>'), list)?.outer).toBeNull();
		expect(readContainer(find('blockquote', '<blockquote></blockquote>'), list)?.outer).toBeNull();
	});

	test('another element is none', () => {
		const list = readContainer(find('ul', '<ul></ul>'), null);
		expect(readContainer(find('div', '<div></div>'), list)).toBe(list);
	});
});

describe('readItem', () => {
	/** The first item of a list, as it is read when it is known to be the first. */
	const readFirst = (listElement: ReturnType<typeof find>, isFirst = true) => {
		const list = readContainer(listElement, null);
		const item = listElement.querySelector('li');
		if (!list || !item) {
			throw new Error('No list, or no item in it');
		}
		return { list, item: readItem(item, list, isFirst) };
	};

	test.each([
		['<ol><li>一</ol>', 1],
		['<ol start="3"><li>一</ol>', 3],
		['<ol start="3"><li value="5">一</ol>', 5],
		['<ol start="3"><li value="-5">一</ol>', -5],
		['<ol start="3"><li value="a">一</ol>', 3],
		['<ol reversed><li value="5">一</ol>', 5],
	])('%s: the first item has the number %d', (source, number) => {
		const { list, item } = readFirst(find('ol', source));
		expect(item).toStrictEqual({ type: 'item', number, outer: list, depth: 2 });
	});

	test.each([
		['ul', '<ul><li value={5}>一</li></ul>'],
		['ol', '<ol reversed><li>一</li></ol>'],
		['ol', '<ol start={a}><li>一</li></ol>'],
		['ol', '<ol start={3}><li value={a}>一</li></ol>'],
		['ol', '<ol start={3}><li {...a}>一</li></ol>'],
		// No number of JavaScript is the one that it says
		['ol', '<ol start="99999999999999999999999"><li>一</li></ol>'],
		['ol', '<ol><li value="99999999999999999999999">一</li></ol>'],
	])('%s: %s: it has none, or one that is not told', (name, source) => {
		const { list, item } = readFirst(findInJSX(name, source));
		expect(item).toStrictEqual({ type: 'item', outer: list, depth: 2 });
	});

	test('one that is not known to be the first has none', () => {
		const { item } = readFirst(find('ol', '<ol><li value="5">一</ol>'), false);
		expect(item).not.toHaveProperty('number');
	});
});

describe('readCodeBlock', () => {
	test.each([
		['<pre><code>a</code></pre>', {}],
		['<pre>\n<code>a</code>\n<!-- comment --></pre>', {}],
		['<pre><code class="language-js">a</code></pre>', { language: 'js' }],
		['<pre><code class="hljs language-c++ b">a</code></pre>', { language: 'c++' }],
		['<pre><code class="a-language-js">a</code></pre>', {}],
		['<pre>a</pre>', null],
		['<pre>a <code>b</code></pre>', null],
		['<pre><code>a</code><code>b</code></pre>', null],
		['<pre><samp>a</samp></pre>', null],
		['<pre></pre>', null],
	])('%s', (source, code) => {
		expect(readCodeBlock(getShownContent(find('pre', source)))).toStrictEqual(code);
	});

	test.each([
		['<pre><code className={a}>a</code></pre>', {}],
		['<pre><code className="language-js" {...a}>a</code></pre>', {}],
		['<pre>{a}<code>a</code></pre>', null],
		['<pre>{a && <code>a</code>}</pre>', null],
		['<Pre><code>a</code></Pre>', {}],
		['<WithMore><code>a</code></WithMore>', null],
	])('%s in JSX', (source, code) => {
		expect(readCodeBlock(getShownContent(findInJSX('pre', source)))).toStrictEqual(code);
	});

	test('the name that React has for the class is read when the specification of React is there', async () => {
		const { default: react } = await import('@markuplint/react-spec');
		const [html] = dummySchemas();
		const source = 'const a = <pre><code className="language-js">a</code></pre>;';
		const pre = find('pre', source, { parser: jsxParser, specs: schemaToSpec([html, react]) });
		expect(readCodeBlock(getShownContent(pre))).toStrictEqual({ language: 'js' });
	});
});
