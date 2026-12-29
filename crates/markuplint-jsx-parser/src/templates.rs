//! The tagged template literals of a source, which is TypeScript or JavaScript without JSX. What is in them is for
//! `@markuplint/tagged-template-literal-parser` to read.

use markuplint_utf16::Utf16Index;
use oxc_allocator::Allocator;
use oxc_ast::ast::{Expression, TaggedTemplateExpression};
use oxc_ast_visit::{Visit, walk};

use crate::{
    parse::{Language, parse, with_stack_for},
    syntax_error::SyntaxError,
    to_utf8,
    tree::Span,
};

/// A template literal with a tag that has a name. Every offset is in UTF-16 code units.
#[derive(Debug, PartialEq, Eq)]
pub struct TaggedTemplate {
    /// That of the variable, or of the member: `html` for `html`, `a.html` and `a[html]`.
    pub name: String,
    /// What is between the backticks.
    pub content: Span,
    /// Each `${a}`, with its `${` and its `}`.
    pub expressions: Vec<Span>,
}

/// Finds the tagged template literals of a source, in the order that they start in. One that is in another comes after it.
///
/// # Errors
///
/// When the source has a syntax error, the first one. Its offset is in UTF-16 code units too.
pub fn read(source: &[u16]) -> Result<Vec<TaggedTemplate>, SyntaxError> {
    let text = to_utf8(source);
    let index = Utf16Index::new(&text);
    with_stack_for(&text, || {
        let allocator = Allocator::default();
        let program = parse(&allocator, &text, Language::TypeScript).map_err(|error| SyntaxError {
            offset: index.get(error.offset),
            ..error
        })?;
        let mut templates = Templates {
            index: &index,
            found: vec![],
        };
        templates.visit_program(&program);
        templates.found.sort_by_key(|template| template.content.start);
        Ok(templates.found)
    })
}

struct Templates<'s> {
    index: &'s Utf16Index,
    found: Vec<TaggedTemplate>,
}

impl Templates<'_> {
    fn span(&self, start: u32, end: u32) -> Span {
        Span {
            start: self.index.get(start as usize),
            end: self.index.get(end as usize),
        }
    }
}

impl<'a> Visit<'a> for Templates<'_> {
    fn visit_tagged_template_expression(&mut self, it: &TaggedTemplateExpression<'a>) {
        if let Some(name) = name_of(&it.tag) {
            let quasi = &it.quasi;
            let expressions = quasi
                .quasis
                .windows(2)
                .map(|around| self.span(around[0].span.end, around[1].span.start))
                .collect();
            self.found.push(TaggedTemplate {
                name: name.to_owned(),
                content: self.span(quasi.span.start + 1, quasi.span.end - 1),
                expressions,
            });
        }
        walk::walk_tagged_template_expression(self, it);
    }
}

fn name_of<'a>(tag: &'a Expression<'_>) -> Option<&'a str> {
    match tag.without_parentheses() {
        Expression::Identifier(it) => Some(it.name.as_str()),
        Expression::StaticMemberExpression(it) => Some(it.property.name.as_str()),
        Expression::ComputedMemberExpression(it) => match it.expression.without_parentheses() {
            Expression::Identifier(it) => Some(it.name.as_str()),
            _ => None,
        },
        _ => None,
    }
}
