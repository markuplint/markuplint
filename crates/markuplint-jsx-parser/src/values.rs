//! Puts an element where the code renders it, when that is another place than the one it is written in: `<b/>` of
//! `const a = <b/>; return <p>{a}</p>` is rendered in the `p`, and so is the one that `f` returns in `<p>{f()}</p>`.
//!
//! What a variable holds and what a function gives is asked of [`markuplint_js_analysis`]. That takes several times as long as
//! to read the source, so it is asked only of a file in which some code has a name in it that JSX is given to, and only of the
//! functions with such code ([`Names`]).
//!
//! An element has one place in the MLAST, and what is known of a place is not always enough. So an element stays where it is
//! written, which says nothing of what is around it, unless all of this holds:
//!
//! - The expression is in a function, or in the value of a variable of the module: those are what the analysis reads. In
//!   `a.render(<p>{b}</p>)` at the top of a module, it is in neither.
//! - The expression has one part that does not tell what it gives ([`Braces::only_untold`](crate::Braces)). Of two, it would
//!   not be known which one gives the element.
//! - What the part gives is one element, elements that are all rendered in the order of the code, one of several, or the same
//!   for each item of a list. Nothing else can be said of the elements of one [`Kind::Value`].
//! - Every call of a function gives the same to an expression in it. In `const f = a => <p>{a}</p>`, there is one `{a}` for
//!   all of them.
//!
//! An element that is rendered in several places is in one of them, which is the first one in general (an expression is
//! asked before those that are in it): it is rendered there too, so what is wrong there is wrong. What it is beside in the others is not seen.

use std::ops::Range;

use markuplint_js_analysis::{Analysis, Function, Item, Literal, Origin, Outside};
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrowFunctionExpression, AssignmentExpression, AssignmentTarget, BindingIdentifier, CallExpression, Expression,
    Function as FunctionNode, IdentifierReference, JSXChild, JSXElement, JSXExpression, JSXFragment, Program,
    VariableDeclarator,
};
use oxc_ast_visit::{Visit, walk};
use oxc_semantic::{NodeId as SyntaxId, SemanticBuilder, SymbolId};
use oxc_span::GetSpan;
use oxc_syntax::scope::ScopeFlags;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    braces::{Braces, RendersChildNodes, Untold},
    tree::{Kind, Node, NodeId, Place, SourceTree, Span, Value},
};

/// How many elements to look at in a file, each once for each call that gives it something else. What has more is left as it
/// is written. A large file of an application takes some thousands.
const MAX_ELEMENTS: usize = 20_000;

/// How many variables of the module to go through from one to the next. The analysis tells of two at most, as it takes only
/// one that nothing but JSX reads for a constant when its value is a name: this is what ends it whatever that tells.
const MAX_VARIABLES: usize = 10;

/// How many values to go through from one to the next, as each of `l = [...l, <b/>]` is in the next one. The calls of
/// [`Values::given_by`] are in each other as deep.
const MAX_DEPTH: usize = 100;

/// Puts the elements of a tree where they are rendered.
pub(crate) fn place(tree: &mut SourceTree, program: &Program<'_>) {
    let expressions = tree.nodes.iter().filter(|node| only_untold(node).is_some());
    if expressions.clone().next().is_none() {
        return;
    }
    let names = Names::of(tree, program);
    let asked: Vec<usize> = expressions
        .filter(|node| only_untold(node).is_some_and(|untold| names.may_give_an_element(tree, untold.span)))
        .map(|node| node.span.start)
        .collect();
    if asked.is_empty() {
        return;
    }
    // This sets the ids of the syntax tree, by which the analysis takes a function
    let semantic = SemanticBuilder::new().with_build_nodes(true).build(program).semantic;
    let mut around = Around {
        functions: vec![],
        variable: None,
        owners: FxHashMap::default(),
        children: FxHashMap::default(),
    };
    around.visit_program(program);
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let mut values = Values {
        analysis: &analysis,
        nodes: NodesBySpan::of(tree),
        children: &around.children,
        given: FxHashMap::default(),
        looked_at: 0,
    };
    let mut known = FxHashSet::default();
    let mut pending = asked;
    while !pending.is_empty() {
        for expression in std::mem::take(&mut pending) {
            let Some(owner) = around.owners.get(&expression).filter(|owner| known.insert(*owner)) else {
                continue;
            };
            values.look_at_owner(owner);
            if values.looked_at > MAX_ELEMENTS {
                return;
            }
        }
        // What a function in the file is called with is not all that it can be: it is asked by itself too
        let given = values.given.iter().filter(|(_, given)| given.has_elements());
        pending.extend(given.map(|(id, _)| tree.nodes[*id].span.start));
        pending.retain(|start| around.owners.get(start).is_some_and(|owner| !known.contains(owner)));
    }
    let given = values.given;
    Placing::new(tree).place(given);
}

fn only_untold(node: &Node) -> Option<Untold> {
    match &node.kind {
        Kind::Expression(Braces { only_untold, .. }) => *only_untold,
        _ => None,
    }
}

impl Span {
    fn has(self, other: Self) -> bool {
        self.start <= other.start && other.end <= self.end
    }
}

/// What the names of a file are given, as far as it can be read from the code beside each. A name is taken for one variable
/// wherever it is.
struct Names<'a> {
    /// The names of what is read, by where they are, in the order of the code.
    read: Vec<(usize, &'a str)>,
    bound: Vec<Bound<'a>>,
    /// The names that JSX is given to, or something with such a name in it.
    of_elements: FxHashSet<&'a str>,
    of_functions: FxHashSet<&'a str>,
}

struct Bound<'a> {
    name: &'a str,
    /// The code that gives the value.
    by: Span,
}

impl<'a> Names<'a> {
    fn of(tree: &SourceTree, program: &Program<'a>) -> Self {
        let mut names = Self {
            read: vec![],
            bound: vec![],
            of_elements: FxHashSet::default(),
            of_functions: FxHashSet::default(),
        };
        names.visit_program(program);
        names.read.sort_unstable();
        let mut rest = vec![];
        for bound in std::mem::take(&mut names.bound) {
            if has_element(tree, bound.by) {
                names.of_elements.insert(bound.name);
            } else {
                rest.push(bound);
            }
        }
        let mut given_from: FxHashMap<&str, Vec<&str>> = FxHashMap::default();
        for bound in &rest {
            for name in names.read_in(bound.by) {
                given_from.entry(name).or_default().push(bound.name);
            }
        }
        let mut found: Vec<&str> = names.of_elements.iter().copied().collect();
        while let Some(name) = found.pop() {
            for given in given_from.remove(name).unwrap_or_default() {
                if names.of_elements.insert(given) {
                    found.push(given);
                }
            }
        }
        names
    }

    fn read_in(&self, span: Span) -> impl Iterator<Item = &'a str> {
        let start = self.read.partition_point(|(at, _)| *at < span.start);
        self.read[start..]
            .iter()
            .take_while(move |(at, _)| *at < span.end)
            .map(|(_, name)| *name)
    }

    fn may_give_an_element(&self, tree: &SourceTree, code: Span) -> bool {
        self.read_in(code).any(|name| self.of_elements.contains(name))
            || (self.read_in(code).any(|name| self.of_functions.contains(name)) && has_element(tree, code))
    }

    fn bind(&mut self, name: &'a str, value: &Expression<'a>) {
        if matches!(
            value.get_inner_expression(),
            Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
        ) {
            self.of_functions.insert(name);
        }
        self.bound.push(Bound {
            name,
            by: value.span().into(),
        });
    }
}

/// Whether there is an element in a part of the code.
fn has_element(tree: &SourceTree, code: Span) -> bool {
    let first = tree.nodes.partition_point(|node| node.span.start < code.start);
    tree.nodes[first..]
        .iter()
        .take_while(|node| node.span.start < code.end)
        .any(|node| matches!(node.kind, Kind::Element(_)))
}

impl<'a> Visit<'a> for Names<'a> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        self.read.push((it.span.start as usize, it.name.as_str()));
    }

    fn visit_variable_declarator(&mut self, it: &VariableDeclarator<'a>) {
        if let Some(value) = &it.init {
            let mut names = BoundNames(vec![]);
            names.visit_binding_pattern(&it.id);
            for name in names.0 {
                self.bind(name, value);
            }
        }
        walk::walk_variable_declarator(self, it);
    }

    fn visit_assignment_expression(&mut self, it: &AssignmentExpression<'a>) {
        if let AssignmentTarget::AssignmentTargetIdentifier(name) = &it.left {
            self.bind(name.name.as_str(), &it.right);
        }
        walk::walk_assignment_expression(self, it);
    }

    fn visit_function(&mut self, it: &FunctionNode<'a>, flags: ScopeFlags) {
        if let Some(id) = &it.id {
            self.of_functions.insert(id.name.as_str());
            self.bound.push(Bound {
                name: id.name.as_str(),
                by: it.span.into(),
            });
        }
        walk::walk_function(self, it, flags);
    }

    /// What a list is given: `list.push(<li />)`
    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        if let Expression::StaticMemberExpression(member) = &it.callee
            && let Expression::Identifier(list) = &member.object
            && member.property.name == "push"
        {
            self.bound.push(Bound {
                name: list.name.as_str(),
                by: it.span.into(),
            });
        }
        walk::walk_call_expression(self, it);
    }
}

struct BoundNames<'a>(Vec<&'a str>);

impl<'a> Visit<'a> for BoundNames<'a> {
    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        self.0.push(it.name.as_str());
    }

    fn visit_expression(&mut self, _: &Expression<'a>) {}
}

/// What makes the value of an expression that is asked for.
#[derive(Clone, PartialEq, Eq, Hash)]
struct Owner {
    /// The functions around it, the outermost one first.
    functions: Vec<SyntaxId>,
    /// The variable of the module that it is in the value of.
    variable: Option<SymbolId>,
}

/// Finds what is around each expression between the tags of an element, and what the analysis has as the children of each element.
struct Around {
    functions: Vec<SyntaxId>,
    variable: Option<SymbolId>,
    /// By where the expression starts.
    owners: FxHashMap<usize, Owner>,
    /// By the span of the element: those that are rendered, each by where it starts when it is an expression.
    children: FxHashMap<oxc_span::Span, Vec<Option<usize>>>,
}

impl Around {
    fn function(&mut self, function: SyntaxId, visit: impl FnOnce(&mut Self)) {
        self.functions.push(function);
        visit(self);
        self.functions.pop();
    }

    fn children(&mut self, element: oxc_span::Span, children: &[JSXChild<'_>]) {
        let children = children.iter().filter_map(|child| match child {
            JSXChild::Text(text) => is_rendered(&text.value).then_some(None),
            JSXChild::ExpressionContainer(container) => match container.expression {
                JSXExpression::EmptyExpression(_) => None,
                _ => Some(Some(container.span.start as usize)),
            },
            JSXChild::Element(_) | JSXChild::Fragment(_) | JSXChild::Spread(_) => Some(None),
        });
        let children: Vec<_> = children.collect();
        for start in children.iter().flatten() {
            let owner = Owner {
                functions: self.functions.clone(),
                variable: self.variable,
            };
            self.owners.insert(*start, owner);
        }
        self.children.insert(element, children);
    }
}

fn children_of(children: &FxHashMap<oxc_span::Span, Vec<Option<usize>>>, element: oxc_span::Span) -> &[Option<usize>] {
    children.get(&element).map_or(&[], Vec::as_slice)
}

/// Whether something is left of a text when its lines are put together (`collapse` of [`crate::text`]).
fn is_rendered(text: &str) -> bool {
    !text.contains(['\n', '\r']) || text.contains(|ch| !matches!(ch, ' ' | '\t' | '\n' | '\r'))
}

impl<'a> Visit<'a> for Around {
    fn visit_function(&mut self, it: &FunctionNode<'a>, flags: ScopeFlags) {
        self.function(it.node_id(), |around| walk::walk_function(around, it, flags));
    }

    fn visit_arrow_function_expression(&mut self, it: &ArrowFunctionExpression<'a>) {
        self.function(it.node_id(), |around| walk::walk_arrow_function_expression(around, it));
    }

    fn visit_variable_declarator(&mut self, it: &VariableDeclarator<'a>) {
        let outer = self.variable;
        if self.functions.is_empty() {
            self.variable = it.id.get_binding_identifier().map(BindingIdentifier::symbol_id);
        }
        walk::walk_variable_declarator(self, it);
        self.variable = outer;
    }

    fn visit_jsx_element(&mut self, it: &JSXElement<'a>) {
        self.children(it.span, &it.children);
        walk::walk_jsx_element(self, it);
    }

    fn visit_jsx_fragment(&mut self, it: &JSXFragment<'a>) {
        self.children(it.span, &it.children);
        walk::walk_jsx_fragment(self, it);
    }
}

struct NodesBySpan {
    elements: FxHashMap<Range<usize>, NodeId>,
    /// By where they start.
    expressions: FxHashMap<usize, NodeId>,
}

impl NodesBySpan {
    fn of(tree: &SourceTree) -> Self {
        let mut nodes = Self {
            elements: FxHashMap::default(),
            expressions: FxHashMap::default(),
        };
        for (id, Node { span, kind, .. }) in tree.nodes.iter().enumerate() {
            match kind {
                Kind::Element(_) => _ = nodes.elements.insert(span.start..span.end, id),
                Kind::Expression(_) => _ = nodes.expressions.insert(span.start, id),
                _ => {}
            }
        }
        nodes
    }

    fn element(&self, span: Option<oxc_span::Span>) -> Option<NodeId> {
        let Span { start, end } = span?.into();
        self.elements.get(&(start..end)).copied()
    }
}

/// What an expression gives.
#[derive(Debug, Clone, Default)]
struct Given {
    /// One for each value that it can have, with nothing in it for one that renders no element.
    alternatives: Vec<Alternative>,
    /// Whether it may give an element that is not among them.
    has_unknown: bool,
    /// Whether it may give a text.
    has_text: bool,
    /// Whether the elements are not all that decides what is rendered: some of a list, or more than one value of an item.
    is_unclear: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Hash)]
struct Alternative {
    elements: Vec<NodeId>,
    /// Whether they are rendered for each item of a list.
    is_each: bool,
}

impl Given {
    /// Of a value that is not followed.
    fn untold() -> Self {
        Self {
            has_unknown: true,
            is_unclear: true,
            ..Self::default()
        }
    }

    /// Makes one of all alternatives when they do not decide what is rendered. The versions of a list that takes itself in
    /// again and again would have more of them each time.
    fn simplify(mut self) -> Self {
        if !self.is_unclear || self.alternatives.len() < 2 {
            return self;
        }
        let count = self.alternatives.len();
        let mut all = Alternative::default();
        let mut seen = FxHashSet::default();
        self.alternatives.retain(|alternative| !alternative.elements.is_empty());
        let has_empty = self.alternatives.len() < count;
        for Alternative { elements, is_each } in std::mem::take(&mut self.alternatives) {
            all.is_each |= is_each;
            all.elements
                .extend(elements.into_iter().filter(|element| seen.insert(*element)));
        }
        if has_empty {
            self.add(Alternative::default());
        }
        self.add(all);
        self
    }

    fn has_elements(&self) -> bool {
        self.alternatives
            .iter()
            .any(|alternative| !alternative.elements.is_empty())
    }

    fn add(&mut self, alternative: Alternative) {
        if !self.alternatives.contains(&alternative) {
            self.alternatives.push(alternative);
        }
    }

    /// Adds what another call gives.
    fn join(&mut self, other: Self) {
        let with_elements = |given: &Self| {
            let mut alternatives = given.alternatives.clone();
            alternatives.retain(|alternative| !alternative.elements.is_empty());
            alternatives
        };
        let (known, new) = (with_elements(self), with_elements(&other));
        self.is_unclear |= other.is_unclear || (!known.is_empty() && !new.is_empty() && known != new);
        self.has_unknown |= other.has_unknown;
        self.has_text |= other.has_text;
        for alternative in other.alternatives {
            self.add(alternative);
        }
    }
}

/// What is known of the values of one function while they are followed.
#[derive(Default)]
struct Following<'a> {
    /// What each value gives, and `None` for one that is being followed: a list that is made in a loop has itself in it.
    /// Each is asked once, as a value can be in many others.
    known: FxHashMap<markuplint_js_analysis::Value, Option<Given>>,
    /// The elements that make the values.
    made: Vec<Origin<'a>>,
    depth: usize,
}

struct Values<'t, 's> {
    analysis: &'t Analysis<'s>,
    nodes: NodesBySpan,
    children: &'t FxHashMap<oxc_span::Span, Vec<Option<usize>>>,
    /// For each expression.
    given: FxHashMap<NodeId, Given>,
    looked_at: usize,
}

impl Values<'_, '_> {
    fn look_at_owner(&mut self, owner: &Owner) {
        // The analysis cannot read everything, and what is around a function can be such a thing (a class)
        for function in &owner.functions {
            let memory = Allocator::default();
            if let Some(Ok(function)) = self.analysis.function(*function, &memory) {
                self.look_at(&function);
                return;
            }
        }
        if owner.functions.is_empty()
            && let Some(variable) = owner.variable
        {
            let memory = Allocator::default();
            if let Some(Ok(function)) = self.analysis.variable(variable, &memory) {
                self.look_at(&function);
            }
        }
    }

    /// Finds what the expressions of a function give, and those of the functions that they call.
    fn look_at(&mut self, function: &Function<'_>) {
        let mut pending = function.elements();
        let mut following = Following::default();
        let mut seen = FxHashSet::default();
        while let Some(origin) = pending.pop() {
            let (span, values) = match &origin {
                Origin::Element(element) => (element.span, element.children.clone()),
                Origin::Fragment { children, span } => (*span, children.clone()),
                _ => continue,
            };
            if !seen.insert(origin) {
                continue;
            }
            self.looked_at += 1;
            if self.looked_at > MAX_ELEMENTS {
                return;
            }
            let children = span.map_or(&[][..], |span| children_of(self.children, span));
            // The two are told by different code, so what does not fit is not taken
            let is_told = children.len() == values.len();
            for (index, value) in values.into_iter().enumerate() {
                let given = self.given_by(function, value, &mut following, 0);
                pending.append(&mut following.made);
                let expression = children.get(index).copied().flatten().filter(|_| is_told);
                if let Some(id) = expression.and_then(|start| self.nodes.expressions.get(&start)) {
                    match self.given.entry(*id) {
                        std::collections::hash_map::Entry::Occupied(mut known) => known.get_mut().join(given),
                        std::collections::hash_map::Entry::Vacant(new) => _ = new.insert(given),
                    }
                }
            }
        }
    }

    /// `variables` is how many of the module were gone through.
    fn given_by<'a>(
        &self,
        function: &Function<'a>,
        value: markuplint_js_analysis::Value,
        following: &mut Following<'a>,
        variables: usize,
    ) -> Given {
        if let Some(known) = following.known.get(&value) {
            return known.clone().unwrap_or_else(Given::untold);
        }
        if following.depth == MAX_DEPTH {
            return Given::untold();
        }
        following.known.insert(value, None);
        following.depth += 1;
        let given = self.given_by_origins(function, value, following, variables).simplify();
        following.depth -= 1;
        following.known.insert(value, Some(given.clone()));
        given
    }

    fn given_by_origins<'a>(
        &self,
        function: &Function<'a>,
        value: markuplint_js_analysis::Value,
        following: &mut Following<'a>,
        variables: usize,
    ) -> Given {
        let mut given = Given::default();
        for origin in function.origins(value) {
            match &origin {
                Origin::Element(markuplint_js_analysis::Element { span, .. }) | Origin::Fragment { span, .. } => {
                    match self.nodes.element(*span) {
                        Some(id) => given.add(Alternative {
                            elements: vec![id],
                            is_each: false,
                        }),
                        None => given.has_unknown = true,
                    }
                    following.made.push(origin);
                }
                Origin::List(items) => {
                    let list = self.given_by_list(function, items, following, variables);
                    given.has_unknown |= list.has_unknown;
                    given.has_text |= list.has_text;
                    given.is_unclear |= list.is_unclear;
                    list.alternatives
                        .into_iter()
                        .for_each(|alternative| given.add(alternative));
                }
                Origin::Literal(_) | Origin::Text(_) | Origin::Falsy => {
                    given.has_text |= is_text(&origin);
                    given.add(Alternative::default());
                }
                Origin::Outside(Outside::Variable(symbol)) => {
                    let memory = Allocator::default();
                    match self.analysis.variable(*symbol, &memory) {
                        Some(Ok(variable)) if variables < MAX_VARIABLES => {
                            let inner =
                                self.given_by(&variable, variable.result(), &mut Following::default(), variables + 1);
                            given.has_unknown |= inner.has_unknown;
                            given.has_text |= inner.has_text;
                            given.is_unclear |= inner.is_unclear;
                            inner
                                .alternatives
                                .into_iter()
                                .for_each(|alternative| given.add(alternative));
                        }
                        _ => given.has_unknown = true,
                    }
                }
                Origin::Param(_)
                | Origin::Property { .. }
                | Origin::Rest { .. }
                | Origin::Object(_)
                | Origin::Function(_)
                | Origin::This
                | Origin::Outside(_)
                | Origin::Unknown => given.has_unknown = true,
            }
        }
        given
    }

    fn given_by_list<'a>(
        &self,
        function: &Function<'a>,
        items: &[Item],
        following: &mut Following<'a>,
        variables: usize,
    ) -> Given {
        let mut given = Given::default();
        let mut all = Alternative::default();
        let mut seen = FxHashSet::default();
        let mut with_elements = 0;
        for item in items {
            let (Item::One(value) | Item::Each(value) | Item::Any(value)) = *item;
            let Given {
                mut alternatives,
                has_unknown,
                has_text,
                is_unclear,
            } = self.given_by(function, value, following, variables);
            given.has_unknown |= has_unknown;
            given.has_text |= has_text;
            given.is_unclear |= is_unclear;
            let count = alternatives.len();
            alternatives.retain(|alternative| !alternative.elements.is_empty());
            // An item that can be left out is so by itself, and not with the others
            let is_optional = has_unknown || alternatives.len() < count;
            given.is_unclear |= alternatives.len() > 1 || (is_optional && !alternatives.is_empty() && items.len() > 1);
            for Alternative { elements, is_each } in alternatives {
                with_elements += 1;
                all.is_each |= is_each || matches!(item, Item::Any(_));
                // One that is in the list more than once is where it is first
                all.elements
                    .extend(elements.into_iter().filter(|element| seen.insert(*element)));
            }
            if is_optional && items.len() == 1 {
                given.add(Alternative::default());
            }
        }
        given.is_unclear |= all.is_each && with_elements > 1;
        given.add(all);
        given
    }
}

/// Whether a value is rendered as a text. One that is falsy in a condition is taken for nothing, as it is of `{a && <b/>}`.
fn is_text(value: &Origin<'_>) -> bool {
    match value {
        Origin::Literal(Literal::String(text)) => !text.is_empty(),
        Origin::Literal(Literal::Number(_)) | Origin::Text(_) => true,
        _ => false,
    }
}

/// Changes the places of the nodes.
struct Placing<'t> {
    tree: &'t mut SourceTree,
    /// The nodes that are written in each one, by code alone.
    written: FxHashMap<NodeId, Vec<NodeId>>,
    /// The elements that have their place.
    placed: FxHashSet<NodeId>,
    /// The nodes that stood around an element that has its place now.
    dropped: FxHashSet<NodeId>,
}

impl<'t> Placing<'t> {
    fn new(tree: &'t mut SourceTree) -> Self {
        let mut written: FxHashMap<_, Vec<_>> = FxHashMap::default();
        for (id, node) in tree.nodes.iter().enumerate() {
            if let Place::Expression(outer) = node.place
                && !node.is_apart
            {
                written.entry(outer).or_default().push(id);
            }
        }
        Self {
            tree,
            written,
            placed: FxHashSet::default(),
            dropped: FxHashSet::default(),
        }
    }

    fn place(mut self, given: FxHashMap<NodeId, Given>) {
        let mut given: Vec<_> = given.into_iter().collect();
        given.sort_unstable_by_key(|(id, _)| *id);
        // What is written in the code of an expression is in place there, wherever else it is rendered
        for (expression, given) in &given {
            self.place_written(*expression, given);
        }
        for (expression, given) in given {
            self.place_others(expression, given);
        }
        if !self.placed.is_empty() {
            self.reorder();
        }
    }

    /// The node that an element is in, through the one that stands around it.
    fn outer(&self, element: NodeId) -> Option<NodeId> {
        let of = |id: NodeId| match self.tree.nodes[id].place {
            Place::Expression(outer) => Some(outer),
            _ => None,
        };
        let outer = of(element)?;
        match self.tree.nodes[outer].kind {
            Kind::Unknown => of(outer),
            _ => Some(outer),
        }
    }

    /// Whether nothing is known of what is around an element.
    fn is_open(&self, element: NodeId) -> bool {
        let node = &self.tree.nodes[element];
        match node.place {
            Place::Root => true,
            Place::Child(_) | Place::Attribute(..) => false,
            Place::Expression(outer) => node.is_apart || matches!(self.tree.nodes[outer].kind, Kind::Unknown),
        }
    }

    fn put(&mut self, element: NodeId, into: NodeId) {
        if let Place::Expression(outer) = self.tree.nodes[element].place
            && matches!(self.tree.nodes[outer].kind, Kind::Unknown)
        {
            self.dropped.insert(outer);
        }
        let node = &mut self.tree.nodes[element];
        node.place = Place::Expression(into);
        node.is_apart = false;
        self.placed.insert(element);
    }

    fn untold(&self, expression: NodeId) -> Option<Untold> {
        only_untold(&self.tree.nodes[expression])
    }

    /// The elements that are written in the part of the expression that does not tell what it gives, and that it gives.
    fn place_written(&mut self, expression: NodeId, given: &Given) {
        let Some(untold) = self.untold(expression) else {
            return;
        };
        let elements: Vec<_> = given
            .alternatives
            .iter()
            .flat_map(|it| it.elements.iter().copied())
            .collect();
        let is_written = |element: NodeId| untold.span.has(self.tree.nodes[element].span);
        if elements.is_empty() || !elements.iter().all(|element| is_written(*element)) {
            return;
        }
        for element in elements {
            if self.is_open(element) && self.outer(element) == Some(expression) {
                self.put(element, expression);
            }
        }
        if let Kind::Expression(braces) = &mut self.tree.nodes[expression].kind {
            braces.renders_unknown_element = given.has_unknown;
            braces.only_untold = None;
        }
    }

    fn place_others(&mut self, expression: NodeId, mut given: Given) {
        let Some(untold) = self.untold(expression) else {
            return;
        };
        if given.is_unclear {
            return;
        }
        for alternative in &mut given.alternatives {
            alternative.elements.retain(|element| {
                // One that a function in the expression keeps in a variable is not in place there
                let Node { span, is_apart, .. } = self.tree.nodes[*element];
                let is_beside = !is_apart && self.outer(*element) == Some(expression) && !untold.span.has(span);
                let is_taken =
                    self.placed.contains(element) || !self.is_open(*element) || self.is_around(*element, expression);
                given.has_unknown |= is_taken && !is_beside;
                !is_taken && !is_beside
            });
            alternative.elements.dedup();
        }
        let has_other = given.alternatives.iter().any(|it| it.elements.is_empty()) || given.has_unknown;
        given
            .alternatives
            .retain(|alternative| !alternative.elements.is_empty());
        let (elements, is_each, renders_child_nodes) = match &given.alternatives[..] {
            [] => return,
            [all] => {
                if !all
                    .elements
                    .is_sorted_by_key(|element| self.tree.nodes[*element].span.start)
                {
                    return;
                }
                let rendered = if has_other || all.is_each {
                    RendersChildNodes::Together
                } else {
                    RendersChildNodes::Always
                };
                (all.elements.clone(), all.is_each, rendered)
            }
            several if several.iter().all(|it| it.elements.len() == 1 && !it.is_each) => {
                let elements = several.iter().map(|it| it.elements[0]).collect();
                (elements, false, RendersChildNodes::One)
            }
            _ => return,
        };
        self.put_value(
            expression,
            untold,
            &elements,
            Value {
                renders_child_nodes: Some(renders_child_nodes),
                is_each,
                renders_unknown_element: given.has_unknown,
                renders_text: given.has_text,
            },
        );
    }

    /// Puts the elements into a node of their own, for the part of the expression that gives them.
    fn put_value(&mut self, expression: NodeId, untold: Untold, elements: &[NodeId], mut value: Value) {
        let id = self.tree.nodes.len();
        let elements: FxHashSet<_> = elements.iter().copied().collect();
        let mut has_others = false;
        for other in self.written.remove(&expression).unwrap_or_default() {
            let node = &self.tree.nodes[other];
            if node.place != Place::Expression(expression) || elements.contains(&other) || self.dropped.contains(&other)
            {
                continue;
            }
            if !untold.span.has(node.span) {
                has_others = true;
                continue;
            }
            // It is given to the code. When that does not give it back, nothing tells what becomes of it
            let is_given_back = matches!(node.kind, Kind::Unknown)
                && (self.written.get(&other).into_iter().flatten()).any(|inner| elements.contains(inner));
            if !is_given_back {
                value.renders_child_nodes = None;
                value.renders_unknown_element = true;
                self.tree.nodes[other].place = Place::Expression(id);
            }
        }
        self.tree.nodes.push(Node {
            span: untold.span,
            place: Place::Expression(expression),
            is_apart: false,
            kind: Kind::Value(value),
        });
        for element in elements {
            self.put(element, id);
        }
        if let Kind::Expression(braces) = &mut self.tree.nodes[expression].kind {
            braces.renders_unknown_element = false;
            braces.renders_child_nodes = match (untold.is_whole, has_others) {
                (true, _) => Some(RendersChildNodes::Always),
                (false, false) => Some(RendersChildNodes::Together),
                (false, true) => None,
            };
        }
    }

    /// Whether a node is written in an element, in its attributes and in the functions there too.
    fn is_around(&self, element: NodeId, node: NodeId) -> bool {
        let mut next = Some(node);
        while let Some(id) = next {
            if id == element {
                return true;
            }
            next = match self.tree.nodes[id].place {
                Place::Root => None,
                Place::Child(outer) | Place::Expression(outer) | Place::Attribute(outer, _) => Some(outer),
            };
        }
        false
    }

    /// Puts each node before what is in it again.
    fn reorder(self) {
        let nodes = std::mem::take(&mut self.tree.nodes);
        let mut inner: Vec<Vec<NodeId>> = vec![vec![]; nodes.len()];
        let mut roots = vec![];
        for (id, node) in nodes.iter().enumerate() {
            if self.dropped.contains(&id) {
                continue;
            }
            match node.place {
                Place::Root => roots.push(id),
                Place::Child(outer) | Place::Expression(outer) | Place::Attribute(outer, _) => inner[outer].push(id),
            }
        }
        let by_place = |ids: &mut Vec<NodeId>| ids.sort_by_key(|id| std::cmp::Reverse(nodes[*id].span.start));
        by_place(&mut roots);
        let mut order = vec![];
        let mut new_ids = vec![0; nodes.len()];
        let mut pending = roots;
        while let Some(id) = pending.pop() {
            new_ids[id] = order.len();
            order.push(id);
            by_place(&mut inner[id]);
            pending.append(&mut inner[id]);
        }
        let mut nodes: Vec<_> = nodes.into_iter().map(Some).collect();
        self.tree.nodes = order
            .into_iter()
            .filter_map(|id| nodes[id].take())
            .map(|mut node| {
                match &mut node.place {
                    Place::Root => {}
                    Place::Child(outer) | Place::Expression(outer) | Place::Attribute(outer, _) => {
                        *outer = new_ids[*outer];
                    }
                }
                node
            })
            .collect();
    }
}
