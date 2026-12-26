import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[no-empty-palpable-content-001] No space', async () => {
	expect((await mlRuleTest(rule, '<div></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div>',
		},
	]);
	expect((await mlRuleTest(rule, '<p></p>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<p>',
		},
	]);
	expect((await mlRuleTest(rule, '<span></span>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<span>',
		},
	]);
	expect((await mlRuleTest(rule, '<li></li>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<li>',
		},
	]);
	expect((await mlRuleTest(rule, '<svg><rect /></svg>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-002] White space', async () => {
	expect((await mlRuleTest(rule, '<div> </div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div>',
		},
	]);
	expect((await mlRuleTest(rule, '<div>\n\t   \n\n</div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div>',
		},
	]);
});

test('[no-empty-palpable-content-003] Has content', async () => {
	expect((await mlRuleTest(rule, '<div>\n\ttext\n\n</div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div><img /></div>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-004] Element exception', async () => {
	expect((await mlRuleTest(rule, '<textarea></textarea>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-005] Ignore aria-busy', async () => {
	expect((await mlRuleTest(rule, '<div aria-busy="true"></div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div aria-busy="true">\n\t\n\n</div>')).violations).toStrictEqual([]);
	expect(
		(
			await mlRuleTest(rule, '<div aria-busy="true">\n\t\n\n</div>', {
				rule: {
					options: {
						ignoreIfAriaBusy: false,
					},
				},
			})
		).violations,
	).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div aria-busy="true">',
		},
	]);
});

test('[no-empty-palpable-content-006] an iframe is not reported when it is empty', async () => {
	expect((await mlRuleTest(rule, '<iframe></iframe>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-007] a pre that has text is not empty, whether the text starts on a new line or not', async () => {
	expect((await mlRuleTest(rule, '<pre>text</pre>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<pre>\n\ttext</pre>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<pre>text\ntext</pre>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<pre>\ntext</pre>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-008] audio, canvas, video, textarea and output are not reported when they are empty', async () => {
	expect((await mlRuleTest(rule, '<audio></audio>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<canvas></canvas>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<video></video>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<textarea></textarea>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<output></output>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-009] only ASCII white space is empty: a text of U+00A0 is content', async () => {
	// ASCII white space is inter-element whitespace, which is not content
	expect((await mlRuleTest(rule, '<p> \t\n\f\r </p>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<p>',
		},
	]);
	expect((await mlRuleTest(rule, '<p>\u00A0</p>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<p>\u2003</p>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<p>&nbsp;</p>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-010] a reference to U+0020 only is white space, which is empty', async () => {
	const { violations } = await mlRuleTest(rule, '<p>&#32;</p>');
	expect(violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<p>',
		},
	]);
});

test('[no-empty-palpable-content-011] aria-busy is true ASCII case-insensitively, and not with white space around it', async () => {
	expect((await mlRuleTest(rule, '<p aria-busy="TRUE"></p>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<p aria-busy=" true "></p>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<p aria-busy=" true ">',
		},
	]);
});

// > The geolocation element is a non-devolvable widget and is chiefly rendered like a button.
// @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-rendering
// > The camera element's presentation is left to the user agent. It's expected that the presentation is chiefly that
// > of a button, with text and/or an icon to indicate this is managing camera access.
// @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
test('[no-empty-palpable-content-012] the capability elements draw their own control', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><geolocation></geolocation><camera></camera><microphone></microphone><usermedia></usermedia></div>',
			)
		).violations,
	).toStrictEqual([]);
});

test('[no-empty-palpable-content-013] the install element is drawn by the user agent, so it is not empty', async () => {
	expect((await mlRuleTest(rule, '<div><install></install></div>')).violations).toStrictEqual([]);
});

/**
 * @see https://immersive-web.github.io/model-element/#model-poster-display
 * > Otherwise, the element represents transparent black with no natural dimensions. The absence of a model source alone MUST NOT be treated as a load failure for these display rules.
 */
test('[no-empty-palpable-content-014] the model element represents its model, its poster or transparent black, so it is not empty', async () => {
	expect((await mlRuleTest(rule, '<div><model src="a.glb"></model></div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div><model></model></div>')).violations).toStrictEqual([]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Content model: Nothing.
 */
test('[no-empty-palpable-content-015] the fencedframe element holds nothing, so it is not empty', async () => {
	expect((await mlRuleTest(rule, '<div><fencedframe></fencedframe></div>')).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div><fencedframe> </fencedframe></div>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-016] an element that may be busy when it is rendered is not reported', async () => {
	const config = { parser: { '.*': '@markuplint/jsx-parser' } };
	expect((await mlRuleTest(rule, '<div aria-busy="true"></div>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div aria-busy={busy}></div>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div {...props}></div>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div aria-busy="false"></div>', config)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div aria-busy="false">',
		},
	]);
	expect((await mlRuleTest(rule, '<div aria-busy="false" {...props}></div>', config)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<div {...props} aria-busy="false"></div>', config)).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 1,
			message: 'The element should not empty',
			raw: '<div {...props} aria-busy="false">',
		},
	]);
});

test('[no-empty-palpable-content-017] an empty toolbar element is reported, as an empty fieldset is, and one with a legend is not', async () => {
	expect((await mlRuleTest(rule, '<div><toolbar></toolbar></div>')).violations).toStrictEqual([
		{
			severity: 'warning',
			line: 1,
			col: 6,
			message: 'The element should not empty',
			raw: '<toolbar>',
		},
	]);
	expect((await mlRuleTest(rule, '<div><toolbar><legend>L</legend></toolbar></div>')).violations).toStrictEqual([]);
});

test('[no-empty-palpable-content-018] an empty menu item or submenu warns, an empty menubar or menulist does not', async () => {
	expect(
		(
			await mlRuleTest(
				rule,
				'<div><menubar><menuitem></menuitem></menubar><menubar></menubar><menulist></menulist><menubar><menuitemradio>r</menuitemradio></menubar><submenu></submenu></div>',
			)
		).violations,
	).toStrictEqual([
		{ severity: 'warning', line: 1, col: 15, message: 'The element should not empty', raw: '<menuitem>' },
		{ severity: 'warning', line: 1, col: 137, message: 'The element should not empty', raw: '<submenu>' },
	]);
});

const empty = (raw: string, col = 1) => [
	{ severity: 'warning', line: 1, col, message: 'The element should not empty', raw },
];

test.each([
	['jsx', '<p>{a}</p>'],
	['jsx', '<p>{render()}</p>'],
	['jsx', '<p>{"a"}</p>'],
	['jsx', '<p>{a && <b>a</b>}</p>'],
	['jsx', '<p><Unknown /></p>'],
	['vue', '<template><p><slot></slot></p></template>'],
	['svelte', '<p>{@render a()}</p>'],
	['astro', '<p>{a}</p>'],
	['astro', '<p><slot /></p>'],
	['erb', '<p><%= a %></p>'],
])('[no-empty-palpable-content-019] what is given by code may be there (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});

test.each([
	['jsx', '<p>{/* a */}</p>'],
	['jsx', '<p>{" "}</p>'],
	['jsx', '<p>{null}</p>'],
	['erb', '<p><%# a %></p>'],
])(
	'[no-empty-palpable-content-020] code that is known to render nothing is nothing (%s: %s)',
	async (language, code) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(empty('<p>'));
	},
);

test.each([
	['a text', [{ text: 'a' }], []],
	['something that is not told', [{ dynamic: true }], []],
	['an image', [{ element: 'img' }], []],
	['nothing', [], empty('<Text />')],
	['an element with nothing in it', [{ element: 'b', contents: [] }], []],
] as const)('[no-empty-palpable-content-021] a component that renders %s', async (_, contents, expected) => {
	const { violations } = await mlRuleTest(rule, '<Text />', {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [{ selector: 'Text', as: { element: 'p', contents } }],
	});
	expect(violations).toStrictEqual(expected);
});

test('[no-empty-palpable-content-022] an element that a component renders on a condition is not judged when nothing is given to the component', async () => {
	const slot = { slot: true as const };
	const options = {
		parser: { '.*': '@markuplint/jsx-parser' },
		pretenders: [
			{
				selector: 'Note',
				as: {
					element: 'div',
					contents: [{ text: 'Note' }, { element: 'p', optional: true, contents: [slot] }],
				},
			},
			{
				selector: 'Text',
				as: { element: 'div', contents: [{ text: 'Text' }, { element: 'p', contents: [slot] }] },
			},
		],
	};
	expect((await mlRuleTest(rule, '<Note />', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Note>{/* a */}</Note>', options)).violations).toStrictEqual([]);
	expect((await mlRuleTest(rule, '<Text />', options)).violations).toStrictEqual([
		{ severity: 'warning', line: 1, col: 1, message: 'The element should not empty', raw: '<Text />' },
	]);
});

test.each([
	['jsx', '<p>{a.map(b => <> </>)}</p>', true],
	['astro', '<p>{a.map(b => <> </>)}</p>', true],
	['astro', '<p>{a.map(b => (b ? <> </> : c))}</p>', false],
])(
	'[no-empty-palpable-content-023] a loop that renders white space alone is no content (%s: %s)',
	async (language, code, isEmpty) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		const { violations } = await mlRuleTest(rule, code, { parser });
		expect(violations).toStrictEqual(
			isEmpty
				? [{ severity: 'warning', line: 1, col: 1, message: 'The element should not empty', raw: '<p>' }]
				: [],
		);
	},
);

test.each([
	['astro', '<p>{false}</p>', 1],
	['astro', '<p>{" "}</p>', 1],
	['svelte', '<p>{null}</p>', 1],
	['vue', '<template><p>{{ null }}</p></template>', 11],
])(
	'[no-empty-palpable-content-024] an expression that is known to render nothing is nothing (%s: %s)',
	async (language, code, col) => {
		const parser = { '.*': `@markuplint/${language}-parser` };
		expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual(empty('<p>', col));
	},
);

test.each([
	['astro', '<p>{true}</p>'],
	['svelte', '<p>{false}</p>'],
	['vue', '<template><p>{{ false }}</p></template>'],
])('[no-empty-palpable-content-025] a boolean that the language shows is content (%s: %s)', async (language, code) => {
	const parser = { '.*': `@markuplint/${language}-parser` };
	expect((await mlRuleTest(rule, code, { parser })).violations).toStrictEqual([]);
});
