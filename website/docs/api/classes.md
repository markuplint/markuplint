# Classes

## `MLEngine`

### Constructor

```js
new MLEngine(file, options);
```

#### `file`

- `MLFile`
- Required

Create an `MLFile` instance with the static method `toMLFile`.

```js
const file = await MLEngine.toMLFile('./path/to/page.html');
```

#### `options`

- `Object`
- Optional

| Property            | Type       | Optional | Description                                                                                                                                                                                                                    |
| ------------------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `configFile`        | `string`   | ✓        | The configuration file. If specified, Markuplint does not search for a configuration file. It is resolved in the same way as a value of `extends`: a module name or a path. A relative path is based on the working directory. |
| `config`            | `Object`   | ✓        | The configuration. A relative path in it is based on the working directory.                                                                                                                                                    |
| `defaultConfig`     | `Object`   | ✓        | The fallback configuration when the automatic search finds none or is disabled. A relative path in it is based on the working directory.                                                                                       |
| `noSearchConfig`    | `boolean`  | ✓        | Does not search for a configuration file automatically.                                                                                                                                                                        |
| `locale`            | `string`   | ✓        | Locale.                                                                                                                                                                                                                        |
| `fix`               | `boolean`  | ✓        | Returns the fixed code after the execution.                                                                                                                                                                                    |
| `ignoreExt`         | `boolean`  | ✓        | Evaluates files regardless of their extension.                                                                                                                                                                                 |
| `rules`             | `Object[]` | ✓        | Additional custom rules.                                                                                                                                                                                                       |
| `importPresetRules` | `boolean`  | ✓        | Imports the built-in rules. The default is `true`.                                                                                                                                                                             |
| `debug`             | `boolean`  | ✓        | Outputs logs for debugging.                                                                                                                                                                                                    |
| `watch`             | `boolean`  | ✓        | Emits a `lint` event when the configuration file or a component file that `pretenders` loads is updated. The target file is not watched. Pass its edits to the engine with `setCode`.                                          |

### Methods

#### `exec`

```js
const result = await engine.exec();

if (result) {
  const { violations, filePath, sourceCode, fixedCode } = result;
}
```

##### Parameter

None

##### Return

- `Promise<Object|null>`

| Property     | Type       | Description                                                                                      |
| ------------ | ---------- | ------------------------------------------------------------------------------------------------ |
| `violations` | `Object[]` | The array of results.                                                                            |
| `filePath`   | `string`   | The absolute path of the target file.                                                            |
| `sourceCode` | `string`   | The original source code.                                                                        |
| `fixedCode`  | `string`   | The fixed source code. It is the same as the original code if the `fix` option is not specified. |
