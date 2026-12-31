# Configuring properties

## Quick reference

Most projects only need a few properties. Here's what to use based on what you want to do:

| I want to...                       | Property                                                         |
| ---------------------------------- | ---------------------------------------------------------------- |
| Use a preset                       | [`extends`](#extends)                                            |
| Enable or customize a rule         | [`rules`](#rules)                                                |
| Use a framework (React, Vue, etc.) | [`parser`](#parser) + [`specs`](#specs)                          |
| Apply rules to specific elements   | [`nodeRules`](#noderules) or [`childNodeRules`](#childnoderules) |
| Validate custom components         | [`pretenders`](#pretenders)                                      |
| Exclude files from linting         | [`excludeFiles`](#excludefiles)                                  |
| Override settings per directory    | [`overrides`](#overrides)                                        |

## All properties

```json class=config
{
  "extends": [],
  "plugins": [],
  "parser": {},
  "parserOptions": {},
  "specs": {},
  "excludeFiles": [],
  "severity": {},
  "rules": {},
  "nodeRules": [],
  "childNodeRules": [],
  "pretenders": [],
  "overrideMode": "reset",
  "overrides": {}
}
```

| Property                                | First guide                                                                                                             | Interface                              |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| [**`extends`**](#extends)               | [Using Presets](/docs/guides/presets)                                                                                   | [Interface](#extends/interface)        |
| [**`plugins`**](#plugins)               | [Using custom rules](/docs/guides/applying-rules#using-custom-rules), [Creating Custom Rules](/docs/guides/custom-rule) | [Interface](#plugins/interface)        |
| [**`parser`**](#parser)                 | [Beyond HTML](/docs/guides/beyond-html)                                                                                 | [Interface](#parser/interface)         |
| [**`parserOptions`**](#parseroptions)   | -                                                                                                                       | [Interface](#parseroptions/interface)  |
| [**`specs`**](#specs)                   | [Beyond HTML](/docs/guides/beyond-html)                                                                                 | [Interface](#specs/interface)          |
| [**`excludeFiles`**](#excludefiles)     | [Ignoring file](/docs/guides/ignoring-code#ignoring-file)                                                               | [Interface](#excludefiles/interface)   |
| [**`severity`**](#severity)             | -                                                                                                                       | [Interface](#severity/interface)       |
| [**`rules`**](#rules)                   | [Applying Rules](/docs/guides/applying-rules)                                                                           | [Interface](#rules/interface)          |
| [**`nodeRules`**](#noderules)           | [Applying rules to specific elements](/docs/guides/applying-rules#applying-rules-to-specific-elements)                  | [Interface](#noderules/interface)      |
| [**`childNodeRules`**](#childnoderules) | [Applying rules to specific elements](/docs/guides/applying-rules#applying-rules-to-specific-elements)                  | [Interface](#childnoderules/interface) |
| [**`pretenders`**](#pretenders)         | [Pretenders](/docs/guides/beyond-html#pretenders)                                                                       | [Interface](#pretenders/interface)     |
| [**`overrideMode`**](#overridemode)     | [Overriding to disable rules](/docs/guides/ignoring-code#overriding-to-disable-rules)                                   | [Interface](#overridemode/interface)   |
| [**`overrides`**](#overrides)           | [Overriding to disable rules](/docs/guides/ignoring-code#overriding-to-disable-rules)                                   | [Interface](#overrides/interface)      |

## Resolving specified paths

You can specify paths in [`extends`](#extends), [`plugins`](#plugins), [`parser`](#parser), [`specs`](#specs), and [`excludeFiles`](#excludefiles).
In `extends`, `plugins`, `parser`, and `specs`, you can also specify an npm package.

A value that starts with a `.` or `..` segment, or that is an absolute path, is always resolved as a path and never as a package.
The same is true of a value with the `!` prefix, which excludes whatever it matches.
Markuplint first tries to load any other value as a package, except in `excludeFiles`.
If that fails, for example because the package doesn't exist, **it resolves the string as a path**.
Relative paths are resolved from the directory that contains the configuration file.
In a glob pattern, the name of that directory is not a part of the pattern, even when it is `[site]` or `{a,b}`.

Markuplint looks for a package from the directory of the configuration file, and then from where Markuplint is installed. In a monorepo, a configuration file in a workspace can therefore name the packages that the workspace depends on. A package of Markuplint (`@markuplint/…`) that has another major version than Markuplint itself is not used.

The same applies to these properties inside [`overrides`](#overrides),
to `files` in [`pretenders`](#pretenders), [`files` in its `scan`](#pretenders/scan) and its [`globalComponents`](#pretenders/global-components),
and to `filePath` in each entry of [`pretenders.data`](#pretenders/data).
The packages in `imports` of `pretenders` are looked for in the same way.
These paths are resolved from the directory of the configuration file that declares them, even when another configuration `extends` that file by its path.
A configuration passed through the API without a file (the `config` and `defaultConfig` options) has no such directory, so its packages and paths are looked for from the working directory.

A configuration that you load as a package, or that a plugin provides, uses two directories:

- The packages and files that it names, such as `./parser.js` in `parser`, and `filePath` in `pretenders.data` are looked for from the directory of its own file.
- Its glob patterns (`excludeFiles`, the keys of `overrides`, and `scan` and `globalComponents` of `pretenders`) are about your project, so they are resolved from the working directory. That is the directory where you run the command: in a monorepo, `./dist/**` is a different directory at the root and in a workspace.

In `excludeFiles` of a configuration passed through the API or provided by a plugin, a pattern without a slash, such as `dist`, matches in every directory. Write `./dist` for the one in the working directory.

## Property details {#details-each-property}

### `extends`

Use this property to apply [presets](/docs/guides/presets) or to share configuration across projects. Almost every project needs it.

When you specify the [paths](#resolving-specified-paths) of other configuration files, Markuplint merges their settings with yours.

```json class=config
{
  "extends": [
    // load as a local file
    "../../.markuplintrc",
    // load as a package
    "third-party-config"
  ]
}
```

A name that starts with `markuplint:` loads one of Markuplint's [presets](/docs/guides/presets).

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

A name that starts with `plugin:` loads a configuration from a plugin.
The part before the slash is the namespace that the plugin defines.
The part after the slash is the name of the configuration in that plugin.

```json class=config
{
  "extends": ["plugin:third-party-plugin-name/config-name"],
  "plugins": ["third-party-plugin"]
}
```

#### Interface {#extends/interface}

```ts
interface Config {
  extends?: string[];
}
```

### `plugins`

Use this property to load [custom rules](/docs/guides/custom-rule) or third-party plugins.

Specify a package name or a [path](#resolving-specified-paths).
If the plugin has settings, specify them in `settings`.

```json class=config
{
  "plugins": [
    "third-party-plugin",
    "@third-party/markuplint-plugin",
    {
      "name": "third-party-plugin2",
      "settings": {
        "foo": "bar"
      }
    },
    "./path/to/local-plugin.js",
    {
      "name": "./path/to/local-plugin.js2",
      "settings": {
        "foo": "bar"
      }
    }
  ]
}
```

#### Interface {#plugins/interface}

```ts
interface Config {
  plugins?: (
    | string
    | {
        name: string;
        settings?: Record<string, string | number | boolean | Object>;
      }
  )[];
}
```

### `parser`

Use this property to lint files other than plain HTML, such as JSX, Vue, Svelte, and Pug. See [Beyond HTML](/docs/guides/beyond-html).

Each key is a regular expression that matches the target files, for example by extension. Each value is the [path](#resolving-specified-paths) or package name of a [parser](/docs/guides/beyond-html#supported-syntaxes).
A key in the form `/regex/flags` takes the flags `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`.

```json class=config
{
  "parser": {
    "\\.pug$": "@markuplint/pug-parser",
    "\\.[jt]sx?$": "@markuplint/jsx-parser",
    "\\.vue$": "@markuplint/vue-parser",
    "\\.svelte$": "@markuplint/svelte-parser",
    "\\.ts$": "@markuplint/tagged-template-literal-parser",
    "\\.ext$": "./path/to/custom-parser/any-lang.js"
  }
}
```

#### Interface {#parser/interface}

```ts
interface Config {
  parser?: {
    [regex: string]: string;
  };
}
```

### `parserOptions`

This property sets options for the parsers. You rarely need it.

```json class=config
{
  "parserOptions": {
    "ignoreFrontMatter": true,
    "authoredElementName": ["AuthoredElement"]
  }
}
```

#### `ignoreFrontMatter`

When set to `true`, the parser ignores [front matter](https://jekyllrb.com/docs/front-matter/) at the start of the source code. The default is `false`. In HTML, front matter is then treated as text, so rules report anything that must not come after text, such as the doctype and `<head>`.

```html
---
prop: value
---

<html>
  ...
</html>
```

#### `authoredElementName`

In React, Vue, and similar frameworks, a component whose name is all lowercase is treated as a native HTML element.
Component names normally start with an uppercase letter, but each parser can have its own patterns (for example, Vue's [Built-in Special Elements](https://vuejs.org/api/built-in-special-elements.html)).
If you need a different naming pattern, specify it in `authoredElementName`. The default is `undefined`.

Your patterns **replace** the parser's own patterns instead of adding to them. With `["custom"]`, a tag that the parser treated as a component by its own pattern (such as `<FooBar>` in Vue) is no longer one unless your patterns match it too.

You can specify a pattern in these forms:

- A string is a name and matches the whole tag name. `"custom"` matches `<custom>`, but not `<my-custom>`.
- A string in the form of a regular expression literal, such as `"/^My/"`, is that regular expression. The flags are `d`, `g`, `i`, `m`, `s`, `u`, `v`, and `y`, as in every setting that accepts this form.
- In a JavaScript configuration file, you can also use a `RegExp` or a function.

Earlier versions treated a string as a regular expression that matches any part of the tag name. If you wrote `"^My"` for that, change it to `"/^My/"`.

In JSX and MDX, as in the JSX compilers, a name is a component unless it starts with a lowercase ASCII letter or contains a `-`. A name with a `.` is a member expression. `<$Ui>`, `<_Ui>`, `<Éa>`, and `<Tabs.Root>` are therefore components.

A name with a `-` is the name of an intrinsic element: `<Foo-bar>` is an HTML element, and `<my-widget.v2>` is a custom element. Earlier versions treated both as components. To keep that behavior, specify the old pattern in `authoredElementName`, which replaces the parser's pattern. `["/^[A-Z]|\\./"]` treats a name that starts with a capital letter or contains a `.` as a component.

```json class=config
{
  "parserOptions": {
    "authoredElementName": ["custom", "mine"]
  }
}
```

```html
<template>
  <custom><!-- Treated as a native HTML element if not specified. --></custom>
  <mine><!-- Treated as a native HTML element if not specified. --></mine>
</template>
```

#### Interface {#parseroptions/interface}

```ts
interface Config {
  parserOptions?: {
    ignoreFrontMatter?: boolean;
    authoredElementName?: string | RegExp | Function | (string | RegExp | Function)[];
  };
}
```

### `specs`

Use this property with a framework that has its own attributes, such as React, Vue, and Svelte. You usually set it together with `parser`.

Each key is a regular expression that matches the target files, for example by extension. Each value is the [path](#resolving-specified-paths) or package name of a [spec](/docs/guides/beyond-html#supported-syntaxes).
A key in the form `/regex/flags` takes the flags `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`.

```json class=config
{
  "specs": {
    "\\.vue$": "@markuplint/vue-spec",
    "\\.ext$": "./path/to/custom-specs/any-lang.js"
  }
}
```

#### Interface {#specs/interface}

```ts
interface Config {
  specs?: {
    [regex: string]: string;
  };
}
```

<details>
<summary>Deprecated syntax until <code>v1.x</code></summary>

You can also specify an array or a string, but this syntax is **deprecated**.

```json class=config
{
  // Deprecated
  "specs": ["@markuplint/vue-spec", "./path/to/custom-specs/any-lang"]
}
```

```json class=config
{
  // Deprecated
  "specs": "@markuplint/vue-spec"
}
```

</details>

### `excludeFiles`

Use this property to skip specific files or directories, such as generated files and third-party code.

Specify **relative or absolute paths**. A relative path is resolved from the directory of the configuration file (see [Resolving specified paths](#resolving-specified-paths) for the exceptions). You can also use glob patterns, and negate an entry with `!`. Later entries take precedence. The patterns follow the [specification of `.gitignore`](https://git-scm.com/docs/gitignore) and are resolved with [node-ignore](https://github.com/kaelzhang/node-ignore).

```json class=config
{
  "excludeFiles": ["./ignore.html", "./ignore/*.html", "!./ignore/no-ignore.html"]
}
```

`[` starts a set of characters in a pattern. To name a directory such as `[id]`, write `[[]` for each `[`: `./app/[[]id]/*.html`, or `./app/[[][[]...slug]]/*.html` for `[[...slug]]`. A backslash is a separator on every platform, not an escape.

#### Interface {#excludefiles/interface}

```ts
interface Config {
  excludeFiles?: string[];
}
```

### `severity`

Use this property to change the default severity of parse errors and other categories of diagnostics. A value other than the ones in the [interface](#severity/interface) has no effect and is reported as `config-error`. `null` is the same as leaving the property out.

#### `parseError`

The severity of parse errors. Set it to `"off"` or `false` to suppress them. Non-fatal errors are off until you set this option. They include the errors that a framework parser reports for markup its compiler does not accept, such as a `<style>` in a Vue template. The codes are listed in [`parse-error`](/docs/migration/v4-to-v5/rules/parse-error). To set the severity of each code, use an object with the codes as keys. Codes that you don't list stay off, and fatal errors stay `"error"`.

```json class=config
{
  "severity": {
    "parseError": "warning"
  }
}
```

#### `deprecation`

The severity of notices about deprecated rule names. These are names from before the v5 redesign of the rule system that still work but will be removed in v6. The default is `"warning"`. Set it to `"off"` or `false` to suppress the notices.

```json class=config
{
  "severity": {
    "deprecation": "off"
  }
}
```

#### Interface {#severity/interface}

```ts
interface Config {
  severity?: {
    parseError?: DiagnosticSeverity | { [code: string]: DiagnosticSeverity };
    deprecation?: DiagnosticSeverity;
  };
}

type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'off' | boolean;
```

### `rules`

Use this property to enable, disable, or customize individual [rules](/docs/guides/applying-rules).

The value of a rule is a string, a number, or an array.

Specify `false` to **disable** a rule, or `true` to apply it with its **default value**.

```json class=config
{
  "rules": {
    "rule-name": "value" // Specify the rule name and value here
  }
}
```

You can also specify details with an **object**:

```json class=config
{
  "rules": {
    "rule-name": {
      "value": "any-value",
      "severity": "error",
      "options": {
        "any-option": "any-optional-value"
      }
    }
  }
}
```

#### `value`

Optional. If you omit it, the rule uses its **default value**. A setting with only `severity` or `options` therefore turns the rule on, even when it is merged with a `false` (from `extends`, for example). To turn a rule off, write `"rule-name": false`.

#### `severity`

Specify `"error"`, `"warning"` or `"info"`. Optional. If you omit it, the rule uses its **default severity**. It also does so with any other value, such as `"warn"`, and Markuplint reports the mistake as a warning with the rule ID `config-error`. To turn a rule off, write `"rule-name": false`, not `"severity": "off"`. `null` is the same as leaving it out.

#### `options`

Specify the **object** that the rule defines. Optional. Some of its fields may have default values.

<details>
<summary>Deprecated <code>option</code> field</summary>

The `option` field was replaced with `options` in `v3.0.0`. `option` still works for compatibility, but it is **deprecated**. Use `options` instead.

</details>

#### About the rule name

If a rule name contains a slash, the rule comes from a plugin or is a [named rule](#named-rules-from-presets). For a rule from a plugin:

- The part before the slash is the namespace that the plugin defines.
- The part after the slash is the name of the rule in that plugin.

```json class=config
{
  "plugins": ["third-party-plugin", "./path/to/local-plugin.js"],
  "rules": {
    "core-rule-name": true,
    "third-party-plugin/rule-name": true,
    "named-plugin-imported-form-local/rule-name": true
  }
}
```

#### Named rules from presets {#named-rules-from-presets}

Presets define named rules in the `namespace/rule-name` format. These names appear in violation reports, and you can customize each rule in the `rules` property.

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // Disable a specific named rule from a preset
    "a11y/html-lang": false,

    // Change severity of a named rule
    "html-standard/head-charset-utf8": { "severity": "warning" },

    // Disable all named rules in a namespace using wildcard
    "a11y/*": false,

    // Disable by base rule name (see explanation below)
    "no-duplicate-id": false
  }
}
```

##### Disabling by base rule name {#disable-by-base-rule-name}

Setting a base rule name to `false` disables it inside every named rule group that wraps it. For example, suppose a preset defines:

```json class=config
{
  "rules": {
    "my-checks/validation": {
      "rules": {
        "no-duplicate-id": true,
        "no-invalid-attr-value": true
      }
    }
  }
}
```

Adding `"no-duplicate-id": false` to your config has the same effect as this:

```json class=config
{
  "rules": {
    "my-checks/validation": {
      "rules": {
        "no-duplicate-id": false,
        "no-invalid-attr-value": true
      }
    }
  }
}
```

The `no-invalid-attr-value` rule in the same group stays active. This applies to all groups: if both `a11y/id-duplication` and `html-standard/id-duplication` wrap the `no-duplicate-id` base rule, both are disabled. This behavior exists for backward compatibility.

See [Named rules in presets](/docs/guides/presets#named-rules) for the full list.

#### Named rule groups {#named-rule-groups}

To define your own named rule group, use a key that contains `/` and a value with a `rules` field. The group puts one or more base rules under a namespace, so you can control each check separately and add metadata to it.

```json class=config
{
  "rules": {
    "my-project/no-accesskey": {
      "specConformance": "non-normative",
      "rules": {
        "no-restricted-attr": {
          "options": { "disallowAttrs": ["accesskey"] }
        }
      }
    }
  }
}
```

##### `specConformance` {#spec-conformance}

Specify `'normative'` or `'non-normative'`. Optional. This metadata says whether the check relates to a normative or non-normative requirement of the HTML specification. It is included in violation reports and does not affect severity.

- `'normative'`: The check corresponds to a MUST or REQUIRED requirement.
- `'non-normative'`: The check corresponds to a SHOULD or RECOMMENDED requirement.

Markuplint's built-in presets set this value for rules derived from the HTML specification. You can also set it in your own configuration, for example when Markuplint has not yet caught up with an update of the HTML specification, or when you can't upgrade Markuplint.

:::warning
Use this field only for checks derived from the HTML specification, not for custom rules or your project's own rules. Otherwise, users who see the conformance level in a violation report may believe that the HTML specification requires it.
:::

##### `severity`

Specify `'error'`, `'warning'`, or `'info'`. Optional. It overrides the default severity of all rules in the group. Any other value has no effect and is reported as `config-error`, except `null`, which is the same as leaving it out.

##### `rules`

Required. Specify one or more base rules in the same format as the entries of the [`rules`](#rules) property. You can't nest named rule groups here.

##### Multi-entry naming

When a named rule group contains a single entry, the group key is the rule name. When it contains two or more entries, each entry is named `groupKey/baseRuleName`, and the group key becomes the group name.

```json class=config
{
  "rules": {
    // Single entry: rule name is "my-project/no-accesskey"
    "my-project/no-accesskey": {
      "rules": { "no-restricted-attr": { "options": { "disallowAttrs": ["accesskey"] } } }
    },
    // Multi entry: rule names are "my-project/checks/no-duplicate-attr"
    // and "my-project/checks/class-naming"
    "my-project/checks": {
      "rules": {
        "no-duplicate-attr": true,
        "class-naming": "/[a-z]+/"
      }
    }
  }
}
```

To disable all entries of a group at once, use the group name:

```json class=config
{
  "rules": {
    "my-project/checks": false
  }
}
```

#### When several groups wrap the same rule {#accumulation}

When several named rule groups wrap the same base rule (e.g., `a11y/id-duplication` and `html-standard/id-duplication`), they run independently and both report violations. You can control each named rule separately:

```json class=config
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"],
  "rules": {
    // Disable only the a11y rule; the html-standard rule stays active
    "a11y/id-duplication": false
  }
}
```

#### Interface {#rules/interface}

```ts
interface Config {
  rules?: {
    [ruleName: string]: Rule<T, O> | NamedRuleGroup;
  };
}

type Rule<T, O> =
  | boolean
  | T
  | {
      severity?: 'error' | 'warning' | 'info';
      value?: T;
      options?: O;
      reason?: string;
      reasonOnly?: boolean;
    };

type NamedRuleGroup = {
  specConformance?: 'normative' | 'non-normative';
  severity?: 'error' | 'warning' | 'info';
  rules: {
    [ruleName: string]: Rule<T, O>;
  };
};
```

### `nodeRules`

Use this property to apply different rules to specific elements, such as stricter rules for `<main>` or relaxed rules for legacy components.

For an introduction, see [Applying rules to specific elements](/docs/guides/applying-rules#applying-rules-to-specific-elements).
Note that the value is an array.

Each entry requires a `rules` field and either [`selector`](#selector) or [`regexSelector`](#regexselector). In `rules`, specify individual rule settings in the same format as the entries of the [`rules`](#rules) property. You can't define a [named rule group](#named-rule-groups) here.

However, you can control the named rules that presets create, either by base rule name or with a namespace wildcard:

- Base rule name: `"no-unknown-role": false` disables the named rule `a11y/wai-aria/non-existent-role` and any other named rule that wraps `no-unknown-role`.
- Namespace wildcard: `"a11y/*": false` disables all named rules in the `a11y/` namespace.
- Options: `"no-unknown-role": { "options": { ... } }` applies the options to the named rules that wrap `no-unknown-role`.

:::note
Namespace wildcards accept only `false`. To set options, use the name of a base rule or a named rule.
:::

```json class=config
{
  "nodeRules": [
    {
      "selector": "main",
      "rules": {
        "class-naming": "/[a-z]+(__[a-z]+)?/"
      }
    }
  ]
}
```

#### `name`

Specify a `string` that contains a `/` (e.g., `a11y/html-lang`). Optional. It creates a **named rule** that you can configure individually in the [`rules`](#rules) property. This field is mainly for presets.

When the `rules` field contains a single entry, this name is the rule name. When it contains two or more entries, each entry is named `name/baseRuleName`, and this name becomes the group name. You can disable the whole group with `rules["groupName"]: false`.

#### `specConformance`

Same as [`specConformance`](#spec-conformance) in named rule groups.

#### `rules` {#to-some-rules}

Required. Specify individual rule settings in the same format as the entries of the [`rules`](#rules) property. You can't define a [named rule group](#named-rule-groups) here, but you can use base rule names and namespace wildcards. See [`nodeRules`](#noderules) for details.

#### `selector`

Specify a [**selector**](/docs/guides/selectors) that matches the target. Required unless you use [`regexSelector`](#regexselector).

#### `regexSelector`

Specify **regular expressions** that match the target. Required unless you use [`selector`](#selector).

The fields `nodeName`, `attrName`, and `attrValue` each take a regular expression. All of them are optional.
If you specify more than one, the target must match all of them.
A value that is known only when it is rendered (`class={c}`) does not match `attrValue` (see [Selectors](/docs/guides/selectors#selectors-that-the-markup-does-not-decide)).

Enclose a regular expression in slashes. Otherwise, the value is treated as a plain string. You can add the flags `d`, `g`, `i`, `m`, `s`, `u`, `v`, and `y` (`/^data-/i`). Where matching ignores case, as for attribute names in HTML, `i` is added to your flags.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "/^[a-z]+$/",
        "attrName": "/^[a-z]+$/",
        "attrValue": "/^[a-z]+$/"
      },
      "rules": {
        "any-rule": "any-value"
      }
    }
  ]
}
```

:::tip

You can capture a string with a regular expression and use it in the value of the [`rules`](#rules) property. Write the value in the [Mustache](https://mustache.github.io/) format. The variable name is `$` followed by the number of the capture.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-([a-z]+)$/"
      },
      "rules": {
        "any-rule": "It is {{ $1 }} data attribute",
        "any-rule2": {
          "value": "It is {{ $1 }} data attribute",
          "severity": "error"
        }
      }
    }
  ]
}
```

You can also use a **named capture group**.
Its name becomes the variable name.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-(?<dataName>[a-z]+)$/"
      },
      "rules": {
        "any-rule": "It is {{ dataName }} data attribute"
      }
    }
  ]
}
```

:::

:::caution
We recommend **named capture groups**.
Numbered captures can conflict and be overwritten.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "/^data-([a-z]+)$/", // It will be `$1`.
        "attrValue": "/^(.+)$/" // It will be `$1` too. `$1` is overwritten.
      },
      "rules": {
        "any-rule": "It is {{ $1 }} data attribute, and value is {{ $1 }}"
      }
    },
    {
      "regexSelector": {
        "attrName": "/^data-(?<dataName>[a-z]+)$/", // It will be `dataName`.
        "attrValue": "/^(?<dataValue>.+)$/" // It will be `dataValue`.
      },
      "rules": {
        "any-rule": "It is {{ dataName }} data attribute, and value is {{ dataValue }}"
      }
    }
  ]
}
```

:::

Use the `combination` field to select elements by more complex conditions.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "img",
        "combination": {
          "combinator": ":has(~)",
          "nodeName": "source"
        }
      }
    }
  ]
}
```

This is the same as the CSS selector `img:has(~ source)`.

The `combinator` field accepts these values:

- `" "`: Descendant combinator
- `">"`: Child combinator
- `"+"`: Next-sibling combinator
- `":has(+)"`: Prev-sibling combinator
- `"~"`: Subsequent-sibling combinator
- `":has(~)"`: Preceding-sibling combinator

You can nest `combination` to any depth.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "nodeName": "el1",
        "combination": {
          "combinator": " ",
          "nodeName": "el2",
          "combination": {
            "combinator": ">",
            "nodeName": "el3",
            "combination": {
              "combinator": "+",
              "nodeName": "el4",
              "combination": {
                "combinator": "~",
                "nodeName": "el5"
              }
            }
          }
        }
      }
    }
  ]
}
```

This is the same as the CSS selector `el1 el2 > el3 + el4 ~ el5`.

#### Interface {#noderules/interface}

```ts
interface Config {
  nodeRules?: (
    | {
        selector: string;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
    | {
        regexSelector: RegexSelector;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
  )[];
}

type RegexSelector = {
  nodeName?: string;
  attrName?: string;
  attrValue?: string;
  combination?: RegexSelector & {
    combinator: ' ' | '>' | '+' | '~' | ':has(+)' | ':has(~)';
  };
};
```

### `childNodeRules`

Use this property to apply rules to the children or descendants of a matched element, for example to disable rules inside a legacy section.

If [`inheritance`](#inheritance) is `true`, the rules apply to **all descendant nodes** of the target element.
Otherwise, they apply **only to its child nodes**. The nodes include text and comments. Note that the value is an array.

:::note

This property accepts the same fields as [`nodeRules`](#noderules), plus [`inheritance`](#inheritance).

:::

#### `inheritance`

Specify a boolean. Optional. The default is `false`.

#### Interface {#childnoderules/interface}

```ts
interface Config {
  childNodeRules?: (
    | {
        selector: string;
        inheritance?: boolean;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
    | {
        regexSelector: RegexSelector;
        inheritance?: boolean;
        name?: string;
        specConformance?: 'normative' | 'non-normative';
        rules: {
          [ruleName: string]: Rule<T, O>;
        };
      }
  )[];
}
```

### `pretenders`

Use this property when your framework has custom components (React, Vue, Svelte) and you want Markuplint to validate them as native HTML elements.

The [**pretenders**](/docs/guides/beyond-html#pretenders) feature makes a custom component pretend to be a native HTML element, so that some rules can evaluate it as the element it renders.

The value is either an **array** of pretender definitions or an **object** with `data`, `scan`, and other fields.

#### `selector`

Specify a [**selector**](/docs/guides/selectors) that matches the target component. Required.

:::caution[Standard HTML elements are excluded]
Markuplint ignores a pretender whose selector matches a standard HTML, SVG, or MathML element, such as `<button>` or `<h1>`, and does not warn you about it. Pretenders apply only to custom components: web components, components in JSX, Vue, or Svelte, and element names in HTML that no specification defines. See the [migration notes](/docs/migration/v4-to-v5/config#pretenders-no-longer-apply-to-standard-html-tags).

In a Vue file, Vue's own list of native tags determines which elements are standard. Vue resolves a tag that is not on the list, such as `<marquee>` or `<search>`, to a component when one is imported or registered, so a pretender applies to it.
:::

#### `as`

Specify an **element name** or an **element with properties**. Required.

```json class=config title="Element name"
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": "div"
    }
  ]
}
```

```json class=config title="Element with properties"
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": {
        "element": "div",
        "inheritAttrs": true,
        "attrs": [
          {
            "name": "role",
            "value": "region"
          }
        ]
      }
    }
  ]
}
```

#### `as.element`

Specify an **element name**. Required.

#### `as.namespace`

Specify `"html"`, `"svg"`, or `"math"`. Optional.

If you omit it, the element is in the same namespace as an element of that name written where the component is used. `svg` and `math` enter their own namespaces, and other elements take the namespace of their parent (HTML inside `foreignObject`). Children passed to the component take the namespace of the element that the component renders them in.

At the root of a component file, or in a component that has no pretender, an element that only SVG has (`g`, `path`) is an SVG element unless an HTML element is beside it, [as when it is written there](/docs/guides/beyond-html#svg-root). Specify `"svg"` for an element that HTML has too, such as `title`.

Elements in the [`slots`](#pretenders/as-slots) array are assumed to be directly inside the outermost element. If one is not, such as an element inside `foreignObject` in an `svg`, specify its namespace.

#### `as.inheritAttrs`

Specify a boolean that says whether the rendered element has the attributes written on the component.
Optional. The default is `false`.
Rules that use the attributes of an element, such as `meter-value-bounds` and `label-for-references-labelable`, check the pretended element only when this is `true`. Otherwise, Markuplint can't tell whether the attributes written on the component reach the element. This is the case whether `element` or [`as.elementFromAttr`](#pretenders/as-element-from-attr) specifies the element.
The `slot` attribute of a custom element is an exception. The browser reads it on the custom element itself, so it's used either way.

```jsx
const MyComponent = props => {
  return <div {...props}>{props.children}</div>;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyComponent",
      "as": {
        "element": "div",
        "inheritAttrs": true
      }
    }
  ]
}
```

```jsx
<div>
  {/* Evaluated as a rendered div element that has aria-live="polite" */}
  <MyComponent aria-live="polite">Lorem Ipsam</MyComponent>
</div>
```

#### `as.omitInheritedAttrs`

Specify an array of attribute names. These are props that the component uses itself and doesn't pass on, so `as.inheritAttrs` doesn't apply them to the element. Optional. It has no effect without `as.inheritAttrs`.

```jsx
const Text = ({ align, ...rest }) => {
  return <p {...rest} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Text",
      "as": {
        "element": "p",
        "inheritAttrs": true,
        "omitInheritedAttrs": ["align"]
      }
    }
  ]
}
```

```jsx
{
  /* Evaluated as <p title="Lorem Ipsam">. `align` is a prop of Text, not an attribute of p. */
}
<Text align="center" title="Lorem Ipsam">
  Lorem Ipsam
</Text>;
```

Names are compared case-insensitively. The scanners set this field. The JSX scanner sets it for the props that a component destructures alongside the rest of its props (`({ align, ...rest }) => <p {...rest} />`), and the template scanners for Vue, Svelte, and Astro set it for the props that the component declares.

#### `as.dynamicAttrs` {#pretenders/as-dynamic-attrs}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

Specify `true` if the element may have attributes that you can't declare. Optional. The default is `false`.

This is the case when the component spreads an object other than its props on the element, or writes an attribute only under a condition. Rules then don't report an attribute as missing.

```jsx
const Photo = ({ photo }) => {
  return <img {...getImageProps(photo)} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Photo",
      "as": {
        "element": "img",
        "dynamicAttrs": true
      }
    }
  ]
}
```

```jsx
{
  /* Evaluated as <img {...unknown}>. A missing `alt` is not reported. */
}
<Photo photo={photo} />;
```

The scanners set this field.

#### `as.elementFromAttr` {#pretenders/as-element-from-attr}

Specify an attribute name. Optional.

The value of that attribute, written where the component is used, is the name of the element. If the attribute isn't written, the element is `as.element`. The attribute is a prop that the component uses itself, so `as.inheritAttrs` doesn't apply it to the element.

If the value is empty or known only at render time (`as={tag}`), it doesn't name an element, and the component is evaluated as if it had no pretender. A component name (`as="Link"`) is treated as a component.

```jsx
const Text = ({ as: Tag = 'p', ...rest }) => {
  return <Tag {...rest} />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Text",
      "as": {
        "element": "p",
        "elementFromAttr": "as",
        "inheritAttrs": true
      }
    }
  ]
}
```

```jsx
<Text>{/* Evaluated as <p> */}</Text>
<Text as="h2">{/* Evaluated as <h2> */}</Text>
```

#### `as.attrs`

Specify an array. The rendered element is evaluated as having these attributes. Optional.

```jsx
const MyPicture = () => {
  return <img src="path/to/file.png" alt="Lorem ipsam" />;
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyPicture",
      "as": {
        "element": "img",
        "attrs": [
          {
            "name": "src"
          },
          {
            "name": "alt",
            "value": "Lorem ipsam"
          }
        ]
      }
    }
  ]
}
```

```jsx
<div>
  {/* Evaluated as a rendered img element that has the src attribute and alt="Lorem ipsam" */}
  <MyPicture />
</div>
```

#### `as.attrs[].name`

Specify an attribute name. Required.

#### `as.attrs[].value`

Specify an attribute value. Optional. If you omit it, the attribute is a boolean attribute.

- string: a static value.
- `{ "fromAttr": "name" }`: the value of that attribute on the component. If the value is a literal (`<MyButton kind={false} />`), it is treated as if it were written directly in the element's attribute, because the component forwards it. If it is any other expression (`<MyButton kind={kind} />`), the value is dynamic. If the component doesn't have the attribute, the element has its attribute with an empty value.
- `{ "fromAttr": "name", "omitIfMissing": true }`: the same, except that the element doesn't have the attribute if the component doesn't have it. Use it for a component that passes on an optional prop (`<button type={kind}>` has no `type` when `kind` is `undefined`).
- `{ "expression": "code" }`: the code of the attribute value in the component, such as `{ "expression": "true" }` for `aria-busy={true}` and `{ "expression": "selected ? 0 : -1" }` for `tabIndex={selected ? 0 : -1}`. A literal in the code (`true`, `false`, `null`, `undefined`, a string, a number) is treated the way the framework renders it, as on an element written directly. For example, `aria-busy={true}` is `aria-busy="true"`, and `disabled={false}` is no attribute. On `aria-busy`, `{ "expression": "\"true\"" }` is the same as `{ "expression": "true" }`. Any other code is a dynamic value. The scanners generate this form, so you rarely write it by hand.
- `{ "dynamic": true }`: the attribute exists, but its value is unknown until the component renders, and its code is unknown too. Rules treat it as a dynamic value and don't validate it.

`fromAttr` looks up the attribute where the component is used, following the rules of the framework that renders it. In Vue, `my-label` and `myLabel` are the same prop, but `mylabel` is not. In JSX, the match is exact, so `Label` is not `label`. In an HTML-based syntax, names are compared as in the DOM, ignoring ASCII case. In `fromAttr`, write the name the way the component declares its prop.

If the attribute is written twice, `fromAttr` uses the one that the framework keeps. In JSX and MDX, that is the last one, because a later prop replaces an earlier one. In Vue and in an HTML-based syntax, it is the first one. In JSX, `<MyButton label="a" label="b" />` results in `b`.

If the attribute isn't written but the component has a spread (`<MyButton {...props} />`), the spread may pass the prop. In that case, Markuplint doesn't report the attribute as missing, as with an element that has a spread. Without `omitIfMissing`, the element has the attribute with an unknown value, which isn't checked.

:::caution[Experimental]
How `fromAttr` finds the attribute is **experimental** and may change in future releases.
:::

#### `as.aria`

Specify the **ARIA properties** as an object. Currently, its only field is `name`. Optional.

#### `as.aria.name`

Specify the **accessible name** as a boolean or an object.
Use `true` if the component **clearly** has a name.
Otherwise, set `fromAttr` to the name of the attribute that the accessible name comes from.

```jsx
const MyIcon = ({ label }) => {
  return (
    <svg role="img" aria-label={label}>
      <rect />
    </svg>
  );
};
```

```json class=config
{
  "pretenders": [
    {
      "selector": "MyIcon",
      "as": {
        "element": "svg",
        "aria": {
          "name": {
            "fromAttr": "label"
          }
        }
      }
    }
  ]
}
```

```jsx
<div>
  {/* Evaluated as having the accessible name "my icon name" */}
  <MyIcon label="my icon name" />
</div>
```

#### `as.slots` {#pretenders/as-slots}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

Specify whether the component accepts children or has slots. Optional.

- `null`: the component does not accept children or does not have slots. An example is a component that renders as `<img>` (a void element).
- `true`: the component accepts children, and the outermost element wraps them.
- Array: the definition of the element that wraps the children, when it is not the outermost element. The children passed to the component are evaluated against that element instead of the outermost element. If the array has two or more definitions, Markuplint can't tell which one a child belongs to, so the children are not validated.

```jsx
// This component accepts children, so slots should be true
const Wrapper = ({ children }) => <div>{children}</div>;

// This component does not accept children, so slots should be null
const Icon = props => <img src={props.src} />;
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Wrapper",
      "as": {
        "element": "div",
        "slots": true
      }
    },
    {
      "selector": "Icon",
      "as": {
        "element": "img",
        "slots": null
      }
    }
  ]
}
```

When an inner element wraps the children, specify that element:

```jsx
const Card = ({ children }) => (
  <div>
    <h2>lorem ipsum</h2>
    <p>{children}</p>
  </div>
);
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Card",
      "as": {
        "element": "div",
        "slots": [{ "element": "p" }]
      }
    }
  ]
}
```

`<Card><div></div></Card>` is reported because the `div` element is not allowed in the `p` element.

#### `as.contents` {#pretenders/as-contents}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

Specify what the component renders in the outermost element, in order. Optional. In a definition in the `slots` array, specify what the component renders in that element.

- `{ "element": "img", "attrs": [...] }`: an element that the component renders there. It can also have these fields:
  - `contents`: the contents of the element, as a list in the same format. An empty list means that the element is empty. If you omit it, the contents are unknown.
  - `optional`: `true` if the component doesn't always render the element, because it is in a condition or a loop.
  - `inheritAttrs` and `omitInheritedAttrs`: as with [`as.inheritAttrs`](#asinheritattrs), the element has the attributes written on the component.
  - `dynamicAttrs`: as with [`as.dynamicAttrs`](#pretenders/as-dynamic-attrs), the element may have attributes that are not declared.
- `{ "text": "Save" }`: text that the component always renders there.
- `{ "slot": true }`: the position of the children passed to the component.
- `{ "dynamic": true }`: something whose content is unknown, such as an expression, a conditional, or another component. Markuplint then doesn't check whether a required child is missing.

Rules that check the content, such as `permitted-contents`, treat this list as the children of the element, with the children passed to the component at the `{ "slot": true }` position. If the list has no `{ "slot": true }`, the passed children are placed after the list. If you omit `contents`, the passed children are the whole content.

This is different when `slots` is an array. The passed children are then in one of its elements, so the list is ignored unless it includes that element with a `{ "slot": true }` in it.

```jsx
const Picture = () => (
  <picture>
    <img src="example.gif" alt="Example" />
  </picture>
);

const Details = ({ children }) => <details>{children}</details>;
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Picture",
      "as": {
        "element": "picture",
        "slots": null,
        "contents": [
          {
            "element": "img",
            "attrs": [
              { "name": "src", "value": "example.gif" },
              { "name": "alt", "value": "Example" }
            ]
          }
        ]
      }
    },
    {
      "selector": "Details",
      "as": {
        "element": "details",
        "slots": true,
        "contents": [{ "slot": true }]
      }
    }
  ]
}
```

`<Picture />` is not reported for a missing `img` element because the component renders it. `<Details></Details>` is reported for a missing `summary` element because only the code that uses the component can provide it.

When an inner element wraps the children, put `{ "slot": true }` in the `contents` of that element. Unlike `slots` alone, this also describes what the component renders beside that element:

```jsx
const Card = ({ title, children }) => (
  <section>
    <h2>{title}</h2>
    <p>
      <b>Note:</b> {children}
    </p>
  </section>
);
```

```json class=config
{
  "pretenders": [
    {
      "selector": "Card",
      "as": {
        "element": "section",
        "slots": [{ "element": "p" }],
        "contents": [
          { "element": "h2", "contents": [{ "dynamic": true }] },
          {
            "element": "p",
            "contents": [{ "element": "b", "contents": [{ "text": "Note:" }] }, { "text": " " }, { "slot": true }]
          }
        ]
      }
    }
  ]
}
```

Rules treat the elements and text in `contents` as part of the page, together with the children passed to the component:

- They are part of the content of an element, and are used to determine its role and accessible name. Children passed to a component whose `slots` is `null` don't give it a name.
- The id of an element in the list, or of a slot wrapper, belongs to the tree that contains the component. `no-refer-to-non-existent-id` does not report a reference to it. `no-duplicate-id` includes it in the check and reports a duplicate on the component.
- Anything the list leaves unknown is not reported: the contents of an element without `contents`, and anything that is `{ "dynamic": true }`. For example, `require-accessible-name` does not report a component whose only possible name is such an entry.
- The list has no entry for slots other than the default one. Anything passed to such a slot (`<template #head>` in Vue, `slot="head"` in Astro) is assumed to be where the list leaves the content unknown, or anywhere in the component if the list leaves nothing unknown.

In JSX, MDX and Svelte, the children of a component are a prop, so an attribute can also pass them. If a component has a `children` attribute or a spread (`<MyButton {...props} />`) but no children written in it, its children are unknown and are not reported as missing. This doesn't apply if `slots` is `null`.

If the component renders several elements at its root, set `element` to `"#fragment"`. The component itself is then not an element, and its `contents` take its place in the parent.

#### `filePath` {#pretenders/file-path}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

Specify the file that declares the component, as `<path>:<line>:<column>`. You can leave out `:<line>:<column>` when you write it by hand. Optional.

Markuplint matches pretenders to elements only by [`selector`](#selector). When several entries have the same selector, it keeps the one whose `filePath` is the file that the linted file imports under that name, or that is registered under it in [`globalComponents`](#pretenders/global-components). Entries without `filePath` can't be told apart this way.

An entry with `filePath` does not apply to a name that the linted file declares itself, such as `const Icon = …` (see [`scan`](#pretenders/scan)). To make an entry apply to every element that its selector matches, leave out `filePath`.

A scan (`scan` or `auto`) sets this field for you. For how a relative path that you write is resolved, see [Resolving specified paths](#resolving-specified-paths).

To match an entry that has a `filePath` to the file that the linted file imports, you need `@markuplint/pretenders`, which `markuplint` does not install. This applies to entries that you write, entries from a scan, and entries in the data of `files` and `imports` (which `npx @markuplint/pretenders` generates). Install the package as described in [`scan`](#pretenders/scan). Without it, Markuplint fails with a message that says so.

If you commit the data that `npx @markuplint/pretenders` generates, run the command again after you update the package. The data contains what the scanners of that release could analyze, and rules treat it as what the component renders. For an `.astro` component, the text and the names follow the Astro 7 compiler: a line break next to a tag isn't text, and a member of a variable (`<motion.div>`) is a component.

#### `scan` {#pretenders/scan}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

In the **object form** of `pretenders`, the `scan` field enables **dynamic component scanning**. Markuplint scans your component files and creates the pretenders, so you don't have to list every component by hand.

Scanning needs `@markuplint/pretenders`, which `markuplint` does not install. Add it to your project. To scan Vue, Svelte, or Astro files, you also need the parser package for that language (`@markuplint/vue-parser`, `@markuplint/svelte-parser`, `@markuplint/astro-parser`). Without `@markuplint/pretenders`, Markuplint fails with a message that says how to install it. The package runs [native code](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code), which is installed with it on macOS, Windows and Linux.

```shell npm2yarn
npm install -D @markuplint/pretenders
```

The file extension determines the scanner:

- `.js`, `.jsx`, `.ts`, `.tsx` → JSX scanner
- `.vue`, `.svelte`, `.astro` → template scanner

A component is named after its declaration (`export const Button = …`, `function Button() {…}`).

A component without a name of its own is named after its file in PascalCase: `button-group.tsx` is `ButtonGroup`. An `index` file takes the name of its directory (`Card/index.tsx` is `Card`). This applies to Vue, Svelte, and Astro files, and to JSX/TSX default exports without a name (`export default () => …`, `export default function () {…}`, `export default memo(() => …)`). If the file name does not make a JavaScript identifier (`[id].vue`, `+page.svelte`, `404.tsx`, `Button.client.vue`), such a component has no name. It gets a pretender only under a name that another file gives it: an import, with [`auto`](#pretenders/auto-names), or a registration, with [`globalComponents`](#pretenders/global-components).

React class components are scanned too, if the class meets both of these conditions:

- It extends `Component` or `PureComponent`. `React.Component` works too, with or without type arguments.
- It has an instance `render` (a method, or a property that holds a function).

The class pretends to be the element that its `render` returns. `this.props.x` and `const { x } = this.props` are its props, except `children`, which is always the content.

The base class is recognized only by its name. Markuplint does not check which module `Component` is imported from. A class that extends any other name (a base class in your project, `Preact.Component`, `import { Component as C }`) is not scanned.

In a linted file, a tag is the scanned component that the file imports under that name. If the file does not say what the name is, the name of the component alone decides.

If the file declares the name itself, as with `const Icon = …`, a prop (in Vue, of `<script setup>`), or `components: { Icon: … }` in Vue, the tag is not a component of another file that only has the same name. Instead, it is one of these:

- The component of the same JSX/TSX file, if that is scanned.
- The component that the value leads to. Markuplint follows a value such as `ui.Icon` or `require('./Icon.vue').default`, and in the `components` of Vue also `() => import('./Icon.vue')`.
- Unknown, for any other value. No pretender applies to the tag.

If the names in `components` can't be read, as with `components: { ...all }`, the name of the component alone decides.

```json class=config
{
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      },
      {
        "files": "./src/components/**/*.vue",
        "ignoreComponentNames": ["BaseLayout"]
      }
    ]
  }
}
```

##### `scan[].files`

Specify a glob pattern (or an array of glob patterns) for the component files to scan. Required.
A relative pattern is resolved from the directory of the configuration file (see [Resolving specified paths](#resolving-specified-paths) for the exceptions).

The JS/TS files that the matched JS/TS files import are scanned too: by a relative path, by the name of a workspace package, or by a [path alias](#pretenders/path-aliases).

##### `scan[].ignoreComponentNames`

Specify an array of component names to exclude from the scan results, including names that come from file names. Optional.

#### `data` (object form) {#pretenders/data}

In the object form, write pretender definitions in the `data` field:

```json class=config
{
  "pretenders": {
    "data": [
      {
        "selector": "MyComponent",
        "as": "div"
      }
    ],
    "scan": [
      {
        "files": "./src/components/**/*.vue"
      }
    ]
  }
}
```

#### `auto` (object form) {#pretenders/auto}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

In the object form, `auto: true` scans the import graph of the linted file to find pretenders, so you don't have to configure `data` or `scan`. Like [`scan`](#pretenders/scan), it needs `@markuplint/pretenders`:

```json class=config
{
  "pretenders": {
    "auto": true
  }
}
```

Markuplint follows imports up to 8 levels deep from the linted file. These are followed too:

- Re-exports (`export ... from`) in a JS/TS file, and in the linted file itself when it is MDX. Components imported through a barrel file are therefore found. Passing through the barrel file uses one level.
- Dynamic `import()` calls with a string literal, such as `lazy(() => import('./Item'))` in React. Calls with a variable, or with a template literal that has substitutions, are not followed.

To change the limit, specify an object with `depth`. `0` covers only the linted file itself. When configs are merged through `extends`, the later `auto` replaces the earlier one as a whole, so `{}` resets the limit to 8:

```json class=config
{
  "pretenders": {
    "auto": { "depth": 3 }
  }
}
```

`scan` scans a configured set of files once. `auto` runs for each linted file and covers only the components that the file imports, directly or indirectly, so components with the same name in unrelated files never conflict. Note the following:

- In watch mode or an editor, Markuplint watches the files that `auto`, `scan`, and `globalComponents` load, along with the config file. It also watches the `tsconfig.json` (or `jsconfig.json`) and the Vite config that say where their imports lead. When you edit one, the files that use it are linted again.
- Some files are not watched, so a change to them is picked up only when the config changes. These are component files and files of `globalComponents` that don't exist yet (including new matches of a glob, and removed files that come back), a nearer `tsconfig.json`, `jsconfig.json`, or Vite config that doesn't exist yet, files under `node_modules`, and the files of `files` and `imports`.
- When you add, remove, or change an import in the linted file itself, the change takes effect the next time that file is linted.
- You can specify `auto` only in the **object form** of `pretenders`, not in the array form.

##### Path aliases {#pretenders/path-aliases}

`auto` and `scan` follow imports through these aliases. Markuplint also uses them to find the component that an import means when a pretender has a `filePath`.

- `paths` and `baseUrl` in the nearest `tsconfig.json` or `jsconfig.json`
- `resolve.alias` in the nearest Vite config (`vite.config.js`, `.mjs`, `.ts`, `.cjs`, `.mts`, or `.cts`)

If both have an alias for the import, Markuplint uses the config in the nearer directory first, or the Vite config if both are in the same directory. If that leads to no file, it uses the other one. If the value of an alias, or the path of an import, starts with `/`, Markuplint looks in the `root` of the Vite project first.

Markuplint reads the Vite config but does not run it. An alias works if the config file itself says what it is, for example `fileURLToPath(new URL('./src', import.meta.url))`, `path.resolve(__dirname, 'src')`, or `'/src'`. Markuplint can't follow an alias in these cases, and reports no error. If only the value is unknown, the import isn't resolved to an installed package of the same name either.

- Its value comes from another file, an environment variable, or the options of a function.
- Its value is made in a way that Markuplint doesn't follow, such as with `.map()` or `.replace()`.
- Its value differs between the configs that the file can return.
- The alias object is modified after it is created.
- A plugin adds it, or it has a `customResolver`.

Declare such an alias in `paths` in `tsconfig.json` or `jsconfig.json` too. Do the same for the aliases of other bundlers, and for those in a `vitest.config.*` file, in the config of a framework (such as `astro.config.*` or `nuxt.config.*`), or in a Vite config with another name, which Markuplint does not read.

##### Component names {#pretenders/auto-names}

`auto` uses the name that the linted file gives to a component. The name can differ from the declared one in these cases:

- A named import is renamed (`import { Named as A }`).
- A default import can have any name (`import B from './DefNamed'`).
- A barrel file renames the component.

`scan` has no linted file, so it uses the names under which the components are declared (see [`scan`](#pretenders/scan) for a component without a name).

A name that starts with a lowercase letter (`import myButton from './Foo'`) gets no pretender, unless it is a namespace. In JSX, MDX, Svelte, and Astro, a tag that starts with a lowercase letter is an HTML element, not a reference to the variable, so a pretender of that name would turn `<myButton>` into the component. Vue resolves a kebab-case tag to a component imported in PascalCase and recommends PascalCase, so lowercase names are not covered in Vue either.

If a part of the file declares the name of a component again, such as the variable of an `{#each}` in Svelte (`{#each list as Item}`) or a parameter of a function, no tag with that name in the file gets a pretender, even outside that part. This is not supported yet ([#5679](https://github.com/markuplint/markuplint/issues/5679)). Use another name for the variable.

A name is resolved through at most 7 chained re-exports (`export { X } from`, `export * from`, `export * as X from`). The file that declares the component is then the 8th file in the chain. Names beyond that are not resolved. This limit is fixed and is separate from `depth`.

##### Namespace imports {#pretenders/auto-namespaces}

A namespace gets a pretender for each component that it exports, under the member tag (`<UI.Button>`, or `<UI.Sub.Button>` for a nested namespace). These are namespaces:

- A namespace import (`import * as UI`)
- A whole module assigned to a variable (`const UI = await import('./ui')`)
- A namespace that a module exports (`export * as UI from`, or `import * as UI from './ui'; export { UI }`)

The selector is written `UI\.Button`, because a `.` starts a class in a selector. A tag with a dot is a component whether or not it starts with a capital letter, so a namespace can have a lowercase name.

`default` is a member too: a module with a default export has `<UI.default>`. A plain `export *` does not pass on `default`. The namespace of a Svelte, Vue, or Astro file (`import * as m from './Item.svelte'`) has the one component of the file as `<m.default>`.

##### Dynamic imports {#pretenders/auto-dynamic-imports}

A component loaded with `import()` is matched to the file it comes from, as if the same export were imported statically. Markuplint uses the name of the variable that holds the component, which can be any component name. The variable can get the component in these ways:

- From a loader: `lazy()`, `defineAsyncComponent()`, `dynamic()`, `loadable()`, or `Loadable()`. The component is the default export, unless the loader function returns a named export. A key of `components` in Vue works like a variable, and the loader can be inside another call, such as `memo(lazy(...))`.
- From an awaited `import()`, such as `const { Item } = await import('./Item')`.
- From a `.then` callback, such as `let Item; import('./Item').then(m => { Item = m.default })`. The assignment must be the only statement of the callback, or the expression of an arrow function. `Item = m` assigns the whole module as a namespace.
- In a Svelte template, from an `{#await}` block. `{#await import('./Item.svelte') then { default: Item }}` is the same as `const { default: Item } = await import('./Item.svelte')`, and `then m` is the same as `const m = await import('./Item.svelte')`, which holds the whole module.

Without a loader, a variable that holds a member of an import or what `require()` returns is matched as well: `const Item = ui.Item`, `const Item = require('./Item.vue').default`. In the `components` of Vue, so is a function that loads the component: `components: { Item: () => import('./Item.vue') }`.

A variable that a `.then` callback assigns to must meet all of these conditions:

- It has no initializer, or its initializer is `null`, `undefined`, `$state()`, or `$state.raw()`. The last two can have no argument, `null`, or `undefined`.
- It is not exported (`export let Item`, `export { Item }`, `export default Item`).
- It is not written anywhere else. Markuplint analyzes only the script, so it does not detect a write in the template, such as `bind:this={Item}`.

These do not give a component a name:

- A call that is neither one of the loaders nor `require()`, such as `useMemo(() => import('./Item'), [])` or a helper in your project (`lazyWithRetry`). To match the component by name, use one of the loaders or an awaited `import()`.
- An import in a type position (`typeof import('./Item')`). It loads nothing and is not followed.

When a file exports a loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`), the export is resolved to the component in the loaded module, whatever name another file imports it under.

##### Loaders {#pretenders/auto-loaders}

A loader is recognized only by its name. `x.lazy(...)` is a loader too, and Markuplint does not check which module the name is imported from. A function called `lazy` or `dynamic` in another library is therefore treated as a loader. A loader can also be called in these ways:

- As a member (`React.lazy()`)
- Under another name that the file imports it as (`import { lazy as l } from 'react'`, or the default import of `next/dynamic` or `@loadable/component` under any name)
- Under an alias made by an assignment (`const l = React.lazy`, `const { lazy: l } = React`, `const d = require('next/dynamic')`)

The nearest declaration around the call determines what the name means. If a function, a parameter, or a variable that holds something else has the name of a loader (`function dynamic(...) {}`, in the file or in a function), it is not a loader.

The function passed to a loader can also be written in these ways:

- It passes the `import()` through a call that takes it as the first argument (`lazy(() => delayForDemo(import('./Item')))`).
- It returns one export (`.then(m => m.Item)`, `.then(({ Item }) => ({ default: Item }))`). `.then(m => m)` is the default export. A `.then` with a rejection handler as its second argument does not give a name.
- It assigns the module to a variable in its first statement and returns it in its second (`async () => { const m = await import('./Item'); return m; }`).
- It is declared under a name that is passed to the loader (`const load = () => import('./Item'); const Foo = lazy(load);`, `function load() { return import('./Item'); }`, or `{ loader: load }`). The component is named after each variable that such a call is assigned to, so two calls with the same function give it two names. A name that is assigned a value after its declaration (`let load; load = () => import('./Item')`, or `let load = …; load = …`) is not followed.

##### Scripts in Vue and MDX files {#pretenders/auto-scripts}

A script with `lang="tsx"` or `lang="jsx"` in a Vue file is parsed as a `.tsx` file, so its imports are found even if it contains JSX.

The `import` and `export` statements of an MDX file are found in any part of it, as MDX itself does: after the frontmatter, on several lines, or after a heading. A line in a code block or in a paragraph is not one.

##### Components that can't be resolved {#pretenders/auto-unresolved}

Some components can't be resolved, such as one from `node_modules` (`Tabs.Root`) or one beyond the `depth` limit. Markuplint can't tell what such a component renders. A component that wraps it is then treated like a component written directly, not as an HTML element of that name. This applies to any name that starts with a capital letter or contains a `.`, including an `as` that you write by hand, so write the names of HTML elements in lowercase.

##### Precedence {#pretenders/auto-precedence}

For the same selector, the other sources of pretenders (`files`, `imports`, `data`, `scan`) take precedence over `auto`, because they are resolved first. The pretenders from [`globalComponents`](#pretenders/global-components) come last.

This order does not decide between entries that have a [`filePath`](#pretenders/file-path), which are those of a scan and those that you write with one. The entry used is the one for the file that the linted file imports under the name, or that is registered under it in `globalComponents`.

#### `globalComponents` (object form) {#pretenders/global-components}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

In Vue, a component that is [registered globally](https://vuejs.org/guide/components/registration.html#global-registration) is available in every template of the app without an import. Nothing in the linted file shows where the component comes from, so `auto` can't find it. In the `globalComponents` field, specify the file that registers the components:

```json class=config
{
  "pretenders": {
    "auto": true,
    "globalComponents": "./src/main.ts"
  }
}
```

```ts title="src/main.ts"
import { createApp, defineAsyncComponent } from 'vue';
import App from './App.vue';
import Item from './components/Item.vue';

createApp(App)
  .component('Item', Item)
  .component(
    'BaseDialog',
    defineAsyncComponent(() => import('./components/BaseDialog.vue')),
  )
  .mount('#app');
```

Specify a path or a glob pattern, or an array of them. A relative path is resolved from the directory of the configuration file (see [Resolving specified paths](#resolving-specified-paths) for the exceptions). When configs are merged through `extends`, the files of both are used. If no file matches a path, Markuplint does not report it and finds no global components there.

Only JavaScript and TypeScript files are read (`.js`, `.ts`, `.jsx`, `.tsx`, `.d.ts`, and so on). A registration in a `.vue` file is not found.

`globalComponents` works with `auto`, with `scan`, and without either of them. Like [`scan`](#pretenders/scan), it needs `@markuplint/pretenders`, and also `@markuplint/vue-parser`. It applies only to `.vue` files.

##### Components that a tool imports {#pretenders/global-components-types}

Some tools import components automatically and write a declaration file for the type checker. Specify that file:

| Tool                                                                           | File                                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| [unplugin-vue-components](https://github.com/unplugin/unplugin-vue-components) | `./components.d.ts`                                          |
| [Nuxt](https://nuxt.com/docs/4.x/directory-structure/app/components)           | `./.nuxt/types/components.d.ts` or `./.nuxt/components.d.ts` |

Markuplint reads the `GlobalComponents` interface in the file. In Nuxt, which of the two files has the interface depends on the version. You can specify both in an array.

If the file is not committed, generate it before you run Markuplint, for example with `nuxt prepare`. Without the file, the components are not found, but no error or warning is shown.

##### What is read {#pretenders/global-components-limits}

Markuplint reads the files but does not run them. These registrations are found:

- A call of `component` with a name and a component, such as `app.component('Item', Item)` or `Vue.component('item', Item)`. The name is a string, or a constant that holds one.
- A component that is imported, or loaded with `defineAsyncComponent(() => import('./Item.vue'))`, `() => import('./Item.vue')` or `require('./Item.vue')`. A constant that holds one of them works too.
- A member of the `GlobalComponents` interface whose type is written like `typeof import('./Item.vue')['default']`.

A registration is ignored in these cases:

- The name or the component is known only when the code runs, as in a loop over `import.meta.glob()`.
- The component is written in the call itself (`app.component('Item', { template: '…' })`).
- The component is passed through another function (`app.component('Item', markRaw(Item))`), other than `defineAsyncComponent`.

If the same name is registered for two different components, Markuplint can't tell which one a tag is, and treats it as unknown.

Only the registrations written in the specified files are used. If a plugin in another file registers the components, specify that file.

##### Which component a tag is {#pretenders/global-components-names}

As in Vue, a component that the linted file imports or registers itself comes before a global one with the same name. So does one that it declares itself, such as `const Item = …` in `<script setup>`. If the file registers components that can't be read (`components: { ...all }`, or options that include those of another file, as in `{ ...base }`), no global component is used in it.

Components that a mixin or an `extends` component registers are found only if it is written in the same file. If one that is imported registers a component with the same name as a global one, Markuplint takes the tag for the global one.

A component registered as `BaseItem` can be written as `<BaseItem>` or `<base-item>`. One registered as `base-item` can be written only as `<base-item>`.

If a global component comes from a package, a component of your project with the same name is not used for it.

#### Interface {#pretenders/interface}

```ts
interface Config {
  pretenders?:
    | Pretender[]
    | {
        data?: Pretender[];
        files?: string[]; // @experimental
        imports?: string[]; // @experimental
        scan?: PretenderScanConfig[]; // @experimental
        auto?: boolean | { depth?: number }; // @experimental
        globalComponents?: string | string[]; // @experimental
      };
}

type Pretender = {
  selector: string;
  as: string | OriginalNode;
  filePath?: string; // @experimental
};

type OriginalNode = {
  element: string;
  slots?: null | true | Slot[]; // @experimental
  contents?: Content[]; // @experimental
  namespace?: 'html' | 'svg' | 'math';

  inheritAttrs?: boolean;
  omitInheritedAttrs?: string[];
  dynamicAttrs?: boolean; // @experimental
  elementFromAttr?: string;
  attrs?: {
    name: string;
    value?:
      | string
      | {
          fromAttr: string;
          omitIfMissing?: true;
        }
      | {
          expression: string;
        }
      | {
          dynamic: true;
        };
  }[];

  aria?: {
    name?:
      | boolean
      | {
          fromAttr: string;
        };
  };
};

type Slot = Omit<OriginalNode, 'slots' | 'elementFromAttr' | 'omitInheritedAttrs'>; // @experimental

type Content = // @experimental
  | {
      element: string;
      contents?: Content[];
      optional?: boolean;
      attrs?: OriginalNode['attrs'];
      inheritAttrs?: boolean;
      omitInheritedAttrs?: string[];
      dynamicAttrs?: boolean;
    }
  | { text: string }
  | { slot: true }
  | { dynamic: true };

type PretenderScanConfig = {
  files: string | string[];
  ignoreComponentNames?: string[];
};
```

### `overrideMode`

Use this property to choose whether the settings in [`overrides`](#overrides) replace the base configuration or are merged with it.

#### `reset`

The settings in `overrides` are treated as a new configuration, and the existing settings are ignored. Use this mode to apply a completely different set of rules to specific files or directories. **Only the settings in `overrides` are used.**

#### `merge`

The settings in `overrides` are merged with the existing settings. The rules in `overrides` are added to the existing rules or override them, and all other settings are kept. Use this mode to change or add only part of the configuration.

:::note[Default value and recommendation]

The default is `reset` for backward compatibility. Unless you change it, `overrides` completely replaces the existing configuration for the matching files.

If you want the more common behavior of combining new rules with existing ones, set `overrideMode` to `merge` explicitly.

:::

#### Interface {#overridemode/interface}

```ts
interface Config {
  overrideMode?: 'reset' | 'merge';
}
```

### `overrides`

Use this property when different directories or files need different rules, such as relaxed rules for a legacy directory.

Each key is a **glob pattern**, and its settings override the configuration of the files that match.
The patterns are evaluated by [minimatch](https://www.npmjs.com/package/minimatch).
A directory whose name has a `[` is written as in [`excludeFiles`](#excludefiles): `./app/[[]id]/**/*`.
`{b,c}` means `b` or `c` here, unlike in `excludeFiles`. For a directory with that name, write `?`, which is any character, for the `{`: `./app/?b,c}/**/*`.

```json class=config
{
  "rules": {
    "any-rule": true
  },
  "overrides": {
    "./path/to/**/*": {
      "rules": {
        "any-rule": false
      }
    }
  }
}
```

You can override these properties:

- [`plugins`](#plugins)
- [`parser`](#parser)
- [`parserOptions`](#parseroptions)
- [`specs`](#specs)
- [`excludeFiles`](#excludefiles)
- [`rules`](#rules)
- [`nodeRules`](#noderules)
- [`childNodeRules`](#childnoderules)
- [`pretenders`](#pretenders)

A relative path in these values is resolved from the directory of the configuration file that declares the `overrides` (see [Resolving specified paths](#resolving-specified-paths)).

#### When more than one glob matches the same file

Entries are evaluated in the order they're written. Each matching entry is applied on top of the
previous result, so with the default [`overrideMode`](#overridemode) (`reset`), **the last matching
entry replaces every earlier match**, as well as the base configuration:

```json class=config
{
  "rules": {
    "any-rule": true,
    "another-rule": true
  },
  "overrides": {
    "./src/**/*": {
      "rules": { "any-rule": false }
    },
    "./src/legacy/**/*": {
      "rules": { "another-rule": false }
    }
  }
}
```

A file under `./src/legacy/` matches both entries. In `reset` mode, the second entry's
`{ "rules": { "another-rule": false } }` becomes the entire configuration. `any-rule: false` from
the first entry is discarded along with the base configuration. To make the other entry win, reorder
the entries. To combine both, switch [`overrideMode`](#overridemode) to `merge`.
To see which `overrides` entries matched and in what order, run `markuplint --show-config=details` on
the target file and check `appliedOverrides` in the output.

#### Interface {#overrides/interface}

```ts
interface Config {
  overrides?: {
    [path: string]: Omit<Config, 'extends' | 'overrideMode' | 'overrides'>;
  };
}
```
