/** The nodes of a source, in the form that `crates/markuplint-js-bindings/src/wire.rs` describes. */
export interface JsxNodes {
	readonly numbers: Uint32Array;
	/** The names and the rendered texts, one after another. The numbers have their offsets in it. */
	readonly text: string;
}

/** Why a source has no nodes. */
export interface JsxSyntaxError {
	readonly message: string;
	/** In UTF-16 code units, as the offsets of the nodes are. */
	readonly offset: number;
}

/**
 * The parser of JSX.
 *
 * @param source - The source
 * @param elementTypeOf - Says what an element is by its name, which is empty for `<>`: 0 for HTML, 1 for a custom element
 *   and 2 for a component. It is called once for each name, when the source has no syntax error. An `Error` that it
 *   throws comes out of the call as it is. In place of any other value, the native code throws an `Error` of its own.
 * @returns The nodes, or the first syntax error
 */
export type ParseJsx = (source: string, elementTypeOf: (nodeName: string) => number) => JsxNodes | JsxSyntaxError;

/**
 * The components of a source, in the form that `crates/markuplint-js-bindings/src/component_wire.rs` describes.
 */
export interface ComponentNodes {
	readonly numbers: Uint32Array;
	/** The names, the texts and the values, one after another. The numbers have their offsets in it. */
	readonly text: string;
}

/**
 * Finds the components of a JavaScript or TypeScript module, and says what each renders.
 *
 * @param source - The source. One with a syntax error has the components that are still found, which can be none
 * @param hasJsx - Whether it can have JSX: `false` for a file of TypeScript without it (`.ts`), where `<T>a` is a type
 *   assertion
 * @param withCalls - Whether to say which calls are in each component. Every declaration with a call in it is a component
 *   then
 * @returns The components
 */
export type ScanComponents = (source: string, hasJsx: boolean, withCalls: boolean) => ComponentNodes;

/** What the native code has, and the module of WebAssembly as well. */
export interface Binding {
	readonly parseJsx: ParseJsx;
	readonly scanComponents: ScanComponents;
}
