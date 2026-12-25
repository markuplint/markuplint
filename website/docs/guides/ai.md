# Using with AI

AI coding assistants can explain Markuplint's warnings, write its configuration files, and run it for you.

## Understanding warnings

When Markuplint reports a violation, you can paste the error message into an AI assistant and ask for an explanation and a fix. Each violation includes a rule name (e.g., `no-duplicate-attr`) that the AI can look up.

```
The attribute name is duplicated Markuplint(no-duplicate-attr) [Ln 11, Col 45]
```

Ask your AI assistant:

- "What does this Markuplint warning mean?"
- "How do I fix this HTML to resolve `permitted-contents`?"

## Writing configuration files

AI assistants can write a Markuplint configuration file for your project. Describe your setup and what you need:

- "Create a `.markuplintrc` for a React project"
- "Add a rule to enforce BEM class naming in my Markuplint config"
- "Configure Markuplint to allow the `data-testid` attribute"

## AI coding agents

AI coding agents such as [Claude Code](https://claude.ai/claude-code), [Cursor](https://www.cursor.com/), and [GitHub Copilot](https://github.com/features/copilot) can run Markuplint themselves:

- Ask the agent to run `npx markuplint` after it generates HTML.
- The agent can read Markuplint's output and fix the violations.
- The agent can also create a `.markuplintrc` file for your framework.

:::info
`npx markuplint --init` is interactive and waits for manual input, so have the agent write the configuration file directly. See [Beyond HTML](/docs/guides/beyond-html) for the parser and spec packages to include.
:::

## Language server

Some agents start language servers in the background and read the diagnostics after every edit, so they get the violations without running the CLI. For these agents, use `@markuplint/language-server`.

```shell
npm install --save-dev @markuplint/language-server
```

The command that starts the server is `markuplint-language-server --stdio`. It needs no settings: like the CLI, it uses the project's configuration file, or `markuplint:recommended` if there is none. The client decides which files to send to the server, so list the extensions to lint in the client's settings.

### Claude Code

Claude Code registers language servers through plugins. Create a directory with a `.lsp.json` file, and load it with `claude --plugin-dir <directory>`:

```json title=".lsp.json"
{
  "markuplint": {
    "command": "npx",
    "args": ["markuplint-language-server", "--stdio"],
    "extensionToLanguage": { ".html": "html" }
  }
}
```

Claude Code uses one server per extension. Leave out the extensions that another language server already handles.

### OpenCode

OpenCode passes only `error` diagnostics to the model. Use `severityMap` to report Markuplint's warnings as errors:

```json title="opencode.json"
{
  "lsp": {
    "markuplint": {
      "command": ["npx", "markuplint-language-server", "--stdio"],
      "extensions": [".html"],
      "initialization": { "severityMap": { "warning": "error" } }
    }
  }
}
```

See the [package README](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/language-server) for Neovim and the other options.

## Skills for Claude Code

You can install Markuplint [skills](https://github.com/markuplint/markuplint/tree/dev/skills) for [Claude Code](https://claude.ai/claude-code). They give the agent instructions for common tasks.

### Install

```shell
npx skills add markuplint/markuplint@markuplint
npx skills add markuplint/markuplint@markuplint-setup
npx skills add markuplint/markuplint@markuplint-configure
npx skills add markuplint/markuplint@migrations/v4-v5
```

### Available skills

| Skill                  | Type          | Description                                                                                                                                                                                              |
| ---------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markuplint`           | Auto-loaded   | How to interpret violations, use the CLI, and write common configurations. Claude refers to it automatically when working with HTML files.                                                               |
| `markuplint-setup`     | Slash command | Sets up Markuplint from scratch: detects the framework, selects a preset, runs the first lint, and helps you adopt rules one by one with bulk suppressions.                                              |
| `markuplint-configure` | Slash command | Adds, removes, or adjusts rules. Determines the right scope (project, file, or element) and proposes configuration changes.                                                                              |
| `migrate4-5`           | Auto-loaded   | Migrates a project from Markuplint v4 to v5. Reviews breaking changes, then updates packages and configuration step by step. Install path: `@migrations/v4-v5` (the old path `@migrate4-5` still works). |

### How to use

The auto-loaded skill (`markuplint`) needs no action. Once it is installed, Claude uses it whenever you work with HTML or a Markuplint configuration, to interpret violations, suggest fixes, and write configurations.

The slash command skills are interactive. Type the command in Claude Code to start one:

- `/markuplint-setup`: set up Markuplint in your project
- `/markuplint-setup "src/**/*.tsx"`: set it up with a specific target glob
- `/markuplint-configure`: change a Markuplint rule
- `/markuplint-configure src/components/Header.tsx:15`: adjust rules for a specific file and line

## Next steps

- [Getting started](/docs/guides): install the VS Code extension and start linting
- [Beyond HTML](/docs/guides/beyond-html): set up parsers for your framework
- [Configuration](/docs/configuration): all available configuration options
