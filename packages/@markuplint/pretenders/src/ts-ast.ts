/**
 * @module ts-ast
 *
 * Small predicates and walkers over the syntax trees of `typescript/ast` that the package exports no
 * function for, or only as a node method. Each is pinned by `ts-ast.spec.ts`. A node method is given
 * the form of a function so that it can be passed as a callback and called on a node of any type, as
 * the walkers of this package do with `forEachChild(node, visit)`.
 */

import type { ImportClause, Node } from 'typescript/ast';

import { SyntaxKind } from 'typescript/ast';

/**
 * Calls `callback` with each child of `node`, and stops at the first call that returns a truthy value.
 *
 * @param node - The node whose children are visited
 * @param callback - Called with a child; a truthy result ends the walk
 * @returns That truthy result, or `undefined` when every child was visited
 */
export function forEachChild<T>(node: Node, callback: (child: Node) => T | undefined): T | undefined {
	return node.forEachChild(callback);
}

/**
 * Whether the import clause is `import type ...`. The clause has no `isTypeOnly`; its
 * `phaseModifier` holds `type`, and `defer` / `source`, which are not type-only.
 *
 * @param clause - The clause of an import declaration, if it has one
 * @returns `true` for `import type`
 */
export function isTypeOnlyImportClause(clause: ImportClause | undefined): boolean {
	return clause?.phaseModifier === SyntaxKind.TypeKeyword;
}
