import { mlRuleTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rule from './index.js';

/** Keep the customizable-select tree; parse5 still closes/fosters these children. */
const jsx = { parser: { '.*': '@markuplint/jsx-parser' } };

describe('customizable select content models (JSX tree)', () => {
	test('[permitted-contents-304] drop-down select may have a leading button and div/noscript children', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<button type="button"><selectedcontent></selectedcontent></button>
				<div>
					<option>One</option>
				</div>
				<noscript></noscript>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-305] list-box select must not have a button child', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select multiple>
				<button type="button">x</button>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 5,
				message: 'The "button" element is not allowed in the "select" element in this context',
				raw: '<button type="button">',
			},
		]);
	});

	test('[permitted-contents-306] optgroup may have legend and div children', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<optgroup>
					<legend>Group</legend>
					<div>
						<option>One</option>
					</div>
				</optgroup>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-307] option may hold phrasing and div without a label', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<option>
					<span>One</span>
					<div>Two</div>
				</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-308] selectedcontent is empty', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<button type="button">
					<selectedcontent><span>x</span></selectedcontent>
				</button>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 6,
				message: 'The element disallows contents',
				raw: '<selectedcontent>',
			},
		]);
	});

	test('[permitted-contents-310] list-box via size rejects a button child', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select size="2">
				<button type="button">x</button>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 5,
				message: 'The "button" element is not allowed in the "select" element in this context',
				raw: '<button type="button">',
			},
		]);
	});

	test('[permitted-contents-311] drop-down select rejects a button after an option', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<option>One</option>
				<button type="button">x</button>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 3,
				col: 5,
				message: 'The "button" element is not allowed in the "select" element in this context',
				raw: '<button type="button">',
			},
		]);
	});

	test('[permitted-contents-312] select first-child button may be empty', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<button type="button"></button>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([]);
	});

	test('[permitted-contents-313] select first-child button rejects a second selectedcontent sibling', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<button type="button">
					<selectedcontent></selectedcontent>
					<selectedcontent></selectedcontent>
				</button>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 6,
				message: 'The "selectedcontent" element is not allowed in the "button" element in this context',
				raw: '<selectedcontent>',
			},
		]);
	});

	test('[permitted-contents-314] option rejects interactive content', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<option><a href="/">x</a></option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 13,
				message: 'The "a" element is not allowed in the "option" element in this context',
				raw: '<a href="/">',
			},
		]);
	});

	test('[permitted-contents-315] option with label but no value rejects element children', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<option label="x"><span>y</span></option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 23,
				message: 'The "span" element is not allowed in the "option" element in this context',
				raw: '<span>',
			},
		]);
	});

	test('[permitted-contents-316] button rejects a tabindex descendant', async () => {
		const { violations } = await mlRuleTest(
			rule,
			'<button type="button"><span tabindex="0">x</span></button>',
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 1,
				col: 23,
				message: 'The "span" element is not allowed in the "button" element in this context',
				raw: '<span tabindex="0">',
			},
		]);
	});

	test('[permitted-contents-317] transparent div under select rejects flow-only children', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<div><p>x</p></div>
				<option>One</option>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 2,
				col: 10,
				message:
					'The "p" element is not allowed in the "select" element through the transparent model in this context',
				raw: '<p>',
			},
		]);
	});

	test('[permitted-contents-318] optgroup rejects a legend after an option', async () => {
		const { violations } = await mlRuleTest(
			rule,
			`<select>
				<optgroup label="g">
					<option>One</option>
					<legend>Late</legend>
				</optgroup>
			</select>`,
			jsx,
		);
		expect(violations).toStrictEqual([
			{
				severity: 'error',
				line: 4,
				col: 6,
				message: 'The "legend" element is not allowed in the "optgroup" element in this context',
				raw: '<legend>',
			},
		]);
	});
});
