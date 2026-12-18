import type { Node } from 'typescript/ast';

import { SyntaxKind } from 'typescript/ast';
import { afterAll, describe, expect, test } from 'vitest';

import { closeTsApi, parseSource } from './ts-api.js';
import { forEachChild, isTypeOnlyImportClause } from './ts-ast.js';

/** The first node of the source, in a walk of the tree, that `predicate` accepts. */
function find(source: string, predicate: (node: Node) => boolean, fileName = 'a.ts'): Node | undefined {
	const walk = (node: Node): Node | undefined => (predicate(node) ? node : forEachChild(node, walk));
	return walk(parseSource(fileName, source));
}

afterAll(() => {
	closeTsApi();
});

const named = (kind: SyntaxKind) => (node: Node) => node.kind === kind;

describe('isTypeOnlyImportClause', () => {
	const clauseOf = (source: string) => {
		const declaration = find(source, named(SyntaxKind.ImportDeclaration));
		if (!declaration) {
			throw new Error(`no import declaration in: ${source}`);
		}
		return 'importClause' in declaration
			? (declaration.importClause as Parameters<typeof isTypeOnlyImportClause>[0])
			: undefined;
	};

	test.each([
		['import type X from', "import type X from './x';", true],
		['import type { X } from', "import type { X } from './x';", true],
		['import type * as X from', "import type * as X from './x';", true],
		['import X from', "import X from './x';", false],
		['import { type X } from (the specifier is type-only, not the clause)', "import { type X } from './x';", false],
		['import defer * as X from', "import defer * as X from './x';", false],
		['import source X from', "import source X from './x';", false],
	])('%s', (_, source, expected) => {
		expect(isTypeOnlyImportClause(clauseOf(source))).toBe(expected);
	});

	test('a side-effect import has no clause', () => {
		expect(isTypeOnlyImportClause(clauseOf("import './x';"))).toBe(false);
	});
});

describe('forEachChild', () => {
	test('stops at the first child for which the callback returns a value', () => {
		const sourceFile = parseSource('a.ts', 'const a = 1; const b = 2; const c = 3;');
		const visited: string[] = [];
		const result = forEachChild(sourceFile, child => {
			visited.push(child.getText(sourceFile));
			return visited.length === 2 ? child : undefined;
		});
		expect(result?.getText(sourceFile)).toBe('const b = 2;');
		expect(visited).toStrictEqual(['const a = 1;', 'const b = 2;']);
	});

	test('returns undefined when every child was visited', () => {
		const sourceFile = parseSource('a.ts', 'const a = 1;');
		expect(forEachChild(sourceFile, () => {})).toBeUndefined();
	});
});
