//! The tag in a comment that says that a declaration is no component.

const TAG: &str = "pretends";

/// Whether a comment is one of documentation (`/** … */`) with `@pretends null`. Of several `@pretends`, the first one says it.
pub fn opts_out(comment: &str) -> bool {
    let Some(text) = comment.strip_prefix("/**").and_then(|text| text.strip_suffix("*/")) else {
        return false;
    };
    let mut is_code = false;
    // What the tag has, when it has been found
    let mut value: Option<String> = None;
    for line in text.lines() {
        let line = line.trim_start().trim_start_matches('*').trim();
        if line.starts_with("```") {
            is_code = !is_code;
        }
        if is_code {
            continue;
        }
        for word in line.split_whitespace() {
            match (&mut value, word.strip_prefix('@')) {
                (Some(_), Some(_)) => return value.as_deref() == Some("null"),
                (Some(value), None) => {
                    if !value.is_empty() {
                        value.push(' ');
                    }
                    value.push_str(word);
                }
                (None, Some(tag)) if tag.eq_ignore_ascii_case(TAG) => value = Some(String::new()),
                (None, _) => {}
            }
        }
    }
    value.as_deref() == Some("null")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_is_the_word_null_alone() {
        for comment in [
            "/** @pretends null */",
            "/**@pretends null*/",
            "/*** @pretends null */",
            "/** @Pretends null */",
            "/** Some text. @pretends null */",
            "/**\n * Some text.\n * @pretends null\n * @param a - b\n */",
            "/**\n@pretends null\n*/",
            "/**\r\n * @pretends null\r\n */",
            "/** @pretends null @pretends div */",
        ] {
            assert!(opts_out(comment), "{comment}");
        }
    }

    #[test]
    fn it_is_not_anything_else() {
        for comment in [
            "/* @pretends null */",
            "// @pretends null",
            "/**/",
            "/** @pretends */",
            "/** @pretends div */",
            "/** @pretends null because */",
            "/**\n * @pretends null\n * because\n */",
            "/** @pretends div\n * @pretends null */",
            "/** @pretends: null */",
            "/** `@pretends null` */",
            "/** a@pretends null */",
            "/**\n * ```\n * @pretends null\n * ```\n */",
        ] {
            assert!(!opts_out(comment), "{comment}");
        }
    }
}
