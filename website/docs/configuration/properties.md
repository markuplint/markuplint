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
  "plugins": {},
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

[`extends`](#extends),
[`plugins`](#plugins),
[`parser`](#parser),
[`specs`](#specs),
and [`excludeFiles`](#excludefiles) can specify paths.
In `extends`, `plugins`, `parser`, and `specs` , it can specify a npm package instead of a path.

A value written as a path, one that starts with a `.` or `..` segment or is an absolute path, is always resolved as a path, and never tried as a package.
So is a value with the `!` prefix, which excludes what it matches.
Any other value is first tried as a package.
If that fails, such as when the package doesn't exist, **it resolves the string as just a path**.
If it is a relative path, the basis becomes the directory that has the configuration file.

The same applies to these properties in the value of [`overrides`](#overrides),
to the `files` of [`pretenders`](#pretenders) and the [`files` of its `scan`](#pretenders/scan),
and to the `filePath` of an entry of [`pretenders.data`](#pretenders/data).
The basis is the directory of the configuration file that declares them, even when another configuration `extends` it.
A configuration given by the API without a file (the `config` and `defaultConfig` options) has no such directory, so the basis becomes the working directory.

## Details each property

### `extends`

> **When to use:** Almost always. This is how you apply [presets](/docs/guides/presets) or share configuration across projects.

If you specify other config file [paths](#resolving-specified-paths), it merges the current setting with them.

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

The name added the prefix `markuplint:` loads a [**preset**](/docs/guides/presets) provided from Markuplint.

```json class=config
{
  "extends": ["markuplint:recommended"]
}
```

The name added the prefix `plugin:` loads the config provided from any plugins.
The before the solidus is a namespace determined by the plugin.
The after the solidus is the unique config name on the plugin.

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

> **When to use:** When using [custom rules](/docs/guides/custom-rule) or third-party plugins.

You can load any plugins.
Specify a package name or a [path](#resolving-specified-paths).
Can specify `settings` if the plugin has it.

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

> **When to use:** When linting files that are not plain HTML (JSX, Vue, Svelte, Pug, etc.). See [Beyond HTML](/docs/guides/beyond-html).

Specify a regex to the key, and the [**parser**](/docs/guides/beyond-html#supported-syntaxes) file [path](#resolving-specified-paths) or a package name to the value.
The regex should be specify it matches the target file (ex., the extension part). A key in the form `/regex/flags` takes the flags `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`.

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

> **When to use:** Rarely. Only needed to configure parser-specific options like `authoredElementsOnly` for Svelte.

```json class=config
{
  "parserOptions": {
    "ignoreFrontMatter": true,
    "authoredElementName": ["AuthoredElement"]
  }
}
```

#### `ignoreFrontMatter`

When set `true` the parser ignores the [Front Matter](https://jekyllrb.com/docs/front-matter/) format part of the source code. Default is `false`: a front matter in HTML is a text then, so rules report what must not come after text, such as the doctype and `<head>`.

```html
---
prop: value
---

<html>
  ...
</html>
```

#### `authoredElementName`

If you use **React**, **Vue**, or more, Markuplint's parser detects a component as a native HTML element if you name it with only lower-case characters.
In most cases, components should start naming upper case, but each syntax parser plugin may has a specific pattern (Ex. Vue: [Built-in Special Elements](https://vuejs.org/api/built-in-special-elements.html)).
If you need different naming patterns, You can specify the `authoredElementName` option to resolve. Default is `undefined`.

The patterns you specify **replace** the parser's own patterns, not add to them: with `["custom"]`, a tag that the parser took for a component by its own pattern (such as `<FooBar>` in Vue) is not one unless a pattern of yours matches it too. A string is a name and matches the whole tag name (`"custom"` is `<custom>`, not `<my-custom>`); a string in the form of a regular expression literal (`"/^My/"`; the flags are `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`, read the same way wherever a setting takes this form) is that regular expression, and a `RegExp` or a function can be given in a JavaScript config file. A string used to be read as a regular expression that matches any part of the tag name: if you wrote `"^My"` for that, write `"/^My/"` now.

In JSX and MDX a name is a component unless it starts with a lowercase ASCII letter or has a `-`, as the JSX compilers decide, and a `.` makes it a member expression: `<$Ui>`, `<_Ui>`, `<Éa>` and `<Tabs.Root>` are components. A name with a `-` is the name of an intrinsic element: `<Foo-bar>` is an HTML element and `<my-widget.v2>` is a custom element, where an earlier version took both for components. To keep the earlier answer, give the earlier rule to `authoredElementName`, which replaces the one of the parser: `["/^[A-Z]|\\./"]` takes a name that starts with a capital letter or has a `.` for a component.

```json class=config
{
  "parserOptions": {
    "authoredElementName": ["custom", "mine"]
  }
}
```

```html
<template>
  <custom><!-- It detects as a native HTML element if not specified. --></custom>
  <mine><!-- It detects as a native HTML element if not specified. --></mine>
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

> **When to use:** When using a framework that has its own attributes (React, Vue, Svelte, etc.). Usually paired with `parser`.

Specify a regex to the key, and the [**spec**](/docs/guides/beyond-html#supported-syntaxes) file [path](#resolving-specified-paths) or a package name to the value.
The regex should be specify it matches the target file (ex., the extension part). A key in the form `/regex/flags` takes the flags `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`.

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

You can specify it as Array or string, but it's **deprecated**.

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

> **When to use:** When you want to skip linting specific files or directories (e.g., generated files, third-party code).

If necessary, files can be excluded. The value requires a **relative or absolute path** from the configuration file. Paths can also be in the glob format. You can use the `!` symbol to denote negation. Entries specified later will take precedence. The pattern operates in accordance with the [specification of `.gitignore`](https://git-scm.com/docs/gitignore). (Resolved using [node-ignore](https://github.com/kaelzhang/node-ignore)).

```json class=config
{
  "excludeFiles": ["./ignore.html", "./ignore/*.html", "!./ignore/no-ignore.html"]
}
```

#### Interface {#excludefiles/interface}

```ts
interface Config {
  excludeFiles?: string[];
}
```

### `severity`

> **When to use:** When you want to change the default severity of parse errors or other diagnostic categories.

Controls default severity levels for specific categories of diagnostics.

#### `parseError`

Controls the severity of parse errors. Set to `"off"` or `false` to suppress parse error reporting. Non-fatal errors are off until you set this, and include the errors that a framework parser reports for markup its compiler does not accept (for example, a `<style>` in a Vue template); the codes are listed in [`parse-error`](/docs/migration/v4-to-v5/rules/parse-error).

```json class=config
{
  "severity": {
    "parseError": "warning"
  }
}
```

#### `deprecation`

Controls the severity of deprecated-rule-name notices (a rule name from before the v5 rule-system redesign that still resolves but will be removed in v6). Defaults to `"warning"`. Set to `"off"` or `false` to suppress these notices.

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
    parseError?: 'error' | 'warning' | 'info' | 'off' | boolean;
    deprecation?: 'error' | 'warning' | 'info' | 'off' | boolean;
  };
}
```

### `rules`

> **When to use:** When you want to enable, disable, or customize individual [rules](/docs/guides/applying-rules) beyond what presets provide.

Configure to enable or specify details to [rules](/docs/guides/applying-rules). The value for each rule is either string, number, and array.

The rule becomes **disabled** if specified as `false`. It applies as the **default value** each rule has if specified as `true`.

```json class=config
{
  "rules": {
    "rule-name": "value" // Specify the rule name and value to here
  }
}
```

Otherwise, you can specify details by **Object**:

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

It's optional. It evaluates as the **default value** each rule has if omit it. So a setting of only the `severity` or the `options` turns the rule on, also over a `false` that it is merged with (from `extends`, for example). To turn a rule off, write `"rule-name": false`.

#### `severity`

It accepts `"error"` or `"warning"`. It's optional. It applies as the **default severity** each rule has if omit it.

#### `options`

It accepts **Object** the rule defines. It's optional. There are cases in which some of its fields have a default value.

<details>
<summary>Deprecated <code>option</code> field</summary>

`option` field was replaced with `options` since `v3.0.0`. It can apply it through `option` for compatibility but using **deprecated**. Use `options` instead.

</details>

#### About the rule name

There are cases in which a rule name includes a solidus.
In that case, it indicates the rule is from a plugin.
The before the solidus is a namespace determined by the plugin.
The after the solidus is the unique rule name on the plugin.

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

Presets define named rules using the `namespace/rule-name` format. These named rules appear in violation reports and can be customized individually through the `rules` property.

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

Adding `"no-duplicate-id": false` to your config is equivalent to reaching into the group and disabling that specific base rule:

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

The `no-invalid-attr-value` rule in the same group remains active. This applies across all groups — if both `a11y/id-duplication` and `html-standard/id-duplication` wrap the `no-duplicate-id` base rule, both are disabled. This is provided for backward compatibility.

See [Named rules in presets](/docs/guides/presets#named-rules) for the full list.

#### Named rule groups {#named-rule-groups}

You can define your own named rule groups by using a key that contains `/` and a value with a `rules` field. This wraps one or more base rules under a namespace, allowing per-check control and metadata.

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

It accepts `'normative'` or `'non-normative'`. It's optional. This metadata indicates whether the check relates to a normative or non-normative requirement of the HTML specification, and is included in violation reports but does not affect severity.

- `'normative'`: The check corresponds to a MUST or REQUIRED requirement.
- `'non-normative'`: The check corresponds to a SHOULD or RECOMMENDED requirement.

Markuplint's built-in presets set this value automatically for rules derived from the HTML specification. Users may also set it in their own configuration — for example, when Markuplint has not yet caught up with an HTML specification update, or when upgrading Markuplint is not feasible.

:::warning
This field is intended exclusively for checks derived from the HTML specification. Do not use it for custom rules or house rules. Misuse can confuse users who see the conformance level in violation reports, as they may mistakenly believe the issue is required by the HTML specification.
:::

##### `severity`

It accepts `'error'`, `'warning'`, or `'info'`. It's optional. When specified, this overrides the default severity for all rules in the group.

##### `rules`

It accepts base rule entries (the same individual rule settings as the [`rules`](#rules) property), but does not accept nested named rule groups. It's required. Contains one or more base rules to wrap.

##### Multi-entry naming

When a named rule group contains a single entry, the group key is used directly as the rule name. When it contains two or more entries, each entry gets a derived name in the format `groupKey/baseRuleName`, and the group key becomes the group name.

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

You can disable the entire multi-entry group at once using the group name:

```json class=config
{
  "rules": {
    "my-project/checks": false
  }
}
```

#### Accumulation behavior {#accumulation}

When multiple named rule groups wrap the same base rule (e.g., `a11y/id-duplication` and `html-standard/id-duplication`), they run independently and both report violations. Each named rule can be independently controlled:

```json class=config
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"],
  "rules": {
    // Disable only the a11y perspective; html-standard perspective remains active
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
      option?: O;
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

> **When to use:** When you want different rules for specific elements (e.g., stricter rules for `<main>`, relaxed rules for legacy components).

If you want only any specific element to [apply some rule](/docs/guides/applying-rules#applying-rules-to-specific-elements), you can specify by this property.
Be careful to the value is an array.

It requires either [`selector`](#selector) or [`regexSelector`](#regexselector).　And it also requires `rules` field. It accepts individual rule settings (the same as entries in the [`rules`](#rules) property), but does not accept [Named Rule Group](#named-rule-groups) definitions (you cannot define new groups here).

However, you can reference named rules by their base rule name or use namespace wildcards to control virtual rules created by presets:

- **Base rule name**: `"no-unknown-role": false` disables the virtual rule `a11y/wai-aria/non-existent-role` (and any other virtual rule wrapping `no-unknown-role`)
- **Namespace wildcard**: `"a11y/*": false` disables all virtual rules in the `a11y/` namespace
- **Option override**: `"no-unknown-role": { "options": { ... } }` propagates options to virtual rules wrapping `no-unknown-role`

:::note
Namespace wildcards only accept `false`. To set options, use a specific rule name (base or virtual).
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

It accepts a `string` that contains a `/` (e.g., `a11y/html-lang`). It's optional. When specified, this creates a **named rule** that can be individually configured via the [`rules`](#rules) property. This is primarily used by presets.

When the `rules` field contains a single entry, this name is used directly as the rule name. When it contains two or more entries, each entry gets a derived name in the format `name/baseRuleName`, and this name becomes the group name. The group can be disabled at once via `rules["groupName"]: false`.

#### `specConformance`

Same as [`specConformance`](#spec-conformance) in Named Rule Groups.

#### `rules` {#to-some-rules}

It accepts individual rule settings (the same as entries in the [`rules`](#rules) property), but does not accept [Named Rule Group](#named-rule-groups) definitions. It's required. Base rule names and namespace wildcards are supported — see [nodeRules](#noderules) for details.

#### `selector`

It accepts [**Selector**](/docs/guides/selectors) to matche the target. It's required if no use [`regexSelector`](#regexselector).

#### `regexSelector`

It accepts a **regular expression** to matche the target. It's required if no use [`selector`](#selector).

The field has `nodeName`, `attrName`, and `attrValue` fields that accept regular expression optionally.
So each of these enables to omit. It is AND condition if combine.

The regular expression format must be nested by solidus. Otherwise, it is applied as just a string. The flags are `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y` (`/^data-/i`); where the match ignores case (the name of an attribute in HTML, for one), `i` is added to the flags that you write.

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

It has a **powerful feature** that captures a string through regular expressions and expands it for the value of the [`rules`](#rules) property. It expands the capturing incremental number prepended `$` mark as a variable. It should specify the value in the [Mustache](https://mustache.github.io/) format.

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

Of course, you can use the **named capture group**.
It expands the name as a variable.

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
Recommend using **named capture**.
The numbered capture may conflict and be overwritten.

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

You can select the element in complex conditions if you use the `combination` field.

```json class=config
{
  "nodeRules": [
    {
      "regexSelector": {
        "attrName": "img",
        "combination": {
          "combinator": ":has(~)",
          "nodeName": "source"
        }
      }
    }
  ]
}
```

The above is the same as CSS selector `img:has(~ source)`.

`combinator` field supports below:

- `" "`: Descendant combinator
- `">"`: Child combinator
- `"+"`: Next-sibling combinator
- `":has(+)"`: Prev-sibling combinator
- `"~"`: Subsequent-sibling combinator
- `":has(~)"`: Preceding-sibling combinator

You can define nodes unlimitedly deeply.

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

The above is the same as CSS selector `el1 el2 > el3 + el4 ~ el5`.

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

> **When to use:** When you want rules to apply to all children (or descendants) of a matched element — e.g., disabling rules inside a legacy section.

If you want any specific element's descendants to apply some rule, you can specify by this property.
If specifies true to the [`inheritance`](#inheritance) field, **affects all descendant nodes** of the target element,
if not, **affects only child nodes**. The nodes include texts and comments. Be careful to the value is an array.

:::note

This property accepts fields of the same as [`nodeRules`](#noderules) property except for having [`inheritance`](#inheritance) field.

:::

#### `inheritance`

It accepts boolean. It's optional and the default value is `false`.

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

> **When to use:** When using frameworks with custom components (React, Vue, Svelte) and you want Markuplint to validate them as native HTML elements.

The [**Pretenders**](/docs/guides/beyond-html#pretenders) feature is what a custom component pretends as a native HTML element. It helps that some rules evaluate it as an element that is the result rendered.

The value can be either an **array** of pretender definitions or an **object** with `data`, `scan`, and other fields.

#### `selector`

It accepts [**Selector**](/docs/guides/selectors) to matche the target component. It's required.

:::caution Standard HTML elements are excluded
A pretender entry whose selector resolves to a standard HTML, SVG, or MathML element is silently ignored. Pretenders apply only to custom components — web components, JSX/Vue/Svelte authored components, or unknown HTML-parsed names with no spec entry. Targeting `<button>`, `<h1>`, etc. is a no-op (see [migration notes](/docs/migration/v4-to-v5/config#pretenders-no-longer-apply-to-standard-html-tags)).

In a Vue document, what counts as standard is Vue's own list of native tags: a tag that the list does not hold (`<marquee>`, `<search>`) is resolved by Vue to a component when one is imported or registered, so a pretender applies to it.
:::

#### `as`

It accepts an **element name** or an **element with properties**. It's required.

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

It accepts an **element name**. It's required.

#### `as.namespace`

It accepts `"html"`, `"svg"`, or `"math"`. It's optional.

If omitted, the element gets the namespace that an element of the same name gets when it is written where the component is used: `svg` and `math` enter their namespaces, and the others take the namespace of their parent (HTML inside `foreignObject`). The children given to the component take the namespace of the element that the component renders them in.

An element in the [`slots`](#pretenders/as-slots) array is taken to be directly inside the outermost element. Specify the namespace of one that is not, such as an element inside `foreignObject` in an `svg`.

#### `as.inheritAttrs`

It accepts boolean.
Whether the rendered element should expose the attributes defined on the component.
It's optional. The default value is `false` if omit it.

A pretended element is judged by the rules that read its attributes (`meter-value-bounds`, `label-for-references-labelable` and the like) only when this is `true`: without it, markuplint does not know that the attributes written where the component is used reach the element. This holds whether `element` or [`as.elementFromAttr`](#pretenders/as-element-from-attr) names the element.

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
  {/* Evaluate as rendered div element has aria-live="polite"  */}
  <MyComponent aria-live="polite">Lorem Ipsam</MyComponent>
</div>
```

#### `as.omitInheritedAttrs`

It accepts an array of attribute names. They are the props that the component takes for itself and does not pass on, so `as.inheritAttrs` does not give them to the element. It's optional, and it does nothing without `as.inheritAttrs`.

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
  /* Evaluate as <p title="Lorem Ipsam">. `align` is a prop of Text, not an attribute of p. */
}
<Text align="center" title="Lorem Ipsam">
  Lorem Ipsam
</Text>;
```

A name is compared without regard to case. Only the JSX scanner writes it (the template scanners of Vue, Svelte and Astro do not), for the props that a component destructures beside the rest of its props (`({ align, ...rest }) => <p {...rest} />`).

#### `as.elementFromAttr` {#pretenders/as-element-from-attr}

It accepts an attribute name. It's optional.

The element is the value of that attribute written where the component is used, and `as.element` is the element that the component renders when the attribute is not written. The attribute is a prop that the component takes for itself, so `as.inheritAttrs` does not give it to the element. A value that is known only when it is rendered (`as={tag}`), and an empty one, name no element: the component is then evaluated as one that no pretender describes. A component name (`as="Link"`) is a component.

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
<Text>{/* Evaluate as <p> */}</Text>
<Text as="h2">{/* Evaluate as <h2> */}</Text>
```

#### `as.attrs`

It accepts an array. Evaluate as rendered element has attributes specified. It's optional.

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
  {/* Evaluate as rendered img element has the src attribute and alt="Lorem ipsam"  */}
  <MyComponent />
</div>
```

#### `as.attrs[].name`

It accepts an attribute name. It's required.

#### `as.attrs[].value`

It accepts an attribute value. It's optional. If it is omitted, the attribute is a boolean attribute.

- **string**: A static value.
- **`{ "fromAttr": "name" }`**: The value of the attribute that the component has. If that attribute is a literal (`<MyButton kind={false} />`), it is rendered under the name of the attribute that the element has, as the component forwards it. If that attribute is any other expression (`<MyButton kind={kind} />`), the value is dynamic too. If the component does not have the attribute, the element has the attribute with an empty value.
- **`{ "fromAttr": "name", "omitIfMissing": true }`**: The same, except that the element does not have the attribute if the component does not have it. It is what a component that passes an optional prop on renders (`<button type={kind}>` has no `type` when `kind` is `undefined`).
- **`{ "expression": "code" }`**: The code that the attribute is written as in the component, such as `{ "expression": "true" }` for `aria-busy={true}` and `{ "expression": "selected ? 0 : -1" }` for `tabIndex={selected ? 0 : -1}`. A literal in it (`true`, `false`, `null`, `undefined`, a string, a number) is rendered as the framework renders it, as it is for an element written directly: `aria-busy={true}` is `aria-busy="true"`, `disabled={false}` is no attribute, and `{ "expression": "\"true\"" }` is the same as `{ "expression": "true" }` on `aria-busy`. Any other code is a dynamic value. The scanners write it, so you rarely write it by hand.
- **`{ "dynamic": true }`**: The attribute exists but its value is not known until the component renders, and the code is not known either. Rules treat it as a dynamic value and do not validate it.

`fromAttr` finds the attribute at the usage site by the rules of the framework that renders it. In Vue, `my-label` and `myLabel` are the same prop, but `mylabel` is not. In JSX, a prop is matched exactly, so `Label` is not `label`. In an HTML-based syntax, the name is compared as the DOM compares attribute names, without regard to ASCII case. Write the name in `fromAttr` the way the component declares its prop.

When the usage site writes the attribute twice, `fromAttr` reads the one that the framework keeps: the last in JSX and MDX (a later prop replaces an earlier one), the first in Vue and in an HTML-based syntax. `<MyButton label="a" label="b" />` in JSX gives `b`.

:::caution[Experimental]
How `fromAttr` finds the attribute is **experimental** and may change in future releases.
:::

#### `as.aria`

It accepts Object as **ARIA Properties**. It has only `name` field currently. It's optional.

#### `as.aria.name`

It accepts boolean or Object as the **accessbile name**.
Specify `true` if the component has the name **clearly**.
Otherwise, you set the attribute name that refs the name to `fromAttr`.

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
  {/* Evaluate as the accessible name is "my icon name" */}
  <MyIcon label="my icon name" />
</div>
```

#### `as.slots` {#pretenders/as-slots}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

It specifies whether the component accepts children or has slots. It's optional.

- **`null`**: The component does **not** accept children or does not have slots. For example, a component that renders as `<img>` (a void element).
- **`true`**: The component accepts children, and the wrapper element is the outermost element.
- **Array**: The element that wraps the children when it is not the outermost element, described as an element specification. The children given to the component are evaluated against that element instead of the outermost element. If the array has two or more specifications, which one a child belongs to is unknown, so the children are not validated.

```jsx
// This component accepts children — slots should be true
const Wrapper = ({ children }) => <div>{children}</div>;

// This component does not accept children — slots should be null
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

When the children are wrapped by an inner element, specify that element:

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

It specifies what the component renders in the outermost element, in order. It's optional. In a specification of the `slots` array, it is what the component renders in that element.

- **`{ "element": "img", "attrs": [...] }`**: An element that the component renders there. It can also have:
  - **`contents`**: What the element holds, as a list of the same kind. An empty list declares that it holds nothing. When it is omitted, what the element holds is unknown.
  - **`optional`**: `true` when the component renders the element only in some of its renders, because it is in a condition or in a loop.
  - **`inheritAttrs`** and **`omitInheritedAttrs`**: As [`as.inheritAttrs`](#asinheritattrs): the element has the attributes written at the usage site.
  - **`dynamicAttrs`**: `true` when the element may have attributes that are not declared.
- **`{ "text": "Save" }`**: A text that the component always renders there.
- **`{ "slot": true }`**: The position of the children given to the component.
- **`{ "dynamic": true }`**: Something rendered there whose content is unknown, such as an expression, a conditional, or another component. The check that a required child is missing is skipped.

Rules that check the content, such as `permitted-contents`, evaluate the children of the element as this list with the given children placed at the `{ "slot": true }` position. If the list has no `{ "slot": true }`, the given children are placed after the list. The exception is an array in `slots`: the children are in one of its elements then, and a list that does not have that element with a `{ "slot": true }` in it is not read. If it is omitted, the given children are the whole content.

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

`<Picture />` is not reported for the missing `img` element because the component renders it. `<Details></Details>` is reported for the missing `summary` element because only the usage can provide it.

When an inner element wraps the children, put `{ "slot": true }` in the `contents` of that element. It says more than `slots` alone, which does not tell what the component renders beside that element:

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

The rules read the elements and the texts of `contents` as the page has them, together with the children given to the component:

- They count for the content of an element, for its role and for its accessible name. The children given to a component whose `slots` is `null` give it no name.
- The id of an element in the list, or of a slot wrapper, is an id of the tree the component is in. `no-refer-to-non-existent-id` does not report a reference to it, and `no-duplicate-id` counts it and reports a repeat on the component.
- What the list does not tell is not reported: what an element without `contents` holds, and what `{ "dynamic": true }` is. For example, `require-accessible-name` does not report a component whose only possible name is such an entry.
- A slot other than the default one has no entry. What is given to it (`<template #head>` of Vue, `slot="head"` of Astro) is taken to be where the list does not tell what is rendered, or anywhere in the component when the list tells everything.

If the component renders several elements at its root, set `element` to `"#fragment"`. The component is not an element itself; its `contents` stand in its place in the parent.

#### `filePath` {#pretenders/file-path}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

The file that declares the component, as `<path>:<line>:<column>`. The `:<line>:<column>` can be left out when you write it by hand. It is optional.

Matching a pretender to an element is by [`selector`](#selector) alone. When several entries have the same selector, markuplint keeps the one whose `filePath` is the file that the linted file's import of that name resolves to. An entry without `filePath` can't be told apart that way.

A scan (`scan`, `auto`) writes it for you. The base of a relative path you write is described in [Resolving specified paths](#resolving-specified-paths).

An entry that has a `filePath` — one you write, one a scan writes, or one in the data of `files` and `imports` (what `npx @markuplint/pretenders` writes) — is matched to the file that the linted file imports by `@markuplint/pretenders`, which `markuplint` does not install. Install it as described in [`scan`](#pretenders/scan); without it, markuplint fails with a message that says so.

When you commit the data that `npx @markuplint/pretenders` writes, run the command again after you update the package. The data tells what the scanners of the release that wrote it could read, and the rules take it for what the component renders. For an `.astro` component, the text and the names follow the compiler of Astro 7: a line break next to a tag is not text, and a member of a variable (`<motion.div>`) is a component.

#### `scan` {#pretenders/scan}

:::caution[Experimental]
This property is **experimental** and may change in future releases.
:::

When using the **object form** of `pretenders`, the `scan` field enables **dynamic component scanning**. Instead of manually listing every component, markuplint scans your component files and automatically discovers pretender mappings.

It needs `@markuplint/pretenders`, which `markuplint` does not install: add it to your project. To scan Vue, Svelte or Astro files it also needs the parser package of the language (`@markuplint/vue-parser`, `@markuplint/svelte-parser`, `@markuplint/astro-parser`). Without `@markuplint/pretenders`, markuplint fails with a message that says how to install it.

```shell npm2yarn
npm install -D @markuplint/pretenders
```

File extensions determine the scanner:

- `.js`, `.jsx`, `.ts`, `.tsx` → JSX scanner
- `.vue`, `.svelte`, `.astro` → template scanner

A component is named by its declaration (`export const Button = …`, `function Button() {…}`). A component with no name of its own — a Vue, Svelte, or Astro file, or a JSX/TSX default export without a name (`export default () => …`, `export default function () {…}`, `export default memo(() => …)`) — is named after its file in PascalCase: `button-group.tsx` is `ButtonGroup`, and an `index` file takes the name of its directory (`Card/index.tsx` is `Card`). A file whose name does not make a JavaScript identifier (`[id].vue`, `+page.svelte`, `404.tsx`, `Button.client.vue`) gives such a component no name, so it gets no pretender.

A React class component is read as well: a class that extends `Component` or `PureComponent` (`React.Component` too, with or without type arguments) and has an instance `render` (a method, or a property that holds a function) pretends to be the element that its `render` returns, and `this.props.x` and `const { x } = this.props` are its props (`children` is the content, never a prop). The base class is recognized by its name alone (the module that `Component` is imported from is not checked), so a class that extends any other name (a base class of the project, `Preact.Component`, `import { Component as C }`) is not read.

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

A glob pattern (or an array of glob patterns) for component files to scan. It's required.
A relative pattern is based on the directory of the configuration file.

##### `scan[].ignoreComponentNames`

An array of component names to exclude from scanning results, names given after a file included. It's optional.

#### `data` (object form) {#pretenders/data}

When using the object form, inline pretender definitions go in the `data` field:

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

When using the object form, `auto: true` resolves pretenders by scanning the file being linted's own import graph, instead of requiring `data`/`scan` to be configured up front. It needs `@markuplint/pretenders` in the same way as [`scan`](#pretenders/scan):

```json class=config
{
  "pretenders": {
    "auto": true
  }
}
```

The walk follows up to 8 import hops from the linted file. A re-export (`export ... from`) in a JS/TS file (or in the linted file itself when it is MDX) is followed like an import, so components imported through a barrel file are found, and passing through the barrel takes a hop. A dynamic `import()` with a string literal specifier, such as `lazy(() => import('./Item'))` of React, is followed like an import as well; one with a template literal or a variable specifier is not. Use the object form to change that; `0` considers only the linted file itself. When configs are merged through `extends`, `auto` of the later one replaces the earlier one as a whole, so `{}` brings the limit back to 8:

```json class=config
{
  "pretenders": {
    "auto": { "depth": 3 }
  }
}
```

Unlike `scan`, which pre-scans a configured set of files once, `auto` runs per lint target and only ever considers components the linted file actually imports (transitively) — so same-named components in unrelated files can never collide. This comes with two trade-offs:

- In watch mode or an editor session, the component files `auto` (and `scan`) read are watched along with the config file, so editing one re-lints the files that use it. What is not watched, so a change to it is picked up only when the config changes: a component file that does not exist yet (including a new match of a `scan` glob, and a file that was removed and comes back), files under `node_modules`, and the files of `files` and `imports`. Edits to the linted file itself — adding, removing, or changing an import — are reflected on the next lint of that file.
- Only the **object form** of `pretenders` can express `auto`; the array shorthand cannot.

A component is resolved under the name the linted file gives it: a renamed named import (`import { Named as A }`), a default import under any name (`import B from './DefNamed'`), and a component renamed by a barrel file. A component that `lazy()`, `defineAsyncComponent()`, `dynamic()`, `loadable()` or `Loadable()` assigns to a variable (or to a Vue `components` key, or through another call such as `memo(lazy(...))`), or that an awaited dynamic `import()` is read into (`const { Item } = await import('./Item')`), or that the only statement of a `.then` callback (or the expression of its arrow function) assigns to a variable that holds nothing until then (`let Item; import('./Item').then(m => { Item = m.default })`; the variable has no initializer, or `null`, `undefined`, or `$state()` or `$state.raw()` with none of them or one of those two, is not exported (`export let Item`, `export { Item }`, `export default Item`), and is written nowhere else; `Item = m` binds the whole module as a namespace; a write that the template makes, such as `bind:this={Item}`, is not seen, as the script alone is read), is matched to the file it loads under that name, as the static import of that export is (the default export, unless the variable is read from one named export), whatever the variable is called as long as it is a component name (see below for a lowercase initial). A call that is not one of those loaders, such as `useMemo(() => import('./Item'), [])`, names nothing, and neither does a helper a project writes itself (`lazyWithRetry`): load the component with one of the loaders, or read it from an awaited import, to have it matched by name. An import in a type position (`typeof import('./Item')`) loads nothing and is not followed. A loader may be called as a member (`React.lazy()`), or under another name that the file imports it as (`import { lazy as l } from 'react'`, or the default import of `next/dynamic` and `@loadable/component` under any name). Its loader function may pass the `import()` through a call that takes it first (`lazy(() => delayForDemo(import('./Item')))`), return one export (`.then(m => m.Item)`, `.then(({ Item }) => ({ default: Item }))`; `.then(m => m)` is the default export; a `.then` with a rejection handler as its second argument names nothing), or read the module in its first statement and return it in its second (`async () => { const m = await import('./Item'); return m; }`). The loader function may also be held by a name that a loader call takes (`const load = () => import('./Item'); const Foo = lazy(load);`, `function load() { return import('./Item'); }`, or `{ loader: load }`): the component is named after each variable such a call is assigned to, so two calls that take the same function name it twice, and a name that is assigned a value after its declaration (`let load; load = () => import('./Item')`, or `let load = …; load = …`) is not followed. In a Svelte template, `{#await import('./Item.svelte') then { default: Item }}` binds `Item` as `const { default: Item } = await import('./Item.svelte')` does, and `then m` binds the whole module as `const m = await import('./Item.svelte')` does. The script of a Vue file that declares `lang="tsx"` or `lang="jsx"` is read as a `.tsx` file is, so its imports are found whatever JSX it holds. The ESM of an MDX file that holds JSX es-module-lexer cannot read is read with the TypeScript parser as TSX, unless that finds a syntax error in it; a script that is broken has no imports. A loader is recognized by its name alone (`x.lazy(...)` counts, and the module it is imported from is not checked), so a function of another library that is called `lazy` or `dynamic` is taken for one. A loader that the file calls under another name is followed to where that name comes from: an alias made by an assignment (`const l = React.lazy`, `const { lazy: l } = React`, `const d = require('next/dynamic')`) is a loader as `import { lazy as l }` is. The name is that of the nearest declaration around the call, so a function, a parameter or a variable that holds something else under such a name (`function dynamic(...) {}`, in the file or in a function) is not a loader. A component that a file exports as a loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`) is resolved to the component of the module it loads, whatever name another file imports it under. A namespace import (`import * as UI`, the whole module read into a variable with `const UI = await import('./ui')`, or a namespace that a module exports with `export * as UI from`) gets a pretender per component it exports, under the member tag (`<UI.Button>`, `<UI.Sub.Button>` for a nested namespace); the selector is written `UI\.Button`, as a selector reads a `.` as the start of a class. `default` is a member as well (`<UI.default>` for a module with a default export, which a plain `export *` does not pass on), and a namespace of a Svelte, Vue, or Astro file (`import * as m from './Item.svelte'`) has the one component of the file as `<m.default>`. A namespace is found when it is exported again as `import * as UI from './ui'; export { UI }` as well. A tag with a dot is a component whatever the case of the first letter, so the name of a namespace is not judged by it. A name that is not a namespace and has a lowercase initial gets none (`import myButton from './Foo'`): in JSX, MDX, Svelte, and Astro a tag with a lowercase initial is an HTML element, not a reference to the variable, so a component under that name would turn `<myButton>` into the component. Vue resolves a kebab-case tag to a component imported in PascalCase and recommends PascalCase, so a lowercase name is not covered there either. A name is resolved through at most 7 chained re-exports (`export { X } from`, `export * from`, `export * as X from`; the file that declares it is the 8th file of the chain), and one behind more is not resolved. The limit is fixed and is not the `depth` of the walk. `scan` has no linted file, so the names it gives are the names the components are declared under (see [`scan`](#pretenders/scan) for a component that has none).

When the walk ends at a component it cannot resolve (one from `node_modules` such as `Tabs.Root`, or one beyond the `depth` limit), what that component renders is unknown. The wrapper is then treated like a component written directly, not as an HTML element of that name. This applies to any name with a capital initial or a `.`, including `as` you write by hand: write the names of HTML elements in lowercase.

Other pretender sources (`files`, `imports`, `data`, `scan`) take precedence over `auto` for the same selector, since they're resolved first.

#### Interface {#pretenders/interface}

```ts
interface Config {
  pretenders?:
    | Pretender[]
    | {
        data?: Pretender[];
        scan?: PretenderScanConfig[]; // @experimental
        auto?: boolean | { depth?: number }; // @experimental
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

> **When to use:** When using `overrides` and you want to control whether overridden settings replace or merge with the base configuration.

The option controls the behavior of the [`overrides`](#overrides) section.
By setting this option, you can specify how settings should be handled when applying different linting rules to specific parts of your project.

#### `reset`

In reset mode, the settings in the `overrides` section are treated as entirely new configurations, disregarding any existing settings. This mode is useful when you want to apply a completely new set of linting rules to specific files or directories. **Only the settings specified in the `overrides` section are used, with no application of other settings.**

#### `merge`

Selecting this mode will merge the settings specified in the `overrides` section with the existing global settings. Specifically, rules listed in the `overrides` are either added or override existing ones, while all other settings are retained. This mode is suitable when you want to make partial changes or additions to the existing configuration.

:::note Default Value and Recommendation

The default value for `overrideMode` is set to `reset` for reasons of backward compatibility. This setting ensures that by default, the overrides section completely replaces any existing configurations, providing a clean slate specific to the overridden files or directories.

If you anticipate the more common behavior of blending new rules with existing ones, you should explicitly set `overrideMode` to `merge`. This allows your overridden settings to integrate seamlessly with your global configuration, applying only the specified changes while maintaining the rest of your existing rules.

:::

#### Interface {#overridemode/interface}

```ts
interface Config {
  overrideMode?: 'reset' | 'merge';
}
```

### `overrides`

> **When to use:** When different directories or file patterns need different rules (e.g., relaxed rules for a legacy directory).

You can override configurations to specific files if you specify the `overrides` option.
It applies to **glob format paths** specified to a key. They are evaluated by [minimatch](https://www.npmjs.com/package/minimatch).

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

It can override the following properties:

- [`plugins`](#plugins)
- [`parser`](#parser)
- [`parserOptions`](#parseroptions)
- [`specs`](#specs)
- [`excludeFiles`](#excludefiles)
- [`rules`](#rules)
- [`nodeRules`](#noderules)
- [`childNodeRules`](#childnoderules)
- [`pretenders`](#pretenders)

A relative path in these values is based on the directory of the configuration file that declares the `overrides` (see [Resolving specified paths](#resolving-specified-paths)).

#### When more than one glob matches the same file

Entries are evaluated in the order they're written. Each matching entry is applied on top of the
previous result, so with the default [`overrideMode`](#overridemode) (`reset`), **the last-matching
entry replaces every earlier match outright** — not just the base configuration:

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

For a file under `./src/legacy/`, both entries match. Under `reset` mode, the second entry's
`{ "rules": { "another-rule": false } }` becomes the entire configuration — `any-rule: false` from
the first match is discarded along with everything else from the base config, since the second
entry is applied to the _first entry's result_, and `reset` replaces its input wholesale. Reorder
the entries, or switch [`overrideMode`](#overridemode) to `merge`, to combine both instead.

Run `markuplint --show-config=details` on the target file to see which `overrides` entries matched
and in what order (`appliedOverrides` in the output).

#### Interface {#overrides/interface}

```ts
interface Config {
  overrides?: {
    [path: string]: Omit<Config, 'extends' | 'overrideMode' | 'overrides'>;
  };
}
```
