use crate::{Case, check_declared, check_tags};
use markuplint_module_index::Language;

#[test]
fn a_name_at_the_top_of_a_script_is_declared() {
    check_declared(Language::TypeScript, AT_THE_TOP);
}

const AT_THE_TOP: &[Case<'_>] = &[
    (
        "What it is is not known",
        "const A = () => h('li'), B = 'li', C = isOn ? X : Y, D = wrap(X)
function E() {}
class F {}
enum G {}
let H
let { I, J: K, ...L } = props, [M] = list",
        &[
            "A: ?", "B: ?", "C: ?", "D: ?", "E: ?", "F: ?", "G: ?", "H: ?", "I: ?", "K: ?", "L: ?", "M: ?",
        ],
    ),
    (
        "Neither an import nor a type is",
        "import A from './a'
import type { B } from './b'
type C = string
interface D {}",
        &[],
    ),
    (
        "A name in a function is not seen by a template",
        "function A() { const B = 1; return C => C }",
        &["A: ?"],
    ),
    (
        "One that a dynamic import gives is a binding",
        "const A = lazy(() => import('./a')), B = await import('./b')",
        &[],
    ),
    (
        "It is required",
        "const A = require('./A.vue').default, B = require('./B.vue'), { C, D: E, default: F } = require('./c')
import G = require('./G')
export import H = require(`./H`)
const I = require(path), J = require('./j')(X)",
        &[
            "A: default of ./A.vue",
            "B: default of ./B.vue",
            "C: C of ./c",
            "E: D of ./c",
            "F: default of ./c",
            "G: default of ./G",
            "I: ?",
            "J: ?",
        ],
    ),
    (
        "It is another name for an import",
        "import X, * as ui from './ui'
const A = X, B = ui.B, { C } = ui, D = B, E = X as Component, F = ui, G = X.G",
        &[
            "A: default of ./ui",
            "B: B of ./ui",
            "C: C of ./ui",
            "D: B of ./ui",
            "E: default of ./ui",
            "F: ?",
            "G: ?",
        ],
    ),
    (
        "It can be something else later, or by default",
        "import * as ui from './ui'
let A = ui.A
A = ui.B
const { B = A } = ui
let C = ui.C",
        &["A: ?", "B: ?", "C: C of ./ui (writable)"],
    ),
    (
        "A function that loads a component is none itself",
        "const load = () => import('./a')",
        &["load: ?"],
    ),
    ("Variables that are each other", "const A = B, B = A", &["A: ?", "B: ?"]),
    (
        "A prop of a component of Svelte 4",
        "import A, * as ui from './ui'
export let B = A, C = ui.C
export const D = A",
        &[
            "B: default of ./ui (writable)",
            "C: C of ./ui (writable)",
            "D: default of ./ui",
        ],
    ),
    (
        "A statement of Svelte 4 declares it, once",
        "let kind
$: Icon = icons[kind]
$: Icon = other
$: kind = 1
$: { Inner = 1 }
other: Label = 1",
        &["kind: ?", "Icon: ?"],
    ),
    (
        "A statement of Svelte 4 declares each name of a pattern",
        "$: ({ A, b: B, c: { C = 1 }, d: D = 2, e: x.y, ...E } = item)
$: [F, , [G] = [], ...H] = list",
        &["A: ?", "B: ?", "C: ?", "D: ?", "E: ?", "F: ?", "G: ?", "H: ?"],
    ),
];

#[test]
fn what_a_function_declares_is_not_at_the_top() {
    check_declared(
        Language::Tsx,
        &[(
            "The tags of JSX say nothing of it",
            "import * as ui from './ui'
const A = ui.A, B = ({ A, C }) => <A><C /></A>",
            &["A: A of ./ui", "B: ?"],
        )],
    );
}

#[test]
fn a_tag_of_jsx_is_what_its_scope_says() {
    check_tags(Language::Tsx, OF_TAGS);
}

const OF_TAGS: &[Case<'_>] = &[
    (
        "A parameter, whatever it is called outside, and a variable of a function",
        "export default ({ Icon, as: Tag = 'p' }) => { const Item = icons.a; return <Tag><Icon /><Item /></Tag> }",
        &["Icon: ?", "Tag: ?", "Item: ?"],
    ),
    (
        "It leads to an import",
        "import * as ui from './ui'
export function A() { const Item = ui.Item; return <Item /> }",
        &["Item: Item of ./ui"],
    ),
    (
        "It is what the top has, or nothing that the file has, or no tag",
        "import Item from './item'
const Own = 1
export function A({ B }) { return <Item><Own /><Other />{B}</Item> }",
        &[],
    ),
    (
        "Two functions have one name for two things",
        "import * as ui from './ui'
const a = () => { const Item = ui.Item; return <Item /> }
const b = () => { const Item = ui.Other; return <Item /> }
const c = () => { const Same = ui.Same; return <Same /> }
const d = () => { const { Same } = ui; return <Same /> }",
        &["Item: ? (hidden)", "Same: Same of ./ui (hidden)"],
    ),
    (
        "The one at the top is not the one of the tag, or not of each",
        "import * as ui from './ui'
const Item = ui.Item, Each = ui.Each
const a = ({ Item }) => <Item />, b = ({ Each }) => <Each />, c = () => <Each />",
        &["Item: ? (hidden)", "Each: ? (hidden)"],
    ),
    (
        "Only another variable can be a component that is taken for it",
        "function a() { const A = () => 1; return <A /> }
const b = ({ A }) => 1, c = A => 1
function d() { const B = () => 1; return <B /> }
function e() { function B() {} }
function f() { type C = 1; const C = () => 1; return <C /> }
function g() { type C = 2 }",
        &["A: ?", "B: ? (hidden)", "C: ?"],
    ),
    (
        "It hides an import, for all of the tags or for one",
        "import * as ui from './ui'
import A, { B, C, D } from './a'
const a = ({ A }) => <A />, b = ({ B }) => <B />, c = () => <B />
const d = () => { const C = ui.C; return <C /> }
const e = ({ D }) => <p>{D}</p>, f = () => <D />",
        &["A: ? (hidden)", "B: ? (hidden)", "C: C of ./ui (hidden)"],
    ),
    (
        "It hides what a dynamic import gives, or is that itself",
        "const A = lazy(() => import('./a')), B = lazy(() => import('./b'))
const a = ({ A }) => <A />, b = () => <B />
const c = () => { const C = lazy(() => import('./c')); return <C /> }",
        &["A: ? (hidden)"],
    ),
];
