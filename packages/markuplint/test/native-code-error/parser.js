/** The parser of JSX as it is where its native code cannot be loaded. */
import { NativeCodeError } from '@markuplint/js-native';

import { JSXParser } from '../../../@markuplint/jsx-parser/lib/parser.js';

export const parser = new JSXParser(() => {
	throw new NativeCodeError('markuplint cannot load its native code');
});
