import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-disallowed-ancestor-001] address inside address', async () => {
	const { violations: violations1 } = await mlRuleTest(rule, '<address><address></address></address>');
	expect(violations1).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'The "address" element must not appear as a descendant of the "address" element',
			raw: '<address>',
		},
	]);

	const { violations: violations2 } = await mlRuleTest(
		rule,
		'<address><div><div><div><address></address></div></div></div></address>',
	);
	expect(violations2).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "address" element must not appear as a descendant of the "address" element',
			raw: '<address>',
		},
	]);
});

test('[no-disallowed-ancestor-002] main must not be descendant of article', async () => {
	const { violations } = await mlRuleTest(rule, '<article><main>x</main></article>');
	expect(violations).toContainEqual(
		expect.objectContaining({
			message: 'The "main" element must not appear as a descendant of the "article" element',
		}),
	);
});

test('[no-disallowed-ancestor-003] main standalone is valid', async () => {
	const { violations } = await mlRuleTest(rule, '<main>x</main>');
	expect(violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-004] main in deeply nested nav', async () => {
	const { violations } = await mlRuleTest(rule, '<nav><div><div><main>x</main></div></div></nav>');
	expect(violations).toContainEqual(
		expect.objectContaining({
			message: 'The "main" element must not appear as a descendant of the "nav" element',
		}),
	);
});

test('[no-disallowed-ancestor-005] footer in header', async () => {
	const { violations } = await mlRuleTest(rule, '<header><footer>x</footer></header>');
	expect(violations).toContainEqual(
		expect.objectContaining({
			message: 'The "footer" element must not appear as a descendant of the "header" element',
		}),
	);
});

describe('main must be a hierarchically correct main element', () => {
	test('[no-disallowed-ancestor-006] main in section', async () => {
		const { violations } = await mlRuleTest(rule, '<section><main>text</main></section>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				message: 'The "main" element must not appear as a descendant of the "section" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-007] the nearest ancestor that is not permitted is named', async () => {
		const { violations } = await mlRuleTest(rule, '<div><section><div><main>text</main></div></section></div>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 20,
				message: 'The "main" element must not appear as a descendant of the "section" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-008] main in a form that has an accessible name', async () => {
		const { violations } = await mlRuleTest(rule, '<form aria-label="Search"><main>text</main></form>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 27,
				message: 'The "main" element must not appear as a descendant of the "form" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-009] main in a form named by aria-labelledby', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="l">Search</span><form aria-labelledby="l"><main>text</main></form>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 53,
				message: 'The "main" element must not appear as a descendant of the "form" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-010] main in a form named by title', async () => {
		const { violations } = await mlRuleTest(rule, '<form title="Search"><main>text</main></form>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 22,
				message: 'The "main" element must not appear as a descendant of the "form" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-011] main in a list item', async () => {
		const { violations } = await mlRuleTest(rule, '<ul><li><main>text</main></li></ul>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message: 'The "main" element must not appear as a descendant of the "li" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-012] main in article, which the allow list does not name', async () => {
		const { violations } = await mlRuleTest(rule, '<article><main>text</main></article>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 10,
				message: 'The "main" element must not appear as a descendant of the "article" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-013] main in main', async () => {
		const { violations } = await mlRuleTest(rule, '<main><main>text</main></main>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 7,
				message: 'The "main" element must not appear as a descendant of the "main" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-014] a custom element does not hide an ancestor that is not permitted', async () => {
		const { violations } = await mlRuleTest(rule, '<x-a><article><main>text</main></article></x-a>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 15,
				message: 'The "main" element must not appear as a descendant of the "article" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-015] main in an unknown HTML element, which is not a custom element', async () => {
		const { violations } = await mlRuleTest(rule, '<foobar><main>text</main></foobar>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message: 'The "main" element must not appear as a descendant of the "foobar" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-016] main in dialog', async () => {
		const { violations } = await mlRuleTest(rule, '<dialog><main>text</main></dialog>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 9,
				message: 'The "main" element must not appear as a descendant of the "dialog" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-017] main in slot, even in a custom element', async () => {
		const { violations } = await mlRuleTest(rule, '<x-a><slot><main>text</main></slot></x-a>');
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 12,
				message: 'The "main" element must not appear as a descendant of the "slot" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-018] main in foreignObject of svg', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<div><svg><foreignObject><main>text</main></foreignObject></svg></div>',
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 26,
				message: 'The "main" element must not appear as a descendant of the "foreignObject" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-019] main under html, body, div and form', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<html><body><div><form><main>text</main></form></div></body></html>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-020] main in nested div', async () => {
		const { violations } = await mlRuleTest(rule, '<div><div><main>text</main></div></div>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-021] main in a form without an accessible name', async () => {
		const { violations } = await mlRuleTest(rule, '<form><main>text</main></form>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-022] main in a form whose accessible name is empty', async () => {
		const { violations } = await mlRuleTest(rule, '<form aria-label=""><main>text</main></form>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-023] main in a form whose accessible name is only whitespace', async () => {
		const { violations } = await mlRuleTest(rule, '<form aria-label="  "><main>text</main></form>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-024] main in a form whose name from aria-labelledby is empty', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<span id="l"></span><form aria-labelledby="l"><main>text</main></form>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-025] main in a form that aria-labelledby points to a missing id', async () => {
		const { violations } = await mlRuleTest(rule, '<form aria-labelledby="none"><main>text</main></form>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-026] main in an autonomous custom element', async () => {
		const { violations } = await mlRuleTest(rule, '<x-layout><main>text</main></x-layout>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-027] a main element in the SVG namespace is not the HTML main element', async () => {
		const { violations } = await mlRuleTest(rule, '<svg><main>text</main></svg>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-028] main in the content of a template has no ancestor', async () => {
		const { violations } = await mlRuleTest(rule, '<section><template><main>text</main></template></section>');
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-029] a template nested in a template is a boundary too', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<section><template><template><main>text</main></template></template></section>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-030] a forbidden ancestor beyond a template does not count', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<address><template><address>text</address></template></address>',
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-054] JSX: main in a form whose aria-labelledby may refer to an element of unknown id is not reported', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const { violations } = await mlRuleTest(
			rule,
			'<div><span id={id}>Search</span><form aria-labelledby={id}><main>text</main></form></div>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-056] JSX: main in a section whose name is not known is still reported, as a section is never permitted', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const { violations } = await mlRuleTest(rule, '<section aria-label={x}><main>text</main></section>', jsx);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 25,
				message: 'The "main" element must not appear as a descendant of the "section" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-058] JSX: main in a form that a static aria-label names is reported, whatever the dynamic title is', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const { violations } = await mlRuleTest(
			rule,
			'<form aria-label="Search" title={x}><main>text</main></form>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 37,
				message: 'The "main" element must not appear as a descendant of the "form" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-057] JSX: main in a form whose aria-labelledby refers to a named element of known id is reported', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const { violations } = await mlRuleTest(
			rule,
			'<div><span id="a">Search</span><form aria-labelledby="a"><main>text</main></form></div>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 58,
				message: 'The "main" element must not appear as a descendant of the "form" element',
				raw: '<main>',
			},
		]);
	});

	test('[no-disallowed-ancestor-055] JSX: main in a form whose aria-labelledby refers to no element while every id is known is not reported', async () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };
		const { violations } = await mlRuleTest(
			rule,
			'<div><span id="a">Search</span><form aria-labelledby="b"><main>text</main></form></div>',
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	describe('pretenders and fragments', () => {
		const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

		test('[no-disallowed-ancestor-031] a component that stands for div is permitted', async () => {
			const { violations } = await mlRuleTest(rule, '<Wrapper><main>text</main></Wrapper>', {
				...jsx,
				pretenders: [{ selector: 'Wrapper', as: 'div' }],
			});
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-032] a component that stands for section is judged as section', async () => {
			const { violations } = await mlRuleTest(rule, '<Wrapper><main>text</main></Wrapper>', {
				...jsx,
				pretenders: [{ selector: 'Wrapper', as: 'section' }],
			});
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 10,
					message: 'The "main" element must not appear as a descendant of the "section" element',
					raw: '<main>',
				},
			]);
		});

		test('[no-disallowed-ancestor-033] a component that stands for a custom element is permitted', async () => {
			const { violations } = await mlRuleTest(rule, '<Wrapper><main>text</main></Wrapper>', {
				...jsx,
				pretenders: [{ selector: 'Wrapper', as: 'x-wrapper' }],
			});
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-034] a component without a pretender is a custom element', async () => {
			const { violations } = await mlRuleTest(rule, '<Layout><main>text</main></Layout>', jsx);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-035] a fragment is not an ancestor', async () => {
			const { violations } = await mlRuleTest(rule, '<div><><main>text</main></></div>', jsx);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-036] React.Fragment is not an ancestor', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<div><React.Fragment><main>text</main></React.Fragment></div>',
				jsx,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-037] an ancestor beyond a fragment is still judged', async () => {
			const { violations } = await mlRuleTest(rule, '<section><><main>text</main></></section>', jsx);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 12,
					message: 'The "main" element must not appear as a descendant of the "section" element',
					raw: '<main>',
				},
			]);
		});

		// The accessible name of a form decides. A dynamic value may be empty at runtime, so whether the
		// form has a name is not known, and the rule does not decide it.
		test('[no-disallowed-ancestor-038] main in a form with a dynamic aria-label is not reported', async () => {
			const { violations } = await mlRuleTest(rule, '<form aria-label={x}><main>text</main></form>', jsx);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-039] main in a form with a dynamic title is not reported', async () => {
			const { violations } = await mlRuleTest(rule, '<form title={x}><main>text</main></form>', jsx);
			expect(violations).toStrictEqual([]);
		});
	});

	describe('a template with a directive of a template engine', () => {
		const vue = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };

		test('[no-disallowed-ancestor-040] a Vue template with v-if is walked through', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><section><template v-if="x"><main>text</main></template></section></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 39,
					message: 'The "main" element must not appear as a descendant of the "section" element',
					raw: '<main>',
				},
			]);
		});

		test('[no-disallowed-ancestor-041] a Vue template with v-for is walked through', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><section><template v-for="i in 3"><main>text</main></template></section></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 45,
					message: 'The "main" element must not appear as a descendant of the "section" element',
					raw: '<main>',
				},
			]);
		});

		test('[no-disallowed-ancestor-042] a Vue template with v-slot is walked through', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><x-a><template v-slot:x><section><main>text</main></section></template></x-a></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 44,
					message: 'The "main" element must not appear as a descendant of the "section" element',
					raw: '<main>',
				},
			]);
		});

		test('[no-disallowed-ancestor-043] a Vue template with v-if is not judged as an ancestor', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><div><template v-if="x"><main>text</main></template></div></template>',
				vue,
			);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-044] a Vue template with v-if is walked through for a forbidden ancestor', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><address><template v-if="x"><address>text</address></template></address></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 39,
					message: 'The "address" element must not appear as a descendant of the "address" element',
					raw: '<address>',
				},
			]);
		});

		test('[no-disallowed-ancestor-045] a Vue template without a directive is an element of the document', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><section><template><main>text</main></template></section></template>',
				vue,
			);
			expect(violations).toStrictEqual([
				{
					severity: 'error',
					line: 1,
					col: 30,
					message: 'The "main" element must not appear as a descendant of the "template" element',
					raw: '<main>',
				},
			]);
		});

		test('[no-disallowed-ancestor-046] main directly in the root template of a Vue file', async () => {
			const { violations } = await mlRuleTest(rule, '<template><main>text</main></template>', vue);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-047] main in slot of Vue is not judged as the HTML slot element', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<template><div><slot><main>text</main></slot></div></template>',
				vue,
			);
			expect(violations).toStrictEqual([]);
		});
	});

	describe('components and constructs of other languages', () => {
		test('[no-disallowed-ancestor-048] a member expression component is a custom element', async () => {
			const { violations } = await mlRuleTest(rule, '<Layout.Content><main>text</main></Layout.Content>', {
				parser: { '.*': '@markuplint/jsx-parser' },
			});
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-049] slot of Svelte is not judged as the HTML slot element', async () => {
			const { violations } = await mlRuleTest(rule, '<div><slot><main>text</main></slot></div>', {
				parser: { '.*': '@markuplint/svelte-parser' },
			});
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-050] svelte:fragment is not an ancestor', async () => {
			const { violations } = await mlRuleTest(
				rule,
				'<div><svelte:fragment><main>text</main></svelte:fragment></div>',
				{ parser: { '.*': '@markuplint/svelte-parser' } },
			);
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-051] Fragment of Astro is not an ancestor', async () => {
			const { violations } = await mlRuleTest(rule, '<div><Fragment><main>text</main></Fragment></div>', {
				parser: { '.*': '@markuplint/astro-parser' },
			});
			expect(violations).toStrictEqual([]);
		});

		test('[no-disallowed-ancestor-052] footer in the SVG namespace is not the HTML footer element', async () => {
			const { violations } = await mlRuleTest(rule, '<svg><footer><footer></footer></footer></svg>');
			expect(violations).toStrictEqual([]);
		});
	});
});

test('[no-disallowed-ancestor-053] the message is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<address><address></address></address>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: '要素「address」は要素「address」の子孫に出現するべきではありません',
			raw: '<address>',
		},
	]);
});

test('[no-disallowed-ancestor-059] main in a form whose aria-labelledby refers to an element a component renders', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const pretenders = [
		{
			selector: 'Heading',
			as: { element: 'div', contents: [{ element: 'h2', attrs: [{ name: 'id', value: 't' }] }] },
		},
	] as const;
	const code = '<><form aria-labelledby="t"><main></main></form><Heading /></>';
	expect((await mlRuleTest(rule, code, { parser, pretenders })).violations).toStrictEqual([]);

	// Control: an element of the markup with text names the form
	const named = '<><form aria-labelledby="t"><main></main></form><span id="t">Search</span></>';
	expect((await mlRuleTest(rule, named, { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "main" element must not appear as a descendant of the "form" element',
			raw: '<main>',
		},
	]);
});

test('[no-disallowed-ancestor-060] the host of a declarative shadow root and its ancestors are not ancestors of the content', async () => {
	// An ancestor in the DOM does not include the host of a shadow tree; only a shadow-including ancestor does.
	// @see https://dom.spec.whatwg.org/#concept-shadow-including-ancestor
	const code = '<article><div><template shadowrootmode="open"><main></main></template></div></article>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-061] the ancestors inside a declarative shadow root are judged', async () => {
	const code = '<template shadowrootmode="open"><article><main></main></article></template>';
	expect((await mlRuleTest(rule, code)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 42,
			message: 'The "main" element must not appear as a descendant of the "article" element',
			raw: '<main>',
		},
	]);
});

test('[no-disallowed-ancestor-062] an aria-label that a component whose `as` attribute names the element may take for itself does not decide the name', async () => {
	const { violations } = await mlRuleTest(rule, '<F as="form" aria-label="x"><main /></F>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-063] an aria-label that a spread may override does not decide the name', async () => {
	const { violations } = await mlRuleTest(rule, '<form aria-label="x" {...props}><main /></form>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-064] an aria-labelledby that a spread may override does not decide the name', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<><span id="l">x</span><form aria-labelledby="l" {...props}><main /></form></>',
		{ parser: { '.*': '@markuplint/jsx-parser' } },
	);
	expect(violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-065] an aria-labelledby that is not written but a spread may set does not decide the name', async () => {
	const { violations } = await mlRuleTest(rule, '<form {...props} aria-label="x"><main /></form>', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[no-disallowed-ancestor-066] an element whose start tag is in each branch of a template language', async () => {
	const lint = async (code: string) =>
		(await mlRuleTest(rule, code, { parser: { '.*': '@markuplint/ejs-parser' } })).violations;
	const start = '<% if (a) { %><header class="b"><% } else { %><header><% } %>';
	expect(await lint(`${start}c</header><main>d</main>`)).toStrictEqual([]);
	expect(await lint(`${start}<main>d</main></header>`)).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 62,
			message: 'The "main" element must not appear as a descendant of the "header" element',
			raw: '<main>',
		},
	]);
});

describe('components', () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Layout',
				as: { element: 'div', contents: [{ element: 'main', contents: [{ slot: true as const }] }] },
			},
			{
				selector: 'Post',
				as: { element: 'div', contents: [{ element: 'article', contents: [{ slot: true as const }] }] },
			},
			{ selector: 'PostPage', as: { element: 'article', contents: [{ element: 'main' }] } },
		],
	};
	const message = 'The "main" element must not appear as a descendant of the "article" element';

	test.each([
		['<Post><main /></Post>', { col: 7, raw: '<main />' }],
		['<article><Layout /></article>', { col: 10, raw: '<Layout />' }],
		['<Post><Layout /></Post>', { col: 7, raw: '<Layout />' }],
	])(
		'[no-disallowed-ancestor-067] the elements that a component renders are ancestors and descendants (%s)',
		async (source, expected) => {
			const { violations } = await mlRuleTest(rule, source, options);
			expect(violations).toStrictEqual([{ severity: 'error', line: 1, message, ...expected }]);
		},
	);

	test('[no-disallowed-ancestor-068] two that one component renders are not judged where it is used', async () => {
		const { violations } = await mlRuleTest(rule, '<PostPage />', options);
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-069] what a component renders is not reported when the rule is disabled for the component', async () => {
		const { violations } = await mlRuleTest(rule, '<article><Layout /></article>', {
			...options,
			nodeRule: [{ selector: 'Layout', rule: false }],
		});
		expect(violations).toStrictEqual([]);
	});

	test('[no-disallowed-ancestor-070] the content of a template that a component renders has no ancestor in the document', async () => {
		const { violations } = await mlRuleTest(rule, '<article><x-list></x-list></article>', {
			pretenders: [
				{
					selector: 'x-list',
					as: { element: 'div', contents: [{ element: 'template', contents: [{ element: 'main' }] }] },
				},
			],
		});
		expect(violations).toStrictEqual([]);
	});
});

test('[no-disallowed-ancestor-071] a component that stands for a fragment is no ancestor', async () => {
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'Pass', as: '#fragment' }],
	};
	expect((await mlRuleTest(rule, '<div><Pass><main /></Pass></div>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Pass><main /></Pass>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<article><Pass><main /></Pass></article>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "main" element must not appear as a descendant of the "article" element',
			raw: '<main />',
		},
	]);
});

test('[no-disallowed-ancestor-072] an element that a component renders on a condition is judged when what is given to the component is rendered in it, and nowhere else', async () => {
	const slot = { slot: true as const };
	const main = { element: 'main', optional: true, contents: [slot] };
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{ selector: 'Page', as: { element: 'div', contents: [slot, main] } },
			{ selector: 'Panel', as: { element: 'div', contents: [main] } },
			{
				selector: 'Post',
				as: { element: 'div', contents: [{ element: 'article', optional: true, contents: [slot] }] },
			},
		],
	};
	const disallowed = (col: number, raw: string) => [
		{
			severity: 'error',
			line: 1,
			col,
			message: 'The "main" element must not appear as a descendant of the "article" element',
			raw,
		},
	];
	expect((await mlRuleTest(rule, '<article><Page noMain>a</Page></article>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<article><Panel /></article>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<article><Panel>a</Panel></article>', options)).violations).toStrictEqual(
		disallowed(10, '<Panel>'),
	);
	expect((await mlRuleTest(rule, '<Post><main>a</main></Post>', options)).violations).toStrictEqual(
		disallowed(7, '<main>'),
	);
});

test.each([
	['<article><template x-if="t"><main>a</main></template></article>', ['<main>']],
	['<article><template x-ref="t"><main>a</main></template></article>', []],
] as const)(
	'[no-disallowed-ancestor-073] the check goes through a template only if its directive renders the content: %s',
	async (code, raws) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': '@markuplint/alpine-parser' },
			specs: { '.*': '@markuplint/alpine-spec' },
		});
		expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
	},
);
