//! Which declarations of a module can be components, and which function of each says what it renders.

use markuplint_js_analysis::Imported;
use oxc_ast::{
    AstKind, Comment,
    ast::{
        Argument, AssignmentTarget, BindingIdentifier, BindingPattern, CallExpression, ChainElement, Class,
        ClassElement, ClassType, Expression, Function, FunctionType, ImportDeclaration, ImportDeclarationSpecifier,
        JSXElement, MethodDefinitionKind, Program, VariableDeclarator,
    },
};
use oxc_ast_visit::Visit;
use oxc_semantic::{ReferenceId, SymbolId};
use oxc_span::{GetSpan, Span};
use rustc_hash::FxHashMap;

use crate::{jsdoc::opts_out, rendered::Rendering};

/// A call in a component, by spans in bytes: it is for what only the options of the scanner know (`secondary(Button)`).
#[derive(Debug, PartialEq, Eq)]
pub struct Call {
    pub callee: Span,
    pub arguments: Vec<Span>,
}

/// A declaration that can be a component. Its places are in bytes.
#[derive(Debug)]
pub struct Declaration {
    /// `None` for a default export without a name.
    pub name: Option<String>,
    pub variable: Option<SymbolId>,
    pub offset: usize,
    pub is_opted_out: bool,
    /// Whether it is in a function, or anything else that is not the module.
    pub is_inner: bool,
    pub rendering: Option<Rendering>,
    /// The tags of the template literals in it, but for those in another one.
    pub template_tags: Vec<Span>,
    /// The calls in it, but for those in another one.
    pub calls: Vec<Call>,
}

/// What is found in a file.
#[derive(Default)]
pub struct Found<'a> {
    pub declarations: Vec<Declaration>,
    pub elements: FxHashMap<Span, &'a JSXElement<'a>>,
    pub imports: FxHashMap<(&'a str, Imported<'a>), Vec<&'a str>>,
    /// The names that something is assigned to as their `defaultProps`.
    pub with_defaults: Vec<ReferenceId>,
}

/// Finds the declarations, those of a statement of the module after those of the statement before it. Of one statement, the
/// variables come first, then the functions, the classes and the default export: of two components with the same name,
/// the first one is taken. One in another of its kind is not looked for, as what a component has inside is its own.
///
/// The places of the functions are those that the semantic analysis has given them, so it comes first.
pub fn find<'a>(program: &'a Program<'a>, source: &'a str) -> Found<'a> {
    let mut finder = Finder {
        source,
        comments: &program.comments,
        found: Found::default(),
        of_kinds: [const { vec![] }; KINDS],
        open: [const { None }; KINDS],
        around: vec![],
    };
    for statement in &program.body {
        finder.visit_statement(statement);
        for of_kind in &mut finder.of_kinds {
            finder.found.declarations.append(of_kind);
        }
    }
    finder.found
}

#[derive(Clone, Copy)]
enum Kind {
    Variable,
    Function,
    Class,
    DefaultExport,
}
const KINDS: usize = 4;

/// A declaration that is being read, with what is being read in it: only the outermost ones are taken.
struct Open {
    declaration: Declaration,
    span: Span,
    template: Option<Span>,
    call: Option<Span>,
}

struct Finder<'a> {
    source: &'a str,
    comments: &'a [Comment],
    found: Found<'a>,
    /// Those of one statement.
    of_kinds: [Vec<Declaration>; KINDS],
    open: [Option<Open>; KINDS],
    /// The nodes around this one.
    around: Vec<AstKind<'a>>,
}

impl<'a> Finder<'a> {
    /// Starts a declaration, unless it is in another one of its kind.
    fn start(&mut self, kind: Kind, span: Span, declaration: impl FnOnce(&Self) -> Declaration) {
        if self.open[kind as usize].is_none() {
            self.open[kind as usize] = Some(Open {
                declaration: declaration(self),
                span,
                template: None,
                call: None,
            });
        }
    }

    fn variable(&self, it: &VariableDeclarator<'a>) -> Option<Declaration> {
        let BindingPattern::BindingIdentifier(name) = &it.id else {
            return None;
        };
        let mut places = vec![name.span.start];
        if let Some(AstKind::VariableDeclaration(declaration)) = self.around.last()
            && declaration
                .declarations
                .first()
                .is_some_and(|first| first.span == it.span)
        {
            // A comment before the statement is about its first name
            places.push(self.statement(declaration.span, self.around.len() - 1));
        }
        Some(Declaration {
            name: Some(name.name.to_string()),
            variable: name.symbol_id.get(),
            offset: self.before(name.span.start) as usize,
            is_opted_out: self.is_opted_out(&places),
            rendering: it.init.as_ref().and_then(function_of),
            is_inner: self.is_inner(),
            template_tags: vec![],
            calls: vec![],
        })
    }

    /// A function or a class that is declared by itself.
    fn declared(&self, name: Option<&BindingIdentifier<'a>>, span: Span, rendering: Option<Rendering>) -> Declaration {
        let statement = self.statement(span, self.around.len());
        Declaration {
            name: name.map(|name| name.name.to_string()),
            variable: name.and_then(|name| name.symbol_id.get()),
            offset: name.map_or(statement, |name| self.before(name.span.start)) as usize,
            is_opted_out: self.is_opted_out(&[span.start, statement]),
            rendering,
            is_inner: self.is_inner(),
            template_tags: vec![],
            calls: vec![],
        }
    }

    /// Whether what is being entered is in a function, a class or a block.
    fn is_inner(&self) -> bool {
        self.around.iter().any(|kind| {
            matches!(
                kind,
                AstKind::Function(_)
                    | AstKind::ArrowFunctionExpression(_)
                    | AstKind::Class(_)
                    | AstKind::BlockStatement(_)
            )
        })
    }

    /// Where the statement of a declaration starts, which is an `export` when that is around it.
    fn statement(&self, declaration: Span, depth: usize) -> u32 {
        let export = depth.checked_sub(1).map(|index| self.around[index]);
        match export {
            Some(
                AstKind::ExportDeclaration(_)
                | AstKind::ExportNamedDeclaration(_)
                | AstKind::ExportDefaultDeclaration(_),
            ) => export.map_or(declaration.start, |export| export.span().start.min(declaration.start)),
            _ => declaration.start,
        }
    }

    /// Where the word or the sign before a name ends.
    fn before(&self, name: u32) -> u32 {
        let mut end = name;
        loop {
            let trimmed = self.source[..end as usize].trim_end_matches(is_space).len();
            end = u32::try_from(trimmed).unwrap_or(end);
            let index = self.comments.partition_point(|comment| comment.span.end < end);
            match self.comments.get(index) {
                Some(comment) if comment.span.end == end => end = comment.span.start,
                _ => return end,
            }
        }
    }

    /// Whether a comment right before one of these places says that the declaration is no component.
    fn is_opted_out(&self, places: &[u32]) -> bool {
        places.iter().any(|place| {
            let start = self.before(*place);
            let first = self.comments.partition_point(|comment| comment.span.start < start);
            self.comments[first..]
                .iter()
                .take_while(|comment| comment.span.start < *place)
                .any(|comment| opts_out(comment.span.source_text(self.source)))
        })
    }
}

/// What JavaScript takes for no part of a token.
fn is_space(ch: char) -> bool {
    ch.is_whitespace() || ch == '\u{feff}'
}

impl<'a> Visit<'a> for Finder<'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        match kind {
            AstKind::VariableDeclarator(it) => {
                if let Some(declaration) = self.variable(it) {
                    self.start(Kind::Variable, it.span, |_| declaration);
                }
            }
            AstKind::Function(it) if it.r#type == FunctionType::FunctionDeclaration => {
                self.start(Kind::Function, it.span, |finder| {
                    finder.declared(it.id.as_ref(), it.span, rendering_of(it))
                });
            }
            AstKind::Class(it) if it.r#type == ClassType::ClassDeclaration => {
                // What is in another class is not read at all, as it can be anything
                if let Some(render) = render_of(it) {
                    self.start(Kind::Class, it.span, |finder| {
                        finder.declared(it.id.as_ref(), it.span, Some(render))
                    });
                }
            }
            AstKind::ExportDefaultDeclaration(it) => {
                if let Some(expression) = it.declaration.as_expression()
                    && !is_of_a_name(expression)
                {
                    self.start(Kind::DefaultExport, it.span, |finder| {
                        finder.declared(None, it.span, function_of(expression))
                    });
                }
            }
            AstKind::AssignmentExpression(it) => {
                if let AssignmentTarget::StaticMemberExpression(member) = &it.left
                    && member.property.name == DEFAULT_PROPS
                    && let Expression::Identifier(object) = member.object.get_inner_expression()
                {
                    self.found.with_defaults.push(object.reference_id());
                }
            }
            AstKind::ImportDeclaration(it) if !it.import_kind.is_type() => self.import(it),
            AstKind::JSXElement(it) => {
                self.found.elements.insert(it.span, it);
            }
            AstKind::TaggedTemplateExpression(it) => {
                for open in self.open.iter_mut().flatten().filter(|open| open.template.is_none()) {
                    open.template = Some(it.span);
                    open.declaration.template_tags.push(it.tag.span());
                }
            }
            AstKind::CallExpression(it) => {
                for open in self.open.iter_mut().flatten().filter(|open| open.call.is_none()) {
                    open.call = Some(it.span);
                    open.declaration.calls.push(Call {
                        callee: it.callee.span(),
                        arguments: it.arguments.iter().map(GetSpan::span).collect(),
                    });
                }
            }
            _ => {}
        }
        self.around.push(kind);
    }

    fn leave_node(&mut self, kind: AstKind<'a>) {
        self.around.pop();
        let span = Some(kind.span());
        match kind {
            AstKind::TaggedTemplateExpression(_) => {
                for open in self.open.iter_mut().flatten().filter(|open| open.template == span) {
                    open.template = None;
                }
            }
            AstKind::CallExpression(_) => {
                for open in self.open.iter_mut().flatten().filter(|open| open.call == span) {
                    open.call = None;
                }
            }
            AstKind::VariableDeclarator(_) => self.end(Kind::Variable, kind.span()),
            AstKind::Function(_) => self.end(Kind::Function, kind.span()),
            AstKind::Class(_) => self.end(Kind::Class, kind.span()),
            AstKind::ExportDefaultDeclaration(_) => self.end(Kind::DefaultExport, kind.span()),
            _ => {}
        }
    }
}

impl<'a> Finder<'a> {
    /// Ends the declaration that is this node.
    fn end(&mut self, kind: Kind, span: Span) {
        if let Some(open) = self.open[kind as usize].take_if(|open| open.span == span) {
            self.of_kinds[kind as usize].push(open.declaration);
        }
    }

    fn import(&mut self, it: &'a ImportDeclaration<'a>) {
        let Some(module) = it.source.value.as_str() else {
            return;
        };
        for specifier in it.specifiers.iter().flatten() {
            let (name, local) = match specifier {
                ImportDeclarationSpecifier::ImportSpecifier(it) if it.import_kind.is_type() => continue,
                ImportDeclarationSpecifier::ImportSpecifier(it) => {
                    (Imported::Export(it.imported.name().as_str()), &it.local)
                }
                ImportDeclarationSpecifier::ImportDefaultSpecifier(it) => (Imported::Export("default"), &it.local),
                ImportDeclarationSpecifier::ImportNamespaceSpecifier(it) => (Imported::Module, &it.local),
            };
            self.found
                .imports
                .entry((module, name))
                .or_default()
                .push(local.name.as_str());
        }
    }
}

fn rendering_of(function: &Function<'_>) -> Option<Rendering> {
    function.body.is_some().then(|| Rendering {
        node: function.node_id(),
        is_render: false,
        has_defaults: false,
    })
}

/// The function that renders the component, through what does not change what is rendered: parentheses, types, and calls
/// such as `memo(fn)`, `forwardRef(fn)` and `withTheme(options)(fn)`. One that is in an object, or anywhere else, is not
/// taken for it, nor is one beside a component that the call is given first (`withAuth(Page, () => <p>Log in</p>)`).
fn function_of(expression: &Expression<'_>) -> Option<Rendering> {
    match expression.get_inner_expression() {
        Expression::FunctionExpression(it) => rendering_of(it),
        Expression::ArrowFunctionExpression(it) => Some(Rendering {
            node: it.node_id(),
            is_render: false,
            has_defaults: false,
        }),
        Expression::ClassExpression(it) => render_of(it),
        expression => {
            let call = as_call(expression)?;
            if is_of_a_component(expression) {
                return None;
            }
            let mut arguments = call.arguments.iter().filter_map(Argument::as_expression);
            arguments.find_map(function_of).or_else(|| function_of(&call.callee))
        }
    }
}

fn as_call<'b, 'a>(expression: &'b Expression<'a>) -> Option<&'b CallExpression<'a>> {
    match expression {
        Expression::CallExpression(call) => Some(call),
        Expression::ChainExpression(chain) => match &chain.expression {
            ChainElement::CallExpression(call) => Some(call),
            _ => None,
        },
        _ => None,
    }
}

/// Whether a default export is that of something with a name, as `wrappedIdentifier` of
/// `packages/@markuplint/pretenders/src/export-table.ts` has it: `Item`, `memo(Item)`, `connect(map)(Item)`. The component is
/// that one then, and not a function that is among what the call is given.
fn is_of_a_name(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::Identifier(_) => true,
        expression => as_call(expression)
            .and_then(|call| call.arguments.first()?.as_expression())
            .is_some_and(is_of_a_name),
    }
}

/// Whether a call is first given what has the name of a component (`memo(Item)`, `connect(map)(UI.Item)`).
fn is_of_a_component(expression: &Expression<'_>) -> bool {
    !std::ptr::eq(wrapped(expression), expression.get_inner_expression())
}

/// What a call is given first when that is the name of a component, or the expression itself.
pub fn wrapped<'b, 'a>(expression: &'b Expression<'a>) -> &'b Expression<'a> {
    let mut inner = expression.get_inner_expression();
    while let Some(call) = as_call(inner)
        && let Some(argument) = call.arguments.first().and_then(Argument::as_expression)
    {
        inner = argument.get_inner_expression();
    }
    let is_component = match inner {
        Expression::Identifier(name) => name.name.starts_with(|first: char| first.is_uppercase()),
        Expression::StaticMemberExpression(member) => {
            member.property.name.starts_with(|first: char| first.is_uppercase())
        }
        _ => false,
    };
    if is_component {
        inner
    } else {
        expression.get_inner_expression()
    }
}

const DEFAULT_PROPS: &str = "defaultProps";
const REACT_COMPONENTS: [&str; 2] = ["Component", "PureComponent"];

/// The `render` of a class component of React (<https://react.dev/reference/react/Component>): a method, or a property that
/// has a function.
///
/// A class is one when it extends `Component` or `PureComponent`, bare or of `React`. That is decided by the name alone, as
/// the module that it is from is not looked at: that of another library is taken for the one of React. A class that extends
/// any other name is none, as the code does not tell what its `render` is part of. A pretender of a `render` that a class of
/// the project wraps again would be an element that the component does not render.
fn render_of(class: &Class<'_>) -> Option<Rendering> {
    let is_component = match &class.heritage.as_ref()?.expression {
        Expression::Identifier(name) => REACT_COMPONENTS.contains(&name.name.as_str()),
        Expression::StaticMemberExpression(member) => {
            matches!(&member.object, Expression::Identifier(object) if object.name == "React")
                && REACT_COMPONENTS.contains(&member.property.name.as_str())
        }
        _ => false,
    };
    if !is_component {
        return None;
    }
    let has_defaults = class.body.body.iter().any(|member| {
        let key = member.property_key();
        member.r#static() && !member.computed() && key.is_some_and(|key| key.is_specific_static_name(DEFAULT_PROPS))
    });
    class.body.body.iter().find_map(|member| {
        let is_render =
            !member.r#static() && !member.computed() && member.property_key()?.is_specific_static_name("render");
        if !is_render {
            return None;
        }
        let function = match member {
            // An overload of TypeScript has no body
            ClassElement::MethodDefinition(method) if method.kind == MethodDefinitionKind::Method => {
                rendering_of(&method.value)
            }
            ClassElement::PropertyDefinition(property) => match property.value.as_ref()?.get_inner_expression() {
                value @ (Expression::FunctionExpression(_) | Expression::ArrowFunctionExpression(_)) => {
                    function_of(value)
                }
                _ => None,
            },
            _ => None,
        };
        function.map(|function| Rendering {
            is_render: true,
            has_defaults,
            ..function
        })
    })
}
