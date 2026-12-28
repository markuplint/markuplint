# Applying rules

Markuplint applies the [recommended preset](/docs/guides/presets) by default when no [configuration file](/docs/configuration) is found. Once you have a configuration file, you can customize which rules are active and how they behave.

## Customizing preset rules {#customizing-preset-rules}

If you're using a [preset](/docs/guides/presets), you can still override individual rules. Presets define named rules in the `namespace/rule-name` format (e.g., `a11y/html-lang`). You can disable a named rule, change its severity, or control all the rules in a namespace with a wildcard:

```json class=config
{
  "extends": ["markuplint:recommended"],
  "rules": {
    // Disable a specific named rule
    "a11y/html-lang": false,

    // Change severity of a named rule
    "a11y/no-autofocus-outside-dialog": { "severity": "warning" },

    // Disable all named rules in a namespace
    "a11y/*": false,

    // Disable by base rule name (affects every preset containing it)
    "no-duplicate-id": false
  }
}
```

When several presets include the same base rule (e.g., `a11y/id-duplication` and `html-standard/id-duplication`), each one runs independently. Setting the base rule name to `false` disables the rule in every named rule group. See [Disabling by base rule name](/docs/configuration/properties#disable-by-base-rule-name) for details.

You can also define your own [named rule groups](/docs/configuration/properties#named-rule-groups). For the full list of preset named rules, see [Named rules in presets](/docs/guides/presets#named-rules).

## Enabling individual rules

Add rules to the `rules` property in your configuration file. Any value other than `false` enables the rule:

```json class=config
{
  "rules": {
    "no-duplicate-attr": true,
    "class-naming": "/[a-z]+/",
    "require-attr": {
      "value": "true"
    }
  }
}
```

Set a rule to `false` to disable it. See the [`rules` property reference](/docs/configuration/properties#rules) for the full value format.

The complete list of available rules is on the [Rules page](/docs/rules/).

## Applying rules to specific elements

To apply rules only to certain elements, use [selectors](./selectors) with the `nodeRules` or `childNodeRules` property.

`nodeRules` applies rules to the matched elements only:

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

`childNodeRules` applies rules to the children of the matched elements. Set `inheritance` to `true` to include all descendants:

```json class=config
{
  "childNodeRules": [
    {
      "selector": ".legacy-section",
      "inheritance": true,
      "rules": {
        // Also disables named rules like a11y/wai-aria/non-existent-role
        "no-unknown-role": false
      }
    }
  ]
}
```

Settings applied through a selector take priority over those in `rules`. When several selectors match the same element, the one with the highest [specificity](./selectors#specificity) applies. If the specificity is equal, the later one applies.

A violation follows the setting of the element it is reported on, even if the rule found it while checking another element. For example, `no-duplicate-dt` checks a `<dl>` and reports a `<dt>`. If you set `"no-duplicate-dt": false` for the `<dt>`, that `<dt>` is not reported. Text and comments use the setting of the element that contains them, unless the `childNodeRules` of that element apply a different setting to them.

There are two exceptions. [`permitted-contents`](/docs/rules/permitted-contents) is set for the element whose contents are checked, so disable it for the parent (e.g., `ul`), not for the reported child. If the reported element is one that `<a>` or `<video>` disallows at any depth, disable it for that `<a>` or `<video>`. Violations reported on the document itself (`require-doctype`, `no-obsolete-doctype`, `require-h1`, and `require-element` in `rules`) follow the settings in `rules`.

You can use base rule names (e.g., `"no-unknown-role"`) and namespace wildcards (e.g., `"a11y/*": false`) in both `nodeRules` and `childNodeRules`. They also apply to the named rules defined by presets. See the [nodeRules reference](/docs/configuration/properties#noderules) for details.

## Using custom rules

You can use rules created by third-party developers or [create your own](./custom-rule). Specify the plugin name and rule name separated by a slash:

```json class=config
{
  "plugins": ["./my-plugin.js"],
  "rules": {
    "my-plugin/my-rule": true
  }
}
```

## Next steps

- [Selectors](/docs/guides/selectors): the selector syntax for targeting specific elements
- [Using presets](/docs/guides/presets): what each preset includes and how to combine them
- [Configuration properties](/docs/configuration/properties): reference for all configuration options
