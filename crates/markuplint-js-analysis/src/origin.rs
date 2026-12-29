use oxc_semantic::SymbolId;
use oxc_span::Span;

/// A value at one place of a function, to be given to [`Function::origins`](crate::Function::origins) of the same one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Value(pub(crate) u32);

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
    /// An object that the code makes, as it was made. When it can be written to, all that it has is a spread of
    /// [`Origin::Unknown`]. Of two parts that set the same name, the later one wins, a spread included.
    Object(Vec<Attribute<'a>>),
    /// An array that the code makes, or what a method of a list gives. One that can be written to, other than by `push`, is
    /// [`Origin::Unknown`] itself.
    List(Vec<Item>),
    /// A function that is written here, by its span. That of the module is [`Outside::Variable`].
    Function(Span),
    Literal(Literal<'a>),
    /// The strings that these values become, one after the other: a template, or a sum with a string in it.
    Text(Vec<Value>),
    /// What is left of something on the left of `&&`, which is all that is known of it: `false`, `null`, `undefined`, an
    /// empty string, or a number or a `BigInt` that is zero or `NaN`.
    Falsy,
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
    /// A variable of the module, or of a function around this one. Any function that sees it can write to it: what one of the
    /// module is, when nothing does, is what [`Analysis::variable`](crate::Analysis::variable) says.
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

/// What an element is given, or an object has. Of two that set the same name, the later one wins, a spread included.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Attribute<'a> {
    Named { name: &'a str, value: Value },
    Spread(Value),
}

/// What is in a list, in its order.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Item {
    One(Value),
    /// The items of another list: `...list`
    Each(Value),
    /// Any number of items, or none, each of which is this value as the code makes it that time.
    Any(Value),
}

/// A value that is written in the source, or that its constants come to (`'a' + 'b'`). A `BigInt` is [`Origin::Unknown`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Literal<'a> {
    /// A string without lone surrogates, or the text of an element.
    String(&'a str),
    Boolean(bool),
    Number(Number),
    Null,
    Undefined,
}

/// A number, by its bits: `0` and `-0` are two, and `NaN` is one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Number(u64);

impl Number {
    pub(crate) fn new(value: f64) -> Self {
        Self(if value.is_nan() { f64::NAN } else { value }.to_bits())
    }

    pub fn value(self) -> f64 {
        f64::from_bits(self.0)
    }

    /// As `===` compares them.
    #[allow(clippy::float_cmp, reason = "JavaScript compares them so")]
    pub(crate) fn is_equal(self, other: Self) -> bool {
        self.value() == other.value()
    }
}
