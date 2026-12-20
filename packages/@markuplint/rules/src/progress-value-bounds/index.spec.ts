import { mlRuleTest } from 'markuplint';
import { test, expect } from 'vitest';

import rule from './index.js';

test('[progress-value-bounds-001] progress without any attributes', async () => {
	const { violations } = await mlRuleTest(rule, '<progress>50%</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-002] progress with value within default max (1)', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="0.5">half</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-003] progress with value equal to default max (1)', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="1">done</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-004] progress with value within explicit max', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="30" max="100">30%</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-005] progress with value equal to explicit max', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="100" max="100">done</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-006] value exceeds explicit max', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="10" max="5">10 of 5</progress>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message:
				'The value of the "value" attribute must be less than or equal to the value of the "max" attribute',
			raw: '10',
		},
	]);
});

test('[progress-value-bounds-007] value exceeds default max (1)', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="1.5">150%</progress>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message:
				'The value of the "value" attribute must be less than or equal to one when the "max" attribute is absent',
			raw: '1.5',
		},
	]);
});

test('[progress-value-bounds-008] non-numeric literal value is left to no-invalid-attr-value', async () => {
	// `{{ v }}` fails Number() (returns NaN); with the default HTML parser it is not dynamic —
	// this exercises the `valueNum === null` early return, not `isDynamicValue`.
	const { violations } = await mlRuleTest(rule, '<progress value="{{ v }}" max="10">{{ v }}</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-009] unparsable value is left to no-invalid-attr-value', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="abc" max="10">abc</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-010] unparsable max is left to no-invalid-attr-value', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="0.5" max="abc">50%</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-011] progress with only max attribute (no value)', async () => {
	const { violations } = await mlRuleTest(rule, '<progress max="50">unknown</progress>');
	expect(violations.length).toBe(0);
});

test('[progress-value-bounds-012] a pretender that passes on the attributes of the usage is judged without an `as` attribute', async () => {
	// The pretender passes on the attributes written at the usage site (`inheritAttrs`): they are the element's
	const { violations } = await mlRuleTest(rule, '<MyProgress value="10" max="5">10 of 5</MyProgress>', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		pretenders: [
			{
				selector: 'MyProgress',
				as: {
					element: 'progress',
					inheritAttrs: true,
				},
			},
		],
	});
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 20,
			message:
				'The value of the "value" attribute must be less than or equal to the value of the "max" attribute',
			raw: '10',
		},
	]);
});

test('[progress-value-bounds-013] pretender with `as` attribute is verified', async () => {
	// The `as` attribute pins the component to a concrete element, so bounds enforcement resumes.
	const { violations } = await mlRuleTest(rule, '<MyProgress as="progress" value="10" max="5">10 of 5</MyProgress>', {
		parser: {
			'.*': '@markuplint/jsx-parser',
		},
		pretenders: [
			{
				selector: 'MyProgress',
				as: {
					element: 'progress',
					inheritAttrs: true,
				},
			},
		],
	});
	expect(violations.length).toBe(1);
	expect(violations[0]?.message).toBe(
		'The value of the "value" attribute must be less than or equal to the value of the "max" attribute',
	);
});

test('[progress-value-bounds-014] the names of the attributes are shown as written (`value` is also a keyword) with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="5" max="3"></progress>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: '「value」属性の値は「max」属性の値以下であるべきです',
			raw: '5',
		},
	]);
});

test('[progress-value-bounds-015] an absent attribute is in Japanese with locale ja', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="5"></progress>', undefined, false, 'ja');

	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 18,
			message: '「value」属性の値は「max」属性がない場合の1以下であるべきです',
			raw: '5',
		},
	]);
});

test.each([
	[
		' 2 ',
		[
			{
				severity: 'error',
				line: 1,
				col: 18,
				message:
					'The value of the "value" attribute must be less than or equal to one when the "max" attribute is absent',
				raw: ' 2 ',
			},
		],
	],
	['\u00A02', []],
])(
	'[progress-value-bounds-016] the number is read as the browser reads it, skipping ASCII white space only: %j',
	async (value, expected) => {
		const { violations } = await mlRuleTest(rule, `<progress value="${value}"></progress>`);
		expect(violations).toStrictEqual(expected);
	},
);

test('[progress-value-bounds-017] a component whose `as` attribute names the element is checked as that element', async () => {
	const { violations } = await mlRuleTest(rule, '<x-progress as="progress" value="2" max="1"></x-progress>');
	expect(violations).toStrictEqual([
		{
			severity: 'error',
			line: 1,
			col: 34,
			message:
				'The value of the "value" attribute must be less than or equal to the value of the "max" attribute',
			raw: '2',
		},
	]);
});

test('[progress-value-bounds-018] a component of a framework whose `as` attribute names the element is not judged by the props it may take for itself', async () => {
	const { violations } = await mlRuleTest(rule, '<Progress as="progress" value="2" max="1" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[progress-value-bounds-019] a `max` attribute that a spread may set is not read as absent', async () => {
	const { violations } = await mlRuleTest(rule, '<progress {...props} value="2" />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});

test('[progress-value-bounds-020] an attribute that a spread after it may override is not judged', async () => {
	const { violations } = await mlRuleTest(rule, '<progress value="2" max="1" {...props} />', {
		parser: { '.*': '@markuplint/jsx-parser' },
	});
	expect(violations).toStrictEqual([]);
});
