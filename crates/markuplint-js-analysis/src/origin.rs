use oxc_react_compiler::react_compiler_hir::IdentifierId;
use oxc_semantic::SymbolId;
use oxc_span::Span;

/// A value at one place of a function, to be given to [`Function::origins`](crate::Function::origins).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Value(pub(crate) IdentifierId);

/// What makes a value.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum Origin<'a> {
    Element(Element<'a>),
    /// `<>…</>`
    Fragment {
        children: Vec<Value>,
        span: Option<Span>,
    },
    /// The parameter with this index.
    Param(usize),
    /// `object.name`, or the same through destructuring. The name of a private property is `#name`, and a public one with such
    /// a name is [`Origin::Unknown`].
    Property {
        object: Value,
        name: &'a str,
    },
    /// `const { taken, ...rest } = object`
    Rest {
        object: Value,
        taken: Vec<&'a str>,
    },
    Literal(Literal<'a>),
    /// The `this` of the function, which an arrow function has from the code around it.
    This,
    Outside(Outside<'a>),
    /// Something that is not followed.
    Unknown,
}

/// What a name refers to that is no variable of the function.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Outside<'a> {
    /// `import … from 'module'`
    Import { module: &'a str, name: Imported<'a> },
    /// A variable of the module, or of a function around this one. Any function that sees it can write to it.
    Variable(SymbolId),
    /// A name without a variable in the file. A type with the name does not count, nor does what is only declared
    /// (`declare const name`).
    Global(&'a str),
}

/// What an import takes from the module.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Imported<'a> {
    /// The export with this name, which is `default` for `import name from 'module'`.
    Export(&'a str),
    /// The module itself: `import * as name from 'module'`
    Module,
}

/// `<tag …>…</tag>`
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Element<'a> {
    pub tag: Tag<'a>,
    pub attributes: Vec<Attribute<'a>>,
    /// `{...list}` is here as `{list}` is, by the list: its items are the children in either case.
    pub children: Vec<Value>,
    pub span: Option<Span>,
}

/// What an element is an element of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Tag<'a> {
    /// The name of an element of the host, such as `button`.
    Name(&'a str),
    /// A component, or a string that is the name of an element of the host (`const Tag = 'button'`). The tag of
    /// `<svg:path>` is here too, as the string `svg:path`.
    Value(Value),
}

/// What an element is given. Of two that set the same name, the later one wins, a spread included.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Attribute<'a> {
    Named { name: &'a str, value: Value },
    Spread(Value),
}

/// A value that is written in the source, or that its constants come to (`'a' + 'b'`). A number and a `BigInt` are
/// [`Origin::Unknown`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Literal<'a> {
    /// A string without lone surrogates, or the text of an element.
    String(&'a str),
    Boolean(bool),
    Null,
    Undefined,
}
