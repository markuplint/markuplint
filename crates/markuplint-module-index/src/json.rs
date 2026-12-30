use std::fmt::Write as _;

use crate::{
    module::{Binding, BindingType, Component, Declared, ExportEntry, ImportedFrom, Module, Registration, Tag},
    text::Text,
};

/// Writes a module as JSON, with the names of the types of `packages/@markuplint/pretenders`. What does not apply to an
/// entry (`wraps`, `viaImport`) is left out, and `byName` is a list of pairs, which a `Map` is made of.
///
/// A surrogate without its other half is its escape, which `JSON.parse` turns into the surrogate again.
#[must_use]
pub fn to_json(module: &Module) -> String {
    let mut json = String::new();
    json += if module.is_broken {
        r#"{"isBroken":true"#
    } else {
        r#"{"isBroken":false"#
    };
    json += r#","bindings":"#;
    list(&mut json, &module.bindings, binding);
    json += r#","exports":{"byName":"#;
    list(&mut json, &module.exports.by_name, |json, (name, of_name)| {
        json.push('[');
        string(json, name);
        json.push(',');
        entry(json, of_name);
        json.push(']');
    });
    json += r#","starReExportSources":"#;
    list(&mut json, &module.exports.star_re_export_sources, string);
    json += r#"},"registrations":"#;
    list(&mut json, &module.registrations, registration);
    json += r#","options":{"names":"#;
    list(&mut json, &module.options.names, string);
    json += r#","components":"#;
    list(&mut json, &module.options.components, component);
    json += r#","hasMoreComponents":"#;
    json += if module.options.has_more_components {
        "true}"
    } else {
        "false}"
    };
    json += r#","declared":"#;
    list(&mut json, &module.declared, declared);
    json += r#","tags":"#;
    list(&mut json, &module.tags, tag);
    json += r#","globals":"#;
    list(&mut json, &module.globals, component);
    json += r#","specifiers":"#;
    list(&mut json, &module.specifiers, string);
    json.push('}');
    json
}

fn list<T>(json: &mut String, items: &[T], mut write: impl FnMut(&mut String, &T)) {
    json.push('[');
    for (index, item) in items.iter().enumerate() {
        if index > 0 {
            json.push(',');
        }
        write(json, item);
    }
    json.push(']');
}

fn binding(json: &mut String, it: &Binding) {
    *json += r#"{"localName":"#;
    string(json, &it.local_name);
    *json += r#","importedName":"#;
    string(json, &it.imported_name);
    *json += r#","source":"#;
    string(json, &it.source);
    *json += match it.r#type {
        BindingType::Default => r#","type":"default"}"#,
        BindingType::Named => r#","type":"named"}"#,
        BindingType::Namespace => r#","type":"namespace"}"#,
        BindingType::Dynamic => r#","type":"dynamic"}"#,
    };
}

fn entry(json: &mut String, it: &ExportEntry) {
    match it {
        ExportEntry::Local { local_name, wraps } => {
            *json += r#"{"kind":"local","localName":"#;
            string(json, local_name);
            if let Some(wraps) = wraps {
                *json += r#","wraps":"#;
                entry(json, wraps);
            }
        }
        ExportEntry::ReExport(ImportedFrom {
            source,
            imported_name,
            via_import,
        }) => {
            *json += r#"{"kind":"re-export","source":"#;
            string(json, source);
            *json += r#","importedName":"#;
            string(json, imported_name);
            if *via_import {
                *json += r#","viaImport":true"#;
            }
        }
    }
    json.push('}');
}

fn registration(json: &mut String, it: &Registration) {
    *json += r#"{"key":"#;
    string(json, &it.key);
    *json += r#","name":"#;
    string(json, &it.name);
    json.push('}');
}

fn declared(json: &mut String, it: &Declared) {
    marked(json, &it.component, it.is_writable, r#","isWritable":true"#);
}

fn tag(json: &mut String, it: &Tag) {
    marked(json, &it.component, it.is_hidden, r#","isHidden":true"#);
}

fn marked(json: &mut String, it: &Component, is_so: bool, mark: &str) {
    component(json, it);
    if is_so {
        json.pop();
        *json += mark;
        json.push('}');
    }
}

fn component(json: &mut String, it: &Component) {
    *json += r#"{"name":"#;
    string(json, &it.name);
    if let Some((source, imported_name)) = &it.from {
        *json += r#","source":"#;
        string(json, source);
        *json += r#","importedName":"#;
        string(json, imported_name);
    }
    json.push('}');
}

fn string(json: &mut String, text: &Text) {
    json.push('"');
    for ch in char::decode_utf16(text.0.iter().copied()) {
        match ch {
            Ok(ch @ ('"' | '\\')) => json.extend(['\\', ch]),
            Ok(ch) if ch < ' ' => escape(json, ch as u16),
            Ok(ch) => json.push(ch),
            Err(error) => escape(json, error.unpaired_surrogate()),
        }
    }
    json.push('"');
}

fn escape(json: &mut String, unit: u16) {
    // Writing to a string does not fail
    let _ = write!(json, "\\u{unit:04x}");
}
