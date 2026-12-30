//! The same on the file system of the machine, whose answers the other tests make up.

use std::fs;
use std::path::PathBuf;

use markuplint_module_resolver::{FileSystem, Resolver};

struct Disk;

impl FileSystem for Disk {
    fn replace(&self, _: &str, _: &str, _: &str, _: &str) -> Option<String> {
        None
    }

    fn is_file(&self, path: &str) -> bool {
        fs::metadata(path).is_ok_and(|file| file.is_file())
    }

    fn is_directory(&self, path: &str) -> bool {
        fs::metadata(path).is_ok_and(|file| file.is_dir())
    }

    fn read_file(&self, path: &str) -> Option<String> {
        fs::read_to_string(path).ok()
    }

    fn real_path(&self, path: &str) -> Option<String> {
        let real = fs::canonicalize(path).ok()?;
        Some(real.to_string_lossy().trim_start_matches(r"\\?\").to_owned())
    }

    fn is_case_sensitive(&self) -> bool {
        cfg!(target_os = "linux")
    }
}

/// A folder that is removed at the end of the test.
struct Folder(PathBuf);

impl Folder {
    fn new() -> Self {
        let folder = std::env::temp_dir().join(format!("markuplint-module-resolver-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        Self(folder)
    }

    fn write(&self, path: &str, text: &str) -> String {
        let path = self.0.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, text).unwrap();
        path.to_string_lossy().into_owned()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn a_project_on_the_disk_is_known() {
    let folder = Folder::new();
    folder.write(
        "tsconfig.json",
        r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
    );
    folder.write(
        "tsconfig.app.json",
        r#"{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } }, "include": ["src"] }"#,
    );
    let button = folder.write("src/Button.vue", "").replace('\\', "/");
    folder.write("node_modules/p/index.d.ts", "");
    let importer = folder.write("src/pages/Page.tsx", "");
    let resolver = Resolver::new();
    let resolve = |specifier| resolver.resolve(&Disk, &importer, specifier).file;
    assert_eq!(resolve("@/Button"), Some(button.clone()));
    assert_eq!(resolve("../Button"), Some(button));
    assert!(resolve("p").is_some_and(|file| file.ends_with("/node_modules/p/index.d.ts")));
    assert_eq!(resolve("q"), None);
}
