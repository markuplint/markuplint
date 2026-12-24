use oxc_react_compiler::react_compiler_hir::IdentifierId;
use oxc_span::Span;

/// A value at one place of a function, to be given to [`Function::origins`](crate::Function::origins).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Value(pub(crate) IdentifierId);

/// What makes a value.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Origin<'a> {
    Element(Element<'a>),
    /// `<>…</>`, with its children.
    Fragment(Vec<Value>),
    /// The parameter with this index.
    Param(usize),
    /// `object.name`, or the same through destructuring.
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
    /// Something that is not followed.
    Unknown,
}

/// `<tag …>…</tag>`
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Element<'a> {
    pub tag: Tag<'a>,
    pub attributes: Vec<Attribute<'a>>,
    pub children: Vec<Value>,
    pub span: Option<Span>,
}

/// What an element is an element of.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tag<'a> {
    /// The name of an element of the host, such as `button`.
    Name(&'a str),
    /// A component, whatever it is.
    Value(Value),
}

/// What an element is given. Of two that set the same name, the later one wins, a spread included.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Attribute<'a> {
    Named { name: &'a str, value: Value },
    Spread(Value),
}

/// A value that is written in the source. A number and a `BigInt` are [`Origin::Unknown`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Literal<'a> {
    /// A string without lone surrogates, or the text of an element.
    String(&'a str),
    Boolean(bool),
    Null,
    Undefined,
}
