# Configuration

## What should I configure?

If you use the [VS Code extension](/docs/guides#the-quickest-way-vs-code-extension) with plain HTML, **you don't need a configuration file**. The [recommended preset](/docs/guides/presets) is applied by default.

You need a configuration file to do the following:

- Use a framework (React, Vue, Svelte, etc.): set [`parser`](/docs/configuration/properties#parser) and [`specs`](/docs/configuration/properties#specs)
- Choose a different preset: set [`extends`](/docs/configuration/properties#extends)
- Customize rules: override them in [`rules`](/docs/configuration/properties#rules)
- Apply rules to specific elements: use [`nodeRules`](/docs/configuration/properties#noderules) or [`childNodeRules`](/docs/configuration/properties#childnoderules)

A minimal configuration file looks like this:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"]
}
```

For a framework project (e.g., React):

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.jsx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.jsx$": "@markuplint/react-spec"
  }
}
```

See [Usecases](/docs/configuration/usecases) for more examples, or the [properties reference](/docs/configuration/properties) for all options.

## Configuration file

Markuplint searches for a configuration file in the directory of the target file, and then in each parent directory. It applies the configuration file closest to each target. A `package.json` without a `markuplint` field is not a configuration file, so the search continues past it, for example from a package in a monorepo to the root of the repository.

<FileTree>

- 📂 `A`
  - 📄 `.markuplintrc` # (1)
  - 📂 `B`
    - 📄 `index.html` # &lt;- Apply (1) `A/.markuplintrc`
    - 📂 `C`
      - 📄 `index.html` # &lt;- Apply (1) `A/.markuplintrc`
      - 📂 `D`
        - 📄 `.markuplintrc` # (2)
        - 📄 `index.html` # &lt;- Apply (2) `A/B/C/D/.markuplintrc`

</FileTree>

:::note
Markuplint **stops searching** when it finds the closest configuration file. It does not merge the configuration files of parent directories. [ESLint](https://eslint.org/docs/latest/use/configure/configuration-files#configuration-file-resolution) resolves `eslint.config.js` in the same way.

To inherit from configuration files in parent directories, use the `extends` field.
:::

### Format and filename

Markuplint recognizes these filenames, in order of priority:

- `markuplint` field in `package.json`
- `.markuplintrc.json`
- `.markuplintrc.jsonc`
- `.markuplintrc.yaml`
- `.markuplintrc.yml`
- `.markuplintrc.js`
- `.markuplintrc.cjs`
- `.markuplintrc.mjs`
- `.markuplintrc.ts`
- `markuplint.config.js`
- `markuplint.config.cjs`
- `markuplint.config.mjs`
- `markuplint.config.ts`
- `markuplint.config.jsonc`

`.markuplintrc` (without extension) supports JSON (with comments) and YAML formats.

#### JSON

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

#### YAML

```yaml class=config
extends:
  - markuplint:recommended
```

#### JavaScript

```js class=config
module.exports = {
  extends: ['markuplint:recommended'],
};
```

#### TypeScript

```ts class=config
import type { Config } from '@markuplint/ml-config';

const config: Config = {
  extends: ['markuplint:recommended'],
};

export default config;
```

## Next steps

- [Properties](/docs/configuration/properties): reference for all configuration properties
- [Usecases](/docs/configuration/usecases): configuration examples
- [Using Presets](/docs/guides/presets): how to choose a preset for your project
