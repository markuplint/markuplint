use crate::{Case, check_registrations};
use markuplint_module_index::Language;

#[test]
fn extract_vue_options_api_registrations() {
    check_registrations(Language::TypeScript, EXTRACT_VUE_OPTIONS_API_REGISTRATIONS);
}

const EXTRACT_VUE_OPTIONS_API_REGISTRATIONS: &[Case<'_>] = &[
    (
        "is the key the template uses and the name the binding has",
        "export default { components: { Button, Btn: MyButton, 'foo-bar': Foo, Item: defineAsyncComponent(() => import('./Item.vue')) } }",
        &["Button: Button", "Btn: MyButton", "foo-bar: Foo", "Item: Item"],
    ),
    (
        "is nothing without a components object, or for a value that gives no name",
        "",
        &[],
    ),
    (
        "is nothing without a components object, or for a value that gives no name (2)",
        "export default {}",
        &[],
    ),
    (
        "is nothing without a components object, or for a value that gives no name (3)",
        "export default { components: { Foo: 1 } }",
        &[],
    ),
];

#[test]
fn the_components_of_the_options_api_of_a_vue_file() {
    check_registrations(Language::TypeScript, THE_COMPONENTS_OF_THE_OPTIONS_API_OF_A_VUE_FILE);
}

const THE_COMPONENTS_OF_THE_OPTIONS_API_OF_A_VUE_FILE: &[Case<'_>] = &[
    (
        "a binding is registered as its key when that is not its own name",
        "
import Foo from './Foo.vue'
import MyButton from './MyButton.vue'
import Card from './Card.vue'
export default { components: { 'foo-bar': Foo, Btn: MyButton, Card } }
",
        &["foo-bar: Foo", "Btn: MyButton", "Card: Card"],
    ),
    (
        "a tag is resolved by the key it is registered under, as Vue does",
        "
import Foo from './Foo.vue'
import MyButton from './MyButton.vue'
import Card from './Card.vue'
export default { components: { 'foo-bar': Foo, Btn: MyButton, Card } }
",
        &["foo-bar: Foo", "Btn: MyButton", "Card: Card"],
    ),
    (
        "a selector is resolved by the key too",
        "
import Foo from './Foo.vue'
import MyButton from './MyButton.vue'
import Card from './Card.vue'
export default { components: { 'foo-bar': Foo, Btn: MyButton, Card } }
",
        &["foo-bar: Foo", "Btn: MyButton", "Card: Card"],
    ),
];

#[test]
fn extract_vue_options_api_components() {
    check_registrations(Language::TypeScript, EXTRACT_VUE_OPTIONS_API_COMPONENTS);
}

const EXTRACT_VUE_OPTIONS_API_COMPONENTS: &[Case<'_>] = &[
    (
        "extracts shorthand component names",
        "
import Button from './Button.vue'
import Card from './Card.vue'
export default {
  components: { Button, Card }
}",
        &["Button: Button", "Card: Card"],
    ),
    (
        "extracts aliased component names (value is the import)",
        "
import MyBtn from './Button.vue'
export default {
  components: { Btn: MyBtn, Card }
}",
        &["Btn: MyBtn", "Card: Card"],
    ),
    (
        "handles multiline component registration",
        "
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
}",
        &["Button: Button", "Card: Card", "Input: Input"],
    ),
    (
        "returns empty array when no components property",
        "
export default {
  data() { return {} }
}",
        &[],
    ),
    ("returns empty array for empty source", "", &[]),
    (
        "works inside defineComponent wrapper",
        "
import { defineComponent } from 'vue'
import Button from './Button.vue'
export default defineComponent({
  components: { Button }
})",
        &["Button: Button"],
    ),
    (
        "works with defineComponent and multiple components",
        "
import { defineComponent } from 'vue'
import Button from './Button.vue'
import Card from './Card.vue'
export default defineComponent({
  components: {
    Button,
    MyCard: Card,
  },
  setup() { return {} }
})",
        &["Button: Button", "MyCard: Card"],
    ),
    (
        "extracts the key of a component loaded with defineAsyncComponent",
        "
export default {
  components: {
    Item: defineAsyncComponent(() => import('./Item.vue')),
    Other: defineAsyncComponent({ loader: () => import('./Other.vue'), delay: 200 }),
    Card
  }
}",
        &["Item: Item", "Other: Other", "Card: Card"],
    ),
    (
        "gives no name for a value that is neither an identifier nor loads a module",
        "
export default {
  components: { A: markRaw(Foo), B: () => 1, C: Ns.C, D }
}",
        &["D: D"],
    ),
    (
        "skips a spread and a method, and gives no name for a call that loads no module",
        "
export default {
  components: { ...mixin, render() {}, Btn: markRaw(MyButton), Card }
}",
        &["Card: Card"],
    ),
    (
        "keeps entries after a value that holds braces",
        "
export default {
  components: { A: wrap({ loader: () => import('./A.vue') }), B }
}",
        &["A: A", "B: B"],
    ),
    (
        "reads the first components registration, and not a property of another name",
        "
const other = { subcomponents: { X } }
export default { components: { Button }, nested: { components: { Y } } }",
        &["Button: Button"],
    ),
];

#[test]
fn a_registration_that_the_component_has_another_one_for_is_none() {
    check_registrations(
        Language::TypeScript,
        &[
            (
                "Its own is before that of a mixin",
                "const mixin = { components: { A: B, C: B } }
export default { mixins: [mixin], components: { A: D } }",
                &["C: B"],
            ),
            (
                "A later one of what is spread",
                "export default { components: { A: B, C: B, ...{ A: D } } }",
                &["C: B"],
            ),
            (
                "It is after what is spread",
                "const base = { A: B }
export default { components: { ...base, A: D } }",
                &["A: D"],
            ),
        ],
    );
}
