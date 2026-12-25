---
id: no-hardcoded-id
description: Warns when the value of the id attribute is hard-coded in a fragment.
---

# `no-hardcoded-id`

Warns when the value of the id attribute is hard-coded in a fragment.

❌ Examples of **incorrect** code for this rule

```jsx
<div id="foo"></div>
```

✅ Examples of **correct** code for this rule

```jsx
const id = uid();
<div id={id}></div>;
```

```jsx
const Component = ({ id }) => <div id={id}></div>;
```
