import type { ComponentNodes } from '@markuplint/js-native';

/** Where something is in the source, in UTF-16 code units. */
type Range = readonly [start: number, end: number];

/** What a component renders: `crates/markuplint-component-scanner/src/rendered.rs` says what each is. */
export type RenderedNode =
	| { readonly type: 'nothing' }
	| { readonly type: 'text'; readonly text: string }
	| { readonly type: 'children' }
	/** Something that is not known. These can be in it, or not */
	| { readonly type: 'unknown'; readonly nodes: readonly number[] }
	| { readonly type: 'one-of'; readonly nodes: readonly number[] }
	| { readonly type: 'list'; readonly nodes: readonly number[] }
	| { readonly type: 'repeated'; readonly node: number }
	| RenderedElement;

/** An element, or a component, that a component renders. */
export type RenderedElement = {
	readonly type: 'element';
	/** The name; with `tagProp`, the tag as written */
	readonly tag: string;
	/** The tag as written, when that is not `tag` */
	readonly written: string | undefined;
	/** The prop that says which element it is, and the element that is rendered without it */
	readonly tagProp: { readonly name: string; readonly default: string | undefined } | undefined;
	/**
	 * The index of the component that it is, `null` for one that the file declares as none of the components, and
	 * `undefined` for what the file does not declare
	 */
	readonly declared: number | null | undefined;
	/** The index of the node that it has in it */
	readonly content: number;
	readonly attributes: readonly RenderedAttribute[];
};

export type RenderedAttribute =
	/** An object that is spread: the props of the component but for these, or `undefined` for anything else */
	| { readonly type: 'spread'; readonly omitted: readonly string[] | undefined }
	/** One without a value */
	| { readonly type: 'boolean'; readonly name: string }
	| { readonly type: 'string'; readonly name: string; readonly value: string }
	/** What the source has there */
	| { readonly type: 'code'; readonly name: string; readonly range: Range }
	/** Code that gives the value that the code of the source comes to */
	| { readonly type: 'expression'; readonly name: string; readonly value: string }
	/** What the prop with this name has */
	| { readonly type: 'prop'; readonly name: string; readonly value: string }
	| { readonly type: 'unknown'; readonly name: string };

/** A declaration that is a component, or can be one by what the options say of its template literals and calls. */
type ScannedComponent = {
	/** `undefined` for a default export without a name */
	readonly name: string | undefined;
	readonly offset: number;
	/** The index of the node that it renders, when its function tells that */
	readonly rendered: number | undefined;
	readonly templateTags: readonly Range[];
	readonly calls: readonly { readonly callee: Range; readonly arguments: readonly Range[] }[];
};

/** The components of a file, and the nodes that they render, by their index. */
type JsxScan = {
	readonly components: readonly ScannedComponent[];
	readonly nodes: readonly RenderedNode[];
};

/**
 * Reads the numbers that the native code gives for the components of a source. The form is that of
 * `crates/markuplint-js-bindings/src/component_wire.rs`.
 *
 * @param scanned - What `scanComponents` gives
 * @returns The components
 */
export function readScan({ numbers, text }: ComponentNodes): JsxScan {
	let at = 0;
	const number = () => numbers[at++] ?? 0;
	const list = <T>(read: () => T): T[] => Array.from({ length: number() }, read);
	const range = (): Range => [number(), number()];
	const string = () => text.slice(...range());
	const optional = () => (number() === 0 ? undefined : string());
	const tagProp = () => {
		const name = optional();
		return name === undefined ? undefined : { name, default: optional() };
	};
	const declared = () => {
		const value = number();
		return value === 0 ? undefined : value === 1 ? null : value - 2;
	};
	const attribute = (): RenderedAttribute => {
		const kind = number();
		if (kind < 2) {
			return { type: 'spread', omitted: kind === 0 ? undefined : list(string) };
		}
		const name = string();
		switch (kind) {
			case 2: {
				return { type: 'boolean', name };
			}
			case 3: {
				return { type: 'string', name, value: string() };
			}
			case 4: {
				return { type: 'code', name, range: range() };
			}
			case 5: {
				return { type: 'expression', name, value: string() };
			}
			case 6: {
				return { type: 'prop', name, value: string() };
			}
			default: {
				return { type: 'unknown', name };
			}
		}
	};
	const node = (): RenderedNode => {
		const kind = number();
		switch (kind) {
			case 0: {
				return { type: 'nothing' };
			}
			case 1: {
				return { type: 'text', text: string() };
			}
			case 2: {
				return { type: 'children' };
			}
			case 3: {
				return { type: 'unknown', nodes: list(number) };
			}
			case 4: {
				return { type: 'one-of', nodes: list(number) };
			}
			case 5: {
				return { type: 'list', nodes: list(number) };
			}
			case 6: {
				return { type: 'repeated', node: number() };
			}
			default: {
				return {
					type: 'element',
					tag: string(),
					written: optional(),
					tagProp: tagProp(),
					declared: declared(),
					content: number(),
					attributes: list(attribute),
				};
			}
		}
	};
	const component = (): ScannedComponent => {
		const name = optional();
		const offset = number();
		const rendered = number();
		return {
			name,
			offset,
			rendered: rendered === 0 ? undefined : rendered - 1,
			templateTags: list(range),
			calls: list(() => ({ callee: range(), arguments: list(range) })),
		};
	};
	return { components: list(component), nodes: list(node) };
}
