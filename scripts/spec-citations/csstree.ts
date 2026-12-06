import type { PageResult, Section } from './types.ts';

import { createRequire } from 'node:module';

/**
 * The syntax reference of the csstree documentation, which `@markuplint/types` cites for a CSS type
 * (`https://csstree.github.io/docs/syntax/#Type:length`) and sends a user to from the messages of `no-invalid-attr-value`.
 *
 * The page is drawn by script in the browser from css-tree's own syntax data, so the HTML that a fetch returns
 * holds no section and no id: the monitor would report every fragment as missing. It is read from that data
 * instead: the css-tree that `@markuplint/types` depends on, at the version it resolves. That is the data of the
 * documentation, not the lexer that `css-syntax.ts` matches with, which forks it and adds `cssOverrides`.
 */
export const CSSTREE_SYNTAX_PAGE = 'https://csstree.github.io/docs/syntax/';

/**
 * Whether a cited page is the csstree syntax reference, which is read from css-tree rather than fetched. A link
 * written without the slash is the same page: `parseSpecUrl` gives it this one.
 */
export function isCsstreePage(page: string): boolean {
	return page === CSSTREE_SYNTAX_PAGE;
}

/**
 * Whether a path of `csstree.github.io` is the syntax reference, written with or without the slash or as its index
 * page: nothing below it or beside it is.
 */
export function isCsstreeSyntaxPath(pathname: string): boolean {
	return pathname === '/docs/syntax' || pathname === '/docs/syntax/' || pathname === '/docs/syntax/index.html';
}

type SyntaxNode = object;

type Definition = { readonly syntax: SyntaxNode | null };

/** The part of css-tree that is read. `lexer.types` / `lexer.properties` are left out of `@types/css-tree`. */
export type CssTree = {
	readonly lexer: {
		readonly types: Readonly<Record<string, Definition>>;
		readonly properties: Readonly<Record<string, Definition>>;
		readonly units: Readonly<Record<string, readonly string[]>>;
	};
	readonly definitionSyntax: { readonly generate: (node: SyntaxNode) => string };
};

/** What the csstree page is read as: the version of css-tree and the text of each definition by its fragment. */
export type CsstreeSyntax = {
	readonly version: string;
	readonly definitions: Readonly<Record<string, string>>;
};

/**
 * The text of a definition. A type that css-tree matches by code (`length`, `integer`, `custom-ident`…) has no
 * syntax; its units, when it has some, are what its data says of it, so a unit that is added or dropped is a change.
 *
 * css-tree parses the syntax of a definition the first time it is read. A syntax that a release of css-tree cannot
 * parse is written as that failure, which the lock then shows as a change of that one definition, rather than
 * stopping the run, which would leave every other citation unchecked. The `catch` does not guard with
 * `isFatalError()`, deliberately: it wraps that read of css-tree's data alone, so what it catches is css-tree's.
 */
function definitionText(csstree: CssTree, name: string, definition: Definition, units?: readonly string[]): string {
	let syntax: string | null;
	try {
		syntax = definition.syntax === null ? null : csstree.definitionSyntax.generate(definition.syntax);
	} catch (error) {
		return `${name} = <css-tree cannot read its syntax: ${error instanceof Error ? error.message : String(error)}>`;
	}
	if (syntax !== null) {
		return `${name} = ${syntax}`;
	}
	return units === undefined ? `${name} = <generic>` : `${name} = <generic>\nunits: ${units.join(' ')}`;
}

/**
 * The text that stands for the csstree page: every type and property of a css-tree, by the fragment the syntax
 * reference gives it (`Type:<name>`, `Property:<name>`), keyed by the name as written.
 */
export function serializeCsstree(csstree: CssTree, version: string): string {
	const definitions: Record<string, string> = {};
	for (const [name, definition] of Object.entries(csstree.lexer.types)) {
		definitions[`Type:${name}`] = definitionText(csstree, name, definition, csstree.lexer.units[name]);
	}
	for (const [name, definition] of Object.entries(csstree.lexer.properties)) {
		definitions[`Property:${name}`] = definitionText(csstree, name, definition);
	}
	return JSON.stringify({ version, definitions } satisfies CsstreeSyntax);
}

/**
 * Reads the definitions of the installed css-tree. A failure to load css-tree is not caught: it is an install
 * without the dependencies, which the CLI reports as a crash.
 */
export function readCsstreeSyntax(): string {
	const require = createRequire(new URL('../../packages/@markuplint/types/package.json', import.meta.url));
	const csstree = require('css-tree') as CssTree;
	const { version } = require('css-tree/package.json') as { version: string };
	return serializeCsstree(csstree, version);
}

/** Parses the text that `readCsstreeSyntax` gives, once for every citation of the page. */
export function parseCsstreeSyntax(text: string): CsstreeSyntax {
	return JSON.parse(text) as CsstreeSyntax;
}

/**
 * The definition that a fragment of the syntax reference names (`Type:length`, `Property:color`). The name is
 * looked up as written: a vendor-prefixed property is not folded to the property it prefixes.
 */
export function extractCsstreeSection(syntax: CsstreeSyntax, fragment: string): Section {
	const unit = Object.hasOwn(syntax.definitions, fragment) ? syntax.definitions[fragment] : undefined;
	return unit === undefined ? { status: 'missing' } : { status: 'found', unit, scope: unit, secno: null };
}

export type LoadDeps = {
	readonly fetchPages: (urls: Iterable<string>) => Promise<Map<string, PageResult>>;
	readonly readCsstree: () => string;
};

/** Fetches the pages that are cited, except the csstree syntax reference, which is read from css-tree. */
export async function loadPages(urls: Iterable<string>, deps: LoadDeps): Promise<Map<string, PageResult>> {
	const all = [...new Set(urls)];
	const pages = await deps.fetchPages(all.filter(url => !isCsstreePage(url)));
	if (all.some(url => isCsstreePage(url))) {
		pages.set(CSSTREE_SYNTAX_PAGE, { status: 'ok', html: deps.readCsstree() });
	}
	return pages;
}
