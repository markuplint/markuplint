import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

/** The doctypes, and the invalid nodes, each with its place, and with its parent or `null` */
const doctypesOf = (code: string) => {
	const { nodeList } = parser.parse(code);
	return nodeList.flatMap(node => {
		if (node.type !== 'doctype' && node.type !== 'invalid') {
			return [];
		}
		const parent = nodeList.find(other => other.uuid === node.parentNodeUuid);
		return [`${node.line}:${node.col} ${node.type} ${node.raw} < ${parent?.raw ?? null}`];
	});
};

describe('A doctype is of the document before everything but comments', () => {
	test.each([
		['at the top', 'doctype html\nhtml', ['1:1 doctype doctype html < null']],
		['after a comment', '//- a\n// b\ndoctype html\nhtml', ['3:1 doctype doctype html < null']],
		['in a condition', 'if a\n  doctype html\nhtml', ['2:3 doctype doctype html < null']],
		[
			'in each branch of one',
			'if a\n  doctype html\nelse\n  doctype xml\nhtml',
			['2:3 doctype doctype html < null', '4:3 doctype doctype xml < null'],
		],
		['in a named block', 'block a\n  doctype html\nblock b', ['2:3 doctype doctype html < null']],
		['after what may render nothing', 'include a\ndoctype html', ['2:1 doctype doctype html < null']],
		['in a text', '<!DOCTYPE html>\nhtml', ['1:1 doctype <!DOCTYPE html> < null']],
		[
			'in a text, after a comment of HTML',
			'<!-- a -->\n<!DOCTYPE html>\nhtml',
			['2:1 doctype <!DOCTYPE html> < null'],
		],
		['in a text in a condition', 'if a\n  <!DOCTYPE html>\nhtml', ['2:3 doctype <!DOCTYPE html> < null']],
		[
			'in a text that an element of HTML follows',
			'<!DOCTYPE html>\n<html>\nhead\n</html>',
			['1:1 doctype <!DOCTYPE html> < null'],
		],
	])('%s', (_, code, doctypes) => {
		expect(doctypesOf(code)).toStrictEqual(doctypes);
	});

	test.each([
		['in an element', 'div\n  doctype html', ['2:3 invalid doctype html < div']],
		['in a condition in an element', 'div\n  if a\n    doctype html', ['3:5 invalid doctype html < if a']],
		['after an element', 'p a\ndoctype html', ['2:1 invalid doctype html < null']],
		['after an element in the same branch', 'if a\n  p b\n  doctype html', ['3:3 invalid doctype html < if a']],
		['after a text', '| a\ndoctype html', ['2:1 invalid doctype html < null']],
		[
			'after another one',
			'doctype html\ndoctype xml\nhtml',
			['1:1 doctype doctype html < null', '2:1 invalid doctype xml < null'],
		],
		['in a text after an element', 'p a\n<!DOCTYPE html>', ['2:1 invalid <!DOCTYPE html> < null']],
	])('it is ignored %s', (_, code, doctypes) => {
		expect(doctypesOf(code)).toStrictEqual(doctypes);
	});

	test('it is in no block', () => {
		const [block] = parser.parse('if a\n  doctype html\n  p b').nodeList;
		expect(block?.type === 'psblock' && block.childNodes.map(node => node.raw)).toStrictEqual(['p']);
	});

	test('it has its name and its identifiers', () => {
		const [doctype] = parser.parse(
			'<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">\nhtml',
		).nodeList;
		expect(doctype).toMatchObject({
			type: 'doctype',
			depth: 0,
			name: 'html',
			publicId: '-//W3C//DTD HTML 4.01//EN',
			systemId: 'http://www.w3.org/TR/html4/strict.dtd',
		});
	});
});
