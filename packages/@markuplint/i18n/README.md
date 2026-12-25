# @markuplint/i18n

[![npm version](https://badge.fury.io/js/%40markuplint%2Fi18n.svg)](https://www.npmjs.com/package/@markuplint/i18n)

## Install

The [`markuplint`](https://www.npmjs.com/package/markuplint) package includes this package.

<details>
<summary>To install it on its own:</summary>

```shell
$ npm install @markuplint/i18n

$ yarn add @markuplint/i18n

```

</details>

## API

```ts
import { translator } from '@markuplint/i18n';

const t = translator({
  locale: 'ja',
  ...require('@markuplint/i18n/locales/ja.json'),
});
```

The `translator` function creates the `t` function.
The `t` function is overloaded and accepts the following kinds of arguments:

### Translate sentence

```ts
type T = (template?: string, ...values: string[]) => string;
```

```ts
const message = t(
  // Template #1
  '{0} is {1:c}',
  // The {0} value of template #1
  t(
    // Template #2
    '{0} of {1}',
    // The {0} value of template #2
    t(
      // Template #3
      'the {0}',
      // The {0} value of template #3
      'value',
    ),
    // The {1} value of template #2
    t(
      // Template #4
      'the "{0*}" {1}',
      // The {0} value of template #4
      'id',
      // The {1} value of template #4
      'attribute',
    ),
  ),
  // The {1} value of template #1
  'duplicated',
);

console.log(message);
// => 属性「id」の値が重複しています
```

#### Placeholder

A placeholder is a number in `{}` in the template string. It is replaced with the argument of that number. The argument is translated if it matches a keyword in the dictionary.

#### Tagged templates syntax

:warning: This is experimental.

```ts
import { taggedTemplateTranslator } from '@markuplint/i18n';

const _ = taggedTemplateTranslator({
  locale: 'ja',
  ...require('path/to/dictionary/ja.json'),
});

const message = _`${
  //
  _`${
    //
    _`the ${'value'}`
  } of ${
    //
    _`the "${'id'}" ${'attribute'}`
  }`
} is ${
  //
  'c:duplicated'
}`;

console.log(message);
// => 属性「id」の値が重複しています
```

### Translate a phrase

```ts
type T = (phrase: string) => string;
```

```ts
const phrase = t('element');

console.log(phrase);
// => 要素
```

### Translate listed phrases

```ts
type T = (phrases: string[], useLastSeparator?: boolean) => string;
```

```ts
const list = t(['element', 'attribute', 'value']);

console.log(list);
// => 「要素」「属性」「値」

/* If locale is "en" */
console.log(list);
// => "element", "attribute", "value"
```

```ts
const list = t(['element', 'attribute', 'value'], true);

console.log(list);
// => 「要素」「属性」「値」

/* If locale is "en" */
console.log(list);
// => "element", "attribute" and "value"
```

The list is joined with the separators of each locale.

| Locale | Separator            | Before Char                | After Char                  | Last Separator                 |
| ------ | -------------------- | -------------------------- | --------------------------- | ------------------------------ |
| **en** | `, ` (comma + space) | `"` (double quote)         | `"` (double quote)          | `and` (space + chars + space ) |
| **ja** | none (empty string)  | `「` (left corner bracket) | `」` (right corner bracket) | none (empty string)            |

### Avoid translation

The `autocomplete` is defined as `オートコンプリート` in the **JA** dictionary.
However, the argument is not translated if its placeholder has an `*` (asterisk).
Use it for code or a proper name.

```ts
const phrase = t('the "{0}" {1}', 'autocomplete', 'attribute');
console.log(phrase);
// => 属性「オートコンプリート」

const phrase = t('the "{0*}" {1}', 'autocomplete', 'attribute');
console.log(phrase);
// => 属性「autocomplete」
```

You can also surround a phrase with `%` (percent signs). Use this in a list.

```ts
const phrase = t('the "{0}" {1}', '%autocomplete%', 'attribute');
console.log(phrase);
// => 属性「autocomplete」

const list = t(['element', '%attribute%', 'value']);
console.log(list);
// => 「要素」「attribute」「値」
```
