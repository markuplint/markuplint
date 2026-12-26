# @markuplint/create-rule

[![npm version](https://badge.fury.io/js/%40markuplint%2Fcreate-rule.svg)](https://www.npmjs.com/package/@markuplint/create-rule)

## Overview

A CLI that scaffolds new markuplint rules. It generates the source files, the tests, and the configuration of a rule. You can answer its questions interactively or pass everything as options.

## Usage

### Interactive mode

Run it without arguments, and it asks you the questions:

```shell
$ npx @markuplint/create-rule
```

### Non-interactive mode

Pass options to create a rule with a single command:

```shell
# Add a rule to this project
$ npx @markuplint/create-rule -p project -n my-plugin -r no-empty-alt

# Create a publishable package (JavaScript, no tests)
$ npx @markuplint/create-rule -p package -n my-plugin -r no-empty-alt -l js --no-test

# Contribute to core
$ npx @markuplint/create-rule -p core -r no-empty-alt -d "Disallow empty alt" -c a11y -s error

# JSON output (useful for scripting and AI tooling)
$ npx @markuplint/create-rule -p project -n my-plugin -r no-empty-alt --json
```

### Options

| Option                 | Short | Description                              | Default                          |
| ---------------------- | ----- | ---------------------------------------- | -------------------------------- |
| `--purpose <type>`     | `-p`  | Purpose: `project`, `package`, or `core` | _(required)_                     |
| `--plugin-name <name>` | `-n`  | Plugin/directory name in kebab-case      | _(required for project/package)_ |
| `--rule-name <name>`   | `-r`  | Rule name in kebab-case                  | _(required)_                     |
| `--lang <lang>`        | `-l`  | Language: `ts` or `js`                   | `ts`                             |
| `--test`               | `-t`  | Generate test files                      | `true`                           |
| `--no-test`            |       | Skip test file generation                |                                  |
| `--description <text>` | `-d`  | Rule description                         | _(required for core)_            |
| `--category <cat>`     | `-c`  | Category (see below)                     | _(required for core)_            |
| `--severity <level>`   | `-s`  | Severity: `error`, `warning` or `info`   | _(required for core)_            |
| `--json`               |       | Output result as JSON                    | `false`                          |
| `--help`               | `-h`  | Show help message                        |                                  |

Available categories: `syntax`, `structure`, `attributes`, `references`, `forms`, `a11y`, `style`, `maintainability`, `compat`

> With `--purpose core`, the language is always TypeScript and the tests are always generated, whatever `--lang` and `--test` say.

## Modes

There are three modes:

| Mode               | Description                                                   | When to use                                       |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------- |
| Add to project     | Creates a local plugin directory in your project              | Adding a custom rule to an existing project       |
| Publish as package | Scaffolds a standalone npm package with `package.json`        | Distributing a rule as an installable npm package |
| Contribute to core | Adds a rule to `@markuplint/rules` (only inside the monorepo) | Contributing a new built-in rule to markuplint    |

## Interactive flow

The CLI asks questions in the following order:

1. Purpose: one of the three modes above
2. Directory name (project mode) or plugin name (package mode). Core mode skips this question
3. Rule name, in kebab-case (e.g., `no-empty-alt`)
4. Core mode only:
   - Description
   - Category (`syntax`, `structure`, `attributes`, `references`, `forms`, `a11y`, `style`, `maintainability`, `compat`)
   - Severity (`error`, `warning` or `info`)
5. Language: TypeScript or JavaScript (core mode always uses TypeScript)
6. Tests: whether to generate test files (core mode always generates them)

## Generated files

### Add to project

```
<pluginName>/
├── index.ts (or .js)               # Plugin entry point
└── rules/
    ├── <ruleName>.ts (or .js)      # Rule implementation
    └── <ruleName>.spec.ts (or .js) # Test file (if selected)
```

### Publish as package

```
<cwd>/
├── package.json                     # Package manifest with scripts
├── tsconfig.json                    # TypeScript config (if TypeScript)
├── README.md                        # Package README
└── src/
    ├── index.ts (or .js)            # Plugin entry point
    └── rules/
        └── <ruleName>.ts (or .js)   # Rule implementation
```

### Contribute to core

```
packages/@markuplint/rules/src/<ruleName>/
├── index.ts                         # Rule implementation
├── index.spec.ts                    # Test file
├── meta.ts                          # Rule metadata
├── schema.json                      # Value/options JSON Schema
├── README.md                        # English documentation
└── README.ja.md                     # Japanese documentation
```

## Programmatic API

You can also create a rule from your own code:

```typescript
import { createRuleHelper } from '@markuplint/create-rule';

const result = await createRuleHelper({
  purpose: 'ADD_TO_PROJECT',
  pluginName: 'my-plugin',
  ruleName: 'no-empty-alt',
  lang: 'TYPESCRIPT',
  needTest: true,
});
```

See [`src/types.ts`](src/types.ts) for the full type definitions of `CreateRuleHelperParams` and `CreateRuleHelperResult`.
