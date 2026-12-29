//! What is read of a script or of the code in a template, given as JSON. It is one function with a number for each question,
//! so that the addon and the module of WebAssembly have no more than that to pass on. The other side of it, with a name
//! and a type for each, is `packages/@markuplint/js-native/src/index.ts`.

use markuplint_module_index as module;
use markuplint_template_code::{self as template, Framework};

/// Answers a question about code. `option` is what the question needs beside the code.
pub fn read_code(question: u32, code: &[u16], option: u32) -> String {
    match question {
        0 => module::to_json(&module::read(
            code,
            match option {
                0 => module::Language::JavaScript,
                1 => module::Language::Tsx,
                _ => module::Language::TypeScript,
            },
        )),
        1 => {
            let language = if option & 1 == 1 {
                template::Language::Jsx
            } else {
                template::Language::TypeScript
            };
            template::read_script(framework_of(option >> 1), code, language).to_json()
        }
        2 => template::read_expression(&pieces_of(code)).to_json(),
        3 => template::nodes_to_json(&template::read_interpolation(framework_of(option), code)),
        _ => template::called_to_json(&template::read_called(code)),
    }
}

fn framework_of(number: u32) -> Framework {
    match number {
        0 => Framework::Vue,
        1 => Framework::Svelte,
        _ => Framework::Astro,
    }
}

/// Several texts in one: each comes after its length, which is in two code units, the lower one first.
pub fn pieces_of(mut text: &[u16]) -> Vec<&[u16]> {
    let mut pieces = vec![];
    while let [low, high, rest @ ..] = text {
        let length = usize::from(*low) | usize::from(*high) << 16;
        let (piece, others) = rest.split_at(length.min(rest.len()));
        pieces.push(piece);
        text = others;
    }
    pieces
}

#[cfg(test)]
mod tests {
    use super::pieces_of;

    #[test]
    fn pieces_come_after_their_lengths() {
        let long = vec![7; 0x1_0002];
        let text = [&[1, 0, 5, 0, 0, 2, 1][..], &long].concat();
        assert_eq!(pieces_of(&text), [&[5][..], &[], &long]);
        assert!(pieces_of(&[]).is_empty());
    }
}
