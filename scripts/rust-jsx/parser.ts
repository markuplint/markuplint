/** What `@markuplint/jsx-parser` exports, on the Rust parser. */
import { NativeJSXParser } from '../../packages/@markuplint/jsx-parser/src/native-parser.ts';

import { loadParseJsx } from './addon.ts';

export const parser = new NativeJSXParser(loadParseJsx());
