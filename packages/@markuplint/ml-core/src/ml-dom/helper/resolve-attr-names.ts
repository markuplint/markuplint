import type { ExpressionLanguage, MLASTHTMLAttr } from '@markuplint/ml-ast';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import { compileDirectivePatterns, resolveDirective } from '@markuplint/ml-spec';
import { searchIDLAttribute, suggestIDLAttribute } from '@markuplint/parser-utils';

/**
 * What an attribute of the AST turns out to be once the spec is applied to it.
 */
export type ResolvedAttr = {
	readonly potentialName: string;
	readonly candidate?: string;
	readonly isDynamicValue?: true;
	readonly isDirective?: true;
	/** Whether the matching directive pattern says the attribute is a spread (`DirectivePattern#isSpread`). */
	readonly isSpread?: true;
	/** Whether the spread overrides an attribute wherever it is written (`DirectivePattern#spreadOverridesWritten`). */
	readonly spreadOverridesWritten?: true;
	/** Whether the attribute replaces the children with markup the template does not show (`DirectivePattern#isInnerHTML`). */
	readonly isInnerHTML?: true;
	readonly isDuplicatable: boolean;
	/** Only a matching directive pattern sets it; otherwise the attribute is a `string`. */
	readonly valueType?: 'string' | 'number' | 'boolean' | 'code';
	/**
	 * The language the value is written in, when it is code that can be read as a literal.
	 *
	 * - A matching directive pattern says it (`expressionLanguage` of the pattern).
	 * - `inherit` when the parser did not resolve the name and no pattern matched: the value is in the
	 *   language of the attributes of the document (`MLDocument#attrExpressionLanguage`).
	 * - Absent when the parser resolved the name: its value is not the value of the attribute (a
	 *   condition of `class:list`, a variable of a shorthand), so it is not read as a literal.
	 */
	readonly expressionLanguage?: ExpressionLanguage | 'inherit';
	/** Whether a directive pattern of the spec resolved the name. */
	readonly matchedDirectivePattern?: true;
	/** The key the matching pattern declares (`DirectivePattern#duplicateKey`); `null` when it never repeats. */
	readonly duplicateKey?: string | null;
	/** Whether the declared key is the name of an attribute, which the element folds. */
	readonly duplicateKeyFolds?: true;
};

/**
 * Resolves the name an attribute goes by, and what the spec says about it, from the AST token.
 *
 * This is what `MLAttr` does when it is built, kept in one place because the Rust engine has to see
 * the same attributes as the TypeScript rules do: `@markuplint/markuplint` applies it to the AST
 * before handing the AST over.
 *
 * - A name the parser resolved (`potentialName`) takes precedence.
 * - Otherwise the declarative directive patterns of the spec resolve it (Vue's `:href` is `href`,
 *   `@click` is `onclick`) and say whether it is a directive or has a dynamic value.
 * - Then, for a spec that opts in with `acceptedAttrNames`, the IDL attribute name is mapped to the
 *   content attribute name. This is done here and not in each parser, as any such spec shares the
 *   same mapping.
 *
 * @param ast - The attribute token.
 * @param specs - The merged spec the document is checked against.
 */
export function resolveAttrNames(
	ast: MLASTHTMLAttr,
	specs: Pick<MLMLSpec | ExtendedSpec, 'directivePatterns' | 'acceptedAttrNames'>,
): ResolvedAttr {
	if (ast.potentialName != null) {
		return {
			potentialName: ast.potentialName,
			candidate: ast.candidate,
			isDynamicValue: ast.isDynamicValue,
			isDirective: ast.isDirective,
			isInnerHTML: ast.isInnerHTML,
			isDuplicatable: ast.isDuplicatable,
			// Its value is not the value of the attribute (a condition of `class:list`, a variable of a shorthand), so
			// it is not read as a literal, unless the parser says that it is (a name that the language writes in
			// another way, `'data-value'="x"` of Pug)
			expressionLanguage: ast.isValueOfPotentialName ? 'inherit' : undefined,
		};
	}

	const rawName = ast.name.raw;
	const patterns = specs.directivePatterns ?? [];
	const resolution = patterns.length > 0 ? resolveDirective(rawName, compileDirectivePatterns(patterns)) : null;

	let potentialName = resolution ? (resolution.potentialName ?? rawName) : rawName;
	let candidate = ast.candidate;
	const isDirective = resolution ? resolution.isDirective : ast.isDirective;

	if (specs.acceptedAttrNames && !isDirective) {
		const { contentAttrName, idlPropName } = searchIDLAttribute(potentialName);
		if (contentAttrName && contentAttrName !== potentialName) {
			potentialName = contentAttrName;
		}
		// Set candidate for IDL naming suggestions (e.g., tabindex → tabIndex in JSX).
		// Only in 'idl' mode (React). In 'both' mode (Svelte), both content and IDL names are accepted.
		if (!resolution && specs.acceptedAttrNames === 'idl') {
			// The property of a spelling that is not its own (`TABINDEX`) is suggested as well
			const suggested = idlPropName ?? suggestIDLAttribute(potentialName);
			if (suggested && rawName !== suggested) {
				candidate = suggested;
			}
		}
	}

	return {
		potentialName,
		candidate,
		isDynamicValue: resolution ? resolution.isDynamicValue : ast.isDynamicValue,
		isDirective,
		isSpread: resolution?.isSpread,
		spreadOverridesWritten: resolution?.spreadOverridesWritten,
		isInnerHTML: resolution ? resolution.isInnerHTML : ast.isInnerHTML,
		isDuplicatable: (resolution ? resolution.isDuplicatable : undefined) ?? ast.isDuplicatable,
		valueType: resolution?.valueType,
		expressionLanguage: resolution ? resolution.expressionLanguage : 'inherit',
		matchedDirectivePattern: resolution ? true : undefined,
		duplicateKey: resolution?.duplicateKey,
		duplicateKeyFolds: resolution?.duplicateKeyFolds === true ? true : undefined,
	};
}
