import { describe, expect, test } from 'vitest';

import { readProcessingInstruction } from './processing-instruction.js';

describe('readProcessingInstruction', () => {
	test('a target with pseudo-attributes, closed by ?>', () => {
		expect(readProcessingInstruction('<?start name="feed"?>')).toStrictEqual({
			target: 'start',
			attributes: new Map([['name', 'feed']]),
		});
	});

	test('closed by > alone', () => {
		expect(readProcessingInstruction('<?end>')).toStrictEqual({ target: 'end', attributes: new Map() });
	});

	test('a target with no data, closed by ?>', () => {
		expect(readProcessingInstruction('<?end?>')).toStrictEqual({ target: 'end', attributes: new Map() });
	});

	test('single quotes and white space around the equal sign', () => {
		expect(readProcessingInstruction('<?marker  name = \'a b\' \n id="1"?>')).toStrictEqual({
			target: 'marker',
			attributes: new Map([
				['name', 'a b'],
				['id', '1'],
			]),
		});
	});

	test('the predefined entities and the character references of a value are decoded', () => {
		expect(readProcessingInstruction('<?marker name="a&amp;b&lt;&gt;&quot;&apos;&#65;&#x42;"?>')).toStrictEqual({
			target: 'marker',
			attributes: new Map([['name', 'a&b<>"\'AB']]),
		});
	});

	test('pseudo-attributes may be divided by line breaks of any kind', () => {
		expect(readProcessingInstruction('<?marker\r\n name="x"\r\n id="y"\r\n?>')).toStrictEqual({
			target: 'marker',
			attributes: new Map([
				['name', 'x'],
				['id', 'y'],
			]),
		});
	});

	test('a name of pseudo-attribute may hold a character outside of ASCII', () => {
		expect(readProcessingInstruction('<?marker nämé="x" 名前="y" a\u{10000}="z"?>')?.attributes).toStrictEqual(
			new Map([
				['nämé', 'x'],
				['名前', 'y'],
				['a\u{10000}', 'z'],
			]),
		);
	});

	test('the target is case-sensitive and may hold - and _', () => {
		expect(readProcessingInstruction('<?Start_a-b name="x"?>')?.target).toBe('Start_a-b');
	});

	test.each([
		['data that is not pseudo-attributes', '<?start name=x?>'],
		['a value with a bare ampersand', '<?start name="a&b"?>'],
		['a value with <', '<?start name="a<b"?>'],
		['an undefined entity', '<?start name="&nbsp;"?>'],
		['an entity that is a name of Object.prototype', '<?start name="&constructor;"?>'],
		['a character reference to a character that XML does not allow', '<?start name="&#0;"?>'],
		['a repeated name', '<?start name="a" name="b"?>'],
		['pseudo-attributes with no white space between them', '<?start name="a"id="b"?>'],
		['an unterminated value', '<?start name="a?>'],
		['a character reference outside of Unicode', '<?start name="&#x110000;"?>'],
		['a character reference too large for a number', '<?start name="&#99999999999999999999;"?>'],
		['a character reference with an upper-case X', '<?start name="&#X41;"?>'],
		['pseudo-attributes divided by a form feed', '<?start name="a"\fid="b"?>'],
	])('%s leave no pseudo-attribute (the instruction stays)', (_, raw) => {
		expect(readProcessingInstruction(raw)).toStrictEqual({ target: 'start', attributes: new Map() });
	});

	test.each([
		['xml', '<?xml version="1.0"?>'],
		['xml-stylesheet', '<?xml-stylesheet href="a.css"?>'],
		['XML (ASCII case-insensitive)', '<?XML version="1.0"?>'],
		['a target that starts with a digit', '<?1a b?>'],
		['an empty target', '<?>'],
		['a target followed by a character that a target does not have', '<?a.b c?>'],
		['a comment', '<!--?start name="x"?-->'],
		['a bogus comment of an end tag', '</?start name="x">'],
		['a bogus comment of a declaration', '<!?start name="x">'],
		['a source that is not closed by >', '<?start name="x"'],
	])('%s is not a processing instruction', (_, raw) => {
		expect(readProcessingInstruction(raw)).toBeNull();
	});
});
