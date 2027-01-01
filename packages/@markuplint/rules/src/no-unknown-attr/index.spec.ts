import { fileURLToPath } from 'node:url';

import { mlRuleTest } from 'markuplint';
import { describe, test, expect } from 'vitest';

import rule from './index.js';

test('[no-unknown-attr-001] global attribute', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<a title="the a element"><abbr title="the abbr element">text</abbr></a>',
	);

	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-002] Add allow attr', async () => {
	expect((await mlRuleTest(rule, '<div x-attr></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "x-attr" attribute is disallowed',
			raw: 'x-attr',
		},
	]);

	expect(
		(
			await mlRuleTest(rule, '<div x-attr></div>', {
				rule: {
					options: {
						allowAttrs: ['x-attr'],
					},
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-003] custom element', async () => {
	const { violations } = await mlRuleTest(rule, '<custom-element any-attr></custom-element>');

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-004] prefix attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<div v-bind:title="title" :class="classes" @click="click"></div>');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "v-bind:title" attribute is disallowed',
			raw: 'v-bind:title',
		},
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The ":class" attribute is disallowed. Did you mean "class"?',
			raw: ':class',
		},
		{
			severity: 'error',
			col: 44,
			line: 1,
			message: 'The "@click" attribute is disallowed. Did you mean "onclick"?',
			raw: '@click',
		},
	]);
});

test('[no-unknown-attr-005] ignore prefix attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<div v-bind:title="title" :class="classes" @click="click"></div>', {
		rule: {
			options: {
				ignoreAttrNamePrefix: ['v-bind:', ':', '@'],
			},
		},
	});

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-006] Foreign element', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<div><svg width="10px" height="10px" viewBox="0 0 10 10"></svg></div>',
	);

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-007] svg', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				`<svg viewBox="0 0 300 100" xmlns="http://www.w3.org/2000/svg" stroke="red" fill="grey">
					<circle cx="50" cy="50" cz="50" r="40" />
					<circle cx="150" cy="50" r="4" />
					<svg viewBox="0 0 10 10" x="200" width="100">
						<circle cx="5" cy="5" r="4" />
					</svg>
				</svg>
				`,
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 30,
			message: 'The "cz" attribute is disallowed. Did you mean "cx"?',
			raw: 'cz',
		},
	]);
});

test('[no-unknown-attr-008] Pug', async () => {
	const { violations } = await mlRuleTest(rule, 'button(type=buttonType)', {
		parser: {
			'.*': '@markuplint/pug-parser',
		},
	});

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-009] Pug class', async () => {
	const { violations } = await mlRuleTest(rule, 'div.className', {
		parser: {
			'.*': '@markuplint/pug-parser',
		},
	});

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-010] Vue slot', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<template><div><slot v-bind:foo="foo">{{ foo.bar }}</slot></div></template>',
		{
			parser: {
				'.*': '@markuplint/vue-parser',
			},
			specs: {
				'.*': '@markuplint/vue-spec',
			},
		},
	);

	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-011] Vue (.prop shorthand)', async () => {
	const { violations } = await mlRuleTest(rule, '<template><div .someProp="value"></div></template>', {
		parser: {
			'.*': '@markuplint/vue-parser',
		},
		specs: {
			'.*': '@markuplint/vue-spec',
		},
	});
	expect(violations.length).toBe(0);
});

test('[no-unknown-attr-012] MDX with react-spec (className is valid via IDL resolution)', async () => {
	const { violations } = await mlRuleTest(rule, '<div className="test">text</div>\n', {
		parser: {
			'.*': '@markuplint/mdx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-013] React Component', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<Component className="foo" tabIndex="-1" tabindex="-1" aria-label="accname" htmlFor="bar" />',
		{
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
			specs: {
				'.*': '@markuplint/react-spec',
			},
		},
	);

	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-014] React HTML', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<img className="foo" tabIndex="-1" tabindex="-1" aria-label="accname" htmlFor="bar" />',
		{
			parser: {
				'.*': '@markuplint/jsx-parser',
			},
			specs: {
				'.*': '@markuplint/react-spec',
			},
		},
	);

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 36,
			message: 'The "tabindex" attribute is disallowed. Did you mean "tabIndex"?',
			raw: 'tabindex',
		},
		{
			severity: 'error',
			line: 1,
			col: 71,
			message: 'The "for" attribute is disallowed',
			raw: 'htmlFor',
		},
	]);
});

test('[no-unknown-attr-015] React', async () => {
	const { violations } = await mlRuleTest(rule, '<a href={href} target={target} invalidAttr={invalidAttr} />', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "invalidAttr" attribute is disallowed',
			raw: 'invalidAttr',
		},
	]);
});

test('[no-unknown-attr-016] React: a custom rule and a mutable attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<a href={href} target={target} invalidAttr={invalidAttr} />', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		nodeRule: [
			{
				selector: 'a',
				rule: {
					options: {
						allowAttrs: {
							href: {
								enum: ['https://markuplint.dev'],
							},
						},
					},
				},
			},
		],
	});

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 32,
			message: 'The "invalidAttr" attribute is disallowed',
			raw: 'invalidAttr',
		},
	]);
});

test('[no-unknown-attr-017] Pretenders', async () => {
	expect(
		(
			await mlRuleTest(rule, '<Image objectFit alt />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<Image objectFit alt />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
				pretenders: [
					{
						selector: 'Image',
						as: {
							element: 'img',
							inheritAttrs: true,
						},
					},
				],
			})
		).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<Image objectFit alt />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
				rule: {
					options: {
						allowToAddPropertiesForPretender: false,
					},
				},
				pretenders: [
					{
						selector: 'Image',
						as: {
							element: 'img',
							inheritAttrs: true,
						},
					},
				],
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "objectFit" attribute is disallowed',
			raw: 'objectFit',
		},
	]);
});

test('[no-unknown-attr-018] Svelte: class="foo" is valid (content attribute name accepted)', async () => {
	const { violations } = await mlRuleTest(rule, '<div class="foo"></div>', {
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
		specs: {
			'.*': '@markuplint/svelte-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-019] Svelte: className="foo" is valid (IDL attribute name accepted in both mode)', async () => {
	const { violations } = await mlRuleTest(rule, '<div className="foo"></div>', {
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
		specs: {
			'.*': '@markuplint/svelte-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-020] Svelte: tabIndex is valid (IDL name accepted in both mode)', async () => {
	const { violations } = await mlRuleTest(rule, '<div tabIndex="0"></div>', {
		parser: {
			'.*': '@markuplint/svelte-parser',
		},
		specs: {
			'.*': '@markuplint/svelte-spec',
		},
	});
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-021] WAI-Adapt', async () => {
	expect((await mlRuleTest(rule, '<p adapt-simplification="critical"></p>')).violations).toStrictEqual([]);

	expect(
		(await mlRuleTest(rule, '<span adapt-easylang="90% of the time this happens"></span>', {})).violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(
				rule,
				`
				<label for="address" adapt-symbol="14885">Your Principal Residence</label>
				<input type="text" id="address" adapt-purpose="street-address">
			`,
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-022] The `as` attribute', async () => {
	expect((await mlRuleTest(rule, '<a as="span"></a>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 4,
			message: 'The "as" attribute is disallowed. Did you mean "is"?',
			raw: 'as',
		},
	]);
	expect((await mlRuleTest(rule, '<x-link as="a" foo></x-link>')).violations).toStrictEqual([]);
});

test('[no-unknown-attr-023] imagesrcset and imagesizes of a link are known, and so are imageSrcSet and imageSizes in JSX', async () => {
	expect(
		(await mlRuleTest(rule, '<link rel="preload" imagesrcset="path/to" as="image" imagesizes="100vw" />', {}))
			.violations,
	).toStrictEqual([]);

	expect(
		(
			await mlRuleTest(rule, '<link rel="preload" imageSrcSet={url} as="image" imageSizes="100vw" />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
				specs: {
					'.*': '@markuplint/react-spec',
				},
			})
		).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-024] a class name with a colon is valid on an HTML and an SVG element', async () => {
	expect((await mlRuleTest(rule, '<div class="md:flex"></div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><rect class="md:flex"/></svg>')).violations).toStrictEqual([]);
});

test('[no-unknown-attr-025] the # shorthand of v-slot is not an unknown attribute in Vue', async () => {
	const vue = {
		parser: {
			'.*': '@markuplint/vue-parser',
		},
		specs: {
			'.*': '@markuplint/vue-spec',
		},
	};

	expect(
		(await mlRuleTest(rule, '<template><div><template #header></template></div></template>', vue)).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-026] an event handler with a modifier through the @ shorthand is not an unknown attribute in Vue', async () => {
	const vue = {
		parser: {
			'.*': '@markuplint/vue-parser',
		},
		specs: {
			'.*': '@markuplint/vue-spec',
		},
	};

	expect(
		(await mlRuleTest(rule, '<template><button @click.stop="foo"></button></template>', vue)).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-027] the microdata attributes of the elements of a Pug template are known', async () => {
	const pug = {
		parser: {
			'.*': '@markuplint/pug-parser',
		},
	};

	expect(
		(
			await mlRuleTest(
				rule,
				`
ol(itemscope itemtype="https://schema.org/BreadcrumbList")
	li(itemscope itemprop="itemListElement" itemtype="https://schema.org/ListItem" data-breadcrumb="home")
		a(href="/" itemscope itemprop="item" itemtype="https://schema.org/WebPage" itemid="/")
			span(itemprop="name") Home
		meta(itemprop="position" content="1")
		span.c-nav-breadcrumb__separetor
	li(itemscope itemprop="itemListElement" itemtype="https://schema.org/ListItem")
		a(href="/first/" itemscope itemprop="item" itemtype="https://schema.org/WebPage" itemid="/first/")
			span(itemprop="name") Parent
		meta(itemprop="position" content="2")
		span.c-nav-breadcrumb__separetor
	li(itemscope itemprop="itemListElement" itemtype="https://schema.org/ListItem" data-breadcrumb="current")
		a(href="/first/about" itemscope itemprop="item" itemtype="https://schema.org/WebPage" itemid="/first/about")
			span(itemprop="name") Current
		meta(itemprop="position" content="3")
			`,
				pug,
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-028] suggests similar attribute name for typo', async () => {
	const { violations } = await mlRuleTest(rule, '<input nama="test">');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "nama" attribute is disallowed. Did you mean "name"?',
			raw: 'nama',
		},
	]);
});

test('[no-unknown-attr-029] suggests similar attribute name for class typo', async () => {
	const { violations } = await mlRuleTest(rule, '<div clss="test"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "clss" attribute is disallowed. Did you mean "class"?',
			raw: 'clss',
		},
	]);
});

test('[no-unknown-attr-030] no suggestion for completely unrelated attribute', async () => {
	const { violations } = await mlRuleTest(rule, '<div xyz="test"></div>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "xyz" attribute is disallowed',
			raw: 'xyz',
		},
	]);
});

test('[no-unknown-attr-031] a completely unknown attribute name is disallowed', async () => {
	// Split off invalid-attr's original combined test (an unknown attribute
	// name plus an invalid attribute value in the same fixture) — the value
	// half lives in no-invalid-attr-value's sibling test.
	const { violations } = await mlRuleTest(
		rule,
		'<a invalid-attr referrerpolicy="invalid-value"><img src=":::::"></a>',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 4,
			message: 'The "invalid-attr" attribute is disallowed',
			raw: 'invalid-attr',
		},
	]);
});

test('[no-unknown-attr-032] React with spread attribute: unknown-name half', async () => {
	// Split off invalid-attr's original combined test — the condition-based
	// "target requires href" half lives in no-disallowed-attr's sibling test.
	expect(
		(
			await mlRuleTest(rule, '<img invalid />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "invalid" attribute is disallowed. Did you mean "oninvalid"?',
			raw: 'invalid',
		},
	]);

	expect(
		(
			await mlRuleTest(rule, '<img {...props} invalid />', {
				parser: {
					'.*': '@markuplint/jsx-parser',
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'The "invalid" attribute is disallowed. Did you mean "oninvalid"?',
			raw: 'invalid',
		},
	]);
});

test('[no-unknown-attr-033] React spec: unknown-name half of the controlled-component check', async () => {
	// Split off invalid-attr's original combined test. Without react-spec,
	// `value`/`defaultValue`/`defaultChecked` are unrecognized on every
	// element that appears here — none of them are native HTML attributes on
	// div/input/select/textarea. With react-spec, only the two on the bare
	// `<div>` remain unrecognized; the input/select/textarea combinations
	// become either valid or (for the first `<input defaultChecked />`)
	// react-spec's own noUse — see no-disallowed-attr's sibling test for that
	// half.
	const jsx = `<>
	<div value defaultValue></div>
	<input defaultChecked />
	<input type="checkbox" defaultChecked />
	<select value defaultValue></select>
	<textarea value defaultValue></textarea>
	<select value={0} defaultValue={0}></select>
	<textarea value={0} defaultValue={0}></textarea>
</>`;
	const { violations: violations1 } = await mlRuleTest(rule, jsx, {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
	});

	const { violations: violations2 } = await mlRuleTest(rule, jsx, {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		specs: {
			'.*': '@markuplint/react-spec',
		},
	});

	expect(violations1).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 7,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 2,
			col: 13,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
		{
			severity: 'error',
			line: 3,
			col: 9,
			message: 'The "defaultChecked" attribute is disallowed',
			raw: 'defaultChecked',
		},
		{
			severity: 'error',
			line: 4,
			col: 25,
			message: 'The "defaultChecked" attribute is disallowed',
			raw: 'defaultChecked',
		},
		{
			severity: 'error',
			line: 5,
			col: 10,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 5,
			col: 16,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
		{
			severity: 'error',
			line: 6,
			col: 12,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 6,
			col: 18,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
		{
			severity: 'error',
			line: 7,
			col: 10,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 7,
			col: 20,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
		{
			severity: 'error',
			line: 8,
			col: 12,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 8,
			col: 22,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
	]);

	expect(violations2).toStrictEqual([
		{
			severity: 'error',
			line: 2,
			col: 7,
			message: 'The "value" attribute is disallowed',
			raw: 'value',
		},
		{
			severity: 'error',
			line: 2,
			col: 13,
			message: 'The "defaultValue" attribute is disallowed',
			raw: 'defaultValue',
		},
	]);
});

test('[no-unknown-attr-034] base rule still flags unknown attributes on meta[property]', async () => {
	// The nodeRule extends what is allowed but does not silence spec-fallback
	// for other attributes. `bogus` is not a valid meta attribute and must
	// still be reported by the base rule.
	const { violations } = await mlRuleTest(rule, '<meta property="og:title" content="Hello" bogus="x">', {
		nodeRule: [
			{
				selector: ':where(meta[property])',
				rule: {
					options: {
						allowAttrs: [
							{ name: 'property', value: 'NoEmptyAny' },
							{ name: 'content', value: 'NoEmptyAny' },
						],
					},
				},
			},
		],
	});
	expect(violations.some(v => v.raw === 'bogus')).toBe(true);
});

test('[no-unknown-attr-035] HTML: an upper-case data-*, aria-* and role are exempt as their lower-case spellings are', async () => {
	expect(
		(await mlRuleTest(rule, '<div DATA-VALUE="1" ARIA-LABEL="label" ROLE="button"></div>')).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div DATA-VALUE ARIA-LABEL ROLE BOGUS></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message: 'The "BOGUS" attribute is disallowed',
			raw: 'BOGUS',
		},
	]);
});

test('[no-unknown-attr-036] HTML: VIEWBOX and viewbox are viewBox on an SVG element', async () => {
	expect((await mlRuleTest(rule, '<svg VIEWBOX="0 0 1 1" viewbox="0 0 1 1"></svg>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg VIEWBOX="0 0 1 1" BOGUS></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "BOGUS" attribute is disallowed',
			raw: 'BOGUS',
		},
	]);
});

test('[no-unknown-attr-037] JSX: an HTML element folds an upper-case data-*', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<div DATA-VALUE="1" />', { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div DATA-VALUE="1" BOGUS />', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 21,
			message: 'The "BOGUS" attribute is disallowed',
			raw: 'BOGUS',
		},
	]);
});

test('[no-unknown-attr-038] JSX: an SVG element keeps the name as written, so ROLE is not role', async () => {
	expect(
		(await mlRuleTest(rule, '<svg ROLE="img" />', { parser: { '.*': '@markuplint/jsx-parser' } })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "ROLE" attribute is disallowed. Did you mean "role"?',
			raw: 'ROLE',
		},
	]);
});

test('[no-unknown-attr-039] JSX: an SVG element keeps the name as written, so VIEWBOX is not viewBox', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect((await mlRuleTest(rule, '<svg viewBox="0 0 1 1" />', { parser })).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg VIEWBOX="0 0 1 1" />', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "VIEWBOX" attribute is disallowed. Did you mean "viewBox"?',
			raw: 'VIEWBOX',
		},
	]);
});

test('[no-unknown-attr-040] HTML: allowAttrs matches the name in any spelling the DOM makes the same', async () => {
	expect(
		(await mlRuleTest(rule, '<div X-ATTR></div>', { rule: { options: { allowAttrs: ['x-attr'] } } })).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div x-attr></div>', { rule: { options: { allowAttrs: ['X-ATTR'] } } })).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<div X-ATTR></div>', {
				rule: { options: { allowAttrs: [{ name: 'x-attr', value: 'Int' }] } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div X-ATTR></div>', { rule: { options: { allowAttrs: { 'x-attr': 'Int' } } } }))
			.violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<div X-OTHER></div>', { rule: { options: { allowAttrs: ['x-attr'] } } })).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "X-OTHER" attribute is disallowed',
			raw: 'X-OTHER',
		},
	]);
});

test('[no-unknown-attr-041] HTML: ignoreAttrNamePrefix matches the name in any spelling the DOM makes the same', async () => {
	expect(
		(
			await mlRuleTest(rule, '<div V-BIND:TITLE="a"></div>', {
				rule: { options: { ignoreAttrNamePrefix: ['v-bind:'] } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<div v-bind:title="a"></div>', {
				rule: { options: { ignoreAttrNamePrefix: 'V-BIND:' } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<div V-ON:CLICK="a"></div>', {
				rule: { options: { ignoreAttrNamePrefix: ['v-bind:'] } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "V-ON:CLICK" attribute is disallowed. Did you mean "onclick"?',
			raw: 'V-ON:CLICK',
		},
	]);
});

test('[no-unknown-attr-042] JSX: the options keep the name as written on an SVG element', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	expect(
		(
			await mlRuleTest(rule, '<svg X-ATTR V-BIND:TITLE />', {
				parser,
				rule: { options: { allowAttrs: ['X-ATTR'], ignoreAttrNamePrefix: ['V-BIND:'] } },
			})
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<svg X-ATTR V-BIND:TITLE />', {
				parser,
				rule: { options: { allowAttrs: ['x-attr'], ignoreAttrNamePrefix: ['v-bind:'] } },
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "X-ATTR" attribute is disallowed',
			raw: 'X-ATTR',
		},
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "V-BIND:TITLE" attribute is disallowed',
			raw: 'V-BIND:TITLE',
		},
	]);
});

test('[no-unknown-attr-043] Vue: an HTML element folds an upper-case data-*', async () => {
	const options = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	expect((await mlRuleTest(rule, '<template><div DATA-X="1"></div></template>', options)).violations).toStrictEqual(
		[],
	);
	// The control: the rule reports an unknown name in the same document
	expect((await mlRuleTest(rule, '<template><div BOGUS="1"></div></template>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "BOGUS" attribute is disallowed',
			raw: 'BOGUS',
		},
	]);
});

test('[no-unknown-attr-044] Vue: an SVG element keeps the name as written, so ROLE is not role', async () => {
	const options = { parser: { '.*': '@markuplint/vue-parser' }, specs: { '.*': '@markuplint/vue-spec' } };
	expect((await mlRuleTest(rule, '<template><svg ROLE="img"></svg></template>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 16,
			message: 'The "ROLE" attribute is disallowed. Did you mean "role"?',
			raw: 'ROLE',
		},
	]);
});

test('[no-unknown-attr-045] Svelte: a static name is read by the HTML parser, a dynamic one is set by code', async () => {
	const options = { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } };
	// Static: `VIEWBOX` is `viewBox`
	expect((await mlRuleTest(rule, '<svg VIEWBOX="0 0 1 1"></svg>', options)).violations).toStrictEqual([]);
	// Dynamic: the name stays as written, which is not `viewBox`
	expect((await mlRuleTest(rule, '<svg VIEWBOX={x}></svg>', options)).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "VIEWBOX" attribute is disallowed. Did you mean "viewBox"?',
			raw: 'VIEWBOX',
		},
	]);
});

test('[no-unknown-attr-046] the suggested name of a property is an attribute name and is not translated', async () => {
	const { violations } = await mlRuleTest(
		rule,
		'<svg ROLE="img"></svg>',
		{
			parser: { '.*': '@markuplint/jsx-parser' },
			specs: { '.*': '@markuplint/react-spec' },
		},
		false,
		'ja',
	);
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: '属性「ROLE」は許可されていません。「role」ではありませんか？',
			raw: 'ROLE',
		},
	]);
});

// React moves a `<style>` that has `href` and `precedence`, and a `<link rel="stylesheet">` that has
// `precedence`, to the `<head>` (https://react.dev/reference/react-dom/components/style), so these are
// the attributes of a React that does.
test('[no-unknown-attr-047] React: href and precedence of a style element, and precedence of a link element', async () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	expect((await mlRuleTest(rule, '<style href="a" precedence="b"></style>', react)).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<link rel="stylesheet" href="a" precedence="b" />', react)).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-048] the spec for a React that does not move elements does not have them', async () => {
	const react18 = {
		parser: { '.*': '@markuplint/jsx-parser' },
		specs: { '.*': '@markuplint/react-spec/react-18' },
	};
	expect(
		(await mlRuleTest(rule, '<link rel="stylesheet" href="a" precedence="b" />', react18)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 33,
			message: 'The "precedence" attribute is disallowed',
			raw: 'precedence',
		},
	]);
});

// The IDL attribute `acceptCharset` reflects the `accept-charset` content attribute
// (https://html.spec.whatwg.org/multipage/forms.html#htmlformelement), as `httpEquiv` reflects `http-equiv`.
test('[no-unknown-attr-049] React: acceptCharset is the accept-charset attribute of a form element', async () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	expect(
		(await mlRuleTest(rule, '<form action="/submit" acceptCharset="utf-8"></form>', react)).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-050] React: accept-charset suggests the property', async () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	expect(
		(await mlRuleTest(rule, '<form action="/submit" accept-charset="utf-8"></form>', react)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "accept-charset" attribute is disallowed. Did you mean "acceptCharset"?',
			raw: 'accept-charset',
		},
	]);
});

test('[no-unknown-attr-051] React: httpEquiv is the http-equiv attribute of a meta element, and the content spelling suggests it', async () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };
	expect(
		(await mlRuleTest(rule, '<meta httpEquiv="X-UA-Compatible" content="ie=edge" />', react)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<meta http-equiv="X-UA-Compatible" content="ie=edge" />', react)).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "http-equiv" attribute is disallowed. Did you mean "httpEquiv"?',
			raw: 'http-equiv',
		},
	]);
});

test('[no-unknown-attr-052] HTML: accept-charset of a form element is allowed, and acceptcharset is not', async () => {
	expect((await mlRuleTest(rule, '<form action="/submit" accept-charset="utf-8"></form>')).violations).toStrictEqual(
		[],
	);
	expect((await mlRuleTest(rule, '<form action="/submit" acceptcharset="utf-8"></form>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "acceptcharset" attribute is disallowed. Did you mean "accept-charset"?',
			raw: 'acceptcharset',
		},
	]);
});

test('[no-unknown-attr-053] Svelte: acceptCharset and accept-charset are both the attribute of a form element', async () => {
	const svelte = { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } };
	expect(
		(await mlRuleTest(rule, '<form action="/submit" acceptCharset="utf-8"></form>', svelte)).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<form action="/submit" accept-charset="utf-8"></form>', svelte)).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-054] HTML: the attributes that specifications other than the HTML Standard define are known', async () => {
	// Remote Playback, Picture-in-Picture, WICG controls-list, HTML Media Capture and the Entries API
	for (const html of [
		'<audio controlslist="nodownload" disableremoteplayback></audio>',
		'<video controlslist="nodownload" disablepictureinpicture disableremoteplayback></video>',
		'<input type="file" accept="image/*" capture="user" webkitdirectory>',
		'<img src="a.png" alt="photo" controls>',
	]) {
		expect((await mlRuleTest(rule, html)).violations, html).toStrictEqual([]);
	}
});

test('[no-unknown-attr-055] SVG: pattern x and y, mask-type of mask and in of feDisplacementMap are known', async () => {
	// https://w3c.github.io/svgwg/svg2-draft/pservers.html#PatternElementXAttribute
	// https://drafts.csswg.org/css-masking-1/#propdef-mask-type
	// https://drafts.csswg.org/filter-effects-1/#feDisplacementMapElement
	const svg = `<svg xmlns="http://www.w3.org/2000/svg">
<pattern x="1" y="2" width="3" height="4"></pattern>
<mask mask-type="alpha"></mask>
<filter><feDisplacementMap in="SourceGraphic" in2="SourceAlpha"></feDisplacementMap></filter>
</svg>`;
	expect((await mlRuleTest(rule, svg)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-056] SVG: an attribute that no specification defines for the element is known by its status flag', async () => {
	// SVG Animations: the attributeType attribute is not supported by SVG (obsolete), and SVG 2 gives defs and
	// pattern no conditional processing attributes (non-standard, as BCD has them).
	const svg = `<svg xmlns="http://www.w3.org/2000/svg">
<animate attributeType="XML"></animate>
<defs systemLanguage="ja"></defs>
<pattern systemLanguage="ja"></pattern>
</svg>`;
	const { violations } = await mlRuleTest(rule, svg);
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-057] SVG: decoding of the image element is known, though no specification defines it for the element', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg xmlns="http://www.w3.org/2000/svg"><image href="a.png" decoding="async"></image></svg>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-058] audio: disablepictureinpicture is defined for the video element only', async () => {
	// https://w3c.github.io/picture-in-picture/#disable-pip
	const { violations } = await mlRuleTest(rule, '<audio disablepictureinpicture></audio>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "disablepictureinpicture" attribute is disallowed',
			raw: 'disablepictureinpicture',
		},
	]);
});

test('[no-unknown-attr-059] iframe: fetchpriority is defined for img, link and script only', async () => {
	// https://html.spec.whatwg.org/multipage/indices.html#attributes-3
	const { violations } = await mlRuleTest(rule, '<iframe fetchpriority="high"></iframe>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			message: 'The "fetchpriority" attribute is disallowed',
			raw: 'fetchpriority',
		},
	]);
});

test('[no-unknown-attr-060] an obsolete element takes the global attributes of HTML', async () => {
	// https://html.spec.whatwg.org/multipage/dom.html#global-attributes
	const { violations } = await mlRuleTest(rule, '<acronym class="a" title="t"></acronym>');
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-061] part and exportparts are known on HTML, SVG and MathML elements', async () => {
	// https://drafts.csswg.org/css-shadow-1/#part-attr
	const html = `<div part="a b" exportparts="a, b : c"></div>
<svg xmlns="http://www.w3.org/2000/svg"><rect part="a" exportparts="b"></rect><circle part="a"></circle></svg>
<math><mi part="a" exportparts="b"></mi></math>`;
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-062] customelementregistry is known on every HTML element', async () => {
	// https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	const html =
		'<div customelementregistry><span customelementregistry></span><my-element customelementregistry></my-element></div>';
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-063] customelementregistry is not an attribute of an SVG or a MathML element', async () => {
	// > All HTML elements may have the customelementregistry content attribute set.
	// @see https://html.spec.whatwg.org/multipage/custom-elements.html#the-customelementregistry-attribute
	expect((await mlRuleTest(rule, '<svg customelementregistry></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "customelementregistry" attribute is disallowed',
			raw: 'customelementregistry',
		},
	]);
	expect((await mlRuleTest(rule, '<math customelementregistry></math>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 7,
			message: 'The "customelementregistry" attribute is disallowed',
			raw: 'customelementregistry',
		},
	]);
});

test.each([
	['<svg hidden></svg>', 6, 'hidden'],
	['<svg accesskey="a"></svg>', 6, 'accesskey'],
	['<svg popover></svg>', 6, 'popover'],
	['<svg><circle hidden></circle></svg>', 14, 'hidden'],
	['<svg><g popover></g></svg>', 9, 'popover'],
	['<svg><a href="#" accesskey="a"></a></svg>', 18, 'accesskey'],
])(
	'[no-unknown-attr-064] an SVG element does not take the global attributes of HTML elements: %s',
	async (html, col, raw) => {
		// > The following attributes are common to and may be specified on all HTML elements (even those not defined in this specification):
		// @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: `The "${raw}" attribute is disallowed`, raw },
		]);
	},
);

test('[no-unknown-attr-067] the attributes of the HTML a element are known on the MathML a element', async () => {
	// > The a element accepts the attributes described in 2.1.3 Global Attributes as well as corresponding attributes of the HTML <a> element: href, target, download, ping, rel, hreflang, type, referrerpolicy
	// @see https://w3c.github.io/mathml-core/#the-a-element
	const html =
		'<math><a href="/x" target="_blank" download ping="https://example.com/p" rel="noopener" hreflang="en" type="text/html" referrerpolicy="origin"><mi>x</mi></a></math>';
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<math><a foo="x"><mi>x</mi></a></math>')).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 10, message: 'The "foo" attribute is disallowed', raw: 'foo' },
	]);
});

test.each([
	'<svg><defs slot="icon" nonce="abc" elementtiming="c"></defs><desc slot="x"></desc></svg>',
	'<svg><linearGradient slot="icon"></linearGradient><script nonce="abc"></script></svg>',
	'<math slot="a" nonce="b" elementtiming="c"><mi slot="x">x</mi></math>',
])(
	'[no-unknown-attr-066] the attributes that any element takes are known on every SVG and MathML element: %s',
	async html => {
		// > DOM defines the user agent requirements for the class, id, and slot attributes for any element in any namespace.
		// @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	'<svg slot="icon" nonce="abc" xml:lang="en" lang="en" part="a" exportparts="b" elementtiming="c"></svg>',
	'<svg><g slot="icon" nonce="abc" xml:lang="en"></g><text elementtiming="c">a</text></svg>',
	'<svg><image href="a.png" slot="icon" elementtiming="c"></image></svg>',
])('[no-unknown-attr-065] the attributes that any element takes are known on an SVG element: %s', async html => {
	// > DOM defines the user agent requirements for the class, id, and slot attributes for any element in any namespace.
	// @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
	//
	// > Elements that have a nonce content attribute ensure that the cryptographic nonce is only exposed to script […] exposing it to script via the HTMLOrSVGOrMathMLElement interface mixin
	// @see https://html.spec.whatwg.org/multipage/urls-and-fetching.html#nonce-attributes
	//
	// > Elements that have a "elementtiming" content attribute are reported in the report image element timing and the report text element timing algorithms.
	// @see https://w3c.github.io/element-timing/#sec-elements-exposed
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-068] React: framework attributes from #extends are known on an SVG element', async () => {
	const parser = { '.*': '@markuplint/jsx-parser' };
	const specs = { '.*': '@markuplint/react-spec' };
	// Known when the React spec supplies `#extends`
	expect((await mlRuleTest(rule, '<svg ref={svgRef} />', { parser, specs })).violations).toStrictEqual([]);
	// HTML-only globals still do not leak onto SVG through that path
	expect((await mlRuleTest(rule, '<svg hidden />', { parser, specs })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "hidden" attribute is disallowed. Did you mean "children"?',
			raw: 'hidden',
		},
	]);
	// Without a framework spec, `ref` stays unknown on SVG
	expect((await mlRuleTest(rule, '<svg ref={svgRef} />', { parser })).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "ref" attribute is disallowed',
			raw: 'ref',
		},
	]);
});

test('[no-unknown-attr-069] SVG: the animation event attributes belong to the animation elements, not to discard', async () => {
	// > Below are the definitions for the animation event attributes. These can be specified on the animation elements.
	// @see https://w3c.github.io/svgwg/svg2-draft/interact.html#AnimationEvents
	// > The event attributes for these animation events have no effect on other elements.
	// @see https://w3c.github.io/svgwg/svg2-draft/interact.html#RelationshipWithUIEVENTS
	// `discard`, which the `for` of the definition also names (as webref extracts it), is defined by neither SVG 2
	// nor SVG Animations any more.
	for (const name of ['animate', 'animateMotion', 'animateTransform', 'set']) {
		const html = `<svg><${name} onbegin="a()" onend="b()" onrepeat="c()"></${name}></svg>`;
		expect((await mlRuleTest(rule, html)).violations, name).toStrictEqual([]);
	}
	expect((await mlRuleTest(rule, '<svg><rect onbegin="a()"></rect></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 12,
			message: 'The "onbegin" attribute is disallowed. Did you mean "onseeking"?',
			raw: 'onbegin',
		},
	]);
	expect(
		(await mlRuleTest(rule, '<svg><discard onbegin="a()" onend="b()" onrepeat="c()"></discard></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 15,
			message: 'The "onbegin" attribute is disallowed. Did you mean "begin"?',
			raw: 'onbegin',
		},
		{
			severity: 'error',
			line: 1,
			col: 29,
			message: 'The "onend" attribute is disallowed. Did you mean "onended"?',
			raw: 'onend',
		},
		{
			severity: 'error',
			line: 1,
			col: 41,
			message: 'The "onrepeat" attribute is disallowed. Did you mean "onreset"?',
			raw: 'onrepeat',
		},
	]);
});

test('[no-unknown-attr-070] SVG: feBlend takes no-composite', async () => {
	// > no-composite = "no-composite"
	// @see https://drafts.csswg.org/filter-effects-1/#element-attrdef-feblend-no-composite
	expect(
		(await mlRuleTest(rule, '<svg><feBlend no-composite="no-composite"></feBlend></svg>')).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><feBlend no-composite></feBlend></svg>')).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<svg><feComposite no-composite="no-composite"></feComposite></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 19,
			message: 'The "no-composite" attribute is disallowed',
			raw: 'no-composite',
		},
	]);
});

test('[no-unknown-attr-071] iframe takes connectionallowlist, in either case', async () => {
	// > The connectionAllowlist content attribute gives the connection allowlist which the embedder requires of the Document the iframe frames.
	// @see https://w3c.github.io/connection-allowlists/#connection-allowlist-attribute
	expect(
		(await mlRuleTest(rule, '<iframe connectionallowlist="(response-origin)"></iframe>')).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<iframe connectionAllowlist="(response-origin)"></iframe>')).violations,
	).toStrictEqual([]);
});

// The attributes of each element are the ones its SVG 1.1 element summary lists (`Attributes:`).
// @see https://www.w3.org/TR/SVG11/fonts.html#FontFaceElement
// @see https://www.w3.org/TR/SVG11/fonts.html#KernElements
test('[no-unknown-attr-072] the attributes that SVG 1.1 gives the elements that SVG 2 removed are known', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><defs><font-face units-per-em="1000" panose-1="0" font-family="x"/><font horiz-adv-x="1"><hkern u1="a" u2="b" k="1"/><glyph unicode="a" glyph-name="a" d="M0 0"/></font></defs><text><tref xml:base="a" requiredFeatures="x" xlink:type="simple" alignment-baseline="middle"/></text><animateColor attributeType="CSS" attributeName="fill" to="red"/></svg>',
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><defs><font><hkern foo="1"/></font></defs></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 25,
			message: 'The "foo" attribute is disallowed',
			raw: 'foo',
		},
	]);
});

// > Content attributes: Global attributes. ActivationBlockersMixin attributes. PowerfulFeatureObserver attributes.
// > autolocate — Whether to locate right away (if permission has already been granted).
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
// > ontrack — Event handler IDL attribute for the track event handler of type Event. It is fired when activation was
// > successful and a media stream is available.
// @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
test('[no-unknown-attr-073] the attributes of the capability elements', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<geolocation autolocate watch onlocation="f()" onpromptaction="f()" onpromptdismiss="f()" onvalidationstatuschange="f()"></geolocation><camera ontrack="f()"></camera><microphone ontrack="f()"></microphone><usermedia onstream="f()"></usermedia>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(
				rule,
				'<microphone onstream="f()"></microphone><usermedia ontrack="f()"></usermedia><geolocation ontrack="f()"></geolocation>',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 13,
			message: 'The "onstream" attribute is disallowed. Did you mean "onscroll"?',
			raw: 'onstream',
		},
		{
			severity: 'error',
			line: 1,
			col: 52,
			message: 'The "ontrack" attribute is disallowed. Did you mean "onclick"?',
			raw: 'ontrack',
		},
		{
			severity: 'error',
			line: 1,
			col: 91,
			message: 'The "ontrack" attribute is disallowed. Did you mean "onclick"?',
			raw: 'ontrack',
		},
	]);
	expect((await mlRuleTest(rule, '<camera onstream="f()"></camera>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 9,
			message: 'The "onstream" attribute is disallowed. Did you mean "onscroll"?',
			raw: 'onstream',
		},
	]);
});

/**
 * @see https://wicg.github.io/install-element/#install-element
 * > Content attributes: Global attributes. manifest. manifestid. oninstallresult. onvalidationstatuschange.
 * > The <install> element is not form-associated. It does not define a disabled content attribute; activation blockers represent whether the native control can currently be activated.
 */
test('[no-unknown-attr-074] the install element takes manifest, manifestid and its two event handlers, which no other element takes', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<install manifest="/m.json" manifestid="/app" oninstallresult="f()" onvalidationstatuschange="f()"></install>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<install ontrack="f()" onpromptaction="f()" disabled></install>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'The "ontrack" attribute is disallowed. Did you mean "onclick"?',
			raw: 'ontrack',
		},
		{
			severity: 'error',
			line: 1,
			col: 24,
			message: 'The "onpromptaction" attribute is disallowed. Did you mean "oncompositionend"?',
			raw: 'onpromptaction',
		},
		{
			severity: 'error',
			line: 1,
			col: 45,
			message: 'The "disabled" attribute is disallowed. Did you mean "onstalled"?',
			raw: 'disabled',
		},
	]);
	expect((await mlRuleTest(rule, '<div oninstallresult="f()"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "oninstallresult" attribute is disallowed',
			raw: 'oninstallresult',
		},
	]);
});

/**
 * @see https://immersive-web.github.io/model-element/#the-model-element
 * > Content Attributes: Global attributes autoplay — Start the model’s animation automatically when the resource is loaded stagemode — Allows the user to interact with the model in a specified mode crossorigin — Credentials mode for model, environment-map, and poster requests height — Vertical dimension loop — Whether to repeat the model’s animation poster — Image preview to show before the model is ready to display src — Address of the resource width — Horizontal dimension
 */
test('[no-unknown-attr-075] the model element takes its attributes, not controls or the other attributes of video', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<model src="a.glb" autoplay loop stagemode="orbit" crossorigin="anonymous" width="1" height="1" poster="a.png"></model>',
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<model controls playsinline></model>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 8,
			message: 'The "controls" attribute is disallowed. Did you mean "onscroll"?',
			raw: 'controls',
		},
		{
			severity: 'error',
			line: 1,
			col: 17,
			message: 'The "playsinline" attribute is disallowed',
			raw: 'playsinline',
		},
	]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Content attributes: Global attributes width — Horizontal dimension height — Vertical dimension allow — Permissions policy to be applied to the fencedframe’s contents
 *
 * @see https://wicg.github.io/fenced-frame/#onfencedtreeclick-header
 * > Additionally, the list of event handler content attributes which may be specified on any HTML element in [HTML] is modified to include a new row: onfencedtreeclick
 */
test('[no-unknown-attr-076] the fencedframe element takes allow, sandbox, width and height, not src, name or srcdoc of iframe nor its config IDL attribute; any element takes onfencedtreeclick', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<fencedframe allow="fullscreen" sandbox="allow-scripts" width="300" height="150"></fencedframe>',
			)
		).violations,
	).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<fencedframe src="a.html" name="a" srcdoc="x" config="c"></fencedframe>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "src" attribute is disallowed',
			raw: 'src',
		},
		{
			severity: 'error',
			line: 1,
			col: 27,
			message: 'The "name" attribute is disallowed',
			raw: 'name',
		},
		{
			severity: 'error',
			line: 1,
			col: 36,
			message: 'The "srcdoc" attribute is disallowed',
			raw: 'srcdoc',
		},
		{
			severity: 'error',
			line: 1,
			col: 47,
			message: 'The "config" attribute is disallowed',
			raw: 'config',
		},
	]);
	expect((await mlRuleTest(rule, '<div onfencedtreeclick="f()"></div>')).violations).toStrictEqual([]);
	expect(
		(await mlRuleTest(rule, '<fencedframe allowfullscreen loading="lazy"></fencedframe>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 14,
			message: 'The "allowfullscreen" attribute is disallowed',
			raw: 'allowfullscreen',
		},
		{
			severity: 'error',
			line: 1,
			col: 30,
			message: 'The "loading" attribute is disallowed',
			raw: 'loading',
		},
	]);
	expect((await mlRuleTest(rule, '<fencedframe onfencedtreeclick="f()"></fencedframe>')).violations).toStrictEqual(
		[],
	);
	// The handler joins the `GlobalEventHandlers` mixin, which SVG elements include, and the data gives SVG elements
	// every handler of that mixin (`#GlobalEventAttrs`), as it does `onscrollend`.
	// @see https://wicg.github.io/fenced-frame/#onfencedtreeclick-header
	// > The GlobalEventHandlers interface is modified as follows:
	expect((await mlRuleTest(rule, '<svg><rect onfencedtreeclick="f()"/></svg>')).violations).toStrictEqual([]);
});

// > Moved the ‘discard’ element to the split-out SVG Animations module.
// @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
// (SVG Animations does not define it; SVG Tiny 1.2 is its only definition)
// > attributes are available on all elements defined by SVG Tiny 1.2
// @see https://www.w3.org/TR/SVGTiny12/struct.html#Core.attrib
test('[no-unknown-attr-077] the discard element takes what SVG 2 gives every element and what SVG Tiny 1.2 gives it', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<svg><discard onclick="a()" begin="1s" href="#a" xlink:href="#a" xml:base="a" xml:lang="en" xml:id="d" requiredFeatures="x" requiredFonts="f" requiredFormats="image/png" about="#a" typeof="t" content="c" datatype="d" property="p" rel="r" resource="r" rev="r" xlink:title="t" xlink:type="simple" xlink:role="r" xlink:arcrole="r" xlink:show="other" xlink:actuate="onLoad"></discard></svg>',
			)
		).violations,
	).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<svg><discard foo="1"></discard></svg>')).violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 15, message: 'The "foo" attribute is disallowed', raw: 'foo' },
	]);
});

// > The ‘lang’ attribute in the XML namespace may be used on SVG elements in XML documents.
// @see https://w3c.github.io/svgwg/svg2-draft/struct.html#LangSpaceAttrs
// Every SVG element is held to have it by `test/structure.spec.mjs` of `@markuplint/html-spec`.
test.each([
	'<svg><animate xml:lang="en" attributeName="x" to="1"/></svg>',
	'<svg><linearGradient><stop xml:lang="en"/></linearGradient></svg>',
	'<svg><title xml:lang="en">T</title></svg>',
])('[no-unknown-attr-078] xml:lang is known on the SVG elements that lacked it: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-079] an attribute in the XML namespace that no specification defines is still not allowed', async () => {
	expect(
		(await mlRuleTest(rule, '<svg><linearGradient><stop xml:foo="x"/></linearGradient></svg>')).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 28,
			message: 'The "xml:foo" attribute is disallowed. Did you mean "xml:lang"?',
			raw: 'xml:foo',
		},
	]);
});

describe('a prop of a component that its `as` attribute makes stand for an element', () => {
	const react = { parser: { '.*': '@markuplint/jsx-parser' }, specs: { '.*': '@markuplint/react-spec' } };

	test('[no-unknown-attr-080] is not judged against the element: the component may take it for itself', async () => {
		expect((await mlRuleTest(rule, '<p foo="x">p</p>', react)).violations.length).toBe(1);
		expect((await mlRuleTest(rule, '<Text foo="x" as="p">p</Text>', react)).violations).toStrictEqual([]);
	});

	test('[no-unknown-attr-081] is not given the name of its IDL property as a suggestion', async () => {
		expect((await mlRuleTest(rule, '<p tabindex="0">p</p>', react)).violations.length).toBe(1);
		expect((await mlRuleTest(rule, '<Text tabindex="0" as="p">p</Text>', react)).violations).toStrictEqual([]);
	});

	test('[no-unknown-attr-082] is judged when `allowToAddPropertiesForPretender` is `false`', async () => {
		const { violations } = await mlRuleTest(rule, '<Text foo="x" as="p">p</Text>', {
			...react,
			rule: { options: { allowToAddPropertiesForPretender: false } },
		});
		expect(violations.length).toBe(1);
		expect(violations[0]?.raw).toBe('foo');
	});
});

const patternSpecs = { '.*': fileURLToPath(new URL('../name-pattern-fixture.mjs', import.meta.url)) };

test('[no-unknown-attr-083] a member of a family of names (a key ending with -*) is known; the prefix alone, the key and a name without the prefix are not, and the key is never suggested', async () => {
	const { violations } = await mlRuleTest(rule, '<div foo-name bar-x="1" bar-baz-y foo- foox></div><p foo-*></p>', {
		specs: patternSpecs,
	});
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col: 35, raw: 'foo-', message: 'The "foo-" attribute is disallowed' },
		{ severity: 'error', line: 1, col: 40, raw: 'foox', message: 'The "foox" attribute is disallowed' },
		{ severity: 'error', line: 1, col: 54, raw: 'foo-*', message: 'The "foo-*" attribute is disallowed' },
	]);
	const jsx = await mlRuleTest(rule, '<div foo-user-name bar-x={1} />', {
		specs: patternSpecs,
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(jsx.violations).toStrictEqual([]);
});

test('[no-unknown-attr-084] the attributes of DOM Localization, a proposal, are known; msg- and msgx are not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<h1 msg="greeting" msg-username="John" msg- msgx></h1><link rel="messages" hreftemplate="/l/:lang.msg" langavailable="ar" langfallback="ar">',
			)
		).violations,
	).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 40,
			message: 'The "msg-" attribute is disallowed. Did you mean "msg"?',
			raw: 'msg-',
		},
		{
			severity: 'error',
			line: 1,
			col: 45,
			message: 'The "msgx" attribute is disallowed. Did you mean "msg"?',
			raw: 'msgx',
		},
	]);
});

test('[no-unknown-attr-085] msg and msg-* of DOM Localization are attributes of HTML elements only', async () => {
	expect((await mlRuleTest(rule, '<svg msg="a" msg-x="b"></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "msg" attribute is disallowed. Did you mean "mask"?',
			raw: 'msg',
		},
		{ severity: 'error', line: 1, col: 14, message: 'The "msg-x" attribute is disallowed', raw: 'msg-x' },
	]);
});

test('[no-unknown-attr-086] overscrollcontainer and overscrollarea of Declarative Overscroll Actions are known on HTML elements', async () => {
	expect(
		(await mlRuleTest(rule, '<div overscrollcontainer="overlay"><nav overscrollarea></nav></div>')).violations,
	).toStrictEqual([]);
});

test('[no-unknown-attr-087] overscrollcontainer is unknown on an SVG element', async () => {
	expect((await mlRuleTest(rule, '<svg overscrollcontainer></svg>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "overscrollcontainer" attribute is disallowed',
			raw: 'overscrollcontainer',
		},
	]);
});

test.each([
	'<canvas content="drawable" onpaint="draw()" onelementgeometryupdate="f()"><p drawable>x</p></canvas>',
	'<div drawable></div>',
])('[no-unknown-attr-088] the attributes of HTML-in-Canvas are known where it puts them: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<div onpaint="draw()"></div>', 'onpaint', 6, 'The "onpaint" attribute is disallowed. Did you mean "onplaying"?'],
	[
		'<div onelementgeometryupdate="f()"></div>',
		'onelementgeometryupdate',
		6,
		'The "onelementgeometryupdate" attribute is disallowed',
	],
])(
	'[no-unknown-attr-089] an event handler of HTML-in-Canvas is unknown on an element other than canvas: %s',
	async (html, raw, col, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each(['<svg><rect drawable /></svg>', '<math><mi drawable>x</mi></math>'])(
	'[no-unknown-attr-090] drawable of HTML-in-Canvas is known on an SVG or MathML element: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test('[no-unknown-attr-091] defaultindeterminate, a proposal, is known on input', async () => {
	expect((await mlRuleTest(rule, '<input type="checkbox" defaultindeterminate>')).violations).toStrictEqual([]);
});

test('[no-unknown-attr-092] defaultindeterminate is unknown on an element other than input', async () => {
	expect((await mlRuleTest(rule, '<div defaultindeterminate></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "defaultindeterminate" attribute is disallowed',
			raw: 'defaultindeterminate',
		},
	]);
});

test('[no-unknown-attr-093] the fetch attributes of a template include, a proposal, are known on template', async () => {
	const html =
		'<template for="a" src="/a.fragment" crossorigin="anonymous" referrerpolicy="no-referrer" integrity="sha256-abc" fetchpriority="low" sanitizer="unsafe"></template>';
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test('[no-unknown-attr-094] the other fetching attributes stay unknown on template, and the names on another element', async () => {
	expect(
		(await mlRuleTest(rule, '<template for="a" src="/a" href="/b" loading="lazy"></template>')).violations.map(
			v => v.raw,
		),
	).toStrictEqual(['href', 'loading']);
	expect(
		(await mlRuleTest(rule, '<div src="/a" crossorigin="anonymous" sanitizer="unsafe"></div>')).violations.map(
			v => v.raw,
		),
	).toStrictEqual(['src', 'crossorigin', 'sanitizer']);
});

test('[no-unknown-attr-095] the global nonce is known on a template include', async () => {
	expect(
		(await mlRuleTest(rule, '<template for="a" src="/a.fragment" nonce="x"></template>')).violations,
	).toStrictEqual([]);
});

test.each([
	'<a href="/a" windowfeatures="split,splitposition=right,splitsize=40">a</a>',
	'<area href="/a" windowfeatures="popup,width=640" alt="x">',
	'<form action="/r" windowfeatures="popup,width=640,height=480"></form>',
	'<a href="" WINDOWFEATURES="popup">a</a>',
])('[no-unknown-attr-096] windowfeatures, a proposal, is known on a, area and form: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<div windowfeatures="popup"></div>', 6],
	['<button windowfeatures="popup">b</button>', 9],
	['<svg><a href="/a" windowfeatures="popup"></a></svg>', 19],
])('[no-unknown-attr-097] windowfeatures is unknown on another element: %s', async (html, col) => {
	const { violations } = await mlRuleTest(rule, html);
	expect(violations.map(v => [v.col, v.raw])).toStrictEqual([[col, 'windowfeatures']]);
});

test.each([
	'<button priority="higher">b</button>',
	'<button hint="destructive">b</button>',
	'<button hint="destructive" priority="lower" type="button">b</button>',
])('[no-unknown-attr-098] priority and hint of the button proposal are known on button: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<div priority="higher"></div>', 6, 'priority', 'The "priority" attribute is disallowed'],
	['<div hint="destructive"></div>', 6, 'hint', 'The "hint" attribute is disallowed'],
	['<a href="/a" priority="higher">a</a>', 14, 'priority', 'The "priority" attribute is disallowed'],
	[
		'<input type="button" hint="destructive">',
		22,
		'hint',
		'The "hint" attribute is disallowed. Did you mean "height"?',
	],
	['<input type="button" priority="higher">', 22, 'priority', 'The "priority" attribute is disallowed'],
])(
	'[no-unknown-attr-099] priority and hint of the button proposal stay unknown beyond button: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<time calendar="gregory" datefields="year-month-day" datelength="long" datetime="2026-06-17" format="date" hour12 timeprecision="second" timezone="input" timezonestyle="short">t</time>',
	'<time datetime="2026-06-17T08:13:41.099Z" format="datetime">fallback</time>',
	'<time FORMAT="date" datetime="2026-06-17">t</time>',
])('[no-unknown-attr-100] the formatting attributes of the time proposal are known on time: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<div format="date"></div>', 6, 'format', 'The "format" attribute is disallowed. Did you mean "onformdata"?'],
	['<ins datefields="year-month"></ins>', 6, 'datefields', 'The "datefields" attribute is disallowed'],
	['<div timezone="input"></div>', 6, 'timezone', 'The "timezone" attribute is disallowed. Did you mean "dropzone"?'],
])(
	'[no-unknown-attr-101] the formatting attributes of the time proposal stay unknown beyond time: %s',
	async (html, col, raw, message) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each([
	'<link import="foo" rel="stylesheet">',
	'<link import="./foo.css" rel="stylesheet">',
	'<link import="foo" rel="STYLESHEET">',
	'<link href="/a.css" import="foo" rel="stylesheet">',
])('[no-unknown-attr-102] import, a proposal, is known on link: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

test.each([
	['<style import="foo"></style>', 8],
	['<script import="foo"></script>', 9],
	['<a import="foo">a</a>', 4],
])('[no-unknown-attr-103] import stays unknown beyond link: %s', async (html, col) => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
		{ severity: 'error', line: 1, col, message: 'The "import" attribute is disallowed', raw: 'import' },
	]);
});

test.each([
	'<template shadowrootmode="open" shadowrootreferencetarget="i"></template>',
	'<template SHADOWROOTREFERENCETARGET="i"></template>',
])('[no-unknown-attr-104] shadowrootreferencetarget is known on template: %s', async html => {
	expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
});

/**
 * @see https://immersive-web.github.io/model-element/#surfacecolor-attribute
 * > If present, its value MUST be a CSS <color> as defined in [CSS-COLOR-4].
 */
test('[no-unknown-attr-105] surfacecolor is an attribute of the model element only', async () => {
	expect((await mlRuleTest(rule, '<model surfacecolor="red"></model>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div surfacecolor="red"></div>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 6,
			message: 'The "surfacecolor" attribute is disallowed',
			raw: 'surfacecolor',
		},
	]);
});

test('[no-unknown-attr-106] disabled is known on the toolbar element, and orientation, which the proposal leaves open, is not', async () => {
	expect((await mlRuleTest(rule, '<toolbar disabled></toolbar>')).violations).toStrictEqual([]);
	// The explainer's IDL has no name or form: the element is not a form control
	expect((await mlRuleTest(rule, '<toolbar name="x" form="f"></toolbar>')).violations.map(v => v.raw)).toStrictEqual([
		'name',
		'form',
	]);
	expect((await mlRuleTest(rule, '<toolbar orientation="vertical"></toolbar>')).violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 10,
			message: 'The "orientation" attribute is disallowed',
			raw: 'orientation',
		},
	]);
});

test('[no-unknown-attr-107] the poster element takes the global attributes only', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><video src="a.mp4"><poster hidden foo="1"><img alt="x" src="a" width="1" height="1"></poster></video></div>',
			)
		).violations,
	).toStrictEqual([
		{ severity: 'error', line: 1, col: 40, message: 'The "foo" attribute is disallowed', raw: 'foo' },
	]);
});

test('[no-unknown-attr-108] the menu elements take the attributes that the pull request gives them', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitem command="show-modal" commandfor="d" disabled>a</menuitem><menuitemcheckbox defaultchecked disabled>b</menuitemcheckbox><menuitemradio defaultchecked disabled>c</menuitemradio></menubar></div>',
			)
		).violations,
	).toStrictEqual([]);
});

test.each([
	[
		'<div><menubar><menuitem checked>a</menuitem></menubar></div>',
		25,
		'The "checked" attribute is disallowed. Did you mean "onseeked"?',
		'checked',
	],
	[
		'<div><menubar><menuitemcheckbox command="show-modal">b</menuitemcheckbox></menubar></div>',
		33,
		'The "command" attribute is disallowed. Did you mean "oncommand"?',
		'command',
	],
	[
		'<div><menubar><menuitemradio commandfor="d">c</menuitemradio></menubar></div>',
		30,
		'The "commandfor" attribute is disallowed',
		'commandfor',
	],
	[
		'<div><menubar><menuitem defaultchecked>d</menuitem></menubar></div>',
		25,
		'The "defaultchecked" attribute is disallowed',
		'defaultchecked',
	],
	[
		'<div><menubar disabled></menubar></div>',
		15,
		'The "disabled" attribute is disallowed. Did you mean "onstalled"?',
		'disabled',
	],
	[
		'<div><menulist command></menulist></div>',
		16,
		'The "command" attribute is disallowed. Did you mean "oncommand"?',
		'command',
	],
	[
		'<div><menubar><submenu disabled></submenu></menubar></div>',
		24,
		'The "disabled" attribute is disallowed. Did you mean "onstalled"?',
		'disabled',
	],
])(
	'[no-unknown-attr-109] an attribute that the pull request does not give the menu element is unknown: %s',
	async (html, col, message, raw) => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message, raw },
		]);
	},
);

test.each(['<foo:div href="a"></foo:div>', '<svg:rect href="a"></svg:rect>', '<foo href="a"></foo>'])(
	'[no-unknown-attr-110] the attributes of an element that no specification has are not known: %s',
	async html => {
		expect((await mlRuleTest(rule, html)).violations).toStrictEqual([]);
	},
);

test.each([
	['<svg><svg:rect href="a" /></svg>', '@markuplint/jsx-parser', 16],
	['<template><svg><svg:rect href="a" /></svg></template>', '@markuplint/vue-parser', 26],
])('[no-unknown-attr-111] an element of SVG that code makes has no prefix: %s %s', async (code, parser, col) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': parser } });
	expect(violations).toStrictEqual([
		{ severity: 'error', line: 1, col, message: 'The "href" attribute is disallowed', raw: 'href' },
	]);
});

test.each([
	['astro', '<a /* b="c" */ href="d">e</a>'],
	['astro', '<a // it\'s\n href="d">e</a>'],
	['svelte', '<a /* b="c" */ href="d">e</a>'],
	['svelte', '<a // it\'s\n href="d">e</a>'],
])('[no-unknown-attr-112] a comment in a tag has no attribute: %s %j', async (parser, code) => {
	const { violations } = await mlRuleTest(rule, code, { parser: { '.*': `@markuplint/${parser}-parser` } });
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-115] an attribute that `x-bind:` of Alpine.js binds in Astro is checked', async () => {
	const { violations } = await mlRuleTest(rule, '<a x-bind:hreff="u" x-bind:href="u">x</a>', {
		parser: { '.*': '@markuplint/astro-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ raw }) => raw)).toStrictEqual(['x-bind:hreff']);
});

test('[no-unknown-attr-116] htmx: hx-on takes an event of any name', async () => {
	const code = '<b hx-on:my-event="a" hx-on-my-event="a" data-hx-on:my-event="a">x</b>';
	const { violations } = await mlRuleTest(rule, code, { specs: { '.*': '@markuplint/htmx-spec' } });
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-117] Vue: the options name a bound attribute as it is written', async () => {
	const lint = async (options: object) => {
		const { violations } = await mlRuleTest(rule, '<template><b :foo="a">x</b></template>', {
			parser: { '.*': '@markuplint/vue-parser' },
			specs: { '.*': '@markuplint/vue-spec' },
			rule: { options },
		});
		return violations.length;
	};
	expect(await lint({})).toBe(1);
	expect(await lint({ allowAttrs: [':foo'] })).toBe(0);
	expect(await lint({ allowAttrs: ['foo'] })).toBe(0);
	expect(await lint({ allowAttrs: [':bar'] })).toBe(1);
	expect(await lint({ ignoreAttrNamePrefix: [':'] })).toBe(0);
});

test('[no-unknown-attr-118] an `image` has the attributes of an `img`', async () => {
	const raws = async (code: string) => (await mlRuleTest(rule, code)).violations.map(({ raw }) => raw);
	expect(await raws('<image src="a" alt="b" foo="c">')).toStrictEqual(['foo']);
});

test.each([
	['<template x-teleport.append="#a"></template>', []],
	['<template x-teleport.prepend="#a"></template>', []],
	['<template x-teleport.after="#a"></template>', ['x-teleport.after']],
] as const)('[no-unknown-attr-119] Alpine.js: the modifiers of x-teleport: %s', async (code, raws) => {
	const { violations } = await mlRuleTest(rule, code, {
		parser: { '.*': '@markuplint/alpine-parser' },
		specs: { '.*': '@markuplint/alpine-spec' },
	});
	expect(violations.map(({ raw }) => raw)).toStrictEqual(raws);
});

test.each([
	['svelte', '<script lang="ts"></script><a href={f({ a: b! })} {...{ c: d! }} foo={e}>g</a>', 66],
	['astro', '<a href={f({ a: b! })} {...{ c: d! }} foo={e}>g</a>', 39],
])(
	'[no-unknown-attr-120] what is left of a value with the types of TypeScript is no attribute: %s',
	async (language, code, col) => {
		const { violations } = await mlRuleTest(rule, code, {
			parser: { '.*': `@markuplint/${language}-parser` },
		});
		expect(violations).toStrictEqual([
			{ severity: 'error', line: 1, col, message: 'The "foo" attribute is disallowed', raw: 'foo' },
		]);
	},
);

test('[no-unknown-attr-121] Svelte: a value goes on to the end of its expressions', async () => {
	const options = { parser: { '.*': '@markuplint/svelte-parser' }, specs: { '.*': '@markuplint/svelte-spec' } };
	for (const code of [
		'<img alt="{b ? "c" : "d"}">',
		"<p class='f {b ? 'c' : 'd'}'>a</p>",
		'<p class=f{b ? "c" : "d"}>a</p>',
		'<p class={a}{b}>a</p>',
		'<p class={a}g>a</p>',
	]) {
		expect((await mlRuleTest(rule, code, options)).violations, code).toStrictEqual([]);
	}
});

const VUE_PARSER_AND_SPEC = {
	parser: { '.*': '@markuplint/vue-parser' },
	specs: { '.*': '@markuplint/vue-spec' },
};

test.each([
	'<template><input type="checkbox" indeterminate></template>',
	'<template><input type="checkbox" :indeterminate="a"></template>',
	'<template><input type="checkbox" :indeterminate="false"></template>',
	'<template><input type="checkbox" :indeterminate="true"></template>',
])('[no-unknown-attr-122] Vue sets the indeterminate property of a checkbox: %s', async code => {
	const { violations } = await mlRuleTest(rule, code, VUE_PARSER_AND_SPEC);
	expect(violations).toStrictEqual([]);
});

test('[no-unknown-attr-123] Vue: indeterminate is a known name on every input', async () => {
	const code = '<template><input type="text" indeterminate></template>';
	const { violations } = await mlRuleTest(rule, code, VUE_PARSER_AND_SPEC);
	expect(violations).toStrictEqual([]);
});
