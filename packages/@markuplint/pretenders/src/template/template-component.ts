import type { Framework, ScriptProps } from './analyze-script.js';
import type { ComponentScanResult, ComponentScanner } from '../component-scanner.js';
import type { ScannedIdentity } from '../compose-identity.js';
import type { ImportBinding } from '../import-resolver/types.js';
import type { SourceFile } from '../source-file.js';

import path from 'node:path';

import { isTrivialContents } from '../contents.js';
import { analyzeImports, integrationPointsOf, isJsxLang, namesOfScript } from '../import-resolver/index.js';
import { getScanner } from '../scanner-loader.js';

import { analyzeScript, createTemplatePropResolver } from './analyze-script.js';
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
	const own = analyzeScript(framework, scriptSource?.content, isJsxLang(scriptSource?.lang));
	const ofModule = scriptSource?.module === undefined ? undefined : analyzeScript(framework, scriptSource.module);
	const props = framework === 'svelte' && scriptSource ? withNamesOf(own, scriptSource.content, ofModule) : own;
	// Those that the script declares in a way that is not read
	const isUnread = props.declared?.length === 0 && VUE_DECLARES_PROPS.test(scriptsOf(sourceCode));
	return isUnread ? { ...props, declared: null } : props;
}

/**
 * Adds the names that a script of Svelte has beside its variables: those of its reactive statements (`$: Icon = icons[name]`),
 * and those of the script of the module, which are none of props whatever it exports. The latter are hidden by the others.
 */
function withNamesOf(props: ScriptProps, script: string, ofModule: ScriptProps | undefined): ScriptProps {
	const names = [...namesOfScript(script)].filter(name => !props.names.has(name));
	const own = new Set([...props.others, ...names]);
	const others = [...(ofModule?.others ?? []), ...(ofModule?.names.keys() ?? [])].filter(
		name => !own.has(name) && !props.names.has(name),
	);
	return {
		...props,
		others: new Set([...own, ...others]),
		imported: new Set([...props.imported, ...others.filter(name => ofModule?.imported.has(name))]),
	};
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
export type TemplateComponent = {
	readonly identity: ScannedIdentity;
	readonly line: number;
	readonly col: number;
	readonly bindings: readonly ImportBinding[];
};

/** Kept as long as the file is, which is as long as its text is the same and the parsers are not loaded again. */
const components = new WeakMap<SourceFile, Promise<TemplateComponent | null>>();

/**
 * Reads the component of a file of Vue, Svelte or Astro.
 *
 * @param file - The file
 * @returns What it says of its component; `null` when it has none that can be told, or is of another language or one whose
 *   parser package is not there
 */
export async function templateComponentOf(file: SourceFile): Promise<TemplateComponent | null> {
	const ext = path.extname(file.filePath).toLowerCase();
	const framework = FRAMEWORKS[ext];
	const scanner = framework ? await getScanner(ext) : null;
	if (!framework || !scanner) {
		return null;
	}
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
