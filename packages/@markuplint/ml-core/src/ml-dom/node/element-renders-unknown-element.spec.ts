import type { Pretender } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/** The first element of the name, with the pretender that `X` has */
async function find(lang: 'html' | 'jsx' | 'svelte' | 'vue', code: string, name: string, as?: Pretender['as']) {
	const document = createTestDocument(code, {
		parser: (await import(`@markuplint/${lang}-parser`)).parser,
		pretenders: as === undefined ? [] : [{ selector: 'X', as }],
	});
	const el = document.querySelector(name);
	expect(el).not.toBeNull();
	return el!;
}

describe('MLElement#rendersUnknownElement', () => {
	test.each([
		// A component that nothing resolves, whatever it is written in
		['jsx', '<Card>a</Card>', 'Card', true],
		['svelte', '<Card>a</Card>', 'Card', true],
		['vue', '<template><Card>a</Card></template>', 'Card', true],
		// Vue resolves a kebab-case name to a component; elsewhere it is a custom element, which is known
		['vue', '<template><my-card>a</my-card></template>', 'my-card', true],
		['jsx', '<my-card>a</my-card>', 'my-card', false],
		['html', '<my-card>a</my-card>', 'my-card', false],
		// What Vue says renders what it is given
		['vue', '<template><Transition>a</Transition></template>', 'Transition', false],
		['vue', '<template><keep-alive>a</keep-alive></template>', 'keep-alive', false],
		// The name is the one of a component of the project in the other languages
		['jsx', '<Transition>a</Transition>', 'Transition', true],
		['jsx', '<div>a</div>', 'div', false],
		['svelte', '<svg>a</svg>', 'svg', false],
	] as const)('%s %s: %s is %s', async (lang, code, name, expected) => {
		expect((await find(lang, code, name)).rendersUnknownElement).toBe(expected);
	});

	test.each([
		['section', false],
		['#fragment', false],
		[{ element: 'section', contents: [{ dynamic: true }] }, false],
		// A component that another one renders
		['Layout', true],
		['my-card', false],
	] as const)('of a component that a pretender resolves to %s: %s', async (as, expected) => {
		const x = await find('jsx', '<X>a</X>', 'X', as);
		expect(x.rendersUnknownElement).toBe(expected);
		// The same, however it is read
		expect(x.readAsWritten(() => x.rendersUnknownElement)).toBe(expected);
	});

	test('of a component that Vue says renders what it is given, when a pretender resolves it', async () => {
		const document = createTestDocument('<template><Transition>a</Transition></template>', {
			parser: (await import('@markuplint/vue-parser')).parser,
			pretenders: [{ selector: 'Transition', as: 'section' }],
		});
		const el = document.querySelector('Transition')!;
		expect([el.isPassThroughComponent, el.rendersUnknownElement]).toStrictEqual([false, false]);
	});
});

describe('MLElement#isPassThroughComponent', () => {
	test.each([
		['vue', '<template><Transition>a</Transition></template>', 'Transition', true],
		['vue', '<template><keep-alive>a</keep-alive></template>', 'keep-alive', true],
		['vue', '<template><Card>a</Card></template>', 'Card', false],
		['vue', '<template><div>a</div></template>', 'div', false],
		['jsx', '<Transition>a</Transition>', 'Transition', false],
	] as const)('%s %s: %s is %s', async (lang, code, name, expected) => {
		expect((await find(lang, code, name)).isPassThroughComponent).toBe(expected);
	});
});
