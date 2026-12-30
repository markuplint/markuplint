# Markuplint for VS Code

[Markuplint](https://markuplint.dev) for Visual Studio Code

## Extension settings

- `markuplint.enable`: Enable or disable Markuplint
- `markuplint.debug`: Enable debug mode
- `markuplint.defaultConfig`: The configuration to use when there is no configuration file
- `markuplint.targetLanguages`: The language identifiers of the files to lint
- `markuplint.workingDirectories`: The working directories from which Markuplint looks for configuration files (see [Working directories](#working-directories))
- `markuplint.hover.accessibility.enable`: Show the accessibility properties of an element on hover
- `markuplint.hover.accessibility.ariaVersion`: The WAI-ARIA version used for the accessibility properties shown on hover: `1.1`, `1.2`, or `1.3`. If not set, Markuplint's default version is used.

## Auto fix

Markuplint has Code Actions for problems that it can fix automatically.

### Quick fix

When you hover over a diagnostic with a wavy underline, click the light bulb icon (or press `Ctrl+.` / `Cmd+.`) to see the available Quick Fixes.

### Fix on save

To fix these problems automatically when you save a file, add the following to your VS Code settings:

```json
{
  "editor.codeActionsOnSave": {
    "source.fixAll.markuplint": "explicit"
  }
}
```

| Value        | Behavior                                |
| ------------ | --------------------------------------- |
| `"explicit"` | Fix on manual save (`Cmd+S` / `Ctrl+S`) |
| `"always"`   | Fix on manual save and auto-save        |
| `"never"`    | Disable fix on save (default)           |

> **Note:** Not every rule supports auto fix. Fix the problems reported by the other rules by hand.

## Working directories

In a monorepo where each package has its own `.markuplintrc`, you may need to set `markuplint.workingDirectories` so that Markuplint finds the configuration files in the right directory.

The extension also looks for the `markuplint` package itself in the working directory and its parent directories. Parsers, specs, and plugins (for example `@markuplint/jsx-parser`) are looked for from the directory of the configuration file, and then from that package.

If the package is not found, the extension uses its bundled version. The bundled version does not include `@markuplint/pretenders` or the parsers for Vue, Svelte, Astro, JSX and MDX. It can load a parser of its own major version that your configuration file reaches, but not `@markuplint/pretenders`. To use those languages, `pretenders.scan`, `pretenders.auto` or `pretenders.globalComponents`, we recommend that you install `markuplint` and the packages they need in the working directory. The extension tells you what is missing.

After you install `markuplint` or a parser in a working directory, run **Markuplint: Restart Language Server**. The extension caches which packages it found, and which it did not, until the server restarts.

### Examples

Explicit directories:

```json
{
  "markuplint.workingDirectories": ["./client", "./server"]
}
```

Glob pattern (recommended for monorepos with many packages):

```json
{
  "markuplint.workingDirectories": [{ "pattern": "./packages/*/" }]
}
```

The closest directory that contains `package.json` or a configuration file such as `.markuplintrc`:

```json
{
  "markuplint.workingDirectories": [{ "mode": "auto" }]
}
```

The closest directory that contains a configuration file such as `.markuplintrc`, or the workspace folder if there is none:

```json
{
  "markuplint.workingDirectories": [{ "mode": "location" }]
}
```

If it is not set, the working directory of each file is its parent directory.

## Release

[Changelog](https://marketplace.visualstudio.com/items/markuplint.markuplint-vscode/changelog)
