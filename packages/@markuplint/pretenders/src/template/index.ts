import type { Framework, ScriptProps } from './analyze-script.js';
import type { PretenderScanTemplateOptions } from './types.js';
import type { ComponentScanResult, ComponentScanner } from '../component-scanner.js';
import type { ScannedIdentity } from '../compose-identity.js';
import type { ImportBinding } from '../import-resolver/types.js';
import type { SourceFile } from '../source-file.js';

import path from 'node:path';

import { isTrivialContents } from '../contents.js';
import { createScanner } from '../create-scanner.js';
import { analyzeImports, integrationPointsOf, isJsxLang } from '../import-resolver/index.js';
import { normalizePath, recordDependency } from '../import-resolver/resolve-module-file.js';
import { PretenderDirector } from '../pretender-director.js';
import { getScanner, loadComponentNameRule } from '../scanner-loader.js';
import { readSourceFile, sourceFileOf } from '../source-file.js';

import { analyzeScript, createTemplatePropResolver } from './analyze-script.js';
import { componentNameOfFile, toPascalCase } from './derive-name.js';
import { describeTemplate } from './read-template.js';
import { deriveSlotInfo, toAttrs } from './slot-info.js';

const FRAMEWORKS: Readonly<Record<string, Framework>> = {
	'.vue': 'vue',
	'.svelte': 'svelte',
	'.astro': 'astro',
};

const VUE_DISABLES_FALLTHROUGH = /\binheritAttrs\s*:\s*false\b/;
// `defineProps` of `<script setup>`, and `props:` of the Options API
const VUE_DECLARES_PROPS = /\bdefineProps\b|\bprops\s*:/;

/**
 * The source of a Vue SFC without its `<template>`, so that the text of the template
 * (`props:` in a sentence) is not taken for the script.
 */
function scriptsOf(sourceCode: string) {
	return sourceCode.replace(/<template[\s\S]*<\/template>/i, '');
}

/**
 * Whether the attributes written at the usage site reach the root element, for a scanner that does not report `roots`.
 *
 * - Vue falls them through to the root of a template that has one root, unless the
 *   component says `inheritAttrs: false` (any `inheritAttrs: false` in the file counts, so
 *   a component that may disable it is not taken to inherit). A prop the component declares
 *   is not an attribute (`<Alert type="error">` does not give its `div` a `type`), so a
 *   component that declares props is not taken to inherit: it would validate the props as
 *   attributes of the root.
 *   `v-bind="$attrs"` on the root hands the attributes over whatever the component says.
 * - Svelte and Astro: when the root spreads the props (`{...$$restProps}`, `{...rest}`
 *   of a destructuring, `{...Astro.props}`).
 */
function isInheritingAttrs(
	framework: Framework,
	scan: Pick<ComponentScanResult, 'spreads' | 'hasSiblingRoots'>,
	props: ScriptProps,
	sourceCode: string,
): boolean {
	const spreads = scan.spreads ?? [];
	if (framework === 'vue') {
		const scripts = scriptsOf(sourceCode);
		return (
			spreads.includes('$attrs') ||
			(!scan.hasSiblingRoots && !VUE_DISABLES_FALLTHROUGH.test(scripts) && !VUE_DECLARES_PROPS.test(scripts))
		);
	}
	return spreads.some(spread => props.rests.has(spread));
}

function readScript(framework: Framework, { scriptSource }: ComponentScanResult, sourceCode: string): ScriptProps {
	const props = analyzeScript(framework, scriptSource?.content, isJsxLang(scriptSource?.lang));
	// Those that the script declares in a way that is not read
	const isUnread = props.declared?.length === 0 && VUE_DECLARES_PROPS.test(scriptsOf(sourceCode));
	return isUnread ? { ...props, declared: null } : props;
}

/**
 * Describes a component by what a scanner tells that does not report `roots`: the first root of the template, and what is
 * around the slots.
 */
function describeRoot(
	framework: Framework,
	scan: ComponentScanResult,
	props: ScriptProps,
	sourceCode: string,
): ScannedIdentity | undefined {
	if (!scan.rootElement) {
		return undefined;
	}
	const resolveProp = createTemplatePropResolver(framework, props);
	const attrs = toAttrs(scan.attrs, resolveProp);
	const { slots, contents } = deriveSlotInfo(scan, resolveProp);
	// Never just the element name: a bare name reads as an element that renders
	// the children written at the usage site, so it would lose `slots: null`.
	return {
		element: scan.rootElement,
		...(attrs.length > 0 ? { attrs } : {}),
		slots,
		...(isTrivialContents(contents) ? {} : { contents }),
		...(isInheritingAttrs(framework, scan, props, sourceCode) ? { inheritAttrs: true } : {}),
	};
}

/** What a file of a template says of its component, whatever it is scanned for. */
type TemplateComponent = {
	readonly identity: ScannedIdentity;
	readonly line: number;
	readonly col: number;
	readonly bindings: readonly ImportBinding[];
};

/** Kept as long as the file is, which is as long as its text is the same and the parsers are not loaded again. */
const components = new WeakMap<SourceFile, Promise<TemplateComponent | null>>();

function componentOf(file: SourceFile, framework: Framework, scanner: ComponentScanner) {
	let component = components.get(file);
	if (!component) {
		component = readComponent(file, framework, scanner);
		components.set(file, component);
	}
	return component;
}

async function readComponent(
	{ filePath, text }: SourceFile,
	framework: Framework,
	scanner: ComponentScanner,
): Promise<TemplateComponent | null> {
	const scan = scanner.scanComponent(text);
	if (!scan) {
		return null;
	}
	const props = readScript(framework, scan, text);
	const identity = scan.roots
		? describeTemplate(scan.roots, {
				framework,
				props,
				fallsThrough: framework === 'vue' && !VUE_DISABLES_FALLTHROUGH.test(scriptsOf(text)),
				integrationPoints: integrationPointsOf(filePath),
			})
		: describeRoot(framework, scan, props, text);
	if (!identity) {
		return null;
	}
	const imports = await analyzeImports(filePath, text);
	return { identity, line: scan.line ?? 1, col: scan.col ?? 1, bindings: imports?.bindings ?? [] };
}

/**
 * Template scanner for Vue, Svelte, and Astro component files.
 *
 * Delegates to each parser package's component-scanner subpath export
 * via dynamic import, keeping framework-specific scanning logic co-located
 * with the parser that understands the framework best.
 *
 * An attribute whose value is just a prop of the component (`:aria-label="label"` with
 * `defineProps(['label'])`) is `{ fromAttr: 'label', omitIfMissing: true }` (see
 * `analyzeScript` for what is read, and what is not). The scanners never write `aria`:
 * `aria-label` and the like are attributes, so that the accessible name algorithm computes
 * the name from them.
 *
 * @param files - Absolute file paths to scan (relative paths cause a `ReferenceError`)
 * @param options - Template scanner configuration (cwd, component names to ignore)
 * @returns Discovered pretender mappings for all components found in the given files
 */
export const templateScanner = createScanner<PretenderScanTemplateOptions>(async (files, options) => {
	const cwd = options?.cwd ?? process.cwd();
	// A component is named after its file (`base-button.vue` is `BaseButton`), so a name to ignore is
	// read the same way: `base-button`, `baseButton` and `BaseButton` are one.
	const ignoreComponentNames = new Set((options?.ignoreComponentNames ?? []).map(name => toPascalCase(name)));
	const director = new PretenderDirector();

	// How a tag of a Vue template is resolved to a component depends on the Vue parser (`isNativeTag`), which
	// has to be loaded before the dependency mapper runs, whichever file it reads first.
	if (files.some(filePath => path.extname(filePath).toLowerCase() === '.vue')) {
		await loadComponentNameRule('.vue');
	}

	for (const filePath of files) {
		const componentName = componentNameOfFile(filePath);

		if (componentName == null || ignoreComponentNames.has(componentName)) {
			continue;
		}

		const ext = path.extname(filePath).toLowerCase();
		const framework = FRAMEWORKS[ext];
		const scanner = framework ? await getScanner(ext) : null;
		if (!framework || !scanner) {
			continue;
		}

		// Recorded even when the read below fails: the file coming back is a change too.
		recordDependency(options?.dependencies, filePath);

		const text = options?.sources?.get(normalizePath(filePath));
		const file =
			text === undefined
				? readSourceFile(filePath, error => {
						// eslint-disable-next-line no-console
						console.warn(
							`Failed to read component file: ${filePath}`,
							error instanceof Error ? error.message : error,
						);
					})
				: sourceFileOf(filePath, text);
		const component = file && (await componentOf(file, framework, scanner));
		if (!component) {
			continue;
		}

		const { identity, line, col, bindings } = component;
		const relFilePath = normalizePath(path.relative(cwd, filePath));
		director.add(componentName, identity, relFilePath, line, col, relFilePath);
		director.addImports(relFilePath, bindings);
	}

	return director.getPretenders(cwd, options?.sources, options?.dependencies, options?.entry);
});
