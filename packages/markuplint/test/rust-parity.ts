/**
 * Holds the two engines to the same written violations: what the Rust engine (`experimentalRustCore`) reports is what
 * the TypeScript engine, its reference implementation, reports.
 *
 * @module
 */
import type { Config, Violation } from '@markuplint/ml-config';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { MLEngine } from '../src/api/ml-engine.js';

const nativeAddonIsBuilt = await import('@markuplint/core').then(
	mod => typeof mod.lintHtml === 'function',
	() => false,
);

const parsers: Readonly<Record<string, string>> = {
	jsx: '@markuplint/jsx-parser',
	vue: '@markuplint/vue-parser',
	svelte: '@markuplint/svelte-parser',
	astro: '@markuplint/astro-parser',
	php: '@markuplint/php-parser',
};

export type ParityCase = {
	readonly name: string;
	/** The extension decides the parser. */
	readonly fileName: string;
	readonly sourceCode: string;
	readonly config: Config;
	/** `line:col severity rule message`, and ` / reason` when the violation has one, sorted. */
	readonly expected: readonly string[];
};

/** Skipped when the native addon is not built. */
export const describeParity = (name: string, define: () => void) => {
	describe.skipIf(!nativeAddonIsBuilt)(name, () => {
		afterEach(() => {
			vi.restoreAllMocks();
		});
		define();
	});
};

/** Both engines are held to a written value, so that a case cannot pass by the two being wrong alike. */
export const itAgrees = (cases: readonly ParityCase[]) => {
	it.each(cases)('$name', async ({ fileName, sourceCode, config, expected }) => {
		const ts = await lint(fileName, sourceCode, config, false);
		const rust = await lint(fileName, sourceCode, config, true);
		expect(ts.map(summarize).toSorted()).toStrictEqual(expected);
		expect(rust.map(summarize).toSorted()).toStrictEqual(expected);
		// What the written value leaves out: the text that a violation points at, the named rule it comes from, and the order
		expect(rust.map(withDetails)).toStrictEqual(ts.map(withDetails));
	});
};

export type FixParityCase = Omit<ParityCase, 'expected'> & {
	/** The source after `--fix`. */
	readonly fixed: string;
};

/** The counterpart of {@link itAgrees} for what `--fix` writes. */
export const itFixesAlike = (cases: readonly FixParityCase[]) => {
	it.each(cases)('$name', async ({ fileName, sourceCode, config, fixed }) => {
		const ts = await exec(fileName, sourceCode, config, { rust: false, fix: true });
		const rust = await exec(fileName, sourceCode, config, { rust: true, fix: true });
		expect(ts?.fixedCode).toBe(fixed);
		expect(rust?.fixedCode).toBe(fixed);
	});
};

async function lint(
	fileName: string,
	sourceCode: string,
	config: Config,
	rust: boolean,
): Promise<readonly Violation[]> {
	const result = await exec(fileName, sourceCode, config, { rust, fix: false });
	expect(result, 'the file was linted').not.toBeNull();
	return result!.violations;
}

/** Lints on one engine; the Rust one must not have fallen back to the TypeScript one. */
async function exec(
	fileName: string,
	sourceCode: string,
	config: Config,
	{ rust, fix }: { readonly rust: boolean; readonly fix: boolean },
) {
	const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	try {
		const parser = parsers[fileName.split('.').pop()!];
		const file = await MLEngine.toMLFile({ sourceCode, name: fileName });
		const engine = new MLEngine(file!, {
			noSearchConfig: true,
			locale: 'en',
			experimentalRustCore: rust,
			fix,
			config: { ...(parser ? { parser: { '.*': parser } } : {}), ...config },
		});
		const result = await engine.exec();
		expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join('')).not.toContain('[experimental-rust-core]');
		return result;
	} finally {
		stderr.mockRestore();
	}
}

const withDetails = (violation: Violation) => ({
	summary: summarize(violation),
	raw: violation.raw,
	name: violation.name,
	specConformance: violation.specConformance,
});

function summarize({ line, col, severity, ruleId, message, reason }: Violation) {
	return `${line}:${col} ${severity} ${ruleId} ${message}${reason ? ` / ${reason}` : ''}`;
}
