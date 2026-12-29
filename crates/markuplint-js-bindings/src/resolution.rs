//! The questions about what an import names. The other side is `packages/@markuplint/js-native/src/index.ts`.

use markuplint_module_resolver::{FileSystem, Resolver};
use serde_json::json;

use crate::code::pieces_of;

/// Answers a question about an import, which is the file that has it and what it names.
pub fn resolve(resolver: &Resolver, files: &dyn FileSystem, question: u32, import: &[u16]) -> String {
    let pieces = pieces_of(import);
    let text = |index: usize| pieces.get(index).map(|piece| String::from_utf16_lossy(piece));
    let (importer, specifier) = (text(0).unwrap_or_default(), text(1).unwrap_or_default());
    if question == 0 {
        let found = resolver.resolve(files, &importer, &specifier);
        json!({ "file": found.file, "configs": found.configs }).to_string()
    } else {
        let found = resolver.is_package_specifier(files, &importer, &specifier);
        json!({ "isPackage": found.is_package, "configs": found.configs }).to_string()
    }
}
