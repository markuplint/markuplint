//! What the code in the braces of `{a}` tells of what it renders, without being run.
//!
//! The scan of components reads the same of the values that the code can have (`rendered.rs` of
//! `markuplint-component-scanner`, and `template/read-value.ts` of `@markuplint/pretenders` for the templates), and other
//! parsers read [`Braces::renders_child_nodes`] and [`Braces::text`] of that of `ESTree` (`renders-child-nodes.ts` and
//! `rendered-text.ts` of `@markuplint/parser-utils`), so a change of what counts as rendered is one there.

use oxc_ast::ast::{
    ArrayExpressionElement, ArrowFunctionBody, ArrowFunctionExpression, BinaryExpression, CallExpression, ChainElement,
    Class, Expression, Function, JSXElement, JSXExpression, JSXFragment, ReturnStatement,
};
use oxc_ast_visit::Visit;
use oxc_span::GetSpan;
use oxc_syntax::{
    number::ToJsString,
    operator::{BinaryOperator, LogicalOperator},
    scope::ScopeFlags,
};

use crate::{
    calls::{
        FunctionInPlace, callback_of_map, function_in_place, is_named_map, name_of_method, portal,
        result_of_arrow_function,
    },
    tree::Span,
};

/// What an expression between the tags of an element renders (`MLASTPreprocessorSpecificBlock` of `@markuplint/ml-ast`).
#[derive(Debug, PartialEq, Eq)]
pub struct Braces {
    /// The text that it renders, in the order that it is rendered, which is empty for `{null}` and for a comment. A piece
    /// that is `None` is something that the code does not tell. `None` when the code tells no text.
    pub text: Option<Vec<Option<TextPiece>>>,
    /// Whether it may render an element that is not written in it: `{a}`, and not `{a && <b/>}`.
    pub renders_unknown_element: bool,
    /// `None` when it may render one of the elements that are written in it without another, or when none is.
    pub renders_child_nodes: Option<RendersChildNodes>,
    /// Whether it is a call of `map` that is given an arrow function which returns JSX and has no body. `a?.map()` is one
    /// too: without `a` it renders what an empty array does.
    pub is_map: bool,
    /// The one part of it that may give an element which is not written in it, when there is one only.
    pub(crate) only_untold: Option<Untold>,
}

/// A part of an expression that may give an element which is not written in the expression.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Untold {
    pub span: Span,
    /// Whether it is all of the expression, which then renders it in any case.
    pub is_whole: bool,
}

/// A part of the text that an expression renders.
#[derive(Debug, PartialEq, Eq)]
pub struct TextPiece {
    /// The part of the source that gives it.
    pub span: Span,
    pub text: PieceText,
}

#[derive(Debug, PartialEq, Eq)]
pub enum PieceText {
    /// What the source has there: at the span of the piece, or after the backslash of it (`\'`). It is not given as a
    /// text, because the source can have a surrogate without its other half.
    Source(Span),
    /// In UTF-16 code units.
    Other(Vec<u16>),
}

/// Which of the elements that are written in an expression it renders.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RendersChildNodes {
    /// All of them.
    Always,
    /// All of them, or none.
    Together,
    /// One of them at most.
    One,
}

impl Braces {
    pub(crate) fn new(expression: &JSXExpression<'_>, source: &str) -> Self {
        let Some(expression) = expression.as_expression() else {
            return Self {
                text: Some(Vec::new()),
                renders_unknown_element: false,
                renders_child_nodes: None,
                is_map: false,
                only_untold: None,
            };
        };
        Self::of(expression, source)
    }

    pub(crate) fn of(expression: &Expression<'_>, source: &str) -> Self {
        let mut untold = UntoldParts::default();
        untold.expression(expression);
        Self {
            only_untold: match untold.parts[..] {
                [span] => Some(Untold {
                    span,
                    is_whole: span == expression.get_inner_expression().span().into(),
                }),
                _ => None,
            },
            text: TextReader::read(expression, source),
            renders_unknown_element: !untold.parts.is_empty(),
            renders_child_nodes: match rendered_elements(expression) {
                Rendered::Always => Some(RendersChildNodes::Always),
                Rendered::Together => Some(RendersChildNodes::Together),
                Rendered::NoneIsWritten | Rendered::Untold => None,
            },
            is_map: match expression.without_parentheses() {
                Expression::CallExpression(call) => is_map(call),
                Expression::ChainExpression(chain) => {
                    matches!(&chain.expression, ChainElement::CallExpression(call) if is_map(call))
                }
                _ => false,
            },
        }
    }
}

/// Reads the text that React renders for an expression, or that JavaScript puts in a string for it: a number is written
/// as JavaScript writes it, and what is no text (`null`, `true`) is nothing for React and a word in a string. Nothing is
/// computed but strings that are put together.
struct TextReader<'s> {
    source: &'s str,
    pieces: Vec<Option<TextPiece>>,
}

impl TextReader<'_> {
    fn read(expression: &Expression<'_>, source: &str) -> Option<Vec<Option<TextPiece>>> {
        let mut reader = TextReader {
            source,
            pieces: Vec::new(),
        };
        reader.expression(expression, false);
        let tells_nothing = matches!(reader.pieces[..], [None]);
        (!tells_nothing).then_some(reader.pieces)
    }

    fn unknown(&mut self) {
        if !matches!(self.pieces.last(), Some(None)) {
            self.pieces.push(None);
        }
    }

    fn other(&mut self, span: Span, text: Vec<u16>) {
        if !text.is_empty() {
            self.pieces.push(Some(TextPiece {
                span,
                text: PieceText::Other(text),
            }));
        }
    }

    fn expression(&mut self, expression: &Expression<'_>, is_in_string: bool) {
        match expression.without_parentheses() {
            Expression::StringLiteral(literal) => {
                let Span { start, end } = literal.span.into();
                self.string(Span {
                    start: start + 1,
                    end: end - 1,
                });
            }
            Expression::NumericLiteral(literal) => {
                let text = literal.value.to_js_string().encode_utf16().collect();
                self.other(literal.span.into(), text);
            }
            Expression::BooleanLiteral(_) | Expression::NullLiteral(_) if !is_in_string => {}
            Expression::Identifier(name) if !is_in_string && name.name == "undefined" => {}
            Expression::TemplateLiteral(template) => {
                for (index, quasi) in template.quasis.iter().enumerate() {
                    self.string(quasi.span.into());
                    if let Some(expression) = template.expressions.get(index) {
                        self.expression(expression, true);
                    }
                }
            }
            Expression::BinaryExpression(binary) if is_concatenation(binary) => {
                self.expression(&binary.left, true);
                self.expression(&binary.right, true);
            }
            Expression::ConditionalExpression(condition) => {
                self.unknown();
                self.expression(&condition.consequent, is_in_string);
                self.unknown();
                self.expression(&condition.alternate, is_in_string);
                self.unknown();
            }
            Expression::LogicalExpression(logical) => {
                self.unknown();
                // What is before `&&` is rendered only when it is falsy
                if logical.operator != LogicalOperator::And {
                    self.expression(&logical.left, is_in_string);
                    self.unknown();
                }
                self.expression(&logical.right, is_in_string);
                self.unknown();
            }
            // Its items are nodes that are beside each other, and an element can be between them
            Expression::ArrayExpression(array) if !is_in_string => {
                for item in &array.elements {
                    self.unknown();
                    if let Some(item) = item.as_expression() {
                        self.expression(item, false);
                    }
                    self.unknown();
                }
            }
            Expression::SequenceExpression(sequence) => match sequence.expressions.last() {
                Some(last) => self.expression(last, is_in_string),
                None => self.unknown(),
            },
            Expression::CallExpression(call) if !is_in_string && portal(call).is_some() => {}
            Expression::TSAsExpression(typed) => self.expression(&typed.expression, is_in_string),
            Expression::TSSatisfiesExpression(typed) => self.expression(&typed.expression, is_in_string),
            Expression::TSNonNullExpression(typed) => self.expression(&typed.expression, is_in_string),
            _ => self.unknown(),
        }
    }

    /// Reads what is between the delimiters of a string, or of a part of a template: its characters as they are, and each
    /// escape by itself.
    fn string(&mut self, Span { mut start, end }: Span) {
        let source = self.source;
        while start < end {
            let length = source[start..end].find(['\\', '\r']).unwrap_or(end - start);
            if length > 0 {
                let span = Span {
                    start,
                    end: start + length,
                };
                self.pieces.push(Some(TextPiece {
                    span,
                    text: PieceText::Source(span),
                }));
            }
            start += length;
            if start < end {
                start = self.escape(start, end);
            }
        }
    }

    /// Reads an escape sequence, or a line break that a template gives as a LF, and gives the offset after it.
    fn escape(&mut self, start: usize, end: usize) -> usize {
        let written = &self.source[start..end];
        let line_break = |text: &str| if text.starts_with("\r\n") { 2 } else { 1 };
        let Some(escaped) = written.strip_prefix('\\') else {
            let end = start + line_break(written);
            self.other(Span { start, end }, vec![u16::from(b'\n')]);
            return end;
        };
        let first = escaped.chars().next();
        let (length, text) = match first {
            Some('u' | 'x') if let Some((length, code_point)) = code_point(escaped) => {
                (length, utf16_of_code_point(code_point))
            }
            Some('0'..='7') => octal(escaped),
            Some('b') => (1, vec![0x08]),
            Some('t') => (1, vec![0x09]),
            Some('n') => (1, vec![0x0A]),
            Some('v') => (1, vec![0x0B]),
            Some('f') => (1, vec![0x0C]),
            Some('r') => (1, vec![0x0D]),
            // The line goes on
            Some('\r' | '\n') => (line_break(escaped), Vec::new()),
            Some('\u{2028}' | '\u{2029}') => ('\u{2028}'.len_utf8(), Vec::new()),
            _ => {
                let end = start + 1 + first.map_or(0, char::len_utf8);
                self.pieces.push(Some(TextPiece {
                    span: Span { start, end },
                    text: PieceText::Source(Span { start: start + 1, end }),
                }));
                return end;
            }
        };
        let end = start + 1 + length;
        self.other(Span { start, end }, text);
        end
    }
}

/// Reads `u{1F600}`, `u4E8C` or `x41`, and gives its length and what it stands for.
fn code_point(escape: &str) -> Option<(usize, u32)> {
    let (start, end) = if escape.starts_with("u{") {
        (2, escape.find('}')?)
    } else {
        (1, if escape.starts_with('u') { 5 } else { 3 })
    };
    let digits = escape.get(start..end)?;
    if !digits.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    let length = if start == 2 { end + 1 } else { end };
    Some((length, u32::from_str_radix(digits, 16).ok()?))
}

/// Reads `0`, or the number of an octal escape, which a script that is not strict can have: up to `377`.
fn octal(escape: &str) -> (usize, Vec<u16>) {
    let mut length = 0;
    let mut unit = 0;
    for digit in escape.chars().map_while(|ch| ch.to_digit(8)).take(3) {
        let next = unit * 8 + digit;
        if next > 0o377 {
            break;
        }
        unit = next;
        length += 1;
    }
    (length, utf16_of_code_point(unit))
}

fn utf16_of_code_point(code_point: u32) -> Vec<u16> {
    match char::from_u32(code_point) {
        Some(ch) => ch.encode_utf16(&mut [0; 2]).to_vec(),
        // Only a surrogate is a code point and not a `char`, and it is one code unit
        None => u16::try_from(code_point).into_iter().collect(),
    }
}

/// Whether `+` puts a string together, and does not add numbers.
fn is_concatenation(binary: &BinaryExpression<'_>) -> bool {
    binary.operator == BinaryOperator::Addition && (is_string(&binary.right) || is_string(&binary.left))
}

fn is_string(expression: &Expression<'_>) -> bool {
    match expression.without_parentheses() {
        Expression::StringLiteral(_) | Expression::TemplateLiteral(_) => true,
        Expression::BinaryExpression(binary) => is_concatenation(binary),
        Expression::ConditionalExpression(condition) => {
            is_string(&condition.consequent) && is_string(&condition.alternate)
        }
        Expression::TSAsExpression(typed) => is_string(&typed.expression),
        Expression::TSSatisfiesExpression(typed) => is_string(&typed.expression),
        Expression::TSNonNullExpression(typed) => is_string(&typed.expression),
        _ => false,
    }
}

/// Finds the parts of an expression that may give an element which is not written in it, each as a whole: `b` and `c()` of
/// `{a ? b : [<i/>, c()]}`. What a variable holds, and what a function that is not written in place returns, are not told by
/// the expression.
#[derive(Default)]
struct UntoldParts {
    parts: Vec<Span>,
}

impl UntoldParts {
    fn expression(&mut self, expression: &Expression<'_>) {
        match expression.without_parentheses() {
            Expression::BigIntLiteral(_)
            | Expression::BinaryExpression(_)
            | Expression::BooleanLiteral(_)
            | Expression::JSXElement(_)
            | Expression::JSXFragment(_)
            | Expression::NullLiteral(_)
            | Expression::NumericLiteral(_)
            | Expression::PrivateInExpression(_)
            | Expression::RegExpLiteral(_)
            | Expression::StringLiteral(_)
            | Expression::TemplateLiteral(_)
            | Expression::UnaryExpression(_) => {}
            Expression::Identifier(name) if name.name == "undefined" => {}
            Expression::ArrayExpression(array) => {
                for item in &array.elements {
                    match item {
                        ArrayExpressionElement::SpreadElement(spread) => {
                            self.parts.push(spread.argument.span().into());
                        }
                        item => item.as_expression().into_iter().for_each(|item| self.expression(item)),
                    }
                }
            }
            Expression::ConditionalExpression(condition) => {
                self.expression(&condition.consequent);
                self.expression(&condition.alternate);
            }
            Expression::LogicalExpression(logical) => {
                // What is before `&&` is rendered only when it is falsy, which no element is
                if logical.operator != LogicalOperator::And {
                    self.expression(&logical.left);
                }
                self.expression(&logical.right);
            }
            Expression::SequenceExpression(sequence) => {
                sequence
                    .expressions
                    .last()
                    .into_iter()
                    .for_each(|last| self.expression(last));
            }
            Expression::ChainExpression(chain) => match &chain.expression {
                ChainElement::CallExpression(call) => self.call(call),
                ChainElement::TSNonNullExpression(typed) => self.expression(&typed.expression),
                member => self.parts.push(member.span().into()),
            },
            Expression::TSAsExpression(typed) => self.expression(&typed.expression),
            Expression::TSSatisfiesExpression(typed) => self.expression(&typed.expression),
            Expression::TSNonNullExpression(typed) => self.expression(&typed.expression),
            Expression::CallExpression(call) => self.call(call),
            other => self.parts.push(other.span().into()),
        }
    }

    fn call(&mut self, call: &CallExpression<'_>) {
        if portal(call).is_some() {
            return;
        }
        match function_in_place(&call.callee).or_else(|| callback_of_map(call)) {
            None => self.parts.push(call.span.into()),
            Some(FunctionInPlace::Function(function)) => {
                function.body.iter().for_each(|body| self.visit_function_body(body));
            }
            Some(FunctionInPlace::Arrow(function)) => match &function.body {
                ArrowFunctionBody::FunctionBody(body) => self.visit_function_body(body),
                body => body.as_expression().into_iter().for_each(|body| self.expression(body)),
            },
        }
    }
}

/// Goes through the statements of a function, and not into the functions in it.
impl<'a> Visit<'a> for UntoldParts {
    fn visit_return_statement(&mut self, it: &ReturnStatement<'a>) {
        it.argument.iter().for_each(|returned| self.expression(returned));
    }

    fn visit_expression(&mut self, _: &Expression<'a>) {}

    fn visit_function(&mut self, _: &Function<'a>, _: ScopeFlags) {}

    fn visit_class(&mut self, _: &Class<'a>) {}
}

/// Which of the elements that are written in some code it renders.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Rendered {
    NoneIsWritten,
    Always,
    Together,
    Untold,
}

/// The code tells it of the elements that are next to each other in an array, and of those that one condition or one
/// callback of `map` renders. It does not of two that have a condition each, or that something else is done with.
fn rendered_elements(expression: &Expression<'_>) -> Rendered {
    match expression.without_parentheses() {
        Expression::JSXElement(_) | Expression::JSXFragment(_) => Rendered::Always,
        Expression::TSAsExpression(typed) => rendered_elements(&typed.expression),
        Expression::TSSatisfiesExpression(typed) => rendered_elements(&typed.expression),
        Expression::TSNonNullExpression(typed) => rendered_elements(&typed.expression),
        Expression::ChainExpression(chain) => match &chain.expression {
            ChainElement::CallExpression(call) => elements_of_call(call),
            ChainElement::TSNonNullExpression(typed) => rendered_elements(&typed.expression),
            member => elements_if(holds_element(|finder| finder.visit_chain_element(member))),
        },
        Expression::ArrayExpression(array) => {
            let mut items = array
                .elements
                .iter()
                .map(|item| match item.as_expression() {
                    Some(item) => rendered_elements(item),
                    None => elements_if(holds_element(|finder| finder.visit_array_expression_element(item))),
                })
                .filter(|item| *item != Rendered::NoneIsWritten);
            match (items.next(), items.next()) {
                (None, _) => Rendered::NoneIsWritten,
                (Some(item), None) => item,
                (Some(Rendered::Always), Some(Rendered::Always)) if items.all(|item| item == Rendered::Always) => {
                    Rendered::Always
                }
                _ => Rendered::Untold,
            }
        }
        Expression::ConditionalExpression(condition) => elements_of_branches(
            &[&condition.consequent, &condition.alternate],
            holds_element(|finder| finder.visit_expression(&condition.test)),
        ),
        Expression::LogicalExpression(logical) if logical.operator == LogicalOperator::And => elements_of_branches(
            &[&logical.right],
            holds_element(|finder| finder.visit_expression(&logical.left)),
        ),
        Expression::LogicalExpression(logical) => elements_of_branches(&[&logical.left, &logical.right], false),
        Expression::CallExpression(call) => elements_of_call(call),
        other => elements_if(holds_element(|finder| finder.visit_expression(other))),
    }
}

fn elements_of_call(call: &CallExpression<'_>) -> Rendered {
    if portal(call).is_some() {
        return Rendered::NoneIsWritten;
    }
    if let Some(body) = result_of_arrow_function(&call.callee)
        && !holds_element(|finder| finder.visit_arguments(&call.arguments))
    {
        return rendered_elements(body);
    }
    let mut result = None;
    let is_elsewhere = holds_element(|finder| {
        finder.visit_expression(&call.callee);
        for argument in &call.arguments {
            let returned = argument.as_expression().and_then(result_of_arrow_function);
            if is_named_map(call) && result.is_none() && returned.is_some() {
                result = returned;
            } else {
                finder.visit_argument(argument);
            }
        }
    });
    match result {
        Some(result) => elements_of_branches(&[result], is_elsewhere),
        None => elements_if(is_elsewhere),
    }
}

/// Of code that renders one of the branches, or none.
fn elements_of_branches(branches: &[&Expression<'_>], is_in_condition: bool) -> Rendered {
    if is_in_condition {
        return Rendered::Untold;
    }
    let mut written = branches
        .iter()
        .map(|branch| rendered_elements(branch))
        .filter(|branch| *branch != Rendered::NoneIsWritten);
    match (written.next(), written.next()) {
        (None, _) => Rendered::NoneIsWritten,
        (Some(Rendered::Always | Rendered::Together), None) => Rendered::Together,
        _ => Rendered::Untold,
    }
}

fn elements_if(is_written: bool) -> Rendered {
    if is_written {
        Rendered::Untold
    } else {
        Rendered::NoneIsWritten
    }
}

pub(crate) fn holds_element(visit: impl FnOnce(&mut ElementFinder)) -> bool {
    let mut finder = ElementFinder { is_found: false };
    visit(&mut finder);
    finder.is_found
}

pub(crate) struct ElementFinder {
    is_found: bool,
}

impl<'a> Visit<'a> for ElementFinder {
    fn visit_jsx_element(&mut self, _: &JSXElement<'a>) {
        self.is_found = true;
    }

    fn visit_jsx_fragment(&mut self, _: &JSXFragment<'a>) {
        self.is_found = true;
    }
}

fn is_map(call: &CallExpression<'_>) -> bool {
    let Some(Expression::ArrowFunctionExpression(callback)) = call
        .arguments
        .first()
        .and_then(|argument| argument.as_expression())
        .map(Expression::without_parentheses)
    else {
        return false;
    };
    name_of_method(call) == Some("map") && returns_jsx(callback)
}

fn returns_jsx(function: &ArrowFunctionExpression<'_>) -> bool {
    match &function.body {
        ArrowFunctionBody::FunctionBody(_) => false,
        body => body.as_expression().is_some_and(|returned| {
            matches!(
                returned.without_parentheses(),
                Expression::JSXElement(_) | Expression::JSXFragment(_)
            )
        }),
    }
}
