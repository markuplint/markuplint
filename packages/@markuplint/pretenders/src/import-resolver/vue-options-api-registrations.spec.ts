import { describe, expect, test } from 'vitest';

import { SourceFile } from '../source-file.js';

import { analyzeImports, resolveComponentImport, resolveSelectorImport } from './index.js';

/** The `components` of a script, each as the key of the template and the name of the binding. */
function registrationsOf(script: string) {
	return new SourceFile('script.ts', script).module.registrations;
}

describe('a component that is registered', () => {
	test('is the key the template uses and the name the binding has', () => {
		expect(
			registrationsOf(
				`export default { components: { Button, Btn: MyButton, 'foo-bar': Foo, Item: defineAsyncComponent(() => import('./Item.vue')) } }`,
			),
		).toStrictEqual([
			{ key: 'Button', name: 'Button' },
			{ key: 'Btn', name: 'MyButton' },
			{ key: 'foo-bar', name: 'Foo' },
			{ key: 'Item', name: 'Item' },
		]);
	});

	test('is nothing without a components object, or for a value that gives no name', () => {
		expect(registrationsOf('')).toStrictEqual([]);
		expect(registrationsOf('export default {}')).toStrictEqual([]);
		expect(registrationsOf('export default { components: { Foo: 1 } }')).toStrictEqual([]);
	});
});

describe('the names of the bindings that are registered', () => {
	const namesOf = (script: string) => registrationsOf(script).map(({ name }) => name);

	test('extracts shorthand component names', () => {
		const source = `
import Button from './Button.vue'
import Card from './Card.vue'
export default {
  components: { Button, Card }
}`;
		const result = namesOf(source);
		expect(result).toStrictEqual(['Button', 'Card']);
	});

	test('extracts aliased component names (value is the import)', () => {
		const source = `
import MyBtn from './Button.vue'
export default {
  components: { Btn: MyBtn, Card }
}`;
		const result = namesOf(source);
		expect(result).toStrictEqual(['MyBtn', 'Card']);
	});

	test('handles multiline component registration', () => {
		const source = `
import Button from './Button.vue'
import Card from './Card.vue'
import Input from './Input.vue'
export default {
  components: {
    Button,
    Card,
    Input,
  },
  data() { return {} }
}`;
		const result = namesOf(source);
		expect(result).toStrictEqual(['Button', 'Card', 'Input']);
	});

	test('returns empty array when no components property', () => {
		const source = `
export default {
  data() { return {} }
}`;
		const result = namesOf(source);
		expect(result).toStrictEqual([]);
	});

	test('returns empty array for empty source', () => {
		const result = namesOf('');
		expect(result).toStrictEqual([]);
	});

	test('works inside defineComponent wrapper', () => {
		const source = `
import { defineComponent } from 'vue'
import Button from './Button.vue'
export default defineComponent({
  components: { Button }
})`;
		const result = namesOf(source);
		expect(result).toStrictEqual(['Button']);
	});

	test('works with defineComponent and multiple components', () => {
		const source = `
import { defineComponent } from 'vue'
import Button from './Button.vue'
import Card from './Card.vue'
export default defineComponent({
  components: {
    Button,
    MyCard: Card,
  },
  setup() { return {} }
})`;
		const result = namesOf(source);
		expect(result).toStrictEqual(['Button', 'Card']);
	});

	test('extracts the key of a component loaded with defineAsyncComponent', () => {
		const source = `
export default {
  components: {
    Item: defineAsyncComponent(() => import('./Item.vue')),
    Other: defineAsyncComponent({ loader: () => import('./Other.vue'), delay: 200 }),
    Card
  }
}`;
		expect(namesOf(source)).toStrictEqual(['Item', 'Other', 'Card']);
	});

	test('gives no name for a value that is neither an identifier nor loads a module', () => {
		const source = `
export default {
  components: { A: markRaw(Foo), B: () => 1, C: Ns.C, D }
}`;
		expect(namesOf(source)).toStrictEqual(['D']);
	});

	test('skips a spread and a method, and gives no name for a call that loads no module', () => {
		const source = `
export default {
  components: { ...mixin, render() {}, Btn: markRaw(MyButton), Card }
}`;
		expect(namesOf(source)).toStrictEqual(['Card']);
	});

	test('keeps entries after a value that holds braces', () => {
		const source = `
export default {
  components: { A: wrap({ loader: () => import('./A.vue') }), B }
}`;
		expect(namesOf(source)).toStrictEqual(['A', 'B']);
	});

	test('reads the first components registration, and not a property of another name', () => {
		const source = `
const other = { subcomponents: { X } }
export default { components: { Button }, nested: { components: { Y } } }`;
		expect(namesOf(source)).toStrictEqual(['Button']);
	});
});

describe('the components of the Options API of a Vue file', () => {
	const source = `<script>
import Foo from './Foo.vue'
import MyButton from './MyButton.vue'
import Card from './Card.vue'
export default { components: { 'foo-bar': Foo, Btn: MyButton, Card } }
</script>`;

	test('a binding is registered as its key when that is not its own name', async () => {
		const result = await analyzeImports('App.vue', source);

		expect(result!.bindings).toStrictEqual([
			{
				localName: 'Foo',
				importedName: 'default',
				source: './Foo.vue',
				type: 'default',
				registeredAs: 'foo-bar',
			},
			{
				localName: 'MyButton',
				importedName: 'default',
				source: './MyButton.vue',
				type: 'default',
				registeredAs: 'Btn',
			},
			{ localName: 'Card', importedName: 'default', source: './Card.vue', type: 'default' },
		]);
	});

	test('a tag is resolved by the key it is registered under, as Vue does', async () => {
		const { bindings } = (await analyzeImports('App.vue', source))!;

		expect(resolveComponentImport('foo-bar', bindings, 'App.vue')).toBe(bindings[0]);
		expect(resolveComponentImport('fooBar', bindings, 'App.vue')).toBeUndefined();
		expect(resolveComponentImport('Btn', bindings, 'App.vue')).toBe(bindings[1]);
		expect(resolveComponentImport('Card', bindings, 'App.vue')).toBe(bindings[2]);
		// Registered as `Btn`, not as the name it is imported under
		expect(resolveComponentImport('MyButton', bindings, 'App.vue')).toBeUndefined();
		expect(resolveComponentImport('Foo', bindings, 'App.vue')).toBeUndefined();
	});

	test('a selector is resolved by the key too', async () => {
		const { bindings } = (await analyzeImports('App.vue', source))!;

		expect(resolveSelectorImport('FooBar', bindings, 'App.vue')).toBe(bindings[0]);
		expect(resolveSelectorImport('Btn', bindings, 'App.vue')).toBe(bindings[1]);
	});
});
