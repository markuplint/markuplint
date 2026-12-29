use oxc_ast::ast::Expression;

use crate::code::{Bare, Joined};

/// How a tag that renders what is given to the component calls it (`{@render children()}` of Svelte).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Called {
    /// `children?.()`
    Name(String),
    /// `props.header()`
    Member { object: String, name: String },
    /// Anything else, `a.b.c()` included: no language has the props that deep.
    Unknown,
}

/// The names by which the code of such a tag calls something, in each of the alternatives that it has. What is not called
/// by a name is unknown, and so is all of what is no call.
#[must_use]
pub fn read_called(code: &[u16]) -> Vec<Called> {
    Joined::new(&[code]).with_values(|values| {
        let call = values
            .and_then(<[_]>::last)
            .and_then(|value| value.as_expression())
            .map(Bare::of);
        let mut found = vec![];
        match call {
            Some(Bare::Call(call)) => find(&call.callee, Property::None, &mut found),
            _ => found.push(Called::Unknown),
        }
        found
    })
}

/// What is read of the value that an expression has.
#[derive(Clone, Copy)]
enum Property<'a> {
    None,
    One(&'a str),
    Deeper,
}

fn find<'a>(callee: &'a Expression<'a>, property: Property<'a>, found: &mut Vec<Called>) {
    let callee = Bare::of(callee);
    let mut alternatives = callee.alternatives().iter().peekable();
    if alternatives.peek().is_some() {
        alternatives.for_each(|alternative| find(alternative, property, found));
        return;
    }
    match (callee, property) {
        (Bare::Member(member), Property::None) => {
            find(&member.object, Property::One(member.property.name.as_str()), found);
        }
        (Bare::Member(member), _) => find(&member.object, Property::Deeper, found),
        (Bare::Other(Expression::Identifier(name)), Property::None) => {
            found.push(Called::Name(name.name.to_string()));
        }
        (Bare::Other(Expression::Identifier(object)), Property::One(name)) => found.push(Called::Member {
            object: object.name.to_string(),
            name: name.to_owned(),
        }),
        _ => found.push(Called::Unknown),
    }
}
