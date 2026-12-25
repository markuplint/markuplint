---
id: placeholder-label-option
description: Warns when a select element needs a placeholder label option and doesn't have one.
---

# `placeholder-label-option`

Warns when a `select` element needs a **placeholder label option** and doesn't have one.

> If a select element has a required attribute specified, and has a display size of 1; and if the value of the first option element in the select element's list of options (if any) is the empty string, and that option element does not have an ancestor optgroup in between itself and the select element, then that option is the select element's placeholder label option.
>
> If a select element has a required attribute specified, does not have a multiple attribute specified, and has a display size of 1, then the select element must have a placeholder label option.

Cite: [HTML Living Standard 4.10.7 The select element](https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element:~:text=If%20a%20select%20element%20has,a%20placeholder%20label%20option.)

The rule reports nothing when it can't be determined from the source which `option` comes first: an expression (`{options}`), a `slot`, or a component without a matching [pretender](/docs/guides/beyond-html#pretenders) comes before it. When the first `option` depends on a condition (`{#if}`, `v-if`, `{a ? … : …}`, or `<% if %>` in a [template language](/docs/guides/beyond-html#branches)), the rule reports only if none of the possible first options is a placeholder label option. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

<!-- prettier-ignore-end -->

❌ Examples of **incorrect** code for this rule

```html
<!-- Invalid: first option element's value is not empty -->
<select required>
  <option value="placeholder">Placeholder</option>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>

<select required size="1">
  <option value="placeholder">Placeholder</option>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>

<!-- Invalid: first option element has an optgroup ancestor -->
<select required>
  <optgroup label="Group">
    <option value="">Placeholder</option>
  </optgroup>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>

<!-- Invalid: first option element has no value attribute, so its text is its value -->
<select required>
  <option>Choose</option>
  <option>Option 1</option>
</select>

<!-- Invalid: no option element -->
<select required></select>
```

✅ Examples of **correct** code for this rule

```html
<!-- Valid: Has placeholder label option -->
<select required>
  <option value="">Placeholder</option>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>

<!-- Valid: the first option element has no value attribute and no text, so its value is the empty string -->
<select required>
  <option></option>
  <option value="option1">Option 1</option>
</select>

<!-- Valid: Doesn't have placeholder label option but has multiple attribute -->
<select required multiple>
  <option value="placeholder">Placeholder</option>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>

<!-- Valid: Doesn't have placeholder label option but has size greater than 1 -->
<select required size="2">
  <option value="placeholder">Placeholder</option>
  <option value="option1">Option 1</option>
  <option value="option2">Option 2</option>
</select>
```
