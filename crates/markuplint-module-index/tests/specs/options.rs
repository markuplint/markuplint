use crate::{Case, check_options};
use markuplint_module_index::Language;

#[test]
fn a_component_names_itself_and_others_by_its_options() {
    check_options(Language::TypeScript, OPTIONS);
}

const OPTIONS: &[Case<'_>] = &[
    (
        "The name is wherever it is written in the options",
        "export default { props: { node: Object }, name: 'Tree', data() { return { name: 'no' } } }",
        &["Tree"],
    ),
    (
        "The options are in a call",
        "export default defineComponent({ components: { Item }, name: 'Tree' })",
        &["Tree", "components.Item"],
    ),
    (
        "They are in a call of Vue 2, or in more than one",
        "export default (Vue as VueConstructor).extend({ name: 'A' }).extend({ name: 'B' })",
        &["A", "B"],
    ),
    (
        "They are in a variable, and so is the name",
        "const NAME = 'Tree'
const options = { name: NAME }
export default options",
        &["Tree"],
    ),
    (
        "They are those of `defineOptions`",
        "defineOptions({ inheritAttrs: false, name: 'Tree' })",
        &["Tree"],
    ),
    (
        "They are those of a class",
        "@Component({ components: { Item: { template: '<p/>' } } }) export default class Tree extends Vue {}",
        &["Tree", "components.Item"],
    ),
    (
        "A name of anything else is none",
        "const route = { name: 'home' }
// export default { name: 'Comment' }
export const other = { name: 'Other' }
export default { data: () => ({ name: 'Data' }) }",
        &[],
    ),
    (
        "A component is registered whatever it is",
        "export default { components: { A: { template: '<p/>' }, 'b-c': () => import('./b.vue'), D: wrap(D), E, F() {} } }",
        &[
            "components.A",
            "components.b-c",
            "components.D",
            "components.E",
            "components.F",
        ],
    ),
    (
        "The components are in variables",
        "const icons = { Icon }
const components = { Item, ...icons }
export default { components }",
        &["components.Item", "components.Icon"],
    ),
    (
        "Some of the keys are not in the source",
        "export default { components: { A, ...all } }",
        &["components.A", "components.?"],
    ),
    (
        "One is computed",
        "export default { components: { [name]: A } }",
        &["components.?"],
    ),
    (
        "None is in the source",
        "import { components } from './all'
export default { components }",
        &["components.?"],
    ),
    (
        "The options have others in them",
        "const base = { name: 'Base', components: { Item } }
export default { ...base, components: { Other } }",
        &["Base", "components.Other", "components.Item"],
    ),
    (
        "What the options have in them is not in the source",
        "import base from './base'
export default { ...base, components: { Other } }",
        &["components.Other", "components.?"],
    ),
    (
        "They are not in the source",
        "import options from './options'
export default defineComponent(options)",
        &["components.?"],
    ),
    (
        "They are those of another module",
        "export { default } from './item'",
        &["components.?"],
    ),
    (
        "A mixin and the component that it extends register components for it, but do not name it",
        "const form = { name: 'Form', components: { Field }, mixins: [{ components: { Label } }] }
const Base = Vue.extend({ name: 'Base', components: { Icon } })
export default { mixins: [form], extends: Base, components: { Item } }",
        &[
            "components.Item",
            "components.Icon",
            "components.Label",
            "components.Field",
        ],
    ),
    (
        "The mixins of another module are not looked at",
        "import form, { all } from './form'
export default { mixins: [form, ...all, make()], extends: form, components: { Item } }",
        &["components.Item"],
    ),
    (
        "A class without a decorator has no options",
        "export default class Tree extends mixins(Base) {}",
        &["Tree"],
    ),
    (
        "Where the options are is not known",
        "const it = make(); it.options = { components: { Item: Item } }; export default it",
        &["components.?"],
    ),
];
