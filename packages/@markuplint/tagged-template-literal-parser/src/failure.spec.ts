import type * as jsNative from '@markuplint/js-native';

import { NativeCodeError, readTaggedTemplates } from '@markuplint/js-native';
import { ParserError } from '@markuplint/parser-utils';
import { expect, test, vi } from 'vitest';

import { parser } from './parser.js';

vi.mock('@markuplint/js-native', async importActual => ({
	...(await importActual<typeof jsNative>()),
	readTaggedTemplates: vi.fn(),
}));

function parseWith(error: Error) {
	vi.mocked(readTaggedTemplates).mockImplementation(() => {
		throw error;
	});
	return () => parser.parse('html`<p>a</p>`');
}

test('a fault of the installation is no error of the source', () => {
	const error = new NativeCodeError('a');
	expect(parseWith(error)).toThrow(error);
});

test('a source that is nested too deeply for the native code is an error of the source', () => {
	const parse = parseWith(new RangeError('Maximum call stack size exceeded'));
	expect(parse).toThrow(ParserError);
	expect(parse).toThrow('RangeError: Maximum call stack size exceeded');
});
