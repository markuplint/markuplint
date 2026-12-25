# Customizing accessibility rules

The recommended preset includes all accessibility rules through the `markuplint:a11y` base preset. This page explains how to customize them.

## Using a11y rules only

To use only the accessibility rules, without checking HTML conformance or style:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:a11y"]
}
```

To check accessibility and HTML conformance, but not style or performance:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:a11y", "markuplint:html-standard"]
}
```

## Adjusting severity during adoption

When you introduce Markuplint to an existing project, you can start by treating accessibility violations as warnings and make them stricter over time. Set the severity for each named rule. The wildcard `"a11y/*"` accepts only `false`:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/require-accessible-name": { "severity": "warning" },
    "a11y/html-lang": { "severity": "warning" }
  }
}
```

## Disabling specific rules

To disable one accessibility rule and keep the rest:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended"],
  "rules": {
    "a11y/no-accesskey": false
  }
}
```

## What the a11y preset checks

The `markuplint:a11y` preset checks the following:

- WAI-ARIA conformance: `role` and `aria-*` attributes are valid
- Accessible names: elements that require a name have one (e.g., form controls, images, landmarks)
- Landmark structure: `banner`, `main`, `complementary`, and `contentinfo` are top-level landmarks
- Heading structure: `<h1>` is present, and heading levels are not skipped
- Label associations: `<label>` elements are linked to controls correctly
- Media accessibility: `<audio>` and `<video>` have `<track>` elements
- Interactive content: no `accesskey`, restricted `tabindex`, and limits on autoplay

See [Preset rulesets](/docs/guides/presets#preset-a11y) for the full list of rules.
