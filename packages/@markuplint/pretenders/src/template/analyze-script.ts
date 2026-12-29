import type {
	BindingName,
	CallExpression,
	Expression,
	ObjectBindingPattern,
	ObjectLiteralExpression,
	PropertyName,
	Statement,
	VariableStatement,
} from 'typescript';

import ts from 'typescript';

const {
	createSourceFile,
	isArrayLiteralExpression,
	isAsExpression,
	isBindingElement,
	isCallExpression,
	isClassDeclaration,
	isExportDeclaration,
	isExpressionStatement,
	isFunctionDeclaration,
	isIdentifier,
	isImportDeclaration,
	isMethodSignature,
	isNamedExports,
	isNonNullExpression,
	isObjectBindingPattern,
	isObjectLiteralExpression,
	isParenthesizedExpression,
	isPropertyAccessExpression,
	isPropertyAssignment,
	isPropertySignature,
	isSatisfiesExpression,
	isStringLiteral,
	isTypeLiteralNode,
	isVariableStatement,
	ScriptKind,
	ScriptTarget,
	SyntaxKind,
} = ts;

export type Framework = 'vue' | 'svelte' | 'astro';

/**
 * What the script of a component says about its props, as far as the template can use it.
 */
export type ScriptProps = {
	/**
	 * Each name that the template can refer to a prop by, with the name of the prop:
	 * `label` is `label`, and the alias of `{ title: heading }` is `title`.
	 * A prop with a default value is not here, as the attribute is still rendered
	 * when the usage site omits the prop.
	 */
	readonly locals: ReadonlyMap<string, string>;
	/**
	 * The expressions that are the whole props object: `props` of
	 * `const props = defineProps()`, and `Astro.props`.
	 */
	readonly objects: ReadonlySet<string>;
	/**
	 * The expressions whose spread (`{...rest}`) hands the props over to an element: the rest
	 * of a destructuring, and the objects of all the props.
	 */
	readonly rests: ReadonlySet<string>;
	/**
	 * What each of the {@link ScriptProps.rests} leaves out of the props: the ones that the destructuring takes, and those
	 * that `$$restProps` does not have. `null` when the script does not tell (`{ [name]: value, ...rest }`).
	 */
	readonly omitted: ReadonlyMap<string, readonly string[] | null>;
	/** Each name that the script gives to a prop, one with a default value included */
	readonly names: ReadonlyMap<string, { readonly prop: string; readonly hasDefault: boolean }>;
	/** The names that the script gives to anything else at the top level */
	readonly others: ReadonlySet<string>;
	/** Those of the {@link ScriptProps.others} that are imported */
	readonly imported: ReadonlySet<string>;
	/**
	 * The props that a Vue component declares (`defineProps`, `defineModel`), or `null` when it declares some that the
	 * script does not tell (`defineProps<Props>()`)
	 */
	readonly declared: readonly string[] | null;
};

/**
 * Collects the props that the script of a component declares.
 *
 * - Vue (`<script setup>`): `defineProps` as an array, an object, or a type literal; `withDefaults`;
 *   the result of it as an object or a destructuring. A type that is not a literal
 *   (`defineProps<Props>()`) says nothing about the names, as no type is resolved. The
 *   Options API (`props: [...]`) is not read.
 * - Svelte: `export let` (Svelte 4); `let { ... } = $props()` (Svelte 5). `$$props` and
 *   `$$restProps` are always there.
 * - Astro: `const { ... } = Astro.props`.
 *
 * A prop is not trusted when the script declares the same name otherwise at the top level
 * (a variable, a function, a class, or an import): the template then refers to that.
 * Nothing nested is read, so it is a limited reading of the script, not scope analysis.
 *
 * A script that is missing or cannot be read says nothing: its template attributes
 * stay `{ expression }`, the code as it is written, which is dynamic unless it is a literal.
 *
 * @param framework - The language of the component file
 * @param source - The source of its script block
 * @param scriptKind - How to read the script: a block that declares `lang="tsx"` or `lang="jsx"` holds
 *   JSX, which `ScriptKind.TS` reads into a tree that has lost what follows it
 */
export function analyzeScript(
	framework: Framework,
	source: string | undefined,
	scriptKind: ts.ScriptKind = ScriptKind.TS,
): ScriptProps {
	const locals = new Map<string, string>();
	const objects = new Set<string>(BUILTIN_OBJECTS[framework]);
	const rests = new Set<string>(BUILTIN_REST[framework]);
	const declaredElsewhere = new Set<string>();
	const imported = new Set<string>();
	const omitted = new Map<string, readonly string[] | null>();
	const names = new Map<string, { readonly prop: string; readonly hasDefault: boolean }>();
	const declared: (readonly string[] | null)[] = [];
	const collected: Collected = { locals, objects, rests, declaredElsewhere, omitted, names, declared };
	const toResult = (): ScriptProps => ({
		locals,
		objects,
		rests,
		omitted,
		names,
		others: declaredElsewhere,
		imported,
		declared: declared.includes(null) ? null : declared.flatMap(declaration => declaration ?? []),
	});

	if (!source) {
		return toResult();
	}

	const sourceFile = createSourceFile('component-script', source, ScriptTarget.Latest, false, scriptKind);

	for (const statement of sourceFile.statements) {
		if (isExpressionStatement(statement)) {
			const props = readProps(framework, statement.expression);
			if (props) {
				addNames(collected, props);
			}
			continue;
		}

		if (isVariableStatement(statement)) {
			readVariableStatement(framework, statement, collected);
			continue;
		}

		for (const name of getDeclaredNames(statement)) {
			declaredElsewhere.add(name);
			if (isImportDeclaration(statement)) {
				imported.add(name);
			}
		}
	}

	for (const name of declaredElsewhere) {
		locals.delete(name);
		names.delete(name);
	}

	if (framework === 'svelte') {
		omitted.set('$$restProps', getExportedNames(sourceFile.statements));
	}

	return toResult();
}

/**
 * The props of a component of Svelte 4: what it exports (`export let label`, `export { className as class }`).
 */
function getExportedNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	statements: readonly Statement[],
): string[] {
	return statements.flatMap(statement => {
		if (isVariableStatement(statement)) {
			return isExported(statement)
				? statement.declarationList.declarations.flatMap(({ name }) => getBindingNames(name))
				: [];
		}
		return isExportDeclaration(statement) && statement.exportClause && isNamedExports(statement.exportClause)
			? statement.exportClause.elements.map(({ name }) => name.text)
			: [];
	});
}

function isExported(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	statement: VariableStatement,
): boolean {
	return statement.modifiers?.some(modifier => modifier.kind === SyntaxKind.ExportKeyword) ?? false;
}

const BUILTIN_OBJECTS: Readonly<Record<Framework, readonly string[]>> = {
	vue: ['$props'],
	svelte: ['$$props'],
	astro: ['Astro.props'],
};

const BUILTIN_REST: Readonly<Record<Framework, readonly string[]>> = {
	vue: [],
	svelte: ['$$restProps', '$$props'],
	astro: ['Astro.props'],
};

/**
 * Returns the name of the prop that the source of a template expression is just a name
 * of, or `undefined` (see {@link createTemplatePropResolver}).
 */
export type TemplatePropResolver = (expression: string | undefined) => string | undefined;

/**
 * The prop that a template expression is just a name of, or `undefined`:
 * `label`, `props.label`, `$props.label`, `Astro.props.label`. Anything else
 * (`label ?? 'x'`, `props?.label`, a call) is not one.
 *
 * Vue gives a prop the attribute of the usage site by the camelCase of its name, so the prop
 * `myLabel` is the attribute `myLabel` as well as `my-label`: the lookup of the prop reads it
 * so (`#createPretenderAttrs` of `@markuplint/ml-core`, `composeIdentity` of `./compose-identity.ts`).
 *
 * Known limitation: Vue gives a Boolean-typed prop that the usage site omits the value
 * `false`, so `:aria-hidden="flag"` renders `aria-hidden="false"`, while the attribute
 * is omitted here, as for any prop. No type is resolved to tell them apart.
 *
 * @param _framework - The language of the template. No language reads the name of a prop differently now, so it is
 *   not used; it stays in the signature of the exported function.
 * @param props - The props the script declares
 * @returns The resolver of an expression
 */
export function createTemplatePropResolver(_framework: Framework, props: ScriptProps): TemplatePropResolver {
	return expression => {
		const text = expression?.trim();
		if (!text || !PATH.test(text)) {
			return;
		}

		const dot = text.lastIndexOf('.');
		const prop =
			dot === -1
				? props.locals.get(text)
				: props.objects.has(text.slice(0, dot))
					? text.slice(dot + 1)
					: undefined;

		if (prop === undefined || prop === 'children') {
			return;
		}
		return prop;
	};
}

const PATH = /^[$_\p{ID_Start}][$\p{ID_Continue}\u200C\u200D]*(?:\.[$_\p{ID_Start}][$\p{ID_Continue}\u200C\u200D]*)*$/u;

type Collected = {
	readonly locals: Map<string, string>;
	readonly objects: Set<string>;
	readonly rests: Set<string>;
	readonly declaredElsewhere: Set<string>;
	readonly omitted: Map<string, readonly string[] | null>;
	readonly names: Map<string, { readonly prop: string; readonly hasDefault: boolean }>;
	/** What each of the declarations declares */
	readonly declared: (readonly string[] | null)[];
};

function readVariableStatement(
	framework: Framework,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	statement: VariableStatement,
	collected: Collected,
) {
	const { locals, objects, rests, declaredElsewhere, names } = collected;

	for (const declaration of statement.declarationList.declarations) {
		const { name, initializer } = declaration;

		// Svelte 4: `export let label;` is a prop; with an initial value it is not trusted
		if (framework === 'svelte' && isExported(statement) && isIdentifier(name)) {
			if (!initializer) {
				locals.set(name.text, name.text);
			}
			names.set(name.text, { prop: name.text, hasDefault: !!initializer });
			continue;
		}

		const declared = readProps(framework, initializer);
		if (!declared) {
			for (const bound of getBindingNames(name)) {
				declaredElsewhere.add(bound);
			}
			continue;
		}

		addNames(collected, declared);

		if (declared.isModel) {
			// The name is the value of the prop, in a ref that the template reads the value of
			for (const bound of getBindingNames(name)) {
				declaredElsewhere.add(bound);
			}
		} else if (isIdentifier(name)) {
			objects.add(name.text);
			rests.add(name.text);
		} else if (isObjectBindingPattern(name)) {
			readDestructuring(name, collected);
		}
	}
}

/**
 * `const { label, title: heading, size = 1, ...rest } = props`
 */
function readDestructuring(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	pattern: ObjectBindingPattern,
	{ locals, rests, names, omitted }: Collected,
) {
	const taken: (string | undefined)[] = [];
	for (const element of pattern.elements) {
		const prop = element.propertyName
			? getPropertyName(element.propertyName)
			: isIdentifier(element.name)
				? element.name.text
				: undefined;
		if (element.dotDotDotToken && isIdentifier(element.name)) {
			rests.add(element.name.text);
			const known = taken.filter(name => name !== undefined);
			omitted.set(element.name.text, known.length === taken.length ? known : null);
			continue;
		}
		taken.push(prop);
		if (prop === undefined || !isIdentifier(element.name)) {
			continue;
		}
		names.set(element.name.text, { prop, hasDefault: !!element.initializer });
		if (element.initializer) {
			// A default value is rendered when the usage site omits the prop
			locals.delete(prop);
			locals.delete(element.name.text);
			continue;
		}
		locals.set(element.name.text, prop);
	}
}

type DeclaredProps = {
	/** The names the declaration gives; empty when it does not say. */
	readonly names: readonly string[];
	/** The names that have a default value. */
	readonly defaults: readonly string[];
	/** Whether the names are all of them */
	readonly isTold: boolean;
	readonly isModel?: true;
};

function addNames({ locals, names, declared }: Collected, props: DeclaredProps) {
	declared.push(props.isTold ? props.names : null);
	if (props.isModel) {
		return;
	}
	for (const name of props.names) {
		const hasDefault = props.defaults.includes(name);
		names.set(name, { prop: name, hasDefault });
		if (!hasDefault) {
			locals.set(name, name);
		}
	}
}

/**
 * What an expression that declares the props is: `defineProps(...)` (with `withDefaults`), `defineModel(...)`,
 * `$props()`, or `Astro.props`.
 */
function readProps(
	framework: Framework,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression | undefined,
): DeclaredProps | undefined {
	const target = unwrap(expression);
	if (!target) {
		return undefined;
	}

	if (framework === 'astro') {
		return isPropertyAccessExpression(target) &&
			isIdentifier(target.expression) &&
			target.expression.text === 'Astro' &&
			target.name.text === 'props'
			? { names: [], defaults: [], isTold: false }
			: undefined;
	}

	if (!isCallExpression(target)) {
		return undefined;
	}

	if (framework === 'svelte') {
		return isIdentifier(target.expression) && target.expression.text === '$props'
			? { names: [], defaults: [], isTold: false }
			: undefined;
	}

	if (!isIdentifier(target.expression)) {
		return undefined;
	}

	if (target.expression.text === 'defineProps') {
		return readDefineProps(target);
	}

	if (target.expression.text === 'defineModel') {
		// @see https://vuejs.org/guide/components/v-model.html#v-model-arguments
		const [argument] = target.arguments;
		const isNamed = !!argument && !isObjectLiteralExpression(argument);
		const name = isNamed && isStringLiteral(argument) ? argument.text : 'modelValue';
		return { names: [name], defaults: [], isTold: !isNamed || isStringLiteral(argument), isModel: true };
	}

	if (target.expression.text === 'withDefaults') {
		const [props, defaults] = target.arguments;
		const inner = props ? readProps(framework, props) : undefined;
		if (!inner) {
			return undefined;
		}
		return {
			names: inner.names,
			isTold: inner.isTold,
			defaults: [
				...inner.defaults,
				...(defaults && isObjectLiteralExpression(defaults) ? getKeys(defaults) : []),
			],
		};
	}

	return undefined;
}

function readDefineProps(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	call: CallExpression,
): DeclaredProps {
	const [argument] = call.arguments;
	const [typeArgument] = call.typeArguments ?? [];

	if (argument && isArrayLiteralExpression(argument)) {
		return {
			names: argument.elements.flatMap(element => (isStringLiteral(element) ? [element.text] : [])),
			defaults: [],
			isTold: argument.elements.every(element => isStringLiteral(element)),
		};
	}

	if (argument && isObjectLiteralExpression(argument)) {
		const defaults = argument.properties.flatMap(property =>
			isPropertyAssignment(property) &&
			isObjectLiteralExpression(property.initializer) &&
			getKeys(property.initializer).includes('default')
				? [getPropertyName(property.name)].filter((name): name is string => name !== undefined)
				: [],
		);
		const names = getKeys(argument);
		return { names, defaults, isTold: names.length === argument.properties.length };
	}

	if (typeArgument && isTypeLiteralNode(typeArgument)) {
		const names = typeArgument.members.flatMap(member => {
			const name =
				isPropertySignature(member) || isMethodSignature(member) ? getPropertyName(member.name) : undefined;
			return name === undefined ? [] : [name];
		});
		return { names, defaults: [], isTold: names.length === typeArgument.members.length };
	}

	return { names: [], defaults: [], isTold: false };
}

function getKeys(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	literal: ObjectLiteralExpression,
): string[] {
	return literal.properties.flatMap(property => {
		const name = getPropertyName('name' in property ? property.name : undefined);
		return name === undefined ? [] : [name];
	});
}

function getPropertyName(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	name: PropertyName | undefined,
): string | undefined {
	return name && (isIdentifier(name) || isStringLiteral(name)) ? name.text : undefined;
}

function unwrap(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression | undefined,
): Expression | undefined {
	let current = expression;
	while (
		current &&
		(isParenthesizedExpression(current) ||
			isAsExpression(current) ||
			isSatisfiesExpression(current) ||
			isNonNullExpression(current))
	) {
		current = current.expression;
	}
	return current;
}

/**
 * The names that a top-level statement that is not a variable statement declares.
 */
function getDeclaredNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	statement: Statement,
): string[] {
	if ((isFunctionDeclaration(statement) || isClassDeclaration(statement)) && statement.name) {
		return [statement.name.text];
	}

	if (isImportDeclaration(statement) && statement.importClause) {
		const { name, namedBindings } = statement.importClause;
		return [
			...(name ? [name.text] : []),
			...(namedBindings
				? 'elements' in namedBindings
					? namedBindings.elements.map(element => element.name.text)
					: [namedBindings.name.text]
				: []),
		];
	}

	return [];
}

function getBindingNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	name: BindingName,
): string[] {
	if (isIdentifier(name)) {
		return [name.text];
	}
	return name.elements.flatMap(element => (isBindingElement(element) ? getBindingNames(element.name) : []));
}
