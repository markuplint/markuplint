import { parser } from '@markuplint/jsx-parser';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { readValuesOfExpression } from './values-of-expression.js';

/** The values as the source of their nodes, or as their text */
function valuesOf(expression: string) {
	const document = createTestDocument(`<p>{${expression}}</p>`, { parser: { parser } });
	const block = document.nodeList.find(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK));
	if (!block?.is(block.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		throw new Error('No expression');
	}
	return (
		readValuesOfExpression(block)?.map(({ nodes, text }) =>
			nodes.length > 0 ? nodes.map(node => node.raw).join('') : JSON.stringify(text),
		) ?? null
	);
}

describe('readValuesOfExpression', () => {
	test.each([
		['a ? <b /> : <i />', ['<b />', '<i />']],
		['a ? <b /> : null', ['<b />', '""']],
		['a ? "x" : undefined', ['"x"', '""']],
		['a ? (<b />) : (c ? <i /> : <u />)', ['<b />', '<i />', '<u />']],
		['a ? b ? <b /> : <i /> : <u />', ['<b />', '<i />', '<u />']],
		['a && (b ? <b /> : <i />)', ['<b />', '<i />', '""']],
		['a?.b ?? c ? <b /> : <i />', ['<b />', '<i />']],
		['f(x => x ? 1 : 2)["?"] ? <b /> : <i />', ['<b />', '<i />']],
		['a /* ? : */ ? <b /> : <i />', ['<b />', '<i />']],
		['a || b ? <b>?</b> : <i />', ['<b>', '<i />']],
	])('%s', (expression, expected) => {
		expect(valuesOf(expression)).toStrictEqual(expected);
	});

	test.each([
		'a',
		'a && <b />',
		'a ? <b /> : c',
		'a ? <b /> : f(<i />)',
		'a ? <b /> : `c`',
		'a ? <b /> : "\\n"',
		'a ? <b /> : false',
		'a ? [<b />, <i />] : null',
		'xs.map(x => (x ? <b /> : <i />))',
		'a || (b ? <b /> : <i />)',
	])('%s: the values are not told', expression => {
		expect(valuesOf(expression)).toBeNull();
	});
});
