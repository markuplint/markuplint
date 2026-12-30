use markuplint_module_index::{Language, read, to_json};

fn json(source: &str) -> String {
    to_json(&read(&source.encode_utf16().collect::<Vec<_>>(), Language::Tsx))
}

#[test]
fn an_empty_module() {
    assert_eq!(
        json(""),
        r#"{"isBroken":false,"bindings":[],"exports":{"byName":[],"starReExportSources":[]},"registrations":[],"options":{"names":[],"components":[],"hasMoreComponents":false},"declared":[],"tags":[],"globals":[],"specifiers":[]}"#
    );
}

#[test]
fn every_field() {
    let source = "import A, * as B from './a';
export { c as d } from './b';
export * from './c';
export const E = lazy(() => import('./e'));
export default { components: { 'x-y': A } };
export { A as F };
const G = 1, H = require('./h');";
    let expected = [
        r#"{"isBroken":false,"bindings":["#,
        r#"{"localName":"A","importedName":"default","source":"./a","type":"default"},"#,
        r#"{"localName":"B","importedName":"*","source":"./a","type":"namespace"},"#,
        r#"{"localName":"E","importedName":"default","source":"./e","type":"dynamic"}"#,
        r#"],"exports":{"byName":["#,
        r#"["d",{"kind":"re-export","source":"./b","importedName":"c"}],"#,
        r#"["E",{"kind":"local","localName":"E","wraps":{"kind":"re-export","source":"./e","importedName":"default","viaImport":true}}],"#,
        r#"["default",{"kind":"local","localName":"default"}],"#,
        r#"["F",{"kind":"re-export","source":"./a","importedName":"default","viaImport":true}]"#,
        r#"],"starReExportSources":["./c"]},"#,
        r#""registrations":[{"key":"x-y","name":"A"}],"#,
        r#""options":{"names":[],"components":[{"name":"x-y","source":"./a","importedName":"default"}],"hasMoreComponents":false},"#,
        r#""declared":[{"name":"G"},{"name":"H","source":"./h","importedName":"default"}],"#,
        r#""tags":[],"#,
        r#""globals":[],"#,
        r#""specifiers":["./a","./b","./c","./e"]}"#,
    ];
    assert_eq!(json(source), expected.concat());
}

#[test]
fn a_component_for_all_the_templates() {
    let json = json("import A from './a'; app.component('G', A).component('H', a);");
    let globals = r#""globals":[{"name":"G","source":"./a","importedName":"default"},{"name":"H"}],"#;
    assert!(json.contains(globals), "{json}");
}

#[test]
fn what_is_known_of_a_name() {
    let json = json("import A from './a'; let B = A; const f = ({ C }) => <C />, D = 1, g = ({ D }) => <D />;");
    let declared = r#""declared":[{"name":"B","source":"./a","importedName":"default","isWritable":true},{"name":"f"},{"name":"D"},{"name":"g"}],"tags":[{"name":"C"},{"name":"D","isHidden":true}],"#;
    assert!(json.contains(declared), "{json}");
}

#[test]
fn the_options_of_a_component() {
    let json = json("export default { name: 'A', components: { B: {}, ...more } };");
    let options = r#""options":{"names":["A"],"components":[{"name":"B"}],"hasMoreComponents":true},"#;
    assert!(json.contains(options), "{json}");
}

#[test]
fn a_named_and_a_broken_module() {
    assert!(json("import { a } from './a';").contains(r#""type":"named""#));
    assert!(json("const = ;").starts_with(r#"{"isBroken":true,"#));
}

#[test]
fn characters_that_a_string_of_json_escapes() {
    assert!(json(r#"import '\n"\\\u2028日😀';"#).ends_with("\"specifiers\":[\"\\u000a\\\"\\\\\u{2028}日😀\"]}"));
}

#[test]
fn a_surrogate_without_its_other_half() {
    assert!(json(r"import '\ud83d.vue';").ends_with(r#""specifiers":["\ud83d.vue"]}"#));
    // The unit itself in the source, and not its escape
    let mut source: Vec<u16> = "import '".encode_utf16().collect();
    source.extend([0xdc00, 0x27, 0x3b]);
    assert!(to_json(&read(&source, Language::Tsx)).ends_with(r#""specifiers":["\udc00"]}"#));
}
