use crate::{Case, check_options, check_registered};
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

#[test]
fn what_is_registered_is_followed_to_its_import() {
    check_registered(Language::TypeScript, REGISTERED);
}

const REGISTERED: &[Case<'_>] = &[
    (
        "It is imported",
        "import A from './A.vue'
import * as ui from './ui'
import { B as Other } from './b'
export default { components: { A, b: Other, C: ui.C, D: ui } }",
        &["A: default of ./A.vue", "b: B of ./b", "C: C of ./ui", "D: ?"],
    ),
    (
        "It is loaded when it is needed",
        "const C = () => import('./C.vue')
export default { components: {
A: () => import('./A.vue'),
B: defineAsyncComponent(() => import('./ui').then(m => m.B)),
C,
D() { return import('./D.vue') },
E: resolve => require(['./E.vue'], resolve),
F: () => ({ component: import('./F.vue') }),
} }",
        &[
            "A: default of ./A.vue",
            "B: B of ./ui",
            "C: default of ./C.vue",
            "D: ?",
            "E: ?",
            "F: ?",
        ],
    ),
    (
        "It is required",
        "const A = require('./A.vue').default
export default { components: { A, B: require('./B.vue'), C: require('./ui').C, D: require(path) } }",
        &["A: default of ./A.vue", "B: default of ./B.vue", "C: C of ./ui", "D: ?"],
    ),
    (
        "It is written in the file, or is what a function returns",
        "import Base from './Base.vue'
export default { components: { A: { template: '<p/>' }, B: wrap(Base), C: isOn ? Base : null } }",
        &["A: ?", "B: ?", "C: ?"],
    ),
    (
        "It is in what is spread, and in a mixin",
        "import A from './A.vue'
const mixin = { components: { A } }
export default { components: { ...{ B: A } }, mixins: [mixin] }",
        &["A: default of ./A.vue", "B: default of ./A.vue"],
    ),
    (
        "The component has another one than a mixin, wherever they are written",
        "import A from './A.vue'
const mixin = { components: { A: {}, B: A, C: A } }
export default { mixins: [mixin], components: { A, B: {} }, extends: mixin }",
        &["A: default of ./A.vue", "B: ?", "C: default of ./A.vue"],
    ),
    (
        "The last one with the name in the object is the component",
        "import A from './A.vue'
const base = { A, B: {}, C: A }
export default { components: { A: {}, ...base, B: A, ...{ C: {} } } }",
        &["A: default of ./A.vue", "B: default of ./A.vue", "C: ?"],
    ),
    (
        "Two mixins have one name for two things, or for one",
        "import A from './A.vue'
const a = { components: { A, B: A } }, b = { components: { A, B: {} } }
export default { mixins: [a, b] }",
        &["A: default of ./A.vue", "B: ?"],
    ),
    (
        "A registry that is spread in itself",
        "const a = { A: {}, ...a }
export default { components: a }",
        &["A: ?"],
    ),
];
