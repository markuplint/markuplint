# Monorepo

This page explains how to set up Markuplint for the packages of a monorepo.

## Strategy

Put a shared configuration at the root of the repository, and override it in the packages that need it. Markuplint searches upward from each target file, so a `.markuplintrc` at the root applies to all packages.

## Configuration

### Root configuration (shared)

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  }
}
```

Install the packages that a configuration file names, such as `@markuplint/jsx-parser`, where that file is: at the root for the configuration above, or in the workspace that has its own `.markuplintrc`. With pnpm and Yarn, a package that only a workspace depends on may not be found from the root (see [Resolving specified paths](/docs/configuration/properties#resolving-specified-paths)).

### Package-level override (optional)

A package that needs different rules can have its own `.markuplintrc`. Markuplint uses only the **closest** configuration file, so the configuration of the package replaces the one at the root:

```json class=config title="packages/legacy-app/.markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "class-naming": false,
    "no-unescaped-char": false,
    "no-malformed-character-reference": false
  }
}
```

:::info
Markuplint **stops searching** when it finds the closest configuration file. It does not merge the configuration files of parent directories. If the configuration of a package should inherit from the root, reference it with `extends`:

```json class=config title="packages/legacy-app/.markuplintrc"
{
  "extends": ["../../.markuplintrc"],
  "rules": {
    "class-naming": false
  }
}
```

:::

## Running in CI

Add a lint script at the root of the repository:

```json title="package.json"
{
  "scripts": {
    "lint:html": "markuplint \"packages/*/src/**/*.{html,jsx,tsx,vue}\""
  }
}
```
