---
id: element-supports-aria-prop
description: Warns when an element-specific restriction in ARIA in HTML disallows an ARIA property or state.
---

# `element-supports-aria-prop`

Warns when an element-specific restriction in [ARIA in HTML](https://www.w3.org/TR/html-aria/) disallows an `aria-*` attribute, regardless of the element's computed role:

1. Some elements in certain states forbid every `aria-*` attribute, such as `<input type="hidden">`. Others forbid individual attributes when another attribute is present or when the element is in a specific parent. `aria-expanded` is forbidden on `<button popovertarget>`, and on `<button commandfor>` whose `command` is `toggle-popover`, `show-popover` or `hide-popover`, because the popover API manages the state automatically. `aria-expanded` and `aria-pressed` are forbidden on the first `<summary>` inside `<details>` because the expanded state maps to the `open` attribute. `aria-disabled="true"` on an `<a>` with `href` is reported too: ARIA in HTML does not recommend it, and a link that is disabled has no `href`.
2. Some elements accept only a small set of `aria-*` attributes. For example, `<br>` and `<wbr>` accept only `aria-hidden`. Any other `aria-*` attribute is reported. An `<img>` with an empty `alt` accepts only `aria-hidden="true"`, so `aria-hidden="false"` is reported too. It is not limited when `aria-label` or `aria-labelledby` gives it a name.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

Split out of the former `wai-aria-disallowed-props` rule, alongside [`no-prohibited-naming`](/docs/rules/no-prohibited-naming) and [`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop). The former rule's `disallowSetImplicitProps` option turned this check on and off. To turn it off now, disable this rule.

❌ Examples of **incorrect** code for this rule

```html
<br aria-atomic="true" />
<img src="line.png" alt="" aria-hidden="false" />
<input type="hidden" aria-hidden="true" />
<button popovertarget="p" aria-expanded="false">Toggle</button>
<button command="toggle-popover" commandfor="p" aria-expanded="false">Toggle</button>
<details>
  <summary aria-expanded="false">Summary</summary>
</details>
<a href="/next" aria-disabled="true">Next</a>
```

✅ Examples of **correct** code for this rule

```html
<br aria-hidden="true" />
<img src="line.png" alt="" aria-hidden="true" />
<input type="hidden" />
<button popovertarget="p">Toggle</button>
<button command="toggle-popover" commandfor="p">Toggle</button>
<details>
  <summary>Summary</summary>
</details>
<a role="link" aria-disabled="true">Next</a>
```

## What can't be detected

On an `<a>` element, `aria-disabled` is not reported when the markup does not tell whether the restriction holds:

- The element may get its `href` from a spread attribute, such as `<a {...props} aria-disabled="true">`.
- The value of `aria-disabled` is known only when the page runs, such as `aria-disabled={isDisabled}`.
