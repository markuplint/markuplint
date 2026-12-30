/** The nodes of a source, in the form that `crates/markuplint-js-bindings/src/wire.rs` describes. */
export interface JsxNodes {
	readonly numbers: Uint32Array;
	/** The names and the rendered texts, one after another. The numbers have their offsets in it. */
	readonly text: string;
}

/** Why a source is not read, whether it is read as JSX or as code without it. */
export interface JsxSyntaxError {
	readonly message: string;
	/** In UTF-16 code units */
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

/** How a module is read: JavaScript, with or without JSX; TypeScript with JSX; or TypeScript where `<T>a` is an assertion. */
export type ModuleLanguage = 'js' | 'tsx' | 'ts';

/** A name that an import binds. */
export interface ImportedName {
	/** The name in the module, or `*` for a dynamic import that is assigned to none */
	readonly localName: string;
	/** `default`, the name of the export, or `*` for a whole module and for a dynamic import without a name */
	readonly importedName: string;
	/** What the import names, as it is written */
	readonly source: string;
	readonly type: 'default' | 'named' | 'namespace' | 'dynamic';
}

/** What an exported name stands for: something in the module, or an export of another one. */
export type ExportedName =
	| {
			readonly kind: 'local';
			/** `default` for a default export without a name */
			readonly localName: string;
			/** What a default export without a name wraps (`memo(Item)`), or what a loader call loads */
			readonly wraps?: ExportedName;
	  }
	| {
			readonly kind: 're-export';
			readonly source: string;
			readonly importedName: string;
			/** The module imports it, and exports it then */
			readonly viaImport?: true;
	  };

/** A name of a component, and what is known of the component. */
export interface NamedComponent {
	/** As it is declared or registered. A template of Vue can write it in other ways */
	readonly name: string;
	/** The module that the component is imported from. Without it, what the component is is not known */
	readonly source?: string;
	/** The export of that module, `*` for the whole of it. It is there when `source` is */
	readonly importedName?: string;
}

/** A name that a module gives to something itself at its top. */
export interface DeclaredName extends NamedComponent {
	/**
	 * Whether something that is not in the module can set it to something else than `source` gives: the template of a
	 * component, and in Svelte 4 what uses the component (`export let Icon`)
	 */
	readonly isWritable?: true;
}

/** A name that tags of JSX have in a part of the module that gives it to something else than the top does. */
export interface TagName extends NamedComponent {
	/**
	 * Whether a tag can be something else than the component that a scan of the module finds under the name: a parameter has
	 * the name too, or a variable of another function
	 */
	readonly isHidden?: true;
}

/** What a JavaScript or TypeScript module imports and exports. */
export interface Module {
	/** Whether it has a syntax error. The rest is then that of the statements without one */
	readonly isBroken: boolean;
	readonly bindings: readonly ImportedName[];
	readonly exports: {
		readonly byName: readonly (readonly [name: string, entry: ExportedName])[];
		/** What each `export * from` names */
		readonly starReExportSources: readonly string[];
	};
	/** The `components` of the Options API of Vue: what the template names each by, and the binding that has it */
	readonly registrations: readonly { readonly key: string; readonly name: string }[];
	/** What the options of a component of Vue name, wherever they are written: in the default export, in `defineOptions` */
	readonly options: {
		/** The names of the component itself */
		readonly names: readonly string[];
		/** What is registered in `components`, by its keys, and in that of its mixins in the file */
		readonly components: readonly NamedComponent[];
		/** Whether the component has some whose keys are not in the source, such as those of an object that is spread in it */
		readonly hasMoreComponents: boolean;
	};
	/**
	 * The names that it gives to something itself at its top, which are those that a template sees. What can be read of them is
	 * said in `crates/markuplint-module-index/src/declared.rs`. None is one of {@link Module.bindings}
	 */
	readonly declared: readonly DeclaredName[];
	/** What the tags of JSX are, all or some of those with a name, that are not what the module has under it at its top */
	readonly tags: readonly TagName[];
	/**
	 * The components that it registers for all the templates of an app of Vue (`app.component('Item', Item)`), or that it
	 * declares for the type checker (`interface GlobalComponents`). What can be read is said in
	 * `crates/markuplint-module-index/src/globals.rs`
	 */
	readonly globals: readonly NamedComponent[];
	/** Whatever it names as a module, types included, in the order of the source */
	readonly specifiers: readonly string[];
}

/** The language of a component file. */
export type ComponentLanguage = 'vue' | 'svelte' | 'astro';

/**
 * What the script of a component says of its props. Each list of pairs is a map. What each field has is said in
 * `crates/markuplint-template-code/src/script.rs`.
 */
export interface ScriptProps {
	readonly locals: readonly (readonly [name: string, prop: string])[];
	readonly objects: readonly string[];
	readonly rests: readonly string[];
	readonly omitted: readonly (readonly [rest: string, props: readonly string[] | null])[];
	readonly names: readonly (readonly [name: string, prop: { readonly prop: string; readonly hasDefault: boolean }])[];
	readonly others: readonly string[];
	readonly imported: readonly string[];
	readonly declared: readonly string[] | null;
}

/**
 * What code in a template renders. The nodes are in a list, where each comes after those that it has in it, which it names
 * by their places. The last one is what the code renders. The markup in the code is named by its place among all of it.
 */
export type CodeNode =
	| { readonly type: 'nothing' }
	| { readonly type: 'text'; readonly text: string }
	| { readonly type: 'markup'; readonly markup: number }
	/** Something that is not known. What this markup renders can be in it, or not */
	| { readonly type: 'unknown'; readonly markups: readonly number[] }
	| { readonly type: 'one-of'; readonly nodes: readonly number[] }
	| { readonly type: 'list'; readonly nodes: readonly number[] }
	/** The results of the functions that a call is given */
	| { readonly type: 'repeated'; readonly nodes: readonly number[] };

/** What an expression that can have markup in it renders. */
export interface TemplateExpression {
	readonly nodes: readonly CodeNode[];
	/** The markup that is rendered, and whether it is any number of times */
	readonly rendered: readonly (readonly [markup: number, isRepeated: boolean])[];
	/** The names that the functions in the code declare for the markup in them */
	readonly declared: readonly string[];
}

/** What a call in a template calls: a name, a member of a name, or something else. */
export type CalledName = readonly [name: string] | readonly [object: string, member: string] | null;

/** A template literal with a tag that has a name. Every offset is in UTF-16 code units. */
export interface TaggedTemplate {
	/** That of the variable, or of the member: `html` for `html`, `a.html` and `a[html]` */
	readonly name: string;
	/** What is between the backticks */
	readonly content: readonly [start: number, end: number];
	/** Each `${a}`, with its `${` and its `}` */
	readonly expressions: readonly (readonly [start: number, end: number])[];
}

/** What the resolution of modules asks of a file system. Every path is absolute, with `/` between the names. */
export interface FileSystem {
	readonly isCaseSensitive: boolean;
	readonly isFile: (path: string) => boolean;
	readonly isDirectory: (path: string) => boolean;
	/** The text of a file, or `null` when it cannot be read */
	readonly readFile: (path: string) => string | null;
	/** The path without symbolic links, or `null` when there is none */
	readonly realPath: (path: string) => string | null;
	/**
	 * Where Yarn Plug'n'Play has a package for the modules in a directory: `null` when it has none, and `undefined` when it
	 * has no say in that directory
	 */
	readonly findPackage: (name: string, directory: string) => string | null | undefined;
}

/** What the native code has, and the module of WebAssembly as well. */
export interface Binding {
	readonly parseJsx: ParseJsx;
	readonly scanComponents: ScanComponents;
	/** Answers a question about code with JSON: `crates/markuplint-js-bindings/src/code.rs` */
	readonly readCode: (question: number, code: string, option: number) => string;
	/**
	 * Answers a question about an import with JSON: `crates/markuplint-js-bindings/src/resolution.rs`. `ask` is the file
	 * system: `crates/markuplint-js-bindings/src/files.rs`
	 */
	readonly resolve: (question: number, imported: string, isCaseSensitive: boolean, ask: Ask) => string;
	readonly clearResolver: () => void;
}

/**
 * Answers a question: `Question` in `crates/markuplint-js-bindings/src/files.rs`. `asked` is the path that it is about, and for
 * some questions a text with more in it.
 */
export type Ask = (question: number, asked: string) => string | null;
