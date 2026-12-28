import type { MLParser } from '@markuplint/ml-ast';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import spec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

async function jsxParser(): Promise<MLParser> {
	return (await import('@markuplint/jsx-parser')).parser;
}

async function root(code: string) {
	return createTestDocument(code, { parser: await jsxParser() }).querySelector('div');
}

/**
 * A component that no pretender resolved renders something that is not known: its attributes tell nothing
 * of it, whether they are written as code (`size={size}`), as a literal (`size={16}`) or as a string
 * (`size="16"`). So an element that has one among its descendants may have content and attributes that
 * change, for the rules that ask about the descendants (`hasMutableChildren(true)`).
 */
describe('MLElement#hasMutableChildren(true) and a component that no pretender resolved', () => {
	test.each([
		['<div><Icon /></div>'],
		['<div><Icon size="16" /></div>'],
		['<div><Icon size={16} /></div>'],
		['<div><Icon size={size} /></div>'],
		['<div><span><Icon /></span></div>'],
		['<div><span></span><Icon /></div>'],
		['<div><Foo.Bar /></div>'],
	])('%s is mutable', async code => {
		expect((await root(code))?.hasMutableChildren(true)).toBe(true);
	});

	test.each([['<div></div>'], ['<div>text</div>'], ['<div><span></span></div>'], ['<div><x-el></x-el></div>']])(
		'%s is not',
		async code => {
			expect((await root(code))?.hasMutableChildren(true)).toBe(false);
		},
	);

	test('is asked only when the caller asks about the descendants', async () => {
		// `permitted-contents` and the others do not ask, and a component is checked by their own rules
		expect((await root('<div><Icon /></div>'))?.hasMutableChildren()).toBe(false);
		expect((await root('<div><Icon /></div>'))?.hasMutableChildren(false)).toBe(false);
	});

	test('a component that a pretender resolved is the element that it renders', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: { element: 'span', contents: [{ element: 'svg' }] } }],
		});
		expect(document.querySelector('div')?.hasMutableChildren(true)).toBe(false);
	});

	test('a pretender that renders content that is not known does not make the usage site mutable, the rules read the content', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: { element: 'span', contents: [{ dynamic: true }] } }],
		});
		// `hasMutableChildren` is about the usage site: what the pretender renders is read by `hasUnknownContent` and `MLElement#referencedTextMayBeUnknown`
		expect(document.querySelector('div')?.hasMutableChildren(true)).toBe(false);
	});

	test('a pretender whose target is itself a component renders something that is not known', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: 'Foo.Bar' }],
		});
		expect(document.querySelector('div')?.hasMutableChildren(true)).toBe(true);
	});
});

describe('MLElement#isUnresolvedComponent', () => {
	test.each([['<Icon />'], ['<Icon size={size} />'], ['<Foo.Bar />']])('%s is one', async code => {
		const document = createTestDocument(`<div>${code}</div>`, { parser: await jsxParser() });
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(true);
	});

	test.each([['<div />'], ['<span></span>'], ['<x-el></x-el>']])('%s is not', async code => {
		const document = createTestDocument(`<div>${code}</div>`, { parser: await jsxParser() });
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(false);
	});

	test('a component that a pretender resolved is not', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: 'span' }],
		});
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(false);
	});

	test('a component in a Vue template is one', async () => {
		const document = createTestDocument('<template><div><Icon /></div></template>', {
			parser: (await import('@markuplint/vue-parser')).parser,
		});
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(true);
	});

	test('a component that a pretender makes stand for a web component is not', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: 'x-icon' }],
		});
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(false);
	});

	test('a component that a pretender makes stand for another component is one', async () => {
		const document = createTestDocument('<div><Icon /></div>', {
			parser: await jsxParser(),
			pretenders: [{ selector: 'Icon', as: 'Foo.Bar' }],
		});
		expect(document.querySelector('div')?.firstElementChild?.isUnresolvedComponent()).toBe(true);
	});
});

describe('MLElement#hasMutableChildren and a slot', () => {
	test('counts every slot by default', () => {
		const doc = createTestDocument('<div><span><slot></slot></span></div>');
		expect(doc.querySelector('div')?.hasMutableChildren()).toBe(true);
	});

	test('counts only the slots that the predicate says', () => {
		const doc = createTestDocument('<div><span><slot></slot></span></div>');
		const div = doc.querySelector('div');
		expect(div?.hasMutableChildren(true, () => false)).toBe(false);
		expect(div?.hasMutableChildren(true, slot => slot.localName === 'slot')).toBe(true);
	});
});

describe('MLElement#hasMutableChildren and code', () => {
	test.each([
		['<div>{"a"}</div>', false],
		['<div>{""}</div>', false],
		['<div>{null}</div>', false],
		['<div>{a}</div>', true],
		['<div>{a ? "b" : c}</div>', true],
	])('%s: %s, as the code tells its text or not', async (code, mutable) => {
		expect((await root(code))?.hasMutableChildren()).toBe(mutable);
	});

	test('counts only the code that the predicate says', async () => {
		const div = await root('<div>{a}</div>');
		expect(div?.hasMutableChildren(false, undefined, () => false)).toBe(false);
		expect(div?.hasMutableChildren(false, undefined, block => block.raw === '{a}')).toBe(true);
	});
});

describe('MLElement#hasMutableAttributes', () => {
	const specsOf = (framework: ExtendedSpec) => schemaToSpec([spec as unknown as MLMLSpec, framework]);
	const jsx = async () => ({ parser: await jsxParser() });
	const svelte = async () => ({
		parser: (await import('@markuplint/svelte-parser')).parser as MLParser,
		specs: specsOf((await import('@markuplint/svelte-spec')).default),
	});
	const vue = async () => ({
		parser: (await import('@markuplint/vue-parser')).parser as MLParser,
		specs: specsOf((await import('@markuplint/vue-spec')).default),
	});

	test.each([
		[jsx, '<div onClick={a} />', false],
		[svelte, '<div onclick={a} on:click={b}></div>', false],
		[vue, '<template><div @click="a" v-on:click="b" /></template>', false],
		[vue, '<template><div v-if="a" /></template>', false],
		[vue, '<template><div v-for="a in b" /></template>', false],
		[jsx, '<div title={a} />', true],
		[svelte, '<div bind:title={a}></div>', true],
		[vue, '<template><div :title="a" /></template>', true],
		[vue, '<template><div v-custom="a" /></template>', true],
		[jsx, '<div {...a} />', true],
	])('an event, a condition or a loop is no property that changes: %#: %s', async (language, code, mutable) => {
		const document = createTestDocument(code, await language());
		expect(document.querySelector('div')?.hasMutableAttributes()).toBe(mutable);
	});
});

describe('MLElement#hasMutableChildren and an element whose children are not read', () => {
	const isRead = (el: { readonly localName: string }) => el.localName !== 'video';
	const isMutable = async (code: string) =>
		(await root(code))?.hasMutableChildren(true, undefined, undefined, isRead);

	test.each([
		['<div><video>{text}</video></div>', false],
		['<div><video><a href={url}>x</a></video></div>', false],
		['<div><video><Icon /></video></div>', false],
		['<div>{a && <video>{text}</video>}</div>', false],
		['<div><video src={url}>x</video></div>', true],
		['<div><video>x</video>{text}</div>', true],
	])('%s: %s', async (code, mutable) => {
		expect(await isMutable(code)).toBe(mutable);
	});
});
