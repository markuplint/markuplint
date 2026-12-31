import type { ComponentLanguage } from '@markuplint/js-native';

import { readScript } from '@markuplint/js-native';

export type Framework = ComponentLanguage;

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
 * Collects the props that the script of a component declares. What is read of each language, and what is not, is in the
 * crate `markuplint-template-code` (`script.rs`).
 *
 * A script that is missing or cannot be read says nothing: its template attributes
 * stay `{ expression }`, the code as it is written, which is dynamic unless it is a literal.
 *
 * @param framework - The language of the component file
 * @param source - The source of its script block
 * @param hasJsx - Whether the script can have JSX, as a block that declares `lang="tsx"` or `lang="jsx"` can
 */
export function analyzeScript(framework: Framework, source: string | undefined, hasJsx = false): ScriptProps {
	const props = readScript(source ?? '', framework, hasJsx);
	return {
		locals: new Map(props.locals),
		objects: new Set(props.objects),
		rests: new Set(props.rests),
		omitted: new Map(props.omitted),
		names: new Map(props.names),
		others: new Set(props.others),
		imported: new Set(props.imported),
		declared: props.declared,
	};
}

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
 * Not supported yet: Vue gives a Boolean-typed prop that the usage site omits the value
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
