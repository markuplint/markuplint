/**
 * The pnpm `overrides` of a `test/isolated-env/*` sandbox, made from its `dependencies` and `optionalDependencies`.
 *
 * pnpm has to resolve the `@markuplint/*` packages that `markuplint` itself depends on to the same
 * local builds as the sandbox's own `file:` dependencies, or they come from the registry and the run
 * fails as a lone `config-error`. The list of local packages is written once, in those two fields; it is
 * not committed a second time as `overrides`, where it drifted, and not as `$<name>` references, which
 * pnpm announces as deprecated (`The "$" version reference syntax in overrides is deprecated`) in
 * favour of `catalog:`, a protocol npm does not understand while it shares the sandbox's
 * `package.json` (https://pnpm.io/catalogs). The other dependencies (`tsx`, `typescript`, ...) are not
 * packages of this repository, so there is nothing to redirect.
 *
 * The text starts with a line break so that it can be appended to a `pnpm-workspace.yaml` whose last
 * line has none, and every key and value is single-quoted because a name starts with `@`, which YAML
 * reserves.
 *
 * @param dependencies - The `dependencies` and the `optionalDependencies` of the sandbox's `package.json`
 * @returns The `overrides:` block, ready to append to `pnpm-workspace.yaml`
 * @throws When no dependency is a package of this repository: an empty `overrides:` would hide the
 *   mistake until pnpm resolved from the registry
 */
export function pnpmOverrides(dependencies: Readonly<Record<string, string>>): string {
	const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;
	const lines = Object.entries(dependencies)
		.filter(([name]) => name === 'markuplint' || name.startsWith('@markuplint/'))
		.map(([name, value]) => `  ${quote(name)}: ${quote(value)}`);
	if (lines.length === 0) {
		throw new Error('The dependencies list no package of this repository (`markuplint` or `@markuplint/*`)');
	}
	return `\noverrides:\n${lines.join('\n')}\n`;
}
