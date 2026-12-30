use crate::{Case, check_globals};
use markuplint_module_index::Language;

#[test]
fn a_component_is_registered_by_a_call_of_component() {
    check_globals(Language::TypeScript, CALLS);
}

const CALLS: &[Case<'_>] = &[
    (
        "The component is an import, by whatever name",
        "import Item from './Item.vue'
import { Card as C } from './ui'
import * as UI from './ui'
app.component('Item', Item)
app.component('BaseCard', C)
app.component('base-btn', UI.Btn)",
        &[
            "Item: default of ./Item.vue",
            "BaseCard: Card of ./ui",
            "base-btn: Btn of ./ui",
        ],
    ),
    (
        "It is loaded when it is needed",
        "app.component('A', defineAsyncComponent(() => import('./A.vue')))
app.component('B', defineAsyncComponent({ loader: () => import('./B.vue'), delay: 200 }))
app.component('C', defineAsyncComponent(() => import('./ui').then(m => m.C)))
const D = defineAsyncComponent(() => import('./D.vue'))
app.component('D', D)",
        &[
            "A: default of ./A.vue",
            "B: default of ./B.vue",
            "C: C of ./ui",
            "D: default of ./D.vue",
        ],
    ),
    (
        "The calls are in a chain, which is in the order of the source",
        "import A from './A.vue'
import B from './B.vue'
createApp(App).use(router).component('A', A).component('B', B).mount('#app')",
        &["A: default of ./A.vue", "B: default of ./B.vue"],
    ),
    (
        "A plugin is given the app",
        "import A from './A.vue'
export default { install(vue: App) { vue.component('A', A) } }
export const install = (app) => { app?.component('B', A as any) }",
        &["A: default of ./A.vue", "B: default of ./A.vue"],
    ),
    (
        "The name is a constant",
        "import A from './A.vue'
const NAME = 'ItemA'
const other = NAME
app.component(NAME, A)
app.component(`ItemB`, A)
app.component(other as string, A)",
        &[
            "ItemA: default of ./A.vue",
            "ItemB: default of ./A.vue",
            "ItemA: default of ./A.vue",
        ],
    ),
    (
        "What the component is, is not known",
        "import A from './A.vue'
let B = A
B = other
app.component('A', withInstall(A))
app.component('B', B)
app.component('C', { template: '<div />' })
app.component('D', defineComponent({ setup() {} }))
app.component('E', unknown)
app.component('F', () => h('div'))
app.component('G', A.Item)
app.component('H', ...rest)",
        &["A: ?", "B: ?", "C: ?", "D: ?", "E: ?", "F: ?", "G: ?", "H: ?"],
    ),
    (
        "The name is not in the source, or there is nothing to register",
        "import A from './A.vue'
for (const [name, it] of Object.entries(all)) app.component(name, it)
app.component(A.name, A)
app.component(`Base${name}`, A)
app.component('A')
component('A', A)
app.directive('A', A)
let name = 'A'
name = 'B'
app.component(name, A)",
        &[],
    ),
    (
        "A parameter hides the import",
        "import A from './A.vue'
list.forEach(A => app.component('A', A))",
        &["A: ?"],
    ),
    (
        "Variables that hold one another",
        "const a = b, b = a
app.component('A', a)
app.component(a, b)",
        &["A: ?"],
    ),
];

#[test]
fn a_component_of_vue_2() {
    check_globals(Language::JavaScript, VUE_2);
}

const VUE_2: &[Case<'_>] = &[(
    "Its module is one of CommonJS, or loaded by a function",
    "const B = require('./B.vue').default
Vue.component('example-component', require('./components/ExampleComponent.vue').default);
Vue.component('whole', require('./Whole.vue'))
Vue.component('b', B)
Vue.component('c', () => import('./C.vue'))
Vue.component('d', () => import(/* webpackChunkName: 'd' */ './D').then(m => m.D))
Vue.component('e', async () => (await import('./E.vue')).default)
Vue.component('f', (await import('./F.vue')).default)",
    &[
        "example-component: default of ./components/ExampleComponent.vue",
        "whole: * of ./Whole.vue",
        "b: default of ./B.vue",
        "c: default of ./C.vue",
        "d: D of ./D",
        "e: ?",
        "f: default of ./F.vue",
    ],
)];

#[test]
fn a_component_is_declared_for_the_type_checker() {
    check_globals(Language::TypeScript, DECLARATIONS);
}

const DECLARATIONS: &[Case<'_>] = &[
    (
        "unplugin-vue-components",
        "export {}
declare module 'vue' {
  export interface GlobalComponents {
    BaseBtn: typeof import('./src/components/BaseBtn.vue')['default']
    'base-card': typeof import('./src/components/BaseCard.vue')['default']
    RouterLink: typeof import('vue-router')['RouterLink']
  }
  export interface GlobalDirectives { vLoading: typeof import('./loading')['default'] }
}
declare global {
  const BaseBtn: typeof import('./src/components/BaseBtn.vue')['default']
}",
        &[
            "BaseBtn: default of ./src/components/BaseBtn.vue",
            "base-card: default of ./src/components/BaseCard.vue",
            "RouterLink: RouterLink of vue-router",
        ],
    ),
    (
        "Nuxt",
        "import type { DefineComponent } from 'vue'
type LazyComponent<T> = DefineComponent<{}, {}, {}> & T
interface _GlobalComponents {
  'Btn': typeof import(\"../../components/Btn.vue\").default
  'LazyBtn': LazyComponent<typeof import(\"../../components/Btn.vue\")['default']>
  'Page': typeof import('../components').LazyPage
}
declare module 'vue' {
  export interface GlobalComponents extends _GlobalComponents { }
}
export const Btn: typeof import(\"../components/Btn.vue\")['default']
export {}",
        &[
            "Btn: default of ../../components/Btn.vue",
            "LazyBtn: default of ../../components/Btn.vue",
            "Page: LazyPage of ../components",
        ],
    ),
    (
        "By hand",
        "import Btn from './Btn.vue'
import type Card from './Card.vue'
import type * as UI from './ui'
declare module '@vue/runtime-core' {
  interface GlobalComponents {
    Btn: typeof Btn
    Card: typeof Card
    Item: (typeof UI)['Item']
    Icon: typeof UI.Icon
    Other: DefineComponent<{ a: string }>
    Any: any
    Untyped
    method(): void
    [key: string]: unknown
  }
}",
        &[
            "Btn: default of ./Btn.vue",
            "Card: default of ./Card.vue",
            "Item: Item of ./ui",
            "Icon: Icon of ./ui",
            "Other: ?",
            "Any: ?",
            "Untyped: ?",
        ],
    ),
    (
        "Interfaces that extend one another",
        "interface A extends GlobalComponents { A: any }
interface GlobalComponents extends A, UI.B { B: any }",
        &["A: ?", "B: ?"],
    ),
];
