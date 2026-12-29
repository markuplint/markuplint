use oxc_allocator::{Allocator, ArenaVec, CloneIn};
use oxc_ast::{ast as oxc, ast::BinaryOperator};
use oxc_diagnostics::OxcDiagnostic;
use oxc_span::{GetSpan, Span};
use oxc_str::{Ident, JSChar, JSStr, JSStrBuilder, Str, format_ident, static_ident};
use oxc_syntax::{
    number::ToJsString,
    xml_entities::{decode_entities, decode_entity},
};

use crate::{
    diagnostics,
    react_compiler_hir::{
        environment::Environment,
        *,
    },
    react_compiler_lowering::{
        FunctionNode,
        hir_builder::{Exit, Finally, HirBuilder, LowerSharedState, is_always_reserved_word},
    },
    scope::{BindingKind as AstBindingKind, DeclKind, ScopeId, ScopeResolver, SymbolId},
};

/// Get the Babel-style type name of an Expression node (e.g. "Identifier", "NumericLiteral").
fn build_temporary_place(builder: &mut HirBuilder<'_, '_>, span: Option<Span>) -> Place {
    let id = builder.make_temporary(span);
    Place { identifier: id, reactive: false, effect: Effect::Unknown, span }
}

/// Promote a temporary identifier to a named identifier (for destructuring).
/// Corresponds to TS `promoteTemporary(identifier)`.
fn promote_temporary(builder: &mut HirBuilder<'_, '_>, identifier_id: IdentifierId) {
    let env = builder.environment_mut();
    let decl_id = env.identifiers[identifier_id].declaration_id;
    env.identifiers[identifier_id].name =
        Some(IdentifierName::Promoted(format_ident!(env.allocator, "#t{}", decl_id.index())));
}

/// Lower `value` to a temporary that exists already.
fn lower_value_to<'a>(
    builder: &mut HirBuilder<'a, '_>,
    place: Place,
    value: InstructionValue<'a>,
) {
    let span = value.span().copied();
    builder.push(Instruction {
        id: EvaluationOrder::UNSET,
        lvalue: place,
        value,
        span,
        effects: None,
    });
}

fn lower_value_to_temporary<'a>(
    builder: &mut HirBuilder<'a, '_>,
    value: InstructionValue<'a>,
) -> Result<Place, OxcDiagnostic> {
    // Optimization: if loading an unnamed temporary, skip creating a new instruction
    if let InstructionValue::LoadLocal { ref place, .. } = value {
        let ident = &builder.environment().identifiers[place.identifier];
        if ident.name.is_none() {
            return Ok(*place);
        }
    }
    let span = value.span().cloned();
    let place = build_temporary_place(builder, span);
    lower_value_to(builder, place, value);
    Ok(place)
}

/// Read what two branches wrote to a temporary, where they join. Not upstream's, which has that temporary itself for the
/// value of the expression: [`enter_ssa`](crate::react_compiler_ssa::enter_ssa) would look for it in every block up to the
/// one that uses it.
fn load_joined<'a>(builder: &mut HirBuilder<'a, '_>, joined: Place) -> InstructionValue<'a> {
    let load = |place: Place| InstructionValue::LoadLocal { place, span: place.span };
    let value = build_temporary_place(builder, joined.span);
    lower_value_to(builder, value, load(joined));
    load(value)
}

fn lower_expression_to_temporary<'a>(
    builder: &mut HirBuilder<'a, '_>,
    expr: &oxc::Expression<'a>,
) -> Result<Place, OxcDiagnostic> {
    let value = lower_expression(builder, expr)?;
    lower_value_to_temporary(builder, value)
}

// =============================================================================
// lower_statements
// =============================================================================

/// Lower the statements of a block. Upstream looks for what is used before its declaration, and declares that first. Here the
/// functions that the block declares are made at its start, as the language does. A variable that such a function captures
/// can get its value later: `markuplint-js-analysis/src/captures.rs` finds that on the graph.
fn lower_statements<'a>(
    builder: &mut HirBuilder<'a, '_>,
    statements: &[oxc::Statement<'a>],
) -> Result<(), OxcDiagnostic> {
    lower_declared_functions(builder, statements)?;
    let using = statements.iter().find_map(|statement| match statement {
        oxc::Statement::VariableDeclaration(declaration) => span_of_using(declaration),
        _ => None,
    });
    let using = enter_cleanup(builder, using);
    lower_other_statements(builder, statements)?;
    lower_cleanup(builder, using)
}

fn lower_declared_functions<'a>(
    builder: &mut HirBuilder<'a, '_>,
    statements: &[oxc::Statement<'a>],
) -> Result<(), OxcDiagnostic> {
    for function in statements.iter().filter_map(declared_function) {
        lower_function_declaration(builder, function)?;
    }
    Ok(())
}

fn lower_other_statements<'a>(
    builder: &mut HirBuilder<'a, '_>,
    statements: &[oxc::Statement<'a>],
) -> Result<(), OxcDiagnostic> {
    for statement in statements {
        if declared_function(statement).is_none() {
            lower_statement(builder, statement, None)?;
        }
    }
    Ok(())
}

fn declared_function<'b, 'a>(statement: &'b oxc::Statement<'a>) -> Option<&'b oxc::Function<'a>> {
    match statement {
        oxc::Statement::FunctionDeclaration(function) if function.body.is_some() => Some(function),
        _ => None,
    }
}

// =============================================================================
// lower_statement
// =============================================================================

enum FunctionBody<'b, 'a> {
    Block(&'b oxc::FunctionBody<'a>),
    Expression(&'b oxc::Expression<'a>),
    /// The body of a static block of a class. Not upstream's.
    Statements(&'b [oxc::Statement<'a>]),
}

type LowerInnerResult<'a> = Result<HirFunction<'a>, OxcDiagnostic>;

/// Main entry point: lower a function AST node into HIR.
///
/// Receives a `FunctionNode` (discovered by the entrypoint) and lowers it to HIR.
pub fn lower<'a>(
    func: &FunctionNode<'_, 'a>,
    scope: &ScopeResolver<'_>,
    env: &mut Environment<'a>,
) -> Result<HirFunction<'a>, OxcDiagnostic> {
    // Extract params, body, generator, is_async, span, scope_id, and the AST function's own id
    // Note: `id` param may include inferred names (e.g., from `const Foo = () => {}`),
    // but the HIR function's `id` field should only include the function's own AST id
    // (FunctionDeclaration.id or FunctionExpression.id, NOT arrow functions).
    // Outlined declarations are inserted as siblings of a declaration root,
    // so references to bindings in the containing lexical scope remain valid.
    // Arrow and function-expression roots are appended to the program body and
    // must keep any such function inline.
    env.allow_outer_lexical_outlining = match func {
        FunctionNode::Function(f) => f.is_declaration(),
        FunctionNode::Arrow(_) | FunctionNode::Expression(_) => false,
    };

    let (params, body, generator, is_async, span, ast_id, ast_id_span) = match func {
        FunctionNode::Function(f) => {
            let body_ref = f.body.as_deref().expect("component function has a body");
            (
                Some(f.params.as_ref()),
                FunctionBody::Block(body_ref),
                f.generator,
                f.r#async,
                f.span,
                f.id.as_ref().map(|id| id.name),
                f.id.as_ref().map(|id| id.span),
            )
        }
        FunctionNode::Arrow(arrow) => {
            let body = arrow.get_expression().map_or_else(
                || FunctionBody::Block(arrow.get_function_body().unwrap()),
                FunctionBody::Expression,
            );
            (Some(arrow.params.as_ref()), body, false, arrow.r#async, arrow.span, None, None)
        }
        FunctionNode::Expression(expression) => {
            (None, FunctionBody::Expression(expression), false, false, expression.span(), None, None)
        }
    };

    let scope_id = func.scope_id().unwrap_or_else(|| scope.program_scope());

    let mut shared = LowerSharedState::new();

    lower_inner(
        params,
        body,
        ast_id,
        ast_id_span,
        generator,
        is_async,
        span,
        scope,
        env,
        &mut shared,
        scope_id,
        scope_id, // component_scope = function_scope for top-level
        true,     // is_top_level
    )
}

// =============================================================================
// Stubs for future milestones
// =============================================================================

/// Result of resolving an identifier for assignment.
#[allow(clippy::too_many_arguments)]
fn lower_inner<'a>(
    params: Option<&oxc::FormalParameters<'a>>,
    body: FunctionBody<'_, 'a>,
    id: Option<Ident<'a>>,
    id_span: Option<Span>,
    generator: bool,
    is_async: bool,
    span: Span,
    scope: &ScopeResolver<'_>,
    env: &mut Environment<'a>,
    shared: &mut LowerSharedState<'a>,
    function_scope: ScopeId,
    component_scope: ScopeId,
    is_top_level: bool,
) -> LowerInnerResult<'a> {
    let mut builder =
        HirBuilder::new(env, scope, shared, function_scope, component_scope, None);

    let alloc = builder.environment().allocator;

    // A named function expression has a private binding in its own scope. It is
    // initialized to the function object when the function is created, rather
    // than by an instruction in the body, so retain it as an entry definition.
    // Function declarations resolve through their enclosing scope and continue
    // to use the normal local/context lowering paths.
    let self_binding = if let Some(name) = id
        && let Some(symbol_id) = scope.get_binding(function_scope, name.as_str())
        && scope.decl_kind(symbol_id) == DeclKind::FunctionExpression
        && !scope.reference_ids(symbol_id).is_empty()
    {
        let identifier = builder.resolve_binding_with_span(name, symbol_id, id_span)?;
        Some(Place { identifier, effect: Effect::Unknown, reactive: false, span: id_span })
    } else {
        None
    };

    // Process parameters.
    let mut hir_params = ArenaVec::new_in(&alloc);
    for param in params.iter().flat_map(|params| &params.items) {
        if param.initializer.is_none()
            && let oxc::BindingPattern::BindingIdentifier(ident) = &param.pattern
        {
            if is_always_reserved_word(ident.name.as_str()) {
                return Err(diagnostics::reserved_identifier(
                    ident.name.as_str(),
                    Some(ident.span),
                ));
            }
            let param_span = ident.span;
            let mut binding = builder.resolve_identifier(
                ident.name,
                param_span,
                builder.scope().resolve_binding_identifier(ident),
            )?;
            if !matches!(binding, VariableBinding::Identifier { .. })
                && let Some(symbol_id) = builder
                    .scope()
                    .find_binding_in_descendants(ident.name.as_str(), builder.function_scope())
            {
                let binding_kind = crate::react_compiler_lowering::convert_binding_kind(
                    &builder.scope().binding_kind(symbol_id),
                );
                let identifier =
                    builder.resolve_binding_with_span(ident.name, symbol_id, Some(param_span))?;
                binding = VariableBinding::Identifier { identifier, binding_kind };
            }
            match binding {
                VariableBinding::Identifier { identifier, .. } => {
                    builder.set_identifier_declaration_span(identifier, param_span);
                    let place = Place {
                        identifier,
                        effect: Effect::Unknown,
                        reactive: false,
                        span: Some(param_span),
                    };
                    hir_params.push(ParamPattern::Place(place));
                }
                _ => {
                    builder.record_diagnostic(diagnostics::missing_parameter_binding(
                        ident.name.as_str(),
                        ident.span,
                    ));
                }
            }
            continue;
        }
        // Destructuring (`{a}`, `[a]`), defaulted (`x = 1`, `{a} = obj`), and any
        // other non-plain-identifier param. Babel modeled a default param as an
        // `AssignmentPattern` param node; in oxc the default lives in
        // `FormalParameter.initializer` alongside the underlying `pattern`.
        // Create a temporary place for the param value, promote it, push it as the
        // param, then delegate the binding via `lower_binding_pattern` (running
        // the default ternary first when an initializer is present).
        let param_span = param.span;
        let place = build_temporary_place(&mut builder, Some(param_span));
        promote_temporary(&mut builder, place.identifier);
        hir_params.push(ParamPattern::Place(Place { span: None, ..place }));
        let value = if let Some(initializer) = &param.initializer {
            lower_default_to_temp(&mut builder, param_span, initializer, place)?
        } else {
            place
        };
        lower_binding_pattern(&mut builder, InstructionKind::Let, &param.pattern, value)?;
    }

    // Rest parameter (`...rest`). Babel modeled this as a `RestElement` param; in
    // oxc it is the separate `params.rest` field. Push a spread param place and
    // delegate the binding of the rest argument.
    if let Some(rest) = params.and_then(|params| params.rest.as_ref()) {
        let rest_span = rest.span;
        let place = build_temporary_place(&mut builder, Some(rest_span));
        hir_params.push(ParamPattern::Spread(SpreadPattern { place, span: Some(rest_span) }));
        lower_binding_pattern(&mut builder, InstructionKind::Let, &rest.rest.argument, place)?;
    }

    // Not upstream's, which has no constructors: TypeScript writes these to `this`
    for param in params.iter().flat_map(|params| &params.items) {
        if let oxc::BindingPattern::BindingIdentifier(id) = &param.pattern
            && param.has_modifier()
        {
            let symbol = builder.scope().resolve_binding_identifier(id);
            let value = lower_identifier(&mut builder, id.name, id.span, symbol)?;
            let this = implicit_value(static_ident!("this"), param.span);
            let object = lower_value_to_temporary(&mut builder, this)?;
            let property = MemberProperty::Literal(PropertyLiteral::String(id.name));
            let member = AssignmentReference::Member { object, property, computed: false, span: param.span };
            assign_reference(&mut builder, member, value)?;
        }
    }

    // Not upstream's, which does not take `var`: such a variable is there from the start of the function
    let mut variables: Vec<_> = scope
        .bindings_in(function_scope)
        .filter(|&symbol_id| {
            // An expression has none. That of a variable is lowered in the scope of the module, whose variables are not its own
            !matches!(body, FunctionBody::Expression(_))
                && scope.binding_kind(symbol_id) == AstBindingKind::Var
                && !scope.is_ambient_binding(symbol_id)
        })
        .collect();
    // In the order of the source: that of a hash table depends on the platform
    variables.sort_unstable();
    for symbol_id in variables {
        let span = Some(scope.symbol_span(symbol_id));
        let name = scope.symbol_ident_in(symbol_id, alloc);
        let identifier = builder.resolve_binding_with_span(name, symbol_id, span)?;
        let place = Place { identifier, effect: Effect::Unknown, reactive: false, span };
        let lvalue = LValue { kind: InstructionKind::Let, place };
        lower_value_to_temporary(&mut builder, InstructionValue::DeclareLocal { lvalue, span })?;
    }

    // Lower the body
    let mut body_span = None;
    let mut directives = ArenaVec::new_in(&alloc);
    match body {
        FunctionBody::Expression(expr) => {
            let fallthrough = builder.reserve(BlockKind::Block);
            let value = lower_expression_to_temporary(&mut builder, expr)?;
            builder.terminate_with_continuation(
                Terminal::Return {
                    value,
                    return_variant: ReturnVariant::Implicit,
                    id: EvaluationOrder::UNSET,
                    span: None,
                    effects: None,
                },
                fallthrough,
            );
        }
        FunctionBody::Block(block) => {
            body_span = Some(block.span);
            directives = ArenaVec::from_iter_in(
                block.directives.iter().map(|d| FunctionDirective {
                    raw: d.directive,
                    value: d.expression.value,
                    span: d.span,
                    expression_span: d.expression.span,
                }),
                &alloc,
            );
            lower_statements(&mut builder, &block.statements)?;
        }
        FunctionBody::Statements(statements) => lower_statements(&mut builder, statements)?,
    }

    // Emit final Return(Void, undefined)
    let undefined_value =
        InstructionValue::Primitive { value: PrimitiveValue::Undefined, span: None };
    let return_value = lower_value_to_temporary(&mut builder, undefined_value)?;
    builder.terminate(
        Terminal::Return {
            value: return_value,
            return_variant: ReturnVariant::Void,
            id: EvaluationOrder::UNSET,
            span: None,
            effects: None,
        },
        None,
    );

    // Build the HIR
    let has_outer_lexical_reference = builder.has_outer_lexical_reference();
    let (hir_body, instructions) = builder.build()?;
    let instructions = ArenaVec::from_iter_in(instructions, &env.allocator);

    // Create the returns place
    let returns =
        crate::react_compiler_lowering::hir_builder::create_temporary_place(env, Some(span));

    Ok(HirFunction {
        span: Some(span),
        body_span,
        id,
        id_span,
        self_binding,
        name_hint: None,
        fn_type: if is_top_level { env.fn_type } else { ReactFunctionType::Other },
        params: hir_params,
        returns,
        // Not upstream's: nothing is collected here, so that a pass of upstream that reads it finds nothing.
        // `markuplint-js-analysis/src/captures.rs` finds on the graph what a function captures
        context: ArenaVec::new_in(&env.allocator),
        has_outer_lexical_reference,
        body: hir_body,
        instructions,
        generator,
        is_async,
        is_memo_callback: false,
        preserve_memo_callback_scope: false,
        directives,
        aliasing_effects: None,
    })
}

// =============================================================================
// lower_expression / lower_statement — Stage 1a skeleton catch-all arms.
//
// Arms are ported incrementally from `git show HEAD:.../build_hir.rs` + the
// convert-ast reference. Until an arm lands, the catch-all bails to an undefined
// primitive / no-op so the crate compiles and the differential green-set grows.
// =============================================================================

// =============================================================================
// lower_identifier
// =============================================================================

/// Resolve an identifier to a Place. Local/context identifiers return a Place
/// referencing the binding; globals/imports emit a LoadGlobal. AST-agnostic.
fn lower_identifier<'a>(
    builder: &mut HirBuilder<'a, '_>,
    name: Ident<'a>,
    span: Span,
    symbol: Option<SymbolId>,
) -> Result<Place, OxcDiagnostic> {
    // Not upstream's: only sloppy mode has variables with these names. A call of the one can still be a direct call of
    // the real `eval`, and the other can hold the `arguments` of the function, or not be the variable that is read
    if symbol.is_some() {
        match name.as_str() {
            "eval" => builder.record_error(diagnostics::unsupported_eval(span))?,
            "arguments" => {
                builder.record_error(diagnostics::unsupported_implicit_arguments(span))?;
            }
            _ => {}
        }
    }
    let binding = builder.resolve_identifier(name, span, symbol)?;
    match binding {
        VariableBinding::Identifier { identifier, .. } => {
            Ok(Place { identifier, effect: Effect::Unknown, reactive: false, span: Some(span) })
        }
        _ => {
            let non_local_binding = match binding {
                VariableBinding::Global { name } => {
                    match name.as_str() {
                        "eval" => builder.record_error(diagnostics::unsupported_eval(span))?,
                        "arguments" => {
                            if builder.scope().has_mapped_arguments(builder.function_scope()) {
                                builder.record_error(
                                    diagnostics::unsupported_implicit_arguments(span),
                                )?;
                            }
                            return lower_value_to_temporary(builder, implicit_value(name, span));
                        }
                        _ => {}
                    }
                    NonLocalBinding::Global { name }
                }
                VariableBinding::ImportDefault { name, module } => {
                    NonLocalBinding::ImportDefault { name, module }
                }
                VariableBinding::ImportSpecifier { name, module, imported } => {
                    NonLocalBinding::ImportSpecifier { name, module, imported }
                }
                VariableBinding::ImportNamespace { name, module } => {
                    NonLocalBinding::ImportNamespace { name, module }
                }
                VariableBinding::ModuleLocal { name, symbol_id } => {
                    NonLocalBinding::ModuleLocal { name, symbol_id }
                }
                VariableBinding::Identifier { .. } => unreachable!(),
            };
            let instr_value =
                InstructionValue::LoadGlobal { binding: non_local_binding, span: Some(span) };
            lower_value_to_temporary(builder, instr_value)
        }
    }
}

/// A variable, read here.
fn lower_reference_to_temporary<'a>(
    builder: &mut HirBuilder<'a, '_>,
    id: &oxc::IdentifierReference<'a>,
) -> Result<Place, OxcDiagnostic> {
    let symbol = builder.scope().resolve_reference(id);
    let place = lower_identifier(builder, id.name, id.span, symbol)?;
    let span = Some(id.span);
    lower_value_to_temporary(builder, InstructionValue::LoadLocal { place, span })
}

/// What a function has without declaring it: `this`, `super`, `arguments`. Upstream gives up on those, and has this
/// instruction for `import.meta` only.
fn implicit_value(name: Ident<'_>, span: Span) -> InstructionValue<'_> {
    InstructionValue::MetaProperty { meta: name, property: Ident::empty(), span: Some(span) }
}

/// Not upstream's: see [`InstructionValue::Opaque`].
fn opaque_value<'a>(
    builder: &HirBuilder<'a, '_>,
    operands: impl IntoIterator<Item = Place>,
    span: Span,
) -> InstructionValue<'a> {
    let operands = ArenaVec::from_iter_in(operands, &builder.environment().allocator);
    InstructionValue::Opaque { operands, span: Some(span) }
}

fn convert_unary_operator(op: oxc::UnaryOperator) -> UnaryOperator {
    use oxc::UnaryOperator as O;
    match op {
        O::UnaryNegation => UnaryOperator::Minus,
        O::UnaryPlus => UnaryOperator::Plus,
        O::LogicalNot => UnaryOperator::Not,
        O::BitwiseNot => UnaryOperator::BitwiseNot,
        O::Typeof => UnaryOperator::TypeOf,
        O::Void => UnaryOperator::Void,
        O::Delete => unreachable!("delete is handled in the UnaryExpression arm"),
    }
}

#[derive(Clone, Copy)]
enum MemberProperty<'a> {
    Literal(PropertyLiteral<'a>),
    Computed(Place),
}

struct LoweredMemberExpression<'a> {
    object: Place,
    property: MemberProperty<'a>,
    computed: bool,
    property_span: Option<Span>,
    value: InstructionValue<'a>,
}

/// Lower a member access (oxc's Static / Computed / PrivateField variants) into a
/// receiver place + property + load value.
fn lower_member_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
) -> Result<LoweredMemberExpression<'a>, OxcDiagnostic> {
    lower_member_expression_impl(builder, member, None)
}

/// The longest member expression chain the compiler lowers. Each member's
/// dependency path extends its object's, so later passes take quadratic time
/// and memory in the chain length. Longer chains come from generated code; the
/// function is left as written, as Babel does once its stack runs out.
const MAX_MEMBER_CHAIN_LENGTH: usize = 500;

/// Lower the object of `member` to a temporary. A member chain `a.b.c` is
/// walked iteratively rather than recursing once per member, so long
/// generated chains cannot overflow the stack.
fn lower_member_object<'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
) -> Result<Place, OxcDiagnostic> {
    let mut chain = Vec::new();
    let mut object = member.object();
    while let Some(inner) = object.as_member_expression() {
        if chain.len() + 1 == MAX_MEMBER_CHAIN_LENGTH {
            return Err(diagnostics::todo_member_expression_chain_too_long(
                member.span(),
                MAX_MEMBER_CHAIN_LENGTH,
            ));
        }
        chain.push(inner);
        object = inner.object();
    }
    let mut place = lower_expression_to_temporary(builder, object)?;
    for inner in chain.into_iter().rev() {
        let lowered = lower_member_expression_impl(builder, inner, Some(place))?;
        place = lower_value_to_temporary(builder, lowered.value)?;
    }
    Ok(place)
}

fn lower_member_expression_impl<'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
    lowered_object: Option<Place>,
) -> Result<LoweredMemberExpression<'a>, OxcDiagnostic> {
    let object = match lowered_object {
        Some(object) => object,
        None => lower_member_object(builder, member)?,
    };
    match member {
        oxc::MemberExpression::StaticMemberExpression(m) => {
            let span = Some(m.span);
            let property_span = Some(m.property.span);
            let prop_literal = PropertyLiteral::String(m.property.name);
            let value = InstructionValue::PropertyLoad {
                object,
                property: prop_literal,
                computed: false,
                property_span,
                span,
            };
            Ok(LoweredMemberExpression {
                object,
                property: MemberProperty::Literal(prop_literal),
                computed: false,
                property_span,
                value,
            })
        }
        oxc::MemberExpression::ComputedMemberExpression(m) => {
            let span = Some(m.span);
            // A numeric computed index is treated as a PropertyLoad (matches TS).
            if let oxc::Expression::NumericLiteral(lit) = &m.expression {
                let property_span = Some(lit.span);
                let prop_literal = PropertyLiteral::Number(FloatValue::new(lit.value));
                let value = InstructionValue::PropertyLoad {
                    object,
                    property: prop_literal,
                    computed: true,
                    property_span,
                    span,
                };
                return Ok(LoweredMemberExpression {
                    object,
                    property: MemberProperty::Literal(prop_literal),
                    computed: true,
                    property_span,
                    value,
                });
            }
            let property = lower_expression_to_temporary(builder, &m.expression)?;
            let value = InstructionValue::ComputedLoad { object, property, span };
            Ok(LoweredMemberExpression {
                object,
                property: MemberProperty::Computed(property),
                computed: true,
                property_span: property.span,
                value,
            })
        }
        oxc::MemberExpression::PrivateFieldExpression(m) => {
            let span = Some(m.span);
            let property_span = Some(m.field.span);
            let prop_literal = PropertyLiteral::String(private_name(builder, &m.field));
            let value = InstructionValue::PropertyLoad {
                object,
                property: prop_literal,
                computed: false,
                property_span,
                span,
            };
            Ok(LoweredMemberExpression {
                object,
                property: MemberProperty::Literal(prop_literal),
                computed: false,
                property_span,
                value,
            })
        }
    }
}

/// `#name`, as the name of a property. That of a public one is never written so: see [`lower_object_property_key`]. Not
/// upstream's, which gives up on it.
fn private_name<'a>(
    builder: &HirBuilder<'a, '_>,
    field: &oxc::PrivateIdentifier<'a>,
) -> Ident<'a> {
    format_ident!(builder.environment().allocator, "#{}", field.name)
}

/// Build a HIR `TemplateQuasi` from an oxc `TemplateElement`.
fn template_quasi_from_oxc<'a>(q: &oxc::TemplateElement<'a>) -> TemplateQuasi<'a> {
    TemplateQuasi { raw: q.value.raw, cooked: q.value.cooked, span: q.span }
}

/// Coarse classification of an oxc TS type, mirroring `lower_type_annotation`
/// (array / primitive / everything else).
fn classify_ts_type(ty: &oxc::TSType) -> crate::react_compiler_hir::RawTypeCategory {
    use crate::react_compiler_hir::RawTypeCategory;
    match ty {
        oxc::TSType::TSArrayType(_) => RawTypeCategory::Array,
        oxc::TSType::TSTypeReference(r) => match &r.type_name {
            oxc::TSTypeName::IdentifierReference(id) if id.name == "Array" => {
                RawTypeCategory::Array
            }
            _ => RawTypeCategory::Other,
        },
        oxc::TSType::TSBooleanKeyword(_)
        | oxc::TSType::TSNullKeyword(_)
        | oxc::TSType::TSNumberKeyword(_)
        | oxc::TSType::TSStringKeyword(_)
        | oxc::TSType::TSSymbolKeyword(_)
        | oxc::TSType::TSUndefinedKeyword(_)
        | oxc::TSType::TSVoidKeyword(_) => RawTypeCategory::Primitive,
        _ => RawTypeCategory::Other,
    }
}

/// Lower the HIR `Type` for a TS type annotation from its coarse classification,
/// mirroring `lower_type_annotation`.
fn lower_ts_type<'a>(builder: &mut HirBuilder<'a, '_>, ty: &oxc::TSType) -> Type<'a> {
    use crate::react_compiler_hir::RawTypeCategory;
    match classify_ts_type(ty) {
        RawTypeCategory::Array => Type::Object { shape_id: Some(object_shape::BUILT_IN_ARRAY_ID) },
        RawTypeCategory::Primitive => Type::Primitive,
        RawTypeCategory::Other => builder.make_type(),
    }
}

/// Lower `x as T` / `x satisfies T` / `<T>x` to a `TypeCastExpression`: the inner
/// expression is lowered to a temporary and the type metadata is attached. Mirrors
/// the original Babel `TSAsExpression`/`TSSatisfiesExpression`/`TSTypeAssertion`
/// arms. The original `TSType` AST node is stored directly so codegen can re-emit
/// it by cloning (applying any identifier renames) instead of re-parsing source.
fn lower_type_cast_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    span: oxc_span::Span,
    expression: &oxc::Expression<'a>,
    type_annotation: &oxc::TSType<'a>,
    cast: fn(&'a oxc::TSType<'a>) -> TypeCast<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(span);
    let value = lower_expression_to_temporary(builder, expression)?;
    // `lower_ts_type` allocates a type var (via `make_type`); keep the call for
    // behavior parity even though the resulting type is no longer stored.
    lower_ts_type(builder, type_annotation);
    // Clone the annotation into the arena (preserving semantic id cells so
    // codegen's rename-by-reference-identity still applies) so the HIR holds no
    // borrows of the input `Program` reference.
    let allocator = builder.environment().allocator;
    let type_annotation = &*allocator.alloc(type_annotation.clone_in_with_semantic_ids(allocator));
    Ok(InstructionValue::TypeCastExpression { value, cast: cast(type_annotation), span })
}

fn lower_arguments<'a>(
    builder: &mut HirBuilder<'a, '_>,
    args: &[oxc::Argument<'a>],
) -> Result<ArenaVec<'a, PlaceOrSpread>, OxcDiagnostic> {
    let alloc = builder.environment().allocator;
    let mut result = ArenaVec::new_in(&alloc);
    for arg in args {
        match arg {
            oxc::Argument::SpreadElement(spread) => {
                let place = lower_expression_to_temporary(builder, &spread.argument)?;
                result
                    .push(PlaceOrSpread::Spread(SpreadPattern { place, span: Some(spread.span) }));
            }
            _ => {
                let expr = arg.as_expression().expect("non-spread argument is an expression");
                let place = lower_expression_to_temporary(builder, expr)?;
                result.push(PlaceOrSpread::Place(place));
            }
        }
    }
    Ok(result)
}

/// Give the variable that `id` declares the value of its declaration, or `undefined` without one. Not upstream's.
fn declare_variable<'a>(
    builder: &mut HirBuilder<'a, '_>,
    kind: InstructionKind,
    id: &oxc::BindingIdentifier<'a>,
    value: Option<Place>,
) -> Result<(), OxcDiagnostic> {
    let symbol = builder.scope().resolve_binding_identifier(id);
    let binding = builder.resolve_identifier(id.name, id.span, symbol)?;
    let VariableBinding::Identifier { identifier, .. } = binding else {
        return builder
            .record_error(diagnostics::invariant_could_not_find_binding_declaration_3(id.span));
    };
    let span = Some(id.span);
    let place = Place { identifier, effect: Effect::Unknown, reactive: false, span };
    let lvalue = LValue { kind, place };
    lower_value_to_temporary(
        builder,
        match value {
            Some(value) => InstructionValue::StoreLocal { lvalue, value, span },
            None => InstructionValue::DeclareLocal { lvalue, span },
        },
    )?;
    Ok(())
}

/// Assign `value` to what `pattern` declares.
///
/// Not upstream's, which makes one instruction of a whole pattern. Reading an item can throw after the items before it are
/// assigned, and a `catch` sees those, so each one is read, given its default and assigned before the next.
fn lower_binding_pattern<'a>(
    builder: &mut HirBuilder<'a, '_>,
    kind: InstructionKind,
    pattern: &oxc::BindingPattern<'a>,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    match pattern {
        oxc::BindingPattern::BindingIdentifier(id) => {
            declare_variable(builder, kind, id, Some(value))
        }
        oxc::BindingPattern::AssignmentPattern(pattern) => {
            let value = lower_default_to_temp(builder, pattern.span, &pattern.right, value)?;
            lower_binding_pattern(builder, kind, &pattern.left, value)
        }
        oxc::BindingPattern::ObjectPattern(pattern) => {
            let mut keys = Vec::with_capacity(pattern.properties.len());
            for property in &pattern.properties {
                let key = lower_object_property_key(builder, &property.key)?;
                let item = lower_item_of_object(builder, value, key, property.span)?;
                keys.push(key);
                lower_binding_pattern(builder, kind, &property.value, item)?;
            }
            if let Some(rest) = &pattern.rest {
                let item = lower_rest_of_object(builder, value, keys, rest.span)?;
                lower_binding_pattern(builder, kind, &rest.argument, item)?;
            }
            Ok(())
        }
        oxc::BindingPattern::ArrayPattern(pattern) => {
            for (index, element) in pattern.elements.iter().enumerate() {
                if let Some(element) = element.as_binding_pattern() {
                    let item = lower_item_of_array(builder, value, index, element.span())?;
                    lower_binding_pattern(builder, kind, element, item)?;
                }
            }
            if let Some(rest) = &pattern.rest {
                let item =
                    lower_rest_of_array(builder, value, pattern.elements.len(), rest.span)?;
                lower_binding_pattern(builder, kind, &rest.argument, item)?;
            }
            Ok(())
        }
    }
}

fn lower_item_of_object<'a>(
    builder: &mut HirBuilder<'a, '_>,
    object: Place,
    key: ObjectPropertyKey<'a>,
    span: Span,
) -> Result<Place, OxcDiagnostic> {
    let span = Some(span);
    lower_value_to_temporary(
        builder,
        match key {
            ObjectPropertyKey::String { name, span: property_span }
            | ObjectPropertyKey::Identifier { name, span: property_span } => {
                let property = PropertyLiteral::String(name);
                InstructionValue::PropertyLoad {
                    object,
                    property,
                    computed: false,
                    property_span,
                    span,
                }
            }
            ObjectPropertyKey::Computed { name: property, .. } => {
                InstructionValue::ComputedLoad { object, property, span }
            }
        },
    )
}

/// The item is read by its index, though a pattern takes the items of an iterator: of the values with an iterator, what is
/// in an array is all that an analysis could know.
fn lower_item_of_array<'a>(
    builder: &mut HirBuilder<'a, '_>,
    object: Place,
    index: usize,
    span: Span,
) -> Result<Place, OxcDiagnostic> {
    let span = Some(span);
    #[expect(clippy::cast_precision_loss, reason = "the index of an item in the source")]
    let property = PropertyLiteral::Number(FloatValue::new(index as f64));
    lower_value_to_temporary(
        builder,
        InstructionValue::PropertyLoad {
            object,
            property,
            computed: true,
            property_span: span,
            span,
        },
    )
}

/// `...rest` in an object pattern: a pattern that takes only it, and names what the items before it took.
fn lower_rest_of_object<'a>(
    builder: &mut HirBuilder<'a, '_>,
    object: Place,
    keys: Vec<ObjectPropertyKey<'a>>,
    span: Span,
) -> Result<Place, OxcDiagnostic> {
    let alloc = builder.environment().allocator;
    let mut properties = ArenaVec::with_capacity_in(keys.len() + 1, &alloc);
    for key in keys {
        if let ObjectPropertyKey::Computed { .. } = key {
            // What the rest is without is not known
            let rest = opaque_value(builder, [object], span);
            return lower_value_to_temporary(builder, rest);
        }
        properties.push(ObjectPropertyOrSpread::Property(ObjectProperty {
            key,
            property_type: ObjectPropertyType::Property,
            place: build_temporary_place(builder, key.span()),
        }));
    }
    let span = Some(span);
    let place = build_temporary_place(builder, span);
    properties.push(ObjectPropertyOrSpread::Spread(SpreadPattern { place, span }));
    let pattern = Pattern::Object(ObjectPattern { properties, span });
    lower_rest(builder, object, pattern, span)?;
    Ok(place)
}

fn lower_rest_of_array<'a>(
    builder: &mut HirBuilder<'a, '_>,
    object: Place,
    taken: usize,
    span: Span,
) -> Result<Place, OxcDiagnostic> {
    let alloc = builder.environment().allocator;
    let span = Some(span);
    let place = build_temporary_place(builder, span);
    let mut items =
        ArenaVec::from_iter_in(std::iter::repeat_n(ArrayPatternElement::Hole, taken), &alloc);
    items.push(ArrayPatternElement::Spread(SpreadPattern { place, span }));
    let pattern = Pattern::Array(ArrayPattern { items, span });
    lower_rest(builder, object, pattern, span)?;
    Ok(place)
}

fn lower_rest<'a>(
    builder: &mut HirBuilder<'a, '_>,
    value: Place,
    pattern: Pattern<'a>,
    span: Option<Span>,
) -> Result<(), OxcDiagnostic> {
    let lvalue = LValuePattern { pattern, kind: InstructionKind::Const };
    lower_value_to_temporary(builder, InstructionValue::Destructure { lvalue, value, span })?;
    Ok(())
}

/// Lower the default-value ternary `value === undefined ? default : value` into a
/// fresh temporary and return it. Shared by the `AssignmentPattern` arm and by the
/// default-parameter (`FormalParameter.initializer`) lowering, which in Babel was a
/// single `AssignmentPattern` param node.
fn lower_default_to_temp<'a>(
    builder: &mut HirBuilder<'a, '_>,
    pat_span: Span,
    default: &oxc::Expression<'a>,
    value: Place,
) -> Result<Place, OxcDiagnostic> {
    let temp = build_temporary_place(builder, Some(pat_span));

    let test_block = builder.reserve(BlockKind::Value);
    let continuation_block = builder.reserve(builder.current_block_kind());
    let continuation_id = continuation_block.id;

    let temp_consequent = temp;
    let consequent = builder.try_enter(BlockKind::Value, |builder, _| {
        let default_value = lower_expression_to_temporary(builder, default)?;
        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { place: temp_consequent, kind: InstructionKind::Const },
                value: default_value,
                span: Some(pat_span),
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span: Some(pat_span),
        })
    });

    let temp_alternate = temp;
    let value_alternate = value;
    let alternate = builder.try_enter(BlockKind::Value, |builder, _| {
        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { place: temp_alternate, kind: InstructionKind::Const },
                value: value_alternate,
                span: Some(pat_span),
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span: Some(pat_span),
        })
    });

    builder.terminate_with_continuation(
        Terminal::Ternary {
            test: test_block.id,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span: Some(pat_span),
        },
        test_block,
    );

    let undef = lower_value_to_temporary(
        builder,
        InstructionValue::Primitive { value: PrimitiveValue::Undefined, span: Some(pat_span) },
    )?;
    let test = lower_value_to_temporary(
        builder,
        InstructionValue::BinaryExpression {
            left: value,
            operator: BinaryOperator::StrictEquality,
            right: undef,
            span: Some(pat_span),
        },
    )?;
    builder.terminate_with_continuation(
        Terminal::Branch {
            test,
            consequent: consequent?,
            alternate: alternate?,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span: Some(pat_span),
        },
        continuation_block,
    );

    Ok(temp)
}

/// Assign `value` to a variable. Not upstream's, which gives up on the assignment to a constant.
fn assign_variable<'a>(
    builder: &mut HirBuilder<'a, '_>,
    id: &oxc::IdentifierReference<'a>,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    let span = Some(id.span);
    let symbol = builder.scope().resolve_reference(id);
    let instruction = match builder.resolve_identifier(id.name, id.span, symbol)? {
        VariableBinding::Identifier { identifier, .. }
            if !symbol.is_some_and(|symbol| builder.scope().is_constant(symbol)) =>
        {
            let place = Place { identifier, effect: Effect::Unknown, reactive: false, span };
            let lvalue = LValue { place, kind: InstructionKind::Reassign };
            InstructionValue::StoreLocal { lvalue, value, span }
        }
        // It keeps its value, and the assignment throws
        VariableBinding::Identifier { .. } => opaque_value(builder, [value], id.span),
        _ => InstructionValue::StoreGlobal { name: id.name, value, span },
    };
    lower_value_to_temporary(builder, instruction)?;
    Ok(())
}

/// Where an assignment goes. For a member, its object and its key are evaluated already: JavaScript does that before it
/// evaluates the value.
enum AssignmentReference<'b, 'a> {
    Variable(&'b oxc::IdentifierReference<'a>),
    Member { object: Place, property: MemberProperty<'a>, computed: bool, span: Span },
    Pattern(&'b oxc::AssignmentTarget<'a>),
}

fn lower_assignment_reference<'b, 'a>(
    builder: &mut HirBuilder<'a, '_>,
    target: &'b oxc::AssignmentTarget<'a>,
) -> Result<AssignmentReference<'b, 'a>, OxcDiagnostic> {
    Ok(match simple_assignment_target_ref(target) {
        Some(SimpleAssignmentTargetRef::Identifier(id)) => AssignmentReference::Variable(id),
        Some(SimpleAssignmentTargetRef::Member(member)) => {
            lower_member_reference(builder, member)?
        }
        None => AssignmentReference::Pattern(target),
    })
}

fn lower_member_reference<'b, 'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
) -> Result<AssignmentReference<'b, 'a>, OxcDiagnostic> {
    let lowered = lower_member_expression(builder, member)?;
    Ok(member_reference(&lowered, member.span()))
}

/// The value of the member is not needed, so the instruction that reads it is not added to the graph.
fn member_reference<'b, 'a>(
    member: &LoweredMemberExpression<'a>,
    span: Span,
) -> AssignmentReference<'b, 'a> {
    let LoweredMemberExpression { object, property, computed, .. } = *member;
    AssignmentReference::Member { object, property, computed, span }
}

fn assign_reference<'a>(
    builder: &mut HirBuilder<'a, '_>,
    reference: AssignmentReference<'_, 'a>,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    match reference {
        AssignmentReference::Variable(id) => assign_variable(builder, id, value),
        AssignmentReference::Member { object, property, computed, span } => {
            let span = Some(span);
            let instruction = match property {
                MemberProperty::Literal(property) => InstructionValue::PropertyStore {
                    object,
                    property,
                    computed,
                    property_span: span,
                    value,
                    span,
                },
                MemberProperty::Computed(property) => {
                    InstructionValue::ComputedStore { object, property, value, span }
                }
            };
            lower_value_to_temporary(builder, instruction)?;
            Ok(())
        }
        AssignmentReference::Pattern(target) => lower_assignment_pattern(builder, target, value),
    }
}

enum SimpleAssignmentTargetRef<'b, 'a> {
    Identifier(&'b oxc::IdentifierReference<'a>),
    Member(&'b oxc::MemberExpression<'a>),
}

/// Unwrap TypeScript-only assignment-target wrappers while retaining the
/// underlying identifier or member reference used at runtime.
fn simple_assignment_target_ref<'b, 'a>(
    target: &'b oxc::AssignmentTarget<'a>,
) -> Option<SimpleAssignmentTargetRef<'b, 'a>> {
    target.as_simple_assignment_target().and_then(simple_assignment_target_ref_from_simple)
}

fn simple_assignment_target_ref_from_simple<'b, 'a>(
    target: &'b oxc::SimpleAssignmentTarget<'a>,
) -> Option<SimpleAssignmentTargetRef<'b, 'a>> {
    match target {
        oxc::SimpleAssignmentTarget::AssignmentTargetIdentifier(id) => {
            Some(SimpleAssignmentTargetRef::Identifier(id))
        }
        oxc::SimpleAssignmentTarget::StaticMemberExpression(_)
        | oxc::SimpleAssignmentTarget::ComputedMemberExpression(_)
        | oxc::SimpleAssignmentTarget::PrivateFieldExpression(_) => {
            Some(SimpleAssignmentTargetRef::Member(target.to_member_expression()))
        }
        _ => target.get_expression().and_then(simple_assignment_target_expression_ref),
    }
}

fn simple_assignment_target_expression_ref<'b, 'a>(
    expression: &'b oxc::Expression<'a>,
) -> Option<SimpleAssignmentTargetRef<'b, 'a>> {
    let expression = expression.get_inner_expression();
    match expression {
        oxc::Expression::Identifier(id) => Some(SimpleAssignmentTargetRef::Identifier(id)),
        _ => expression.as_member_expression().map(SimpleAssignmentTargetRef::Member),
    }
}

/// Assign `value` to what `target` names, item by item as in [`lower_binding_pattern`].
fn lower_assignment_target<'a>(
    builder: &mut HirBuilder<'a, '_>,
    target: &oxc::AssignmentTarget<'a>,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    let reference = lower_assignment_reference(builder, target)?;
    assign_reference(builder, reference, value)
}

fn lower_assignment_pattern<'a>(
    builder: &mut HirBuilder<'a, '_>,
    target: &oxc::AssignmentTarget<'a>,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    match target {
        oxc::AssignmentTarget::ObjectAssignmentTarget(pattern) => {
            let mut keys = Vec::with_capacity(pattern.properties.len());
            for property in &pattern.properties {
                match property {
                    oxc::AssignmentTargetProperty::AssignmentTargetPropertyIdentifier(property) => {
                        let id = &property.binding;
                        let key = ObjectPropertyKey::Identifier { name: id.name, span: Some(id.span) };
                        keys.push(key);
                        let mut item = lower_item_of_object(builder, value, key, property.span)?;
                        if let Some(default) = &property.init {
                            item = lower_default_to_temp(builder, property.span, default, item)?;
                        }
                        assign_variable(builder, id, item)?;
                    }
                    oxc::AssignmentTargetProperty::AssignmentTargetPropertyProperty(property) => {
                        let key = lower_object_property_key(builder, &property.name)?;
                        keys.push(key);
                        lower_assignment_item(builder, &property.binding, |builder| {
                            lower_item_of_object(builder, value, key, property.span)
                        })?;
                    }
                }
            }
            if let Some(rest) = &pattern.rest {
                let reference = lower_assignment_reference(builder, &rest.target)?;
                let item = lower_rest_of_object(builder, value, keys, rest.span)?;
                assign_reference(builder, reference, item)?;
            }
        }
        oxc::AssignmentTarget::ArrayAssignmentTarget(pattern) => {
            for (index, element) in pattern.elements.iter().enumerate() {
                if let Some(element) = element.as_assignment_target_maybe_default() {
                    lower_assignment_item(builder, element, |builder| {
                        lower_item_of_array(builder, value, index, element.span())
                    })?;
                }
            }
            if let Some(rest) = &pattern.rest {
                let reference = lower_assignment_reference(builder, &rest.target)?;
                let item =
                    lower_rest_of_array(builder, value, pattern.elements.len(), rest.span)?;
                assign_reference(builder, reference, item)?;
            }
        }
        _ => unreachable!("a target is a variable, a member or a pattern"),
    }
    Ok(())
}

/// Assign an item of a pattern, which `read` reads, to `target`.
fn lower_assignment_item<'a, 'b>(
    builder: &mut HirBuilder<'a, 'b>,
    target: &oxc::AssignmentTargetMaybeDefault<'a>,
    read: impl FnOnce(&mut HirBuilder<'a, 'b>) -> Result<Place, OxcDiagnostic>,
) -> Result<(), OxcDiagnostic> {
    let (target, default) = match target {
        oxc::AssignmentTargetMaybeDefault::AssignmentTargetWithDefault(target) => {
            (&target.binding, Some(&target.init))
        }
        _ => (target.to_assignment_target(), None),
    };
    let reference = lower_assignment_reference(builder, target)?;
    let mut item = read(builder)?;
    if let Some(default) = default {
        item = lower_default_to_temp(builder, target.span(), default, item)?;
    }
    assign_reference(builder, reference, item)
}

/// True if any node in the receiver spine carries `optional == true`.
///
/// Mirrors `convert_ast::expr_contains_optional`: in oxc a chain like `a?.b.c` is
/// a single `ChainExpression` where each member/call carries its own `.optional`
/// flag, so a node "is in optional context" iff itself or anything deeper in its
/// receiver spine is optional. This is the predicate Babel used to decide whether
/// a node became `Optional{Member,Call}Expression` (vs a plain member/call).
fn expr_contains_optional(expr: &oxc::Expression) -> bool {
    match expr {
        oxc::Expression::CallExpression(c) => c.optional || expr_contains_optional(&c.callee),
        oxc::Expression::StaticMemberExpression(m) => {
            m.optional || expr_contains_optional(&m.object)
        }
        oxc::Expression::ComputedMemberExpression(m) => {
            m.optional || expr_contains_optional(&m.object)
        }
        oxc::Expression::PrivateFieldExpression(p) => {
            p.optional || expr_contains_optional(&p.object)
        }
        // A non-null assertion does not end the chain: `a?.b!()` is still an
        // optional call in Babel's AST.
        oxc::Expression::TSNonNullExpression(t) => expr_contains_optional(&t.expression),
        _ => false,
    }
}

/// Lower an oxc `ChainExpression` (`a?.b?.c()` etc.). oxc represents the whole
/// optional chain as one node wrapping nested member/call nodes carrying per-node
/// `.optional` flags; Babel instead split each link into
/// `Optional{Member,Call}Expression`. This fuses `convert_chain_expression` with
/// the original `lower_optional_member_expression` / `lower_optional_call_expression`
/// dispatch, reproducing the same `Optional` terminal / `OptionalCall`-`OptionalLoad`
/// HIR structure.
fn lower_chain_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    chain: &oxc::ChainExpression<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    match &chain.expression {
        oxc::ChainElement::CallExpression(call) => {
            lower_optional_call_expression_impl(builder, call, None)
        }
        oxc::ChainElement::TSNonNullExpression(ts) => {
            // `foo?.bar!` — the non-null assertion wraps a chain-context expression.
            // The original lowered `TSNonNullExpression` by recursing into its inner
            // expression (span-transparent); preserve that, keeping chain awareness.
            lower_chain_subexpr(builder, &ts.expression)
        }
        // The `@inherit MemberExpression` variants of `ChainElement`.
        oxc::ChainElement::StaticMemberExpression(_)
        | oxc::ChainElement::ComputedMemberExpression(_)
        | oxc::ChainElement::PrivateFieldExpression(_) => {
            let member = chain.expression.as_member_expression().unwrap();
            let place = lower_optional_member_expression_impl(builder, member, None, false)?.1;
            Ok(load_joined(builder, place))
        }
    }
}

/// Lower an expression that appears as a callee/object inside a chain (or wrapped
/// by a chain-context `TSNonNullExpression`), as an `InstructionValue`.
///
/// Faithful to the original: Babel's regular `lower_expression` routed
/// `OptionalMemberExpression`/`OptionalCallExpression` into the optional impls and
/// `TSNonNullExpression` by recursing into its inner expression, while everything
/// else went through normal lowering. The oxc equivalent uses `expr_contains_optional`
/// to detect optional-context member/call nodes.
fn lower_chain_subexpr<'a>(
    builder: &mut HirBuilder<'a, '_>,
    expr: &oxc::Expression<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    match expr {
        oxc::Expression::StaticMemberExpression(_)
        | oxc::Expression::ComputedMemberExpression(_)
        | oxc::Expression::PrivateFieldExpression(_)
            if expr_contains_optional(expr) =>
        {
            let member = expr.as_member_expression().unwrap();
            let place = lower_optional_member_expression_impl(builder, member, None, false)?.1;
            Ok(load_joined(builder, place))
        }
        oxc::Expression::CallExpression(call) if expr_contains_optional(expr) => {
            lower_optional_call_expression_impl(builder, call, None)
        }
        oxc::Expression::TSNonNullExpression(ts) => lower_chain_subexpr(builder, &ts.expression),
        _ => lower_expression(builder, expr),
    }
}

/// Returns `(object, value_place)`. The `value_place` holds the result temporary;
/// the top-level caller wraps it in `LoadLocal`. `member` is one of the three oxc
/// member variants. `parent_alternate` threads the shared null/undefined block so a
/// chain only creates one alternate at the first `?.`. `is_deleted` is not upstream's: the member is
/// deleted instead of read.
fn lower_optional_member_expression_impl<'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
    parent_alternate: Option<BlockId>,
    is_deleted: bool,
) -> Result<(Place, Place), OxcDiagnostic> {
    let optional = member.optional();
    let span = Some(member.span());
    let place = build_temporary_place(builder, span);
    let continuation_block = builder.reserve(builder.current_block_kind());
    let continuation_id = continuation_block.id;
    let consequent = builder.reserve(BlockKind::Value);

    // Block to evaluate if the receiver is null/undefined — sets result to undefined.
    // Only create an alternate when first entering an optional subtree.
    let alternate = if let Some(parent_alt) = parent_alternate {
        Ok(parent_alt)
    } else {
        builder.try_enter(BlockKind::Value, |builder, _block_id| {
            let temp = lower_value_to_temporary(
                builder,
                InstructionValue::Primitive { value: PrimitiveValue::Undefined, span },
            )?;
            lower_value_to_temporary(
                builder,
                InstructionValue::StoreLocal {
                    lvalue: LValue { kind: InstructionKind::Const, place },
                    value: temp,
                    span,
                },
            )?;
            Ok(Terminal::Goto {
                block: continuation_id,
                variant: GotoVariant::Break,
                id: EvaluationOrder::UNSET,
                span,
            })
        })
    }?;

    let object_expr = member.object();
    let mut object: Option<Place> = None;
    let test_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
        match object_expr {
            oxc::Expression::StaticMemberExpression(_)
            | oxc::Expression::ComputedMemberExpression(_)
            | oxc::Expression::PrivateFieldExpression(_)
                if expr_contains_optional(object_expr) =>
            {
                let object_member = object_expr.as_member_expression().unwrap();
                let (_obj, value) = lower_optional_member_expression_impl(
                    builder,
                    object_member,
                    Some(alternate),
                    false,
                )?;
                object = Some(value);
            }
            oxc::Expression::CallExpression(opt_call) if expr_contains_optional(object_expr) => {
                let value =
                    lower_optional_call_expression_impl(builder, opt_call, Some(alternate))?;
                let value_place = lower_value_to_temporary(builder, value)?;
                object = Some(value_place);
            }
            // `a?.b!.c`: the non-null assertion keeps the chain going, so the
            // optional link inside it must still be lowered as optional.
            oxc::Expression::TSNonNullExpression(_) => {
                let value = lower_chain_subexpr(builder, object_expr)?;
                object = Some(lower_value_to_temporary(builder, value)?);
            }
            other => {
                object = Some(lower_expression_to_temporary(builder, other)?);
            }
        }
        let test_place = *object.as_ref().unwrap();
        Ok(Terminal::Branch {
            test: test_place,
            consequent: consequent.id,
            alternate,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        })
    });

    let obj = object.unwrap();

    // Block to evaluate if the receiver is non-null/undefined.
    builder.try_enter_reserved(consequent, |builder| {
        let lowered = lower_member_expression_impl(builder, member, Some(obj))?;
        let value = if is_deleted { deletion_of(&lowered, span) } else { lowered.value };
        let temp = lower_value_to_temporary(builder, value)?;
        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { kind: InstructionKind::Const, place },
                value: temp,
                span,
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span,
        })
    })?;

    builder.terminate_with_continuation(
        Terminal::Optional {
            optional,
            test: test_block?,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        },
        continuation_block,
    );

    Ok((obj, place))
}

/// Lower an oxc optional `CallExpression` (a call link inside a `ChainExpression`).
/// `parent_alternate` threads the shared null/undefined block.
fn lower_optional_call_expression_impl<'a>(
    builder: &mut HirBuilder<'a, '_>,
    call: &oxc::CallExpression<'a>,
    parent_alternate: Option<BlockId>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(call.span);
    let place = build_temporary_place(builder, span);
    let continuation_block = builder.reserve(builder.current_block_kind());
    let continuation_id = continuation_block.id;
    let consequent = builder.reserve(BlockKind::Value);

    let alternate = if let Some(parent_alt) = parent_alternate {
        Ok(parent_alt)
    } else {
        builder.try_enter(BlockKind::Value, |builder, _block_id| {
            let temp = lower_value_to_temporary(
                builder,
                InstructionValue::Primitive { value: PrimitiveValue::Undefined, span },
            )?;
            lower_value_to_temporary(
                builder,
                InstructionValue::StoreLocal {
                    lvalue: LValue { kind: InstructionKind::Const, place },
                    value: temp,
                    span,
                },
            )?;
            Ok(Terminal::Goto {
                block: continuation_id,
                variant: GotoVariant::Break,
                id: EvaluationOrder::UNSET,
                span,
            })
        })
    }?;

    // Track callee info for building the call in the consequent block.
    enum CalleeInfo {
        CallExpression { callee: Place },
        MethodCall { receiver: Place, property: Place },
    }

    let mut callee_info: Option<CalleeInfo> = None;

    let test_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
        match &call.callee {
            oxc::Expression::CallExpression(opt_call) if expr_contains_optional(&call.callee) => {
                let value =
                    lower_optional_call_expression_impl(builder, opt_call, Some(alternate))?;
                let value_place = lower_value_to_temporary(builder, value)?;
                callee_info = Some(CalleeInfo::CallExpression { callee: value_place });
            }
            oxc::Expression::StaticMemberExpression(_)
            | oxc::Expression::ComputedMemberExpression(_)
            | oxc::Expression::PrivateFieldExpression(_)
                if expr_contains_optional(&call.callee) =>
            {
                let callee_member = call.callee.as_member_expression().unwrap();
                let (obj, value) = lower_optional_member_expression_impl(
                    builder,
                    callee_member,
                    Some(alternate),
                    false,
                )?;
                callee_info = Some(CalleeInfo::MethodCall { receiver: obj, property: value });
            }
            oxc::Expression::StaticMemberExpression(_)
            | oxc::Expression::ComputedMemberExpression(_)
            | oxc::Expression::PrivateFieldExpression(_) => {
                let callee_member = call.callee.as_member_expression().unwrap();
                let lowered = lower_member_expression(builder, callee_member)?;
                let property_place = lower_value_to_temporary(builder, lowered.value)?;
                callee_info = Some(CalleeInfo::MethodCall {
                    receiver: lowered.object,
                    property: property_place,
                });
            }
            // `a?.b!()`: as above, lower the optional link inside the assertion.
            // When the assertion wraps a member, keep it a method call so the
            // receiver stays the `this` value and a dependency of the call.
            oxc::Expression::TSNonNullExpression(_) => {
                let mut inner = &call.callee;
                while let oxc::Expression::TSNonNullExpression(t) = inner {
                    inner = &t.expression;
                }
                if let Some(member) = inner.as_member_expression() {
                    if expr_contains_optional(inner) {
                        let (obj, value) = lower_optional_member_expression_impl(
                            builder,
                            member,
                            Some(alternate),
                            false,
                        )?;
                        callee_info =
                            Some(CalleeInfo::MethodCall { receiver: obj, property: value });
                    } else {
                        let lowered = lower_member_expression(builder, member)?;
                        let property_place = lower_value_to_temporary(builder, lowered.value)?;
                        callee_info = Some(CalleeInfo::MethodCall {
                            receiver: lowered.object,
                            property: property_place,
                        });
                    }
                } else {
                    let value = lower_chain_subexpr(builder, &call.callee)?;
                    let callee_place = lower_value_to_temporary(builder, value)?;
                    callee_info = Some(CalleeInfo::CallExpression { callee: callee_place });
                }
            }
            other => {
                let callee_place = lower_expression_to_temporary(builder, other)?;
                callee_info = Some(CalleeInfo::CallExpression { callee: callee_place });
            }
        }

        let test_place = match callee_info.as_ref().unwrap() {
            CalleeInfo::CallExpression { callee } => *callee,
            CalleeInfo::MethodCall { property, .. } => *property,
        };

        Ok(Terminal::Branch {
            test: test_place,
            consequent: consequent.id,
            alternate,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        })
    });

    // Block to evaluate if the callee is non-null/undefined.
    builder.try_enter_reserved(consequent, |builder| {
        let args = lower_arguments(builder, &call.arguments)?;
        let temp = build_temporary_place(builder, span);

        match callee_info.as_ref().unwrap() {
            CalleeInfo::CallExpression { callee } => {
                builder.push(Instruction {
                    id: EvaluationOrder::UNSET,
                    lvalue: temp,
                    value: InstructionValue::CallExpression { callee: *callee, args, span },
                    span,
                    effects: None,
                });
            }
            CalleeInfo::MethodCall { receiver, property } => {
                builder.push(Instruction {
                    id: EvaluationOrder::UNSET,
                    lvalue: temp,
                    value: InstructionValue::MethodCall {
                        receiver: *receiver,
                        property: *property,
                        args,
                        span,
                    },
                    span,
                    effects: None,
                });
            }
        }

        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { kind: InstructionKind::Const, place },
                value: temp,
                span,
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span,
        })
    })?;

    builder.terminate_with_continuation(
        Terminal::Optional {
            optional: call.optional,
            test: test_block?,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        },
        continuation_block,
    );

    Ok(load_joined(builder, place))
}

// =============================================================================
// Function / arrow lowering
// =============================================================================

/// Lower a function/arrow expression to a `FunctionExpression` instruction value.
/// Mirrors the original `lower_function_to_value`.
fn lower_function_to_value<'a>(
    builder: &mut HirBuilder<'a, '_>,
    func: FunctionNode<'_, 'a>,
    expr_type: FunctionExpressionType,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let (span, name, name_span) = match func {
        FunctionNode::Arrow(arrow) => (Some(arrow.span), None, None),
        FunctionNode::Function(f) => {
            (Some(f.span), f.id.as_ref().map(|id| id.name), f.id.as_ref().map(|id| id.span))
        }
        FunctionNode::Expression(_) => unreachable!("only `lower` is called with one"),
    };
    let lowered_func = lower_function(builder, func)?;
    Ok(InstructionValue::FunctionExpression {
        name,
        name_span,
        name_hint: None,
        lowered_func,
        expr_type,
        span,
    })
}

/// Lower a nested function/arrow node into a `LoweredFunction`. Mirrors the
/// original `lower_function`.
fn lower_function<'a>(
    builder: &mut HirBuilder<'a, '_>,
    func: FunctionNode<'_, 'a>,
) -> Result<LoweredFunction, OxcDiagnostic> {
    // Extract function parts from the AST node
    let (params, body, id, id_span, generator, is_async, func_span) = match func {
        FunctionNode::Arrow(arrow) => {
            let body = arrow.get_expression().map_or_else(
                || FunctionBody::Block(arrow.get_function_body().unwrap()),
                FunctionBody::Expression,
            );
            (arrow.params.as_ref(), body, None, None, false, arrow.r#async, arrow.span)
        }
        FunctionNode::Function(f) => {
            let body_ref = f.body.as_deref().expect("function expression has a body");
            (
                f.params.as_ref(),
                FunctionBody::Block(body_ref),
                f.id.as_ref().map(|id| id.name),
                f.id.as_ref().map(|id| id.span),
                f.generator,
                f.r#async,
                f.span,
            )
        }
        FunctionNode::Expression(_) => unreachable!("only `lower` is called with one"),
    };

    lower_nested_function(
        builder,
        Some(params),
        body,
        id,
        id_span,
        generator,
        is_async,
        func_span,
        func.scope_id(),
    )
}

/// What the lowering of each kind of nested function has in common. Upstream has it in each of them.
#[allow(clippy::too_many_arguments)]
fn lower_nested_function<'a>(
    builder: &mut HirBuilder<'a, '_>,
    params: Option<&oxc::FormalParameters<'a>>,
    body: FunctionBody<'_, 'a>,
    id: Option<Ident<'a>>,
    id_span: Option<Span>,
    generator: bool,
    is_async: bool,
    span: Span,
    function_scope: Option<ScopeId>,
) -> Result<LoweredFunction, OxcDiagnostic> {
    let scope = builder.scope();
    let function_scope = function_scope.unwrap_or_else(|| scope.program_scope());
    let component_scope = builder.component_scope();

    let (env, shared) = builder.split_for_nested();
    let hir_func = lower_inner(
        params,
        body,
        id,
        id_span,
        generator,
        is_async,
        span,
        scope,
        env,
        shared,
        function_scope,
        component_scope,
        false, // nested function
    )?;

    if hir_func.has_outer_lexical_reference {
        builder.note_outer_lexical_reference();
    }

    let func_id = builder.environment_mut().add_function(hir_func);
    Ok(LoweredFunction { func: func_id })
}

/// Lower a function declaration statement to a FunctionExpression + StoreLocal.
fn lower_function_declaration<'a>(
    builder: &mut HirBuilder<'a, '_>,
    func_decl: &oxc::Function<'a>,
) -> Result<(), OxcDiagnostic> {
    let fn_value = lower_function_to_value(
        builder,
        FunctionNode::Function(func_decl),
        FunctionExpressionType::FunctionDeclaration,
    )?;
    let fn_place = lower_value_to_temporary(builder, fn_value)?;
    if let Some(id) = &func_decl.id {
        declare_variable(builder, InstructionKind::Function, id, Some(fn_place))?;
    }
    Ok(())
}

/// Lower a function expression used as an object method.
fn lower_function_for_object_method<'a>(
    builder: &mut HirBuilder<'a, '_>,
    method_span: oxc_span::Span,
    func: &oxc::Function<'a>,
    params: &oxc::FormalParameters<'a>,
    body: &oxc::FunctionBody<'a>,
    generator: bool,
    is_async: bool,
) -> Result<LoweredFunction, OxcDiagnostic> {
    lower_nested_function(
        builder,
        Some(params),
        FunctionBody::Block(body),
        None,
        None,
        generator,
        is_async,
        method_span,
        func.scope_id.get(),
    )
}

fn lower_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    expr: &oxc::Expression<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    match expr {
        oxc::Expression::Identifier(ident) => {
            let span = Some(ident.span);
            let symbol = builder.scope().resolve_reference(ident);
            let place = lower_identifier(builder, ident.name, ident.span, symbol)?;
            Ok(InstructionValue::LoadLocal { place, span })
        }
        oxc::Expression::NullLiteral(lit) => {
            Ok(InstructionValue::Primitive { value: PrimitiveValue::Null, span: Some(lit.span) })
        }
        oxc::Expression::BooleanLiteral(lit) => Ok(InstructionValue::Primitive {
            value: PrimitiveValue::Boolean(lit.value),
            span: Some(lit.span),
        }),
        oxc::Expression::NumericLiteral(lit) => Ok(InstructionValue::Primitive {
            value: PrimitiveValue::Number(FloatValue::new(lit.value)),
            span: Some(lit.span),
        }),
        oxc::Expression::StringLiteral(lit) => Ok(InstructionValue::Primitive {
            value: PrimitiveValue::String(lit.value),
            span: Some(lit.span),
        }),
        oxc::Expression::BigIntLiteral(lit) => {
            // Unlike the TS implementation, Oxc lowers BigInt literals. Oxlint opts
            // into reporting the upstream Todo while continuing to analyze the literal.
            if builder.environment().config.report_upstream_syntax_todos {
                builder.record_error(
                    diagnostics::todo_build_hir_lower_expression_handle_big_int_literal_expressions(
                        Some(lit.span),
                    ),
                )?;
            }
            Ok(InstructionValue::Primitive {
                value: PrimitiveValue::BigInt { value: lit.value, raw: lit.raw },
                span: Some(lit.span),
            })
        }
        oxc::Expression::RegExpLiteral(regexp) => Ok(InstructionValue::RegExpLiteral {
            pattern: regexp.regex.pattern.text,
            flags: Str::from_str_in(
                &regexp.regex.flags.to_string(),
                &builder.environment().allocator,
            ),
            span: Some(regexp.span),
        }),
        oxc::Expression::BinaryExpression(bin) => {
            let span = Some(bin.span);
            let left = lower_expression_to_temporary(builder, &bin.left)?;
            let right = lower_expression_to_temporary(builder, &bin.right)?;
            Ok(InstructionValue::BinaryExpression { operator: bin.operator, left, right, span })
        }
        oxc::Expression::UnaryExpression(unary) => {
            let span = Some(unary.span);
            match unary.operator {
                oxc::UnaryOperator::Delete => lower_delete(builder, &unary.argument, unary.span),
                op => {
                    let value = lower_expression_to_temporary(builder, &unary.argument)?;
                    Ok(InstructionValue::UnaryExpression {
                        operator: convert_unary_operator(op),
                        value,
                        span,
                    })
                }
            }
        }
        oxc::Expression::LogicalExpression(logical) => {
            let span = Some(logical.span);
            let continuation_block = builder.reserve(builder.current_block_kind());
            let continuation_id = continuation_block.id;
            let test_block = builder.reserve(BlockKind::Value);
            let test_block_id = test_block.id;
            let place = build_temporary_place(builder, span);
            let left_span = Some(logical.left.span());
            let left_place = build_temporary_place(builder, left_span);

            let consequent_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
                lower_value_to_temporary(
                    builder,
                    InstructionValue::StoreLocal {
                        lvalue: LValue { kind: InstructionKind::Const, place },
                        value: left_place,
                        span: left_place.span,
                    },
                )?;
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: left_place.span,
                })
            });

            let alternate_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
                let right = lower_expression_to_temporary(builder, &logical.right)?;
                let right_span = right.span;
                lower_value_to_temporary(
                    builder,
                    InstructionValue::StoreLocal {
                        lvalue: LValue { kind: InstructionKind::Const, place },
                        value: right,
                        span: right_span,
                    },
                )?;
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: right_span,
                })
            });

            let hir_op = logical.operator;

            builder.terminate_with_continuation(
                Terminal::Logical {
                    operator: hir_op,
                    test: test_block_id,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                test_block,
            );

            let left_value = lower_expression_to_temporary(builder, &logical.left)?;
            builder.push(Instruction {
                id: EvaluationOrder::UNSET,
                lvalue: left_place,
                value: InstructionValue::LoadLocal { place: left_value, span },
                effects: None,
                span,
            });

            builder.terminate_with_continuation(
                Terminal::Branch {
                    test: left_place,
                    consequent: consequent_block?,
                    alternate: alternate_block?,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );

            Ok(load_joined(builder, place))
        }
        oxc::Expression::StaticMemberExpression(_)
        | oxc::Expression::ComputedMemberExpression(_)
        | oxc::Expression::PrivateFieldExpression(_) => {
            let lowered = lower_member_expression(builder, expr.as_member_expression().unwrap())?;
            Ok(lowered.value)
        }
        oxc::Expression::CallExpression(call) => {
            let span = Some(call.span);
            if let Some(member) = call.callee.as_member_expression() {
                let lowered = lower_member_expression(builder, member)?;
                let property = lower_value_to_temporary(builder, lowered.value)?;
                let args = lower_arguments(builder, &call.arguments)?;
                Ok(InstructionValue::MethodCall { receiver: lowered.object, property, args, span })
            } else {
                let callee = lower_expression_to_temporary(builder, &call.callee)?;
                let args = lower_arguments(builder, &call.arguments)?;
                Ok(InstructionValue::CallExpression { callee, args, span })
            }
        }
        oxc::Expression::ConditionalExpression(cond) => {
            let span = Some(cond.span);
            let continuation_block = builder.reserve(builder.current_block_kind());
            let continuation_id = continuation_block.id;
            let test_block = builder.reserve(BlockKind::Value);
            let test_block_id = test_block.id;
            let place = build_temporary_place(builder, span);

            // Block for the consequent (test is truthy)
            let consequent_ast_span = Some(cond.consequent.span());
            let consequent_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
                let consequent = lower_expression_to_temporary(builder, &cond.consequent)?;
                lower_value_to_temporary(
                    builder,
                    InstructionValue::StoreLocal {
                        lvalue: LValue { kind: InstructionKind::Const, place },
                        value: consequent,
                        span,
                    },
                )?;
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: consequent_ast_span,
                })
            });

            // Block for the alternate (test is falsy)
            let alternate_ast_span = Some(cond.alternate.span());
            let alternate_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
                let alternate = lower_expression_to_temporary(builder, &cond.alternate)?;
                lower_value_to_temporary(
                    builder,
                    InstructionValue::StoreLocal {
                        lvalue: LValue { kind: InstructionKind::Const, place },
                        value: alternate,
                        span,
                    },
                )?;
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: alternate_ast_span,
                })
            });

            builder.terminate_with_continuation(
                Terminal::Ternary {
                    test: test_block_id,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                test_block,
            );

            // Now in test block: lower test expression
            let test_place = lower_expression_to_temporary(builder, &cond.test)?;
            builder.terminate_with_continuation(
                Terminal::Branch {
                    test: test_place,
                    consequent: consequent_block?,
                    alternate: alternate_block?,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );

            Ok(load_joined(builder, place))
        }
        oxc::Expression::SequenceExpression(seq) => {
            let span = Some(seq.span);

            if seq.expressions.is_empty() {
                builder.record_error(
                    diagnostics::syntax_expected_sequence_expression_have_at_least_one_expression(
                        span,
                    ),
                )?;
                return Ok(InstructionValue::Primitive { value: PrimitiveValue::Undefined, span });
            }

            let continuation_block = builder.reserve(builder.current_block_kind());
            let continuation_id = continuation_block.id;
            let place = build_temporary_place(builder, span);

            let sequence_block = builder.try_enter(BlockKind::Sequence, |builder, _block_id| {
                let mut last: Option<Place> = None;
                for item in &seq.expressions {
                    last = Some(lower_expression_to_temporary(builder, item)?);
                }
                if let Some(last) = last {
                    lower_value_to_temporary(
                        builder,
                        InstructionValue::StoreLocal {
                            lvalue: LValue { kind: InstructionKind::Const, place },
                            value: last,
                            span,
                        },
                    )?;
                }
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span,
                })
            });

            builder.terminate_with_continuation(
                Terminal::Sequence {
                    block: sequence_block?,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
            Ok(InstructionValue::LoadLocal { place, span })
        }
        oxc::Expression::NewExpression(new_expr) => {
            let span = Some(new_expr.span);
            let callee = lower_expression_to_temporary(builder, &new_expr.callee)?;
            let args = lower_arguments(builder, &new_expr.arguments)?;
            Ok(InstructionValue::NewExpression { callee, args, span })
        }
        oxc::Expression::TemplateLiteral(tmpl) => {
            let span = Some(tmpl.span);
            let alloc = builder.environment().allocator;
            let subexprs: Vec<Place> = tmpl
                .expressions
                .iter()
                .map(|e| lower_expression_to_temporary(builder, e))
                .collect::<Result<Vec<_>, _>>()?;
            let subexprs = ArenaVec::from_iter_in(subexprs, &alloc);
            let quasis =
                ArenaVec::from_iter_in(tmpl.quasis.iter().map(template_quasi_from_oxc), &alloc);
            Ok(InstructionValue::TemplateLiteral { subexprs, quasis, span })
        }
        oxc::Expression::TaggedTemplateExpression(tagged) => {
            let span = Some(tagged.span);
            let quasi_span = Some(tagged.quasi.span);
            // Upstream React Compiler bails on any interpolation here; the oxc port
            // instead lowers the tag plus every quasi and every `${...}`
            // subexpression (mirroring `TemplateLiteral`). This is a deliberate
            // divergence from the TS reference.
            // Unlike the TS implementation, this also compiles templates whose cooked
            // and raw values differ. Oxlint opts into reporting the upstream Todos
            // for both forms while continuing to analyze the template.
            if builder.environment().config.report_upstream_syntax_todos {
                if !tagged.quasi.expressions.is_empty() {
                    builder.record_error(
                        diagnostics::todo_build_hir_lower_expression_handle_tagged_template_with_interpolations(span),
                    )?;
                } else if tagged.quasi.quasis.first().is_some_and(|quasi| {
                    quasi.value.cooked.and_then(|cooked| cooked.as_str())
                        != Some(quasi.value.raw.as_str())
                }) {
                    builder.record_error(
                        diagnostics::todo_build_hir_lower_expression_handle_tagged_template_where_cooked_value_different_from_raw_value(span),
                    )?;
                }
            }
            // Evaluation order: the tag is evaluated first, then each interpolated
            // subexpression left-to-right.
            let tag = lower_expression_to_temporary(builder, &tagged.tag)?;
            let alloc = builder.environment().allocator;
            let subexprs: Vec<Place> = tagged
                .quasi
                .expressions
                .iter()
                .map(|e| lower_expression_to_temporary(builder, e))
                .collect::<Result<Vec<_>, _>>()?;
            let subexprs = ArenaVec::from_iter_in(subexprs, &alloc);
            let quasis = ArenaVec::from_iter_in(
                tagged.quasi.quasis.iter().map(template_quasi_from_oxc),
                &alloc,
            );
            Ok(InstructionValue::TaggedTemplateExpression {
                tag,
                quasis,
                subexprs,
                quasi_span,
                span,
            })
        }
        oxc::Expression::AwaitExpression(await_expr) => {
            let span = Some(await_expr.span);
            let value = lower_expression_to_temporary(builder, &await_expr.argument)?;
            Ok(InstructionValue::Await { value, span })
        }
        oxc::Expression::YieldExpression(yld) => {
            let argument = yld
                .argument
                .as_ref()
                .map(|argument| lower_expression_to_temporary(builder, argument))
                .transpose()?;
            Ok(opaque_value(builder, argument, yld.span))
        }
        oxc::Expression::ImportMeta(import_meta) => Ok(InstructionValue::MetaProperty {
            meta: static_ident!("import"),
            property: static_ident!("meta"),
            span: Some(import_meta.span),
        }),
        oxc::Expression::NewTarget(new_target) => Ok(InstructionValue::MetaProperty {
            meta: static_ident!("new"),
            property: static_ident!("target"),
            span: Some(new_target.span),
        }),
        oxc::Expression::ClassExpression(cls) => {
            let class = lower_class(builder, cls)?;
            let class = lower_value_to_temporary(builder, class)?;
            if let Some(id) = &cls.id {
                declare_variable(builder, InstructionKind::Const, id, Some(class))?;
            }
            Ok(InstructionValue::LoadLocal { place: class, span: class.span })
        }
        oxc::Expression::Super(sup) => Ok(implicit_value(static_ident!("super"), sup.span)),
        oxc::Expression::ThisExpression(this) => {
            Ok(implicit_value(static_ident!("this"), this.span))
        }
        oxc::Expression::ImportExpression(imp) => {
            let mut operands = vec![lower_expression_to_temporary(builder, &imp.source)?];
            if let Some(options) = &imp.options {
                operands.push(lower_expression_to_temporary(builder, options)?);
            }
            Ok(opaque_value(builder, operands, imp.span))
        }
        oxc::Expression::PrivateInExpression(priv_in) => {
            let object = lower_expression_to_temporary(builder, &priv_in.right)?;
            Ok(opaque_value(builder, [object], priv_in.span))
        }
        oxc::Expression::UpdateExpression(update) => {
            let span = Some(update.span);
            match simple_assignment_target_ref_from_simple(&update.argument) {
                Some(SimpleAssignmentTargetRef::Member(member)) => {
                    let lowered = lower_member_expression(builder, member)?;
                    let reference = member_reference(&lowered, member.span());
                    let previous = lower_value_to_temporary(builder, lowered.value)?;
                    let updated = opaque_value(builder, [previous], update.span);
                    let updated = lower_value_to_temporary(builder, updated)?;
                    assign_reference(builder, reference, updated)?;
                    Ok(InstructionValue::LoadLocal { place: updated, span })
                }
                Some(SimpleAssignmentTargetRef::Identifier(ident)) => {
                    let symbol = builder.scope().resolve_reference(ident);
                    let binding = builder.resolve_identifier(ident.name, ident.span, symbol)?;
                    let identifier = match binding {
                        VariableBinding::Identifier { identifier, .. }
                            if !symbol.is_some_and(|symbol| builder.scope().is_constant(symbol)) =>
                        {
                            identifier
                        }
                        // Not upstream's, which gives up on it
                        _ => {
                            let previous = lower_reference_to_temporary(builder, ident)?;
                            let updated = opaque_value(builder, [previous], update.span);
                            let updated = lower_value_to_temporary(builder, updated)?;
                            assign_variable(builder, ident, updated)?;
                            return Ok(InstructionValue::LoadLocal { place: updated, span });
                        }
                    };
                    let lvalue = Place {
                        identifier,
                        effect: Effect::Unknown,
                        reactive: false,
                        span: Some(ident.span),
                    };
                    let value = lvalue;
                    let operation = update.operator;
                    Ok(if update.prefix {
                        InstructionValue::PrefixUpdateLocal { lvalue, operation, value, span }
                    } else {
                        InstructionValue::PostfixUpdateLocal { lvalue, operation, value, span }
                    })
                }
                None => {
                    builder.record_error(
                        diagnostics::todo_update_expression_unsupported_argument_type(span),
                    )?;
                    Ok(InstructionValue::Primitive { value: PrimitiveValue::Undefined, span })
                }
            }
        }
        // `x as T` / `x satisfies T` / `<T>x` lower the inner expression to a
        // temporary and emit a `TypeCastExpression` carrying the type metadata,
        // mirroring the original Babel logic.
        oxc::Expression::TSAsExpression(ts) => lower_type_cast_expression(
            builder,
            ts.span,
            &ts.expression,
            &ts.type_annotation,
            TypeCast::As,
        ),
        oxc::Expression::TSSatisfiesExpression(ts) => lower_type_cast_expression(
            builder,
            ts.span,
            &ts.expression,
            &ts.type_annotation,
            TypeCast::Satisfies,
        ),
        oxc::Expression::TSTypeAssertion(ts) => lower_type_cast_expression(
            builder,
            ts.span,
            &ts.expression,
            &ts.type_annotation,
            TypeCast::As,
        ),
        // `x!` and `x<T>` unwrap to their inner expression (the original also just
        // unwraps these).
        oxc::Expression::TSNonNullExpression(ts) => lower_expression(builder, &ts.expression),
        oxc::Expression::TSInstantiationExpression(ts) => lower_expression(builder, &ts.expression),
        // oxc parses with `preserve_parens: true`, so `(expr)` is a real
        // `ParenthesizedExpression` node. The original Babel AST never carried
        // paren nodes (convert_ast stripped them), so unwrap to the inner
        // expression to reproduce the original HIR.
        oxc::Expression::ParenthesizedExpression(paren) => {
            lower_expression(builder, &paren.expression)
        }
        oxc::Expression::V8IntrinsicExpression(_) => {
            unreachable!(
                "V8IntrinsicExpression: oxc does not emit this without ParseOptions::allow_v8_intrinsics"
            )
        }
        oxc::Expression::ObjectExpression(obj) => {
            let span = Some(obj.span);
            let alloc = builder.environment().allocator;
            let mut properties = ArenaVec::new_in(&alloc);
            for prop in &obj.properties {
                match prop {
                    oxc::ObjectPropertyKind::MethodProperty(p) => {
                        let method_prop = lower_object_method(builder, p)?;
                        properties.push(ObjectPropertyOrSpread::Property(method_prop));
                    }
                    oxc::ObjectPropertyKind::ObjectProperty(p) => {
                        let key = lower_object_property_key(builder, &p.key)?;
                        let value = lower_expression_to_temporary(builder, &p.value)?;
                        properties.push(ObjectPropertyOrSpread::Property(ObjectProperty {
                            key,
                            property_type: ObjectPropertyType::Property,
                            place: value,
                        }));
                    }
                    oxc::ObjectPropertyKind::SpreadProperty(spread) => {
                        let place = lower_expression_to_temporary(builder, &spread.argument)?;
                        properties.push(ObjectPropertyOrSpread::Spread(SpreadPattern {
                            place,
                            span: Some(spread.span),
                        }));
                    }
                }
            }
            Ok(InstructionValue::ObjectExpression { properties, span })
        }
        oxc::Expression::ArrayExpression(arr) => {
            let span = Some(arr.span);
            let alloc = builder.environment().allocator;
            let mut elements = ArenaVec::new_in(&alloc);
            for element in &arr.elements {
                match element {
                    oxc::ArrayExpressionElement::Elision(_) => {
                        elements.push(ArrayElement::Hole);
                    }
                    oxc::ArrayExpressionElement::SpreadElement(spread) => {
                        let place = lower_expression_to_temporary(builder, &spread.argument)?;
                        elements.push(ArrayElement::Spread(SpreadPattern {
                            place,
                            span: Some(spread.span),
                        }));
                    }
                    _ => {
                        let expr = element.to_expression();
                        let place = lower_expression_to_temporary(builder, expr)?;
                        elements.push(ArrayElement::Place(place));
                    }
                }
            }
            Ok(InstructionValue::ArrayExpression { elements, span })
        }
        oxc::Expression::JSXElement(jsx_element) => lower_jsx_element_expr(builder, jsx_element),
        oxc::Expression::JSXFragment(jsx_fragment) => {
            lower_jsx_fragment_expr(builder, jsx_fragment)
        }
        oxc::Expression::ChainExpression(chain) => lower_chain_expression(builder, chain),
        oxc::Expression::ArrowFunctionExpression(arrow) => lower_function_to_value(
            builder,
            FunctionNode::Arrow(arrow),
            FunctionExpressionType::ArrowFunctionExpression,
        ),
        oxc::Expression::FunctionExpression(func) => lower_function_to_value(
            builder,
            FunctionNode::Function(func),
            FunctionExpressionType::FunctionExpression,
        ),
        oxc::Expression::AssignmentExpression(assign) => {
            lower_assignment_expression(builder, assign)
        }
    }
}

/// Lower a member assignment while preserving JavaScript's evaluation order:
/// receiver, computed key, then right-hand side.
fn lower_member_assignment_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    member: &oxc::MemberExpression<'a>,
    right: &oxc::Expression<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let reference = lower_member_reference(builder, member)?;
    let value = lower_expression_to_temporary(builder, right)?;
    assign_reference(builder, reference, value)?;
    Ok(InstructionValue::LoadLocal { place: value, span: Some(member.span()) })
}

/// Lower an `AssignmentExpression`. Faithful translation of the original
/// `Expression::AssignmentExpression` arm, adapted to oxc's `AssignmentTarget`
/// split. `=` handles identifier / member / destructuring targets; compound
/// operators (`+=` etc.) handle identifier / member targets and bail on patterns.
fn lower_assignment_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    assign: &oxc::AssignmentExpression<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(assign.span);

    if matches!(assign.operator, oxc::AssignmentOperator::Assign) {
        if let Some(SimpleAssignmentTargetRef::Member(member)) =
            simple_assignment_target_ref(&assign.left)
        {
            return lower_member_assignment_expression(builder, member, &assign.right);
        }
        let right = lower_expression_to_temporary(builder, &assign.right)?;
        lower_assignment_target(builder, &assign.left, right)?;
        Ok(InstructionValue::LoadLocal { place: right, span })
    } else if let Some(operator) = assign.operator.to_logical_operator() {
        lower_logical_assignment_expression(builder, assign, operator)
    } else {
        // Compound assignment operators
        let binary_op = match assign.operator {
            oxc::AssignmentOperator::Addition => BinaryOperator::Addition,
            oxc::AssignmentOperator::Subtraction => BinaryOperator::Subtraction,
            oxc::AssignmentOperator::Multiplication => BinaryOperator::Multiplication,
            oxc::AssignmentOperator::Division => BinaryOperator::Division,
            oxc::AssignmentOperator::Remainder => BinaryOperator::Remainder,
            oxc::AssignmentOperator::Exponential => BinaryOperator::Exponential,
            oxc::AssignmentOperator::ShiftLeft => BinaryOperator::ShiftLeft,
            oxc::AssignmentOperator::ShiftRight => BinaryOperator::ShiftRight,
            oxc::AssignmentOperator::ShiftRightZeroFill => BinaryOperator::ShiftRightZeroFill,
            oxc::AssignmentOperator::BitwiseOR => BinaryOperator::BitwiseOR,
            oxc::AssignmentOperator::BitwiseXOR => BinaryOperator::BitwiseXOR,
            oxc::AssignmentOperator::BitwiseAnd => BinaryOperator::BitwiseAnd,
            oxc::AssignmentOperator::LogicalOr
            | oxc::AssignmentOperator::LogicalAnd
            | oxc::AssignmentOperator::LogicalNullish
            | oxc::AssignmentOperator::Assign => unreachable!(),
        };

        match simple_assignment_target_ref(&assign.left) {
            Some(SimpleAssignmentTargetRef::Identifier(ident)) => {
                let left = lower_reference_to_temporary(builder, ident)?;
                let right = lower_expression_to_temporary(builder, &assign.right)?;
                let value = lower_value_to_temporary(
                    builder,
                    InstructionValue::BinaryExpression { operator: binary_op, left, right, span },
                )?;
                assign_variable(builder, ident, value)?;
                Ok(InstructionValue::LoadLocal { place: value, span })
            }
            Some(SimpleAssignmentTargetRef::Member(member)) => {
                let lowered = lower_member_expression(builder, member)?;
                let reference = member_reference(&lowered, member.span());
                let left = lower_value_to_temporary(builder, lowered.value)?;
                let right = lower_expression_to_temporary(builder, &assign.right)?;
                let value = lower_value_to_temporary(
                    builder,
                    InstructionValue::BinaryExpression { operator: binary_op, left, right, span },
                )?;
                assign_reference(builder, reference, value)?;
                Ok(InstructionValue::LoadLocal { place: value, span })
            }
            None => {
                builder.record_error(
                    diagnostics::todo_compound_assignment_complex_pattern_not_yet_supported(span),
                )?;
                Ok(InstructionValue::Primitive { value: PrimitiveValue::Undefined, span })
            }
        }
    }
}

/// Lower `a ??= b` as `a ?? (a = b)`, and likewise `&&=` and `||=`, with the
/// value blocks of `LogicalExpression` lowering so that the right side and the
/// store only evaluate when the assignment is taken. The target, including the
/// object and computed key of a member target, is evaluated once before the
/// logical terminal. Identifier receivers and computed keys are snapshotted
/// so the store keeps the reference created before the property load.
///
/// Unlike the TS implementation, which reports logical assignment as a Todo
/// and skips the function, this compiles it: the desugaring has the same
/// evaluation order and short-circuiting as the original expression.
fn lower_logical_assignment_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    assign: &oxc::AssignmentExpression<'a>,
    operator: oxc::LogicalOperator,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(assign.span);
    let left_span = Some(assign.left.span());

    let (target, previous_value) = match simple_assignment_target_ref(&assign.left) {
        Some(SimpleAssignmentTargetRef::Identifier(ident)) => {
            let previous_value = lower_reference_to_temporary(builder, ident)?;
            (AssignmentReference::Variable(ident), previous_value)
        }
        Some(SimpleAssignmentTargetRef::Member(member)) => {
            let lowered = lower_member_expression(builder, member)?;
            let target = member_reference(&lowered, member.span());
            (target, lower_value_to_temporary(builder, lowered.value)?)
        }
        None => {
            builder.record_error(
                diagnostics::todo_compound_assignment_complex_pattern_not_yet_supported(span),
            )?;
            return Ok(InstructionValue::Primitive { value: PrimitiveValue::Undefined, span });
        }
    };

    let continuation_block = builder.reserve(builder.current_block_kind());
    let continuation_id = continuation_block.id;
    let test_block = builder.reserve(BlockKind::Value);
    let test_block_id = test_block.id;
    let place = build_temporary_place(builder, span);
    let previous_value_place = build_temporary_place(builder, left_span);

    let consequent_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { kind: InstructionKind::Const, place },
                value: previous_value_place,
                span: left_span,
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span: left_span,
        })
    });

    let alternate_block = builder.try_enter(BlockKind::Value, |builder, _block_id| {
        let right = lower_expression_to_temporary(builder, &assign.right)?;
        assign_reference(builder, target, right)?;
        lower_value_to_temporary(
            builder,
            InstructionValue::StoreLocal {
                lvalue: LValue { kind: InstructionKind::Const, place },
                value: right,
                span,
            },
        )?;
        Ok(Terminal::Goto {
            block: continuation_id,
            variant: GotoVariant::Break,
            id: EvaluationOrder::UNSET,
            span,
        })
    });

    builder.terminate_with_continuation(
        Terminal::Logical {
            operator,
            test: test_block_id,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        },
        test_block,
    );
    builder.push(Instruction {
        id: EvaluationOrder::UNSET,
        lvalue: previous_value_place,
        value: InstructionValue::LoadLocal { place: previous_value, span: left_span },
        effects: None,
        span: left_span,
    });
    builder.terminate_with_continuation(
        Terminal::Branch {
            test: previous_value_place,
            consequent: consequent_block?,
            alternate: alternate_block?,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        },
        continuation_block,
    );

    Ok(load_joined(builder, place))
}

/// Lower a JSX element expression. Faithful translation of the original Babel
/// `Expression::JSXElement` arm, adapted to oxc's JSX shapes. Upstream handles `<fbt>` in its
/// own way: here it is an element like any other.
fn lower_jsx_element_expr<'a>(
    builder: &mut HirBuilder<'a, '_>,
    jsx_element: &oxc::JSXElement<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(jsx_element.span);
    let opening_span = Some(jsx_element.opening_element.span);
    let opening_name_span = Some(jsx_element.opening_element.name.span());
    let closing_span = jsx_element.closing_element.as_ref().map(|c| c.span);
    let closing_name_span = jsx_element.closing_element.as_ref().map(|c| c.name.span());

    // Lower the tag name
    let tag = lower_jsx_element_name(builder, &jsx_element.opening_element.name)?;

    // Lower attributes (props)
    let alloc = builder.environment().allocator;
    let mut props = ArenaVec::new_in(&alloc);
    for attr_item in &jsx_element.opening_element.attributes {
        match attr_item {
            oxc::JSXAttributeItem::SpreadAttribute(spread) => {
                let argument = lower_expression_to_temporary(builder, &spread.argument)?;
                props.push(JsxAttribute::SpreadAttribute { argument, span: Some(spread.span) });
            }
            oxc::JSXAttributeItem::Attribute(attr) => {
                // Get the attribute name
                let prop_name = match &attr.name {
                    oxc::JSXAttributeName::Identifier(id) => Ident::from(id.name.as_str()),
                    oxc::JSXAttributeName::NamespacedName(ns) => format_ident!(
                        builder.environment().allocator,
                        "{}:{}",
                        ns.namespace.name,
                        ns.name.name
                    ),
                };

                // Get the attribute value
                let value = match &attr.value {
                    Some(oxc::JSXAttributeValue::StringLiteral(s)) => {
                        let str_span = Some(s.span);
                        let decoded = match s.value.as_str() {
                            Some(value) => {
                                decode_jsx_entities(value, builder.environment().allocator)
                            }
                            // The value already holds lone surrogates.
                            // JSX source text cannot, so it did not come from entity syntax.
                            None => s.value,
                        };
                        lower_value_to_temporary(
                            builder,
                            InstructionValue::Primitive {
                                value: PrimitiveValue::String(decoded),
                                span: str_span,
                            },
                        )?
                    }
                    Some(oxc::JSXAttributeValue::ExpressionContainer(container)) => {
                        match &container.expression {
                            oxc::JSXExpression::EmptyExpression(_) => {
                                // Empty expression container - skip this attribute
                                continue;
                            }
                            other => {
                                let expr = other
                                    .as_expression()
                                    .expect("non-empty JSX expression is an expression");
                                lower_expression_to_temporary(builder, expr)?
                            }
                        }
                    }
                    Some(oxc::JSXAttributeValue::Element(el)) => {
                        let val = lower_jsx_element_expr(builder, el)?;
                        lower_value_to_temporary(builder, val)?
                    }
                    Some(oxc::JSXAttributeValue::Fragment(frag)) => {
                        let val = lower_jsx_fragment_expr(builder, frag)?;
                        lower_value_to_temporary(builder, val)?
                    }
                    None => {
                        // No value means boolean true (e.g., <div disabled />)
                        let attr_span = Some(attr.span);
                        lower_value_to_temporary(
                            builder,
                            InstructionValue::Primitive {
                                value: PrimitiveValue::Boolean(true),
                                span: attr_span,
                            },
                        )?
                    }
                };

                props.push(JsxAttribute::Attribute {
                    name: prop_name,
                    name_span: Some(attr.name.span()),
                    place: value,
                });
            }
        }
    }

    // Lower children
    let children = ArenaVec::from_iter_in(
        jsx_element
            .children
            .iter()
            .map(|child| lower_jsx_element(builder, child))
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .flatten(),
        &alloc,
    );

    Ok(InstructionValue::JsxExpression {
        tag,
        props,
        children: if children.is_empty() { None } else { Some(children) },
        span,
        opening_span,
        opening_name_span,
        closing_span,
        closing_name_span,
    })
}

/// Lower a JSX fragment expression. Faithful translation of the original
/// `Expression::JSXFragment` arm.
fn lower_jsx_fragment_expr<'a>(
    builder: &mut HirBuilder<'a, '_>,
    jsx_fragment: &oxc::JSXFragment<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let span = Some(jsx_fragment.span);
    let opening_span = Some(jsx_fragment.opening_fragment.span);
    let closing_span = Some(jsx_fragment.closing_fragment.span);

    // Lower children
    let alloc = builder.environment().allocator;
    let children = ArenaVec::from_iter_in(
        jsx_fragment
            .children
            .iter()
            .map(|child| lower_jsx_element(builder, child))
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .flatten(),
        &alloc,
    );

    Ok(InstructionValue::JsxFragment { children, span, opening_span, closing_span })
}

/// Lower a JSX element name into a `JsxTag`. Faithful translation of the original
/// `lower_jsx_element_name`, adapted to oxc's `JSXElementName` shape (which splits
/// out `IdentifierReference`, `MemberExpression`, and `ThisExpression`; the latter
/// maps to the identifier `"this"`).
fn lower_jsx_element_name<'a>(
    builder: &mut HirBuilder<'a, '_>,
    name: &oxc::JSXElementName<'a>,
) -> Result<JsxTag<'a>, OxcDiagnostic> {
    // Lower a simple JSX tag identifier. The parser has already classified the tag as an
    // identifier reference (component) or a plain identifier (builtin), so preserve that
    // distinction instead of inferring it again from the name.
    fn lower_tag_identifier<'a>(
        builder: &mut HirBuilder<'a, '_>,
        tag: Ident<'a>,
        span: oxc_span::Span,
        symbol: Option<SymbolId>,
        is_reference: bool,
    ) -> Result<JsxTag<'a>, OxcDiagnostic> {
        if is_reference {
            // Component tag: resolve as identifier and load
            let place = lower_identifier(builder, tag, span, symbol)?;
            let load_value = InstructionValue::LoadLocal { place, span: Some(span) };
            let temp = lower_value_to_temporary(builder, load_value)?;
            Ok(JsxTag::Place(temp))
        } else {
            // Builtin HTML tag
            Ok(JsxTag::Builtin(BuiltinTag { name: tag }))
        }
    }

    match name {
        oxc::JSXElementName::Identifier(id) => {
            lower_tag_identifier(builder, Ident::from(id.name.as_str()), id.span, None, false)
        }
        oxc::JSXElementName::IdentifierReference(id) => {
            let symbol = builder.scope().resolve_reference(id);
            lower_tag_identifier(builder, id.name, id.span, symbol, true)
        }
        oxc::JSXElementName::ThisExpression(this) => {
            let value = implicit_value(static_ident!("this"), this.span);
            Ok(JsxTag::Place(lower_value_to_temporary(builder, value)?))
        }
        oxc::JSXElementName::MemberExpression(member) => {
            let place = lower_jsx_member_expression(builder, member)?;
            Ok(JsxTag::Place(place))
        }
        oxc::JSXElementName::NamespacedName(ns) => {
            let namespace = ns.namespace.name.as_str();
            let name = ns.name.name.as_str();
            let tag = format!("{}:{}", namespace, name);
            let span = Some(ns.span);
            if namespace.contains(':') || name.contains(':') {
                builder.record_error(diagnostics::invalid_jsx_namespace(namespace, name, span))?;
            }
            let place = lower_value_to_temporary(
                builder,
                InstructionValue::Primitive {
                    value: PrimitiveValue::String(JSStr::from_str_in(
                        &tag,
                        &builder.environment().allocator,
                    )),
                    span,
                },
            )?;
            Ok(JsxTag::Place(place))
        }
    }
}

/// Lower a JSX member expression tag (`<a.b.c />`) into a `Place`. Faithful
/// translation of the original `lower_jsx_member_expression`, adapted to oxc's
/// `JSXMemberExpressionObject` (where the leaf object may be a `ThisExpression`,
/// which lowers as the identifier `"this"`).
fn lower_jsx_member_expression<'a>(
    builder: &mut HirBuilder<'a, '_>,
    expr: &oxc::JSXMemberExpression<'a>,
) -> Result<Place, OxcDiagnostic> {
    // Use the full member expression's span for instruction locs (matching TS: exprPath.node.span)
    let expr_span = Some(expr.span);
    let object = match &expr.object {
        oxc::JSXMemberExpressionObject::IdentifierReference(id) => {
            lower_reference_to_temporary(builder, id)?
        }
        oxc::JSXMemberExpressionObject::ThisExpression(this) => {
            let value = implicit_value(static_ident!("this"), this.span);
            lower_value_to_temporary(builder, value)?
        }
        oxc::JSXMemberExpressionObject::MemberExpression(inner) => {
            lower_jsx_member_expression(builder, inner)?
        }
    };
    let prop_name = expr.property.name.as_str();
    let value = InstructionValue::PropertyLoad {
        object,
        property: PropertyLiteral::String(Ident::from(prop_name)),
        computed: false,
        property_span: Some(expr.property.span),
        span: expr_span,
    };
    lower_value_to_temporary(builder, value)
}

/// Lower a single JSX child into an optional `Place`. Faithful translation of the
/// original `lower_jsx_element` (the JSXChild handler), adapted to oxc's `JSXChild`.
fn lower_jsx_element<'a>(
    builder: &mut HirBuilder<'a, '_>,
    child: &oxc::JSXChild<'a>,
) -> Result<Option<Place>, OxcDiagnostic> {
    match child {
        oxc::JSXChild::Text(text) => {
            // oxc keeps JSX text raw; decode entities first so the value matches
            // Babel's `JSXText.value`.
            let allocator = builder.environment().allocator;
            let decoded = decode_jsx_entities(text.value.as_str(), allocator);
            match trim_jsx_text(decoded, allocator) {
                None => Ok(None),
                Some((value, start)) => {
                    let mut span = text.span;
                    span.start +=
                        source_offset_for_decoded_jsx_text(text.value.as_str(), start) as u32;
                    let place = lower_value_to_temporary(
                        builder,
                        InstructionValue::JSXText { value, span: Some(span) },
                    )?;
                    Ok(Some(place))
                }
            }
        }
        oxc::JSXChild::Element(element) => {
            let value = lower_jsx_element_expr(builder, element)?;
            Ok(Some(lower_value_to_temporary(builder, value)?))
        }
        oxc::JSXChild::Fragment(fragment) => {
            let value = lower_jsx_fragment_expr(builder, fragment)?;
            Ok(Some(lower_value_to_temporary(builder, value)?))
        }
        oxc::JSXChild::ExpressionContainer(container) => match &container.expression {
            oxc::JSXExpression::EmptyExpression(_) => Ok(None),
            other => {
                let expr =
                    other.as_expression().expect("non-empty JSX expression is an expression");
                Ok(Some(lower_expression_to_temporary(builder, expr)?))
            }
        },
        oxc::JSXChild::Spread(spread) => {
            Ok(Some(lower_expression_to_temporary(builder, &spread.expression)?))
        }
    }
}

/// Split JSX text on line endings, handling `\r\n`, `\n`, and `\r`.
///
/// Each line is returned with the byte length of its line terminator,
/// so callers can track byte offsets into the original text.
fn split_line_endings(chars: &[JSChar]) -> Vec<(&[JSChar], usize)> {
    let mut lines = Vec::new();
    let mut start = 0;
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '\r' {
            let terminator_len = if chars.get(i + 1).is_some_and(|&c| c == '\n') { 2 } else { 1 };
            lines.push((&chars[start..i], terminator_len));
            i += terminator_len;
            start = i;
        } else if chars[i] == '\n' {
            lines.push((&chars[start..i], 1));
            i += 1;
            start = i;
        } else {
            i += 1;
        }
    }
    lines.push((&chars[start..], 0));
    lines
}

/// Trims whitespace according to the JSX spec.
/// Implementation ported from Babel's cleanJSXElementLiteralChild.
///
/// Operates on JavaScript code points so decoded lone surrogates are retained.
/// Returns the trimmed text and the byte offset of its first retained character within `original`.
fn trim_jsx_text<'a>(original: JSStr<'a>, allocator: &'a Allocator) -> Option<(JSStr<'a>, usize)> {
    let is_blank = |c: JSChar| c == ' ' || c == '\t';

    // Split on \r\n, \n, or \r to handle all line ending styles (matching TS split(/\r\n|\n|\r/))
    let chars: Vec<JSChar> = original.chars().collect();
    let lines = split_line_endings(&chars);

    let mut last_non_empty_line = 0;
    for (i, (line, _)) in lines.iter().enumerate() {
        if line.iter().any(|&c| !is_blank(c)) {
            last_non_empty_line = i;
        }
    }

    // The builder and the offset of the first retained character, created on the first retained
    // line, so whitespace-only text reserves no arena memory.
    let mut retained: Option<(JSStrBuilder<'a>, usize)> = None;
    let mut line_offset = 0;

    for (i, (line, terminator_len)) in lines.iter().enumerate() {
        let is_first_line = i == 0;
        let is_last_line = i == lines.len() - 1;
        let is_last_non_empty_line = i == last_non_empty_line;

        // Rendered whitespace tabs count as spaces below.
        let mut start = 0;
        let mut end = line.len();

        // Trim whitespace touching a newline (leading whitespace on non-first lines)
        if !is_first_line {
            while start < end && is_blank(line[start]) {
                start += 1;
            }
        }

        // Trim whitespace touching an endline (trailing whitespace on non-last lines)
        if !is_last_line {
            while end > start && is_blank(line[end - 1]) {
                end -= 1;
            }
        }

        if start < end {
            // Trimmed characters are spaces and tabs, one byte each.
            let (str, _) = retained.get_or_insert_with(|| {
                (JSStrBuilder::with_capacity_in(original.len(), &allocator), line_offset + start)
            });
            for &c in &line[start..end] {
                // Replace rendered whitespace tabs with spaces
                str.push_js_char(if c == '\t' { JSChar::from(' ') } else { c });
            }
            if !is_last_non_empty_line {
                str.push(' ');
            }
        }

        line_offset += line.iter().copied().map(JSChar::len_bytes).sum::<usize>() + terminator_len;
    }

    retained.map(|(str, offset)| (str.into_js_str(), offset))
}

fn source_offset_for_decoded_jsx_text(source: &str, target_offset: usize) -> usize {
    // Decoded entities can make a byte offset in the normalized value differ
    // from the corresponding offset in the raw JSX source.
    if target_offset == 0 || !source.contains('&') {
        return target_offset;
    }

    let mut source_offset = 0;
    let mut decoded_offset = 0;
    // Whether the previous decoded entity was a leading surrogate that a directly following
    // trailing surrogate would complete into one supplementary character.
    let mut pending_lead = false;

    while decoded_offset < target_offset && source_offset < source.len() {
        let remaining = &source[source_offset..];
        if let Some(entity) = remaining.strip_prefix('&')
            && let Some(end) = entity.find(';')
        {
            let word = &entity[..end];
            if !word.contains('&')
                && let Some(decoded) = decode_entity(word)
            {
                let point = decoded.to_u32();
                let is_trail = (0xDC00..=0xDFFF).contains(&point);
                // A completed pair is four bytes, of which three were counted for the lead.
                let decoded_len = if pending_lead && is_trail { 1 } else { decoded.len_bytes() };
                pending_lead = (0xD800..=0xDBFF).contains(&point);
                if decoded_offset + decoded_len > target_offset {
                    return source_offset;
                }
                decoded_offset += decoded_len;
                source_offset += end + 2;
                continue;
            }
        }

        pending_lead = false;
        let char_len = remaining.chars().next().unwrap().len_utf8();
        decoded_offset += char_len;
        source_offset += char_len;
    }

    source_offset
}

/// Decode XML/HTML entities in JSX text (`&amp;` → `&`, `&gt;` → `>`, `&#123;`
/// → `{`, `&#x1F600;` → emoji, …) so the lowered JSX text/attribute value matches
/// Babel's decoded text. oxc keeps JSX text raw in the AST.
/// Unrecognized `&…;` sequences are kept verbatim.
/// Only lowercase `&#x` selects hexadecimal, matching Babel.
/// Numeric references can name lone surrogates, so the result is a [`JSStr`].
/// Text without entities is borrowed without copying.
fn decode_jsx_entities<'a>(s: &'a str, allocator: &'a Allocator) -> JSStr<'a> {
    let mut decoded = None;
    decode_entities(s, &mut decoded, s.len(), allocator);
    decoded.map_or_else(|| JSStr::from(s), JSStrBuilder::into_js_str)
}

/// Lower an oxc object getter/setter/method: the key and the nested function
/// (`lower_function_for_object_method`), as an `ObjectMethod` instruction value.
fn lower_object_method<'a>(
    builder: &mut HirBuilder<'a, '_>,
    method: &oxc::ObjectMethodProperty<'a>,
) -> Result<ObjectProperty<'a>, OxcDiagnostic> {
    // Not upstream's, which gives up on the last two
    let property_type = match method.kind {
        oxc::ObjectMethodKind::Method => ObjectPropertyType::Method,
        oxc::ObjectMethodKind::Get => ObjectPropertyType::Getter,
        oxc::ObjectMethodKind::Set => ObjectPropertyType::Setter,
    };

    let key = lower_object_property_key(builder, &method.key)?;

    let func = &method.value;
    let body = func.body.as_ref().expect("object method always has a body");
    let lowered_func = lower_function_for_object_method(
        builder,
        method.span,
        func,
        &func.params,
        body,
        func.generator,
        func.r#async,
    )?;

    let span = Some(method.span);
    let method_value = InstructionValue::ObjectMethod { span, lowered_func };
    let method_place = lower_value_to_temporary(builder, method_value)?;

    Ok(ObjectProperty { key, property_type, place: method_place })
}

/// Lower an object property key. Faithful to the original `lower_object_property_key`.
fn lower_object_property_key<'a>(
    builder: &mut HirBuilder<'a, '_>,
    key: &oxc::PropertyKey<'a>,
) -> Result<ObjectPropertyKey<'a>, OxcDiagnostic> {
    match key {
        // `{ ["__proto__"]: v }` defines an own property, while the non-computed
        // `"__proto__": v` sets the prototype, so the key must stay computed.
        oxc::PropertyKey::StaticStringLiteral(lit) | oxc::PropertyKey::StringLiteral(lit)
            if !(key.is_computed() && lit.value == "__proto__") =>
        {
            let span = Some(lit.span);
            Ok(match lit.value.as_str() {
                Some(name) if !name.starts_with('#') => {
                    ObjectPropertyKey::String { name: Ident::from(name), span }
                }
                // Not upstream's: a name with a lone surrogate is not an `Ident`, and one with `#` is that of a private
                // property
                _ => {
                    let value = PrimitiveValue::String(lit.value);
                    let name = lower_value_to_temporary(
                        builder,
                        InstructionValue::Primitive { value, span },
                    )?;
                    ObjectPropertyKey::Computed { name, span }
                }
            })
        }
        oxc::PropertyKey::StaticIdentifier(ident) => {
            Ok(ObjectPropertyKey::Identifier { name: ident.name, span: Some(ident.span) })
        }
        // Not upstream's, which has another name for a large number (`1e+21`)
        oxc::PropertyKey::StaticNumericLiteral(lit) => Ok(ObjectPropertyKey::Identifier {
            name: format_ident!(builder.environment().allocator, "{}", lit.value.to_js_string()),
            span: Some(lit.span),
        }),
        // BigInt property keys are coerced to their canonical decimal string at
        // runtime. Preserve that value rather than the source spelling so keys
        // such as `0x10n` and `16n` remain equivalent.
        oxc::PropertyKey::StaticBigIntLiteral(lit) => Ok(ObjectPropertyKey::String {
            name: Ident::from(lit.value.as_str()),
            span: Some(lit.span),
        }),
        oxc::PropertyKey::PrivateIdentifier(field) => Ok(ObjectPropertyKey::String {
            name: private_name(builder, field),
            span: Some(field.span),
        }),
        _ => {
            let place = lower_expression_to_temporary(builder, key.to_expression())?;
            Ok(ObjectPropertyKey::Computed { name: place, span: Some(key.span()) })
        }
    }
}

/// Lower `delete argument`. Unlike upstream, also `delete a?.b`, and what is not a member, which only evaluates it.
fn lower_delete<'a>(
    builder: &mut HirBuilder<'a, '_>,
    argument: &oxc::Expression<'a>,
    span: Span,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let argument = argument.get_inner_expression();
    let member = match argument {
        oxc::Expression::ChainExpression(chain) => match &chain.expression {
            oxc::ChainElement::TSNonNullExpression(ts) => {
                ts.expression.get_inner_expression().as_member_expression()
            }
            element => element.as_member_expression(),
        },
        _ => argument.as_member_expression(),
    };
    let Some(member) = member else {
        let value = lower_expression_to_temporary(builder, argument)?;
        return Ok(opaque_value(builder, [value], span));
    };
    if member.optional() || expr_contains_optional(member.object()) {
        let (_, result) = lower_optional_member_expression_impl(builder, member, None, true)?;
        // That of a chain that ends early is `true`, and not `undefined` as it is for a read
        return Ok(opaque_value(builder, [result], span));
    }
    let lowered = lower_member_expression(builder, member)?;
    Ok(deletion_of(&lowered, Some(span)))
}

/// The value of the member is not needed, so the instruction that reads it is not added to the graph.
fn deletion_of<'a>(
    member: &LoweredMemberExpression<'a>,
    span: Option<Span>,
) -> InstructionValue<'a> {
    let LoweredMemberExpression { object, property, property_span, .. } = *member;
    match property {
        MemberProperty::Literal(property) => {
            InstructionValue::PropertyDelete { object, property, property_span, span }
        }
        MemberProperty::Computed(property) => {
            InstructionValue::ComputedDelete { object, property, span }
        }
    }
}

/// Lower the definition of a class. Not upstream's, which gives up on it.
///
/// The class itself is an unknown value. What its definition evaluates is lowered in place, and its members as functions
/// that it is given, so that what they do to the variables around them is known. That some of them run at once (static
/// blocks and the initializers of static fields) makes no difference to that.
fn lower_class<'a>(
    builder: &mut HirBuilder<'a, '_>,
    class: &oxc::Class<'a>,
) -> Result<InstructionValue<'a>, OxcDiagnostic> {
    let mut operands = Vec::new();
    lower_decorators(builder, &class.decorators, &mut operands)?;
    if let Some(heritage) = &class.heritage {
        operands.push(lower_expression_to_temporary(builder, &heritage.expression)?);
    }
    for element in &class.body.body {
        let (decorators, key, is_declared) = match element {
            oxc::ClassElement::MethodDefinition(method) if method.value.body.is_some() => {
                (&method.decorators, &method.key, false)
            }
            oxc::ClassElement::PropertyDefinition(field) => {
                (&field.decorators, &field.key, field.declare || element.is_typescript_syntax())
            }
            oxc::ClassElement::AccessorProperty(field) => {
                (&field.decorators, &field.key, element.is_typescript_syntax())
            }
            _ => continue,
        };
        // With `experimentalDecorators`, TypeScript evaluates the decorators and the key of a field that is only declared
        if is_declared && decorators.is_empty() {
            continue;
        }
        lower_decorators(builder, decorators, &mut operands)?;
        if let Some(key) = key.as_expression() {
            operands.push(lower_expression_to_temporary(builder, key)?);
        }
        if let oxc::ClassElement::MethodDefinition(method) = element {
            for param in &method.value.params.items {
                lower_decorators(builder, &param.decorators, &mut operands)?;
            }
        }
    }
    for element in &class.body.body {
        let (lowered_func, span) = match element {
            oxc::ClassElement::MethodDefinition(method) => {
                let func = &method.value;
                let Some(body) = &func.body else { continue };
                let lowered_func = lower_function_for_object_method(
                    builder,
                    method.span,
                    func,
                    &func.params,
                    body,
                    func.generator,
                    func.r#async,
                )?;
                (lowered_func, method.span)
            }
            oxc::ClassElement::PropertyDefinition(field) => {
                let Some(value) = &field.value else { continue };
                (lower_field(builder, value, class)?, value.span())
            }
            oxc::ClassElement::AccessorProperty(field) => {
                let Some(value) = &field.value else { continue };
                (lower_field(builder, value, class)?, value.span())
            }
            oxc::ClassElement::StaticBlock(block) => {
                let body = FunctionBody::Statements(&block.body);
                (lower_class_code(builder, body, block.span, block.scope_id.get())?, block.span)
            }
            _ => continue,
        };
        operands.push(lower_value_to_temporary(
            builder,
            InstructionValue::ObjectMethod { lowered_func, span: Some(span) },
        )?);
    }
    Ok(opaque_value(builder, operands, class.span))
}

fn lower_decorators<'a>(
    builder: &mut HirBuilder<'a, '_>,
    decorators: &[oxc::Decorator<'a>],
    operands: &mut Vec<Place>,
) -> Result<(), OxcDiagnostic> {
    for decorator in decorators {
        operands.push(lower_expression_to_temporary(builder, &decorator.expression)?);
    }
    Ok(())
}

fn lower_field<'a>(
    builder: &mut HirBuilder<'a, '_>,
    value: &oxc::Expression<'a>,
    class: &oxc::Class<'a>,
) -> Result<LoweredFunction, OxcDiagnostic> {
    let body = FunctionBody::Expression(value);
    lower_class_code(builder, body, value.span(), class.scope_id.get())
}

/// Code of a class that is a function without being written as one: the initializer of a field, or a static block.
fn lower_class_code<'a>(
    builder: &mut HirBuilder<'a, '_>,
    body: FunctionBody<'_, 'a>,
    span: Span,
    scope: Option<ScopeId>,
) -> Result<LoweredFunction, OxcDiagnostic> {
    lower_nested_function(builder, None, body, None, None, false, false, span, scope)
}

fn source_block_span(stmt: &oxc::Statement<'_>) -> Option<Span> {
    match stmt {
        oxc::Statement::BlockStatement(block) => Some(block.span),
        _ => None,
    }
}

fn lower_statement<'a>(
    builder: &mut HirBuilder<'a, '_>,
    stmt: &oxc::Statement<'a>,
    label: Option<Ident<'a>>,
) -> Result<(), OxcDiagnostic> {
    match stmt {
        oxc::Statement::EmptyStatement(_) => {}
        oxc::Statement::DebuggerStatement(dbg) => {
            let span = Some(dbg.span);
            lower_value_to_temporary(builder, InstructionValue::Debugger { span })?;
        }
        oxc::Statement::ExpressionStatement(expr_stmt) => {
            lower_expression_to_temporary(builder, &expr_stmt.expression)?;
        }
        oxc::Statement::ReturnStatement(ret) => {
            let span = Some(ret.span);
            let value = if let Some(arg) = &ret.argument {
                lower_expression_to_temporary(builder, arg)?
            } else {
                lower_value_to_temporary(
                    builder,
                    InstructionValue::Primitive { value: PrimitiveValue::Undefined, span: None },
                )?
            };
            let terminal = lower_return(builder, value, span)?;
            let fallthrough = builder.reserve(BlockKind::Block);
            builder.terminate_with_continuation(terminal, fallthrough);
        }
        oxc::Statement::ThrowStatement(throw) => {
            let span = Some(throw.span);
            let value = lower_expression_to_temporary(builder, &throw.argument)?;
            let terminal = lower_throw(builder, value, span);
            let fallthrough = builder.reserve(BlockKind::Block);
            builder.terminate_with_continuation(terminal, fallthrough);
        }
        oxc::Statement::BlockStatement(block) => {
            lower_statements(builder, &block.body)?;
        }
        oxc::Statement::VariableDeclaration(var_decl) => {
            lower_variable_declaration(builder, var_decl)?;
        }
        // Those of a list are declared before it: this is one in the place of a statement (`if (a) function b() {}`) or with
        // a label, which only sloppy mode has
        oxc::Statement::FunctionDeclaration(func_decl) if func_decl.body.is_some() => {
            builder.record_error(
                OxcDiagnostic::error("A function in the place of a statement is not supported")
                    .with_label(func_decl.span),
            )?;
        }
        oxc::Statement::IfStatement(if_stmt) => {
            let span = Some(if_stmt.span);
            // Block for code following the if
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;

            // Block for the consequent (if the test is truthy)
            let consequent_span = source_block_span(&if_stmt.consequent);
            let consequent_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                lower_statement(builder, &if_stmt.consequent, None)?;
                Ok(Terminal::Goto {
                    block: continuation_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: consequent_span,
                })
            })?;

            // Block for the alternate (if the test is not truthy)
            let alternate_span = if_stmt.alternate.as_ref().and_then(source_block_span);
            let alternate_block = if let Some(alternate) = &if_stmt.alternate {
                builder.try_enter(BlockKind::Block, |builder, _block_id| {
                    lower_statement(builder, alternate, None)?;
                    Ok(Terminal::Goto {
                        block: continuation_id,
                        variant: GotoVariant::Break,
                        id: EvaluationOrder::UNSET,
                        span: alternate_span,
                    })
                })?
            } else {
                // If there is no else clause, use the continuation directly
                continuation_id
            };

            let test = lower_expression_to_temporary(builder, &if_stmt.test)?;
            builder.terminate_with_continuation(
                Terminal::If {
                    test,
                    consequent: consequent_block,
                    consequent_span,
                    alternate: alternate_block,
                    alternate_span,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
        }
        oxc::Statement::ForStatement(for_stmt) => {
            let span = Some(for_stmt.span);
            // Not upstream's
            let using = match &for_stmt.init {
                Some(oxc::ForStatementInit::VariableDeclaration(head)) => span_of_using(head),
                _ => None,
            };
            let using = enter_cleanup(builder, using);

            let test_block = builder.reserve(BlockKind::Loop);
            let test_block_id = test_block.id;
            // Block for code following the loop
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;

            // Init block: lower init expression/declaration, then goto test
            let init_block = builder.try_enter(BlockKind::Loop, |builder, _block_id| {
                let init_span = match &for_stmt.init {
                    None => {
                        // No init expression (e.g., `for (; ...)`), add a placeholder
                        let placeholder = InstructionValue::Primitive {
                            value: PrimitiveValue::Undefined,
                            span,
                        };
                        lower_value_to_temporary(builder, placeholder)?;
                        span
                    }
                    Some(oxc::ForStatementInit::VariableDeclaration(var_decl)) => {
                        let init_span = Some(var_decl.span);
                        lower_variable_declaration(builder, var_decl)?;
                        init_span
                    }
                    Some(init) => {
                        let expr = init.to_expression();
                        let init_span = Some(expr.span());
                        lower_expression_to_temporary(builder, expr)?;
                        init_span
                    }
                };
                Ok(Terminal::Goto {
                    block: test_block_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span: init_span,
                })
            })?;

            // Update block (optional)
            let update_block_id = if let Some(update) = &for_stmt.update {
                let update_span = Some(update.span());
                Some(builder.try_enter(BlockKind::Loop, |builder, _block_id| {
                    lower_expression_to_temporary(builder, update)?;
                    Ok(Terminal::Goto {
                        block: test_block_id,
                        variant: GotoVariant::Break,
                        id: EvaluationOrder::UNSET,
                        span: update_span,
                    })
                })?)
            } else {
                None
            };

            // Loop body block
            let continue_target = update_block_id.unwrap_or(test_block_id);
            let body_span = source_block_span(&for_stmt.body);
            let body_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                builder.loop_scope(label, continue_target, continuation_id, |builder| {
                    lower_statement(builder, &for_stmt.body, None)?;
                    Ok(Terminal::Goto {
                        block: continue_target,
                        variant: GotoVariant::Continue,
                        id: EvaluationOrder::UNSET,
                        span: body_span,
                    })
                })
            })?;

            // Emit For terminal, then fill in the test block
            builder.terminate_with_continuation(
                Terminal::For {
                    init: init_block,
                    test: test_block_id,
                    update: update_block_id,
                    loop_block: body_block,
                    loop_block_span: body_span,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                test_block,
            );

            // Fill in the test block
            if let Some(test_expr) = &for_stmt.test {
                let test = lower_expression_to_temporary(builder, test_expr)?;
                builder.terminate_with_continuation(
                    Terminal::Branch {
                        test,
                        consequent: body_block,
                        alternate: continuation_id,
                        fallthrough: continuation_id,
                        id: EvaluationOrder::UNSET,
                        span,
                    },
                    continuation_block,
                );
            } else {
                // Treat `for(;;)` as `while(true)`.
                let true_val =
                    InstructionValue::Primitive { value: PrimitiveValue::Boolean(true), span };
                let test = lower_value_to_temporary(builder, true_val)?;
                builder.terminate_with_continuation(
                    Terminal::Branch {
                        test,
                        consequent: body_block,
                        alternate: continuation_id,
                        fallthrough: continuation_id,
                        id: EvaluationOrder::UNSET,
                        span,
                    },
                    continuation_block,
                );
            }
            lower_cleanup(builder, using)?;
        }
        oxc::Statement::WhileStatement(while_stmt) => {
            let span = Some(while_stmt.span);
            // Block used to evaluate whether to (re)enter or exit the loop
            let conditional_block = builder.reserve(BlockKind::Loop);
            let conditional_id = conditional_block.id;
            // Block for code following the loop
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;

            // Loop body
            let body_span = source_block_span(&while_stmt.body);
            let loop_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                builder.loop_scope(label, conditional_id, continuation_id, |builder| {
                    lower_statement(builder, &while_stmt.body, None)?;
                    Ok(Terminal::Goto {
                        block: conditional_id,
                        variant: GotoVariant::Continue,
                        id: EvaluationOrder::UNSET,
                        span: body_span,
                    })
                })
            })?;

            // Emit While terminal, jumping to the conditional block
            builder.terminate_with_continuation(
                Terminal::While {
                    test: conditional_id,
                    loop_block,
                    loop_block_span: body_span,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                conditional_block,
            );

            // Fill in the conditional block: lower test, branch
            let test = lower_expression_to_temporary(builder, &while_stmt.test)?;
            builder.terminate_with_continuation(
                Terminal::Branch {
                    test,
                    consequent: loop_block,
                    alternate: continuation_id,
                    fallthrough: conditional_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
        }
        oxc::Statement::DoWhileStatement(do_while_stmt) => {
            let span = Some(do_while_stmt.span);
            // Block used to evaluate whether to (re)enter or exit the loop
            let conditional_block = builder.reserve(BlockKind::Loop);
            let conditional_id = conditional_block.id;
            // Block for code following the loop
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;

            // Loop body, executed at least once unconditionally prior to exit
            let body_span = source_block_span(&do_while_stmt.body);
            let loop_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                builder.loop_scope(label, conditional_id, continuation_id, |builder| {
                    lower_statement(builder, &do_while_stmt.body, None)?;
                    Ok(Terminal::Goto {
                        block: conditional_id,
                        variant: GotoVariant::Continue,
                        id: EvaluationOrder::UNSET,
                        span: body_span,
                    })
                })
            })?;

            // Jump to the conditional block
            builder.terminate_with_continuation(
                Terminal::DoWhile {
                    loop_block,
                    loop_block_span: body_span,
                    test: conditional_id,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                conditional_block,
            );

            // Fill in the conditional block: lower test, branch
            let test = lower_expression_to_temporary(builder, &do_while_stmt.test)?;
            builder.terminate_with_continuation(
                Terminal::Branch {
                    test,
                    consequent: loop_block,
                    alternate: continuation_id,
                    fallthrough: conditional_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
        }
        oxc::Statement::ForInStatement(for_in) => {
            let span = Some(for_in.span);
            let left_span = for_in.left.span();
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;
            let init_block = builder.reserve(BlockKind::Loop);
            let init_block_id = init_block.id;

            // Not upstream's, which assigns before the test of whether there is an item
            let item = build_temporary_place(builder, Some(left_span));
            let body_span = source_block_span(&for_in.body);
            let loop_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                builder.loop_scope(label, init_block_id, continuation_id, |builder| {
                    lower_for_in_of_left(builder, &for_in.left, left_span, item)?;
                    lower_statement(builder, &for_in.body, None)?;
                    Ok(Terminal::Goto {
                        block: init_block_id,
                        variant: GotoVariant::Continue,
                        id: EvaluationOrder::UNSET,
                        span: body_span,
                    })
                })
            })?;

            let value = lower_expression_to_temporary(builder, &for_in.right)?;
            builder.terminate_with_continuation(
                Terminal::ForIn {
                    init: init_block_id,
                    loop_block,
                    loop_block_span: body_span,
                    left_span: Some(left_span),
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                init_block,
            );

            // Lower the init: NextPropertyOf
            lower_value_to(
                builder,
                item,
                InstructionValue::NextPropertyOf { value, span: Some(left_span) },
            );
            builder.terminate_with_continuation(
                Terminal::Branch {
                    test: item,
                    consequent: loop_block,
                    alternate: continuation_id,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
        }
        // Upstream gives up on `for await`, which changes when an item comes, and not what it can be
        oxc::Statement::ForOfStatement(for_of) => {
            let span = Some(for_of.span);
            let left_span = for_of.left.span();
            let continuation_block = builder.reserve(BlockKind::Block);
            let continuation_id = continuation_block.id;
            let init_block = builder.reserve(BlockKind::Loop);
            let init_block_id = init_block.id;
            let test_block = builder.reserve(BlockKind::Loop);
            let test_block_id = test_block.id;

            // Not upstream's, which assigns before the test of whether there is an item
            let item = build_temporary_place(builder, Some(left_span));
            let body_span = source_block_span(&for_of.body);
            let loop_block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                builder.loop_scope(label, init_block_id, continuation_id, |builder| {
                    // Not upstream's. One call stands for all of those after a pass: the item of `using` is disposed of, and
                    // the iterator is closed or, when the loop goes on, has the next item
                    let calls = enter_cleanup(builder, Some(for_of.right.span()));
                    lower_for_in_of_left(builder, &for_of.left, left_span, item)?;
                    lower_statement(builder, &for_of.body, None)?;
                    lower_cleanup(builder, calls)?;
                    Ok(Terminal::Goto {
                        block: init_block_id,
                        variant: GotoVariant::Continue,
                        id: EvaluationOrder::UNSET,
                        span: body_span,
                    })
                })
            })?;

            let value = lower_expression_to_temporary(builder, &for_of.right)?;
            builder.terminate_with_continuation(
                Terminal::ForOf {
                    init: init_block_id,
                    test: test_block_id,
                    loop_block,
                    loop_block_span: body_span,
                    left_span: Some(left_span),
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                init_block,
            );

            // Init block: GetIterator, goto test
            let iterator = lower_value_to_temporary(
                builder,
                InstructionValue::GetIterator { collection: value, span: value.span },
            )?;
            builder.terminate_with_continuation(
                Terminal::Goto {
                    block: test_block_id,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                test_block,
            );

            // Test block: IteratorNext, branch
            lower_value_to(
                builder,
                item,
                InstructionValue::IteratorNext {
                    iterator,
                    collection: value,
                    span: Some(left_span),
                },
            );
            builder.terminate_with_continuation(
                Terminal::Branch {
                    test: item,
                    consequent: loop_block,
                    alternate: continuation_id,
                    fallthrough: continuation_id,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                continuation_block,
            );
        }
        oxc::Statement::SwitchStatement(switch_stmt) => {
            lower_switch_statement(builder, switch_stmt, label)?;
        }
        oxc::Statement::TryStatement(try_stmt) => {
            lower_try_statement(builder, try_stmt)?;
        }
        oxc::Statement::BreakStatement(brk) => {
            let span = Some(brk.span);
            let label_name = brk.label.as_ref().map(|l| l.name.as_str());
            let target = builder.lookup_break(label_name)?;
            let target = builder.way_to(target, GotoVariant::Break);
            let fallthrough = builder.reserve(BlockKind::Block);
            builder.terminate_with_continuation(
                Terminal::Goto {
                    block: target,
                    variant: GotoVariant::Break,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                fallthrough,
            );
        }
        oxc::Statement::ContinueStatement(cont) => {
            let span = Some(cont.span);
            let label_name = cont.label.as_ref().map(|l| l.name.as_str());
            let target = builder.lookup_continue(label_name)?;
            let target = builder.way_to(target, GotoVariant::Continue);
            let fallthrough = builder.reserve(BlockKind::Block);
            builder.terminate_with_continuation(
                Terminal::Goto {
                    block: target,
                    variant: GotoVariant::Continue,
                    id: EvaluationOrder::UNSET,
                    span,
                },
                fallthrough,
            );
        }
        oxc::Statement::LabeledStatement(labeled_stmt) => {
            let label_name = labeled_stmt.label.name;
            let span = Some(labeled_stmt.span);

            // Check if the body is a loop statement - if so, delegate with label
            match &labeled_stmt.body {
                oxc::Statement::ForStatement(_)
                | oxc::Statement::WhileStatement(_)
                | oxc::Statement::DoWhileStatement(_)
                | oxc::Statement::ForInStatement(_)
                | oxc::Statement::ForOfStatement(_) => {
                    // Labeled loops are special because of continue, push the label down
                    lower_statement(builder, &labeled_stmt.body, Some(label_name))?;
                }
                _ => {
                    // All other statements create a continuation block to allow `break`
                    let continuation_block = builder.reserve(BlockKind::Block);
                    let continuation_id = continuation_block.id;
                    let body_span = source_block_span(&labeled_stmt.body);
                    let block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
                        builder.label_scope(label_name, continuation_id, |builder| {
                            lower_statement(builder, &labeled_stmt.body, None)?;
                            Ok(())
                        })?;
                        Ok(Terminal::Goto {
                            block: continuation_id,
                            variant: GotoVariant::Break,
                            id: EvaluationOrder::UNSET,
                            span: body_span,
                        })
                    })?;

                    builder.terminate_with_continuation(
                        Terminal::Label {
                            block,
                            block_span: body_span,
                            fallthrough: continuation_id,
                            id: EvaluationOrder::UNSET,
                            span,
                        },
                        continuation_block,
                    );
                }
            }
        }
        oxc::Statement::WithStatement(with_stmt) => {
            builder.record_error(diagnostics::unsupported_with_statement(with_stmt.span))?;
        }
        oxc::Statement::ClassDeclaration(cls) if !cls.declare => {
            let class = lower_class(builder, cls)?;
            let class = lower_value_to_temporary(builder, class)?;
            if let Some(id) = &cls.id {
                declare_variable(builder, InstructionKind::Let, id, Some(class))?;
            }
        }
        oxc::Statement::ImportDeclaration(_)
        | oxc::Statement::ExportDeclaration(_)
        | oxc::Statement::ExportNamedDeclaration(_)
        | oxc::Statement::ExportFromDeclaration(_)
        | oxc::Statement::ExportDefaultDeclaration(_)
        | oxc::Statement::ExportAllDeclaration(_) => {
            builder.record_error(
                diagnostics::syntax_java_script_import_and_export_statements_may_only_appear_at_top_level_module(stmt.span()),
            )?;
        }
        // Not upstream's, which keeps the declaration as it is: the object that it makes is unknown
        oxc::Statement::TSEnumDeclaration(enum_decl) if !enum_decl.declare => {
            let mut values = Vec::new();
            for member in &enum_decl.body.members {
                if let Some(initializer) = &member.initializer {
                    values.push(lower_expression_to_temporary(builder, initializer)?);
                }
            }
            let object = opaque_value(builder, values, enum_decl.span);
            let object = lower_value_to_temporary(builder, object)?;
            declare_variable(builder, InstructionKind::Let, &enum_decl.id, Some(object))?;
        }
        oxc::Statement::TSNamespaceDeclaration(namespace) if !namespace.declare => {
            builder.record_error(
                OxcDiagnostic::error("A namespace in a function is not supported")
                    .with_label(namespace.span),
            )?;
        }
        _ => {
            // Remaining statements are skipped: bodyless FunctionDeclaration
            // (== Babel TSDeclareFunction), TS/Flow type-only declarations
            // (TSTypeAlias/TSInterface/TSModule/TSGlobal/TSImportEquals/
            // TSExportAssignment/TSNamespaceExport). The Flow `EnumDeclaration`
            // arm is moot since oxc has no Flow enum.
        }
    }
    Ok(())
}

/// Leave the function with `value`, through each [`Finally`] around.
fn lower_return<'a>(
    builder: &mut HirBuilder<'a, '_>,
    value: Place,
    span: Option<Span>,
) -> Result<Terminal<'a>, OxcDiagnostic> {
    let Some((block, returned)) = builder.way_to_return() else {
        return Ok(Terminal::Return {
            value,
            return_variant: ReturnVariant::Explicit,
            id: EvaluationOrder::UNSET,
            span,
            effects: None,
        });
    };
    let lvalue = LValue { place: returned, kind: InstructionKind::Let };
    lower_value_to_temporary(builder, InstructionValue::StoreLocal { lvalue, value, span })?;
    Ok(goto(block, GotoVariant::Break, span))
}

fn lower_throw<'a>(
    builder: &HirBuilder<'a, '_>,
    value: Place,
    span: Option<Span>,
) -> Terminal<'a> {
    match builder.resolve_throw_handler() {
        Some(handler) => goto(handler, GotoVariant::Break, span),
        None => Terminal::Throw { value, id: EvaluationOrder::UNSET, span },
    }
}

fn goto<'a>(block: BlockId, variant: GotoVariant, span: Option<Span>) -> Terminal<'a> {
    Terminal::Goto { block, variant, id: EvaluationOrder::UNSET, span }
}

/// Lower a `switch` to the comparisons that it makes. Not upstream's, which has a terminal for it, evaluates the tests of all
/// the cases before the first comparison, and gives up on those for which the order can matter.
fn lower_switch_statement<'a>(
    builder: &mut HirBuilder<'a, '_>,
    switch_stmt: &oxc::SwitchStatement<'a>,
    label: Option<Ident<'a>>,
) -> Result<(), OxcDiagnostic> {
    let continuation_block = builder.reserve(BlockKind::Block);
    let continuation_id = continuation_block.id;

    let discriminant = lower_expression_to_temporary(builder, &switch_stmt.discriminant)?;
    for case in &switch_stmt.cases {
        lower_declared_functions(builder, &case.consequent)?;
    }

    // In reverse order, so that each case can go on to the next one
    let mut next = continuation_id;
    let mut blocks = Vec::with_capacity(switch_stmt.cases.len());
    for case in switch_stmt.cases.iter().rev() {
        let block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
            builder.switch_scope(label, continuation_id, |builder| {
                lower_other_statements(builder, &case.consequent)?;
                Ok(goto(next, GotoVariant::Break, Some(case.span)))
            })
        })?;
        blocks.push(block);
        next = block;
    }

    let mut default = continuation_id;
    for (case, block) in switch_stmt.cases.iter().zip(blocks.into_iter().rev()) {
        let Some(test) = &case.test else {
            default = block;
            continue;
        };
        let span = Some(test.span());
        let right = lower_expression_to_temporary(builder, test)?;
        let test = lower_value_to_temporary(
            builder,
            InstructionValue::BinaryExpression {
                operator: BinaryOperator::StrictEquality,
                left: discriminant,
                right,
                span,
            },
        )?;
        let next_test = builder.reserve(BlockKind::Block);
        let terminal = Terminal::If {
            test,
            consequent: block,
            consequent_span: Some(case.span),
            alternate: next_test.id,
            alternate_span: None,
            fallthrough: continuation_id,
            id: EvaluationOrder::UNSET,
            span,
        };
        builder.terminate_with_continuation(terminal, next_test);
    }
    let terminal = goto(default, GotoVariant::Break, Some(switch_stmt.span));
    builder.terminate_with_continuation(terminal, continuation_block);
    Ok(())
}

/// How many blocks and identifiers all the copies of [`lower_exits`] may have, in a function and those in it together. The
/// copies of nested `finally` blocks multiply, also with a function in between. In the code of published packages, some tens
/// of thousands are the most.
const MAX_COPIED: usize = 200_000;

/// Lower a `try`. Unlike upstream's, also one with a `finally`: see [`Finally`].
fn lower_try_statement<'a>(
    builder: &mut HirBuilder<'a, '_>,
    try_stmt: &oxc::TryStatement<'a>,
) -> Result<(), OxcDiagnostic> {
    let continuation_block = builder.reserve(BlockKind::Block);
    let continuation_id = continuation_block.id;

    let terminal = if let Some(finalizer) = &try_stmt.finalizer {
        enter_exits(builder, finalizer.span);
        let thrown = builder.way_out(Exit::Throw);
        let end = builder.way_out(Exit::End(continuation_id));
        let terminal =
            lower_try_and_catch(builder, try_stmt, end, Some(thrown), continuation_id)?;
        lower_exits(builder, finalizer.span, |builder| {
            lower_statements(builder, &finalizer.body)
        })?;
        terminal
    } else {
        lower_try_and_catch(builder, try_stmt, continuation_id, None, continuation_id)?
    };
    builder.terminate_with_continuation(terminal, continuation_block);
    Ok(())
}

/// Start the code that a [`Finally`] is around.
fn enter_exits(builder: &mut HirBuilder<'_, '_>, span: Span) {
    let returned = build_temporary_place(builder, Some(span));
    promote_temporary(builder, returned.identifier);
    builder.enter_finally(returned);
}

/// End that code, and lower what runs after it, once for each way out that it takes.
fn lower_exits<'a>(
    builder: &mut HirBuilder<'a, '_>,
    span: Span,
    lower: impl Fn(&mut HirBuilder<'a, '_>) -> Result<(), OxcDiagnostic>,
) -> Result<(), OxcDiagnostic> {
    let Finally { exits, returned } = builder.leave_finally();
    let size = |env: &Environment<'_>| env.next_block_id_counter as usize + env.identifiers.len();
    for (exit, block) in exits {
        let (env, shared) = builder.split_for_nested();
        let (before, copied) = (size(env), shared.copied);
        if copied > MAX_COPIED {
            return Err(OxcDiagnostic::error("There are too many copies of nested `finally` blocks").with_label(span));
        }
        builder.try_enter_reserved(block, |builder| {
            lower(builder)?;
            Ok(match exit {
                Exit::End(next) => goto(next, GotoVariant::Break, Some(span)),
                Exit::Throw => {
                    let error = opaque_value(builder, [], span);
                    let error = lower_value_to_temporary(builder, error)?;
                    lower_throw(builder, error, Some(span))
                }
                Exit::Return => {
                    let value = InstructionValue::LoadLocal { place: returned, span: Some(span) };
                    let value = lower_value_to_temporary(builder, value)?;
                    lower_return(builder, value, Some(span))?
                }
                Exit::Jump { target, variant } => {
                    goto(builder.way_to(target, variant), variant, Some(span))
                }
            })
        })?;
        // The copies in this one are a part of it
        let (env, shared) = builder.split_for_nested();
        shared.copied = copied + size(env) - before;
    }
    Ok(())
}

/// The span of the declaration when it is one with `using`: the end of its scope disposes of what it declares.
fn span_of_using(declaration: &oxc::VariableDeclaration<'_>) -> Option<Span> {
    declaration.kind.is_using().then_some(declaration.span)
}

/// Start code that JavaScript calls something after for what is at `span`, whichever way the code is left: the iterator of a
/// loop is closed, and what `using` declares is disposed of. All that matters of these calls is that they can throw. So there
/// is nothing to do without a `try` around, or without a `span`.
///
/// Returns what [`lower_cleanup`] needs at the end of the code.
fn enter_cleanup(builder: &mut HirBuilder<'_, '_>, span: Option<Span>) -> Option<Span> {
    let span = span?;
    builder.resolve_throw_handler()?;
    enter_exits(builder, span);
    Some(span)
}

/// End the code that [`enter_cleanup`] started.
fn lower_cleanup(
    builder: &mut HirBuilder<'_, '_>,
    cleanup: Option<Span>,
) -> Result<(), OxcDiagnostic> {
    let Some(span) = cleanup else { return Ok(()) };
    let lower = |builder: &mut HirBuilder<'_, '_>| {
        let call = opaque_value(builder, [], span);
        lower_value_to_temporary(builder, call).map(|_| ())
    };
    lower_exits(builder, span, lower)?;
    lower(builder)
}

/// Lower a `try` without its `finally`. `end` is where the end of its blocks goes, and `thrown` where what the `catch` throws
/// goes, or what the `try` block throws when there is none.
fn lower_try_and_catch<'a>(
    builder: &mut HirBuilder<'a, '_>,
    try_stmt: &oxc::TryStatement<'a>,
    end: BlockId,
    thrown: Option<BlockId>,
    fallthrough: BlockId,
) -> Result<Terminal<'a>, OxcDiagnostic> {
    let mut handler_binding = None;
    let handler = if let Some(clause) = &try_stmt.handler {
        if let Some(param) = &clause.param {
            let span = Some(param.pattern.span());
            let place = build_temporary_place(builder, span);
            promote_temporary(builder, place.identifier);
            let lvalue = LValue { kind: InstructionKind::Catch, place };
            lower_value_to_temporary(builder, InstructionValue::DeclareLocal { lvalue, span })?;
            handler_binding = Some(place);
        }
        let lower_clause = |builder: &mut HirBuilder<'a, '_>| {
            if let (Some(place), Some(param)) = (handler_binding, &clause.param) {
                if !param.pattern.is_binding_identifier() {
                    // A pattern throws for `null`, also one without items. The value of any other pattern comes from an
                    // instruction, which can throw in its place
                    let test = opaque_value(builder, [place], param.pattern.span());
                    lower_value_to_temporary(builder, test)?;
                }
                lower_binding_pattern(builder, InstructionKind::Let, &param.pattern, place)?;
            }
            lower_statements(builder, &clause.body.body)
        };
        builder.try_enter(BlockKind::Catch, |builder, _block_id| {
            match thrown {
                Some(thrown) => builder.try_enter_try_catch(thrown, lower_clause)?,
                None => lower_clause(builder)?,
            }
            Ok(goto(end, GotoVariant::Break, Some(clause.span)))
        })?
    } else {
        thrown.expect("a `try` has a `catch` or a `finally`")
    };

    let block_span = Some(try_stmt.block.span);
    let block = builder.try_enter(BlockKind::Block, |builder, _block_id| {
        builder.try_enter_try_catch(handler, |builder| {
            lower_statements(builder, &try_stmt.block.body)
        })?;
        Ok(goto(end, GotoVariant::Try, block_span))
    })?;

    Ok(Terminal::Try {
        block,
        block_span,
        handler_binding,
        handler,
        handler_span: try_stmt.handler.as_ref().map(|clause| clause.body.span),
        fallthrough,
        id: EvaluationOrder::UNSET,
        span: Some(try_stmt.span),
    })
}

/// Lower a `VariableDeclaration`, mirroring the original `Statement::VariableDeclaration`
/// arm (extracted so the `ForStatement` init can reuse it without re-wrapping in a
/// `Statement`).
fn lower_variable_declaration<'a>(
    builder: &mut HirBuilder<'a, '_>,
    var_decl: &oxc::VariableDeclaration<'a>,
) -> Result<(), OxcDiagnostic> {
    if var_decl.declare {
        return Ok(());
    }
    let kind = declaration_kind(var_decl.kind);
    for declarator in &var_decl.declarations {
        if let Some(init) = &declarator.init {
            let value = lower_expression_to_temporary(builder, init)?;
            lower_binding_pattern(builder, kind, &declarator.id, value)?;
        } else if let oxc::BindingPattern::BindingIdentifier(id) = &declarator.id {
            if var_decl.kind != oxc::VariableDeclarationKind::Var {
                declare_variable(builder, kind, id, None)?;
            }
        } else {
            builder.record_error(
                diagnostics::syntax_expected_variable_declaration_identifier_if_no_initializer_provided(declarator.span),
            )?;
        }
    }
    Ok(())
}

/// Not upstream's, which does not take `var`: such a variable is declared at the start of the function, and only assigned
/// here.
fn declaration_kind(kind: oxc::VariableDeclarationKind) -> InstructionKind {
    match kind {
        oxc::VariableDeclarationKind::Var => InstructionKind::Reassign,
        oxc::VariableDeclarationKind::Let => InstructionKind::Let,
        _ => InstructionKind::Const,
    }
}

/// Lower the `left` target of a for-in / for-of loop, dispatching to the binding
/// assignment (for `VariableDeclaration`) or assignment-target (for plain
/// patterns) lowering. Mirrors the original `ForInOfLeft` match.
fn lower_for_in_of_left<'a>(
    builder: &mut HirBuilder<'a, '_>,
    left: &oxc::ForStatementLeft<'a>,
    left_span: Span,
    value: Place,
) -> Result<(), OxcDiagnostic> {
    match left {
        oxc::ForStatementLeft::VariableDeclaration(var_decl) => {
            if var_decl.declarations.len() != 1 {
                builder.record_error(diagnostics::unexpected_for_in_of_declarations(
                    var_decl.declarations.len(),
                    left_span,
                ))?;
            }
            for declarator in &var_decl.declarations {
                let kind = declaration_kind(var_decl.kind);
                if let Some(init) = &declarator.init {
                    // `for (var a = 1 in b)`, which only sloppy mode has
                    let error = OxcDiagnostic::error("A `for…in` with a first value is not supported");
                    builder.record_error(error.with_label(init.span()))?;
                }
                lower_binding_pattern(builder, kind, &declarator.id, value)?;
            }
            Ok(())
        }
        _ => lower_assignment_target(builder, left.to_assignment_target(), value),
    }
}
