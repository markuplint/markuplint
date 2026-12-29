//! Paths as text, as the TypeScript compiler reads them: `/` and `\` both separate, and what a path starts with (`/`, `C:/`,
//! `//server/`, `file:///`) is its root, whatever system this runs on.

use std::borrow::Cow;

pub const NODE_MODULES: &str = "/node_modules/";

pub fn slashes(path: &str) -> Cow<'_, str> {
    if path.contains('\\') {
        Cow::Owned(path.replace('\\', "/"))
    } else {
        Cow::Borrowed(path)
    }
}

/// The length of the root, and whether it is that of a URL.
fn root(path: &str) -> (usize, bool) {
    let bytes = path.as_bytes();
    match bytes {
        [] => return (0, false),
        [first @ (b'/' | b'\\'), rest @ ..] => {
            if rest.first() != Some(first) {
                return (1, false);
            }
            let end = bytes[2..].iter().position(|byte| byte == first);
            return (end.map_or(bytes.len(), |at| at + 3), false);
        }
        [drive, b':', rest @ ..] if drive.is_ascii_alphabetic() => match rest {
            [] => return (2, false),
            [b'/' | b'\\', ..] => return (3, false),
            _ => {}
        },
        _ => {}
    }
    let Some(scheme) = path.find("://") else {
        return (0, false);
    };
    let authority = scheme + 3;
    let Some(authority_end) = path[authority..].find('/').map(|at| at + authority) else {
        return (path.len(), true);
    };
    let is_local = &path[..scheme] == "file" && matches!(&path[authority..authority_end], "" | "localhost");
    if is_local && bytes.get(authority_end + 1).is_some_and(u8::is_ascii_alphabetic) {
        let drive_end = match &bytes[authority_end + 2..] {
            [b':', ..] => Some(authority_end + 3),
            [b'%', b'3', b'a' | b'A', ..] => Some(authority_end + 5),
            _ => None,
        };
        if let Some(end) = drive_end {
            if bytes.get(end) == Some(&b'/') {
                return (end + 1, true);
            }
            if end == bytes.len() {
                return (end, true);
            }
        }
    }
    (authority_end + 1, true)
}

pub fn root_length(path: &str) -> usize {
    root(path).0
}

pub fn is_rooted(path: &str) -> bool {
    let (length, is_url) = root(path);
    length > 0 && !is_url
}

/// Whether a specifier starts with `./` or `../`, or is one of these without the separator.
pub fn is_relative(path: &str) -> bool {
    let rest = path.strip_prefix("..").or_else(|| path.strip_prefix('.'));
    rest.is_some_and(|rest| rest.is_empty() || rest.starts_with(['/', '\\']))
        || path.strip_prefix('.').is_some_and(|rest| rest.starts_with(['/', '\\']))
}

/// Whether a specifier names a file by its place, and not a module.
pub fn names_a_place(specifier: &str) -> bool {
    is_relative(specifier) || is_rooted(specifier)
}

pub fn without_trailing_separator(path: &str) -> &str {
    path.strip_suffix(['/', '\\']).unwrap_or(path)
}

pub fn with_trailing_separator(path: &str) -> String {
    if path.ends_with(['/', '\\']) {
        path.to_owned()
    } else {
        format!("{path}/")
    }
}

pub fn directory(path: &str) -> String {
    let path = slashes(path);
    let root = root_length(&path);
    if root == path.len() {
        return path.into_owned();
    }
    let path = without_trailing_separator(&path);
    path[..root.max(path.rfind('/').unwrap_or(0)).min(path.len())].to_owned()
}

pub fn base_name(path: &str) -> String {
    let path = slashes(path);
    if root_length(&path) == path.len() {
        return String::new();
    }
    let path = without_trailing_separator(&path);
    let start = root_length(path).max(path.rfind('/').map_or(0, |at| at + 1));
    path[start..].to_owned()
}

pub fn combine(base: &str, path: &str) -> String {
    let path = slashes(path);
    if path.is_empty() {
        return slashes(base).into_owned();
    }
    if base.is_empty() || root_length(&path) != 0 {
        return path.into_owned();
    }
    let mut combined = with_trailing_separator(&slashes(base));
    combined.push_str(&path);
    combined
}

/// The root, which can be empty, and the names after it.
pub fn components(path: &str) -> Vec<String> {
    let path = slashes(path);
    let root = root_length(&path);
    let mut parts = vec![path[..root].to_owned()];
    parts.extend(path[root..].split('/').map(ToOwned::to_owned));
    if parts.len() > 1 && parts.last().is_some_and(String::is_empty) {
        parts.pop();
    }
    parts
}

/// [`components`] with `.` and `..` worked out.
pub fn reduced_components(path: &str) -> Vec<String> {
    let mut reduced: Vec<String> = Vec::new();
    for (index, part) in components(path).into_iter().enumerate() {
        if index > 0 {
            if part.is_empty() || part == "." {
                continue;
            }
            if part == ".." {
                if reduced.len() > 1 {
                    if reduced.last().is_some_and(|last| last != "..") {
                        reduced.pop();
                        continue;
                    }
                } else if !reduced[0].is_empty() {
                    continue;
                }
            }
        }
        reduced.push(part);
    }
    reduced
}

pub fn from_components(parts: &[String]) -> String {
    let Some((root, rest)) = parts.split_first() else {
        return String::new();
    };
    let root = if root.is_empty() {
        String::new()
    } else {
        with_trailing_separator(root)
    };
    root + &rest.join("/")
}

/// The path without `.` and `..`, and without a separator at the end.
pub fn absolute(path: &str, base: &str) -> String {
    if root_length(path) == 0 {
        from_components(&reduced_components(&combine(base, path)))
    } else {
        from_components(&reduced_components(path))
    }
}

/// [`absolute`] that keeps a separator at the end.
pub fn normalize(path: &str) -> String {
    let normalized = absolute(path, "");
    if !normalized.is_empty() && path.ends_with(['/', '\\']) {
        with_trailing_separator(&normalized)
    } else {
        normalized
    }
}

pub fn has_extension(path: &str, extension: &str) -> bool {
    path.len() > extension.len() && path.ends_with(extension)
}

pub fn has_one_of(path: &str, extensions: &[&str]) -> bool {
    extensions.iter().any(|extension| has_extension(path, extension))
}

/// The lower case of a file name. The letters that are left as they are have a lower case of another length, or are one.
pub fn lower(path: &str) -> String {
    if path.is_ascii() {
        return path.to_ascii_lowercase();
    }
    path.chars()
        .flat_map(|char| {
            let kept = matches!(char, '\u{130}' | '\u{131}' | '\u{df}').then_some(char);
            let lower = kept.is_none().then(|| char.to_lowercase());
            kept.into_iter().chain(lower.into_iter().flatten())
        })
        .collect()
}

pub fn is_same_name(a: &str, b: &str, is_case_sensitive: bool) -> bool {
    a == b || (!is_case_sensitive && a.to_uppercase() == b.to_uppercase())
}

/// Whether both are the same place.
pub fn is_same_place(a: &str, b: &str, is_case_sensitive: bool) -> bool {
    a == b || {
        let (a, b) = (reduced_components(a), reduced_components(b));
        a.len() == b.len() && is_start_of(&a, &b, is_case_sensitive)
    }
}

/// Whether a path is a directory or is below it.
pub fn contains(directory: &str, path: &str, is_case_sensitive: bool) -> bool {
    directory == path
        || is_start_of(
            &reduced_components(directory),
            &reduced_components(path),
            is_case_sensitive,
        )
}

fn is_start_of(start: &[String], whole: &[String], is_case_sensitive: bool) -> bool {
    start.len() <= whole.len()
        && start
            .iter()
            .zip(whole)
            .enumerate()
            .all(|(index, (a, b))| is_same_name(a, b, index > 0 && is_case_sensitive))
}

/// The way from a directory to a path.
pub fn relative(from: &str, to: &str, is_case_sensitive: bool) -> String {
    let from = reduced_components(from);
    let to = reduced_components(to);
    let shared = from
        .iter()
        .zip(&to)
        .enumerate()
        .take_while(|(index, (a, b))| {
            if is_case_sensitive {
                is_same_name(a, b, *index > 0)
            } else {
                is_same_name(&lower(a), &lower(b), *index > 0)
            }
        })
        .count();
    if shared == 0 {
        return from_components(&to);
    }
    let mut parts = vec![".."; from.len() - shared];
    parts.extend(to[shared..].iter().map(String::as_str));
    parts.join("/")
}

/// What Node.js takes for the root of an absolute path: it has the name of the share too.
pub fn node_root(path: &str) -> usize {
    let bytes = path.as_bytes();
    if !path.starts_with("//") {
        return root_length(path);
    }
    let end_of_name = |start: usize| {
        bytes[start..]
            .iter()
            .position(|byte| *byte == b'/')
            .map(|at| at + start)
    };
    end_of_name(2).map_or(bytes.len(), |server| {
        end_of_name(server + 1).map_or(bytes.len(), |share| share + 1)
    })
}

/// Whether an absolute path is one of Windows, where `\` separates.
pub fn is_of_windows(path: &str) -> bool {
    path.starts_with('\\') || path.starts_with("//") || path.as_bytes().get(1) == Some(&b':')
}

/// `path.resolve()` of Node.js, with `/` in the result.
pub fn node_resolve(directory: &str, path: &str) -> String {
    let is_windows = is_of_windows(directory);
    let directory = slashes(directory);
    let path = if is_windows { slashes(path) } else { Cow::Borrowed(path) };
    let root = &directory[..node_root(&directory)];
    let (root, names) = if is_windows && (path.starts_with("//") || has_drive(&path)) {
        let length = node_root(&path);
        if length > 0 && path[..length].ends_with('/') {
            (path[..length].to_owned(), path[length..].to_owned())
        } else if length > 0 {
            (format!("{}/", &path[..length]), String::new())
        } else if is_same_name(&path[..2], directory.get(..2).unwrap_or_default(), false) {
            (root.to_owned(), format!("{}/{}", &directory[root.len()..], &path[2..]))
        } else {
            (format!("{}/", &path[..2]), path[2..].to_owned())
        }
    } else if path.starts_with('/') {
        (root.to_owned(), path.into_owned())
    } else {
        (root.to_owned(), format!("{}/{path}", &directory[root.len()..]))
    };
    let mut parts: Vec<&str> = Vec::new();
    for name in names.split('/') {
        match name {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            _ => parts.push(name),
        }
    }
    root + &parts.join("/")
}

fn has_drive(path: &str) -> bool {
    matches!(path.as_bytes(), [drive, b':', ..] if drive.is_ascii_alphabetic())
}

/// `path.dirname()` of Node.js for an absolute path with `/`.
pub fn node_directory(path: &str) -> &str {
    let root = node_root(path);
    let end = path.rfind('/').unwrap_or(0);
    &path[..root.max(end).min(path.len())]
}

/// Puts a text in the place of the `*` of a pattern, the first one or all, as `String.prototype.replace()` does: `$$`, `$&`,
/// `` $` `` and `$'` in it stand for something else.
pub fn replace_star(pattern: &str, text: &str, is_first_only: bool) -> String {
    let mut result = String::new();
    let mut rest = 0;
    for (at, _) in pattern.match_indices('*') {
        result.push_str(&pattern[rest..at]);
        rest = at + 1;
        if text.contains('$') {
            let mut chars = text.char_indices();
            while let Some((index, char)) = chars.next() {
                let stands_for = match &text.as_bytes()[index..] {
                    [b'$', b'$', ..] => "$",
                    [b'$', b'&', ..] => "*",
                    [b'$', b'`', ..] => &pattern[..at],
                    [b'$', b'\'', ..] => &pattern[at + 1..],
                    _ => {
                        result.push(char);
                        continue;
                    }
                };
                result.push_str(stands_for);
                chars.next();
            }
        } else {
            result.push_str(text);
        }
        if is_first_only {
            break;
        }
    }
    result.push_str(&pattern[rest..]);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_root_is_told_in_each_form() {
        let lengths = [
            "/a",
            "C:\\a",
            "c:/a",
            "//server/share/a",
            "\\\\server\\share",
            "file:///c:/a",
            "http://x/a",
            "a/b",
            "c:a",
        ]
        .map(root_length);
        assert_eq!(lengths, [1, 3, 3, 9, 9, 11, 9, 0, 0]);
        assert!(is_rooted("C:\\a") && !is_rooted("http://x/a"));
    }

    #[test]
    fn dots_are_worked_out() {
        assert_eq!(normalize("/a/./b/../c/"), "/a/c/");
        assert_eq!(normalize("../a/../../b"), "../../b");
        assert_eq!(normalize("C:\\a\\..\\..\\b"), "C:/b");
        assert_eq!(normalize("//server/share/../../a"), "//server/a");
        assert_eq!(absolute("./src/", "/a"), "/a/src");
        assert_eq!(absolute("/..", ""), "/");
    }

    #[test]
    fn the_directory_of_a_root_is_the_root() {
        assert_eq!(directory("/a"), "/");
        assert_eq!(directory("/"), "/");
        assert_eq!(directory("C:\\a\\b"), "C:/a");
        assert_eq!(directory("C:/a"), "C:/");
        assert_eq!(node_directory("//server/share/a"), "//server/share/");
        assert_eq!(node_directory("//server/share/"), "//server/share/");
        assert_eq!(node_directory("C:/"), "C:/");
    }

    #[test]
    fn a_path_is_resolved_as_by_node() {
        assert_eq!(node_resolve("/a/b", "../c/./d/"), "/a/c/d");
        assert_eq!(node_resolve("/a/b", "./c\\d"), "/a/b/c\\d");
        assert_eq!(node_resolve("C:\\a\\b", "..\\c"), "C:/a/c");
        assert_eq!(node_resolve("C:/a/b", "/c"), "C:/c");
        assert_eq!(node_resolve("C:/a/b", "D:/c"), "D:/c");
        assert_eq!(node_resolve("//server/share/a", "../../../b"), "//server/share/b");
    }

    #[test]
    fn a_way_goes_up_and_down() {
        assert_eq!(relative("/a/b", "/a/c/d", true), "../c/d");
        assert_eq!(relative("/a/b", "/a/b", true), "");
        assert_eq!(relative("/A/b", "/a/b/c", false), "c");
        assert_eq!(relative("C:/a", "D:/b", false), "D:/b");
    }

    #[test]
    fn a_star_is_replaced_as_by_javascript() {
        assert_eq!(replace_star("a/*/*", "x", true), "a/x/*");
        assert_eq!(replace_star("a/*/*", "x", false), "a/x/x");
        assert_eq!(replace_star("a/*/b", "$$-$&-$`-$'-$1", true), "a/$-*-a/-/b-$1/b");
    }

    #[test]
    fn a_specifier_is_relative_by_its_dots() {
        for relative in [".", "..", "./a", "../a", ".\\a"] {
            assert!(is_relative(relative), "{relative}");
        }
        for other in ["", ".a", "..a", "...", "a", "/a"] {
            assert!(!is_relative(other), "{other}");
        }
    }
}
