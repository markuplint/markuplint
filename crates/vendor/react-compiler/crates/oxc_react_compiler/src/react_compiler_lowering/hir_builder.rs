use rustc_hash::FxHashSet;

use oxc_allocator::{Allocator, ArenaVec};
use oxc_diagnostics::OxcDiagnostic;
use oxc_span::Span;
use oxc_str::{Ident, IdentHashMap, format_ident};

use crate::{
    diagnostics,
    react_compiler_hir::{
        environment::Environment,
        visitors::{each_terminal_successor, terminal_fallthrough},
        *,
    },
    react_compiler_utils::{FxIndexMap, IdentIndexMap, OrderedMap, ordered_map::ArenaOrderedSet},
    scope::{ImportBindingKind, ScopeId, ScopeResolver, SymbolId},
};

type BuildResult<'a> = Result<(HIR<'a>, Vec<Instruction<'a>>), OxcDiagnostic>;

/// State shared mutably across the outer compiled function and all nested
/// closures lowered within it, eliminating O(closures * bindings) map clones
/// and merges.
pub struct LowerSharedState<'a> {
    pub bindings: FxIndexMap<SymbolId, IdentifierId>,
    pub used_names: IdentIndexMap<'a, SymbolId>,
    pub used_name_counters: IdentHashMap<'a, u32>,
    /// How many blocks and identifiers all the copies for a [`Finally`] have. Not upstream's
    pub copied: usize,
}

impl<'a> LowerSharedState<'a> {
    pub fn new() -> Self {
        Self {
            bindings: FxIndexMap::default(),
            used_names: IdentIndexMap::default(),
            used_name_counters: IdentHashMap::default(),
            copied: 0,
        }
    }
}

// ---------------------------------------------------------------------------
// Reserved word check (matches TS isReservedWord)
// ---------------------------------------------------------------------------

pub(crate) fn is_always_reserved_word(s: &str) -> bool {
    matches!(
        s,
        "break"
            | "case"
            | "catch"
            | "continue"
            | "debugger"
            | "default"
            | "do"
            | "else"
            | "finally"
            | "for"
            | "function"
            | "if"
            | "in"
            | "instanceof"
            | "new"
            | "return"
            | "switch"
            | "this"
            | "throw"
            | "try"
            | "typeof"
            | "var"
            | "void"
            | "while"
            | "with"
            | "class"
            | "const"
            | "enum"
            | "export"
            | "extends"
            | "import"
            | "super"
            | "null"
            | "true"
            | "false"
            | "delete"
    )
}

// ---------------------------------------------------------------------------
// Scope types for tracking break/continue targets
// ---------------------------------------------------------------------------

enum Scope<'a> {
    Loop { label: Option<Ident<'a>>, continue_block: BlockId, break_block: BlockId },
    Label { label: Ident<'a>, break_block: BlockId },
    Switch { label: Option<Ident<'a>>, break_block: BlockId },
    /// Not upstream's: see [`Finally`].
    Finally(Finally),
}

impl Scope<'_> {
    fn label(&self) -> Option<&str> {
        match self {
            Scope::Loop { label, .. } => label.as_deref(),
            Scope::Label { label, .. } => Some(label.as_str()),
            Scope::Switch { label, .. } => label.as_deref(),
            Scope::Finally(_) => None,
        }
    }

    fn break_block(&self) -> Option<BlockId> {
        match self {
            Scope::Loop { break_block, .. } => Some(*break_block),
            Scope::Label { break_block, .. } => Some(*break_block),
            Scope::Switch { break_block, .. } => Some(*break_block),
            Scope::Finally(_) => None,
        }
    }

    fn continue_block(&self) -> Option<BlockId> {
        match self {
            Scope::Loop { continue_block, .. } => Some(*continue_block),
            _ => None,
        }
    }
}

/// A way out of the code that a [`Finally`] is around. Not upstream's.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Exit {
    /// The end of the code, which goes on at this block
    End(BlockId),
    Throw,
    Return,
    /// `break` and `continue`, to a block of a statement around
    Jump { target: BlockId, variant: GotoVariant },
}

/// What runs after some code, whichever way that is left: the `finally` of a `try`, the call that closes the iterator of a
/// `for…of`, and those that dispose of what a block declares with `using`. Not upstream's, which has nothing for them.
///
/// Each way out runs it and then goes on its own way. It is therefore lowered once for each of them: in one graph for all,
/// what the variables hold on one way would reach the others.
pub struct Finally {
    /// The ways out that the code takes, and where the copy for each one starts
    pub exits: Vec<(Exit, WipBlock)>,
    /// The variable that holds the value of a `return` while its copy runs
    pub returned: Place,
}

impl Finally {
    fn exit(&mut self, env: &mut Environment<'_>, exit: Exit) -> BlockId {
        if let Some((_, block)) = self.exits.iter().find(|(taken, _)| *taken == exit) {
            return block.id;
        }
        let kind = if exit == Exit::Throw { BlockKind::Catch } else { BlockKind::Block };
        let block = new_block(env.next_block_id(), kind);
        let id = block.id;
        self.exits.push((exit, block));
        id
    }
}

// ---------------------------------------------------------------------------
// WipBlock: a block under construction that does not yet have a terminal
// ---------------------------------------------------------------------------

pub struct WipBlock {
    pub id: BlockId,
    pub instructions: Vec<InstructionId>,
    pub kind: BlockKind,
}

fn new_block(id: BlockId, kind: BlockKind) -> WipBlock {
    WipBlock { id, kind, instructions: Vec::new() }
}

// ---------------------------------------------------------------------------
// HirBuilder: helper struct for constructing a CFG
// ---------------------------------------------------------------------------

pub struct HirBuilder<'a, 'b> {
    completed: OrderedMap<BlockId, BasicBlock<'a>>,
    current: WipBlock,
    entry: BlockId,
    scopes: Vec<Scope<'a>>,
    /// Shared binding / used-name state across parent & nested closures.
    shared: &'b mut LowerSharedState<'a>,
    env: &'b mut Environment<'a>,
    scope: &'b ScopeResolver<'b>,
    exception_handler_stack: Vec<BlockId>,
    /// Flat instruction table being built up (kept in a heap `Vec` and copied
    /// once into the scratch arena at final size to avoid bump-arena doubling waste).
    instruction_table: Vec<Instruction<'a>>,
    /// The scope of the function being compiled (for context identifier checks).
    function_scope: ScopeId,
    /// The scope of the outermost component/hook function (for gather_captured_context).
    component_scope: ScopeId,
    /// Whether this function references a binding in an enclosing function
    /// outside the compiled-function boundary. Such a function cannot be
    /// safely outlined to module scope.
    has_outer_lexical_reference: bool,
}

impl<'a, 'b> HirBuilder<'a, 'b> {
    // -----------------------------------------------------------------------
    // M2: Core methods
    // -----------------------------------------------------------------------

    #[allow(clippy::too_many_arguments)]
    pub fn new(
        env: &'b mut Environment<'a>,
        scope: &'b ScopeResolver<'b>,
        shared: &'b mut LowerSharedState<'a>,
        function_scope: ScopeId,
        component_scope: ScopeId,
        entry_block_kind: Option<BlockKind>,
    ) -> Self {
        let entry = env.next_block_id();
        let kind = entry_block_kind.unwrap_or(BlockKind::Block);
        HirBuilder {
            completed: OrderedMap::default(),
            current: new_block(entry, kind),
            entry,
            scopes: Vec::new(),
            shared,
            env,
            scope,
            exception_handler_stack: Vec::new(),
            instruction_table: Vec::new(),
            function_scope,
            component_scope,
            has_outer_lexical_reference: false,
        }
    }

    /// Check if a scope is the component scope or a descendant of it.
    /// Used to determine whether a binding is local to the compiled function
    /// or belongs to an ancestor function scope (e.g., a factory function
    /// wrapping a nested component declaration).
    /// Uses component_scope (the outermost compiled function's scope) rather
    /// than function_scope because inner function expressions within the
    /// compiled function have their own function_scope but still consider
    /// the outer component's variables as local.
    fn is_scope_within_compiled_function(&self, scope_id: ScopeId) -> bool {
        self.scope.ancestors(scope_id).any(|id| id == self.component_scope)
    }

    /// Access the environment.
    pub fn environment(&self) -> &Environment<'a> {
        self.env
    }

    /// Access the environment mutably.
    pub fn environment_mut(&mut self) -> &mut Environment<'a> {
        self.env
    }

    /// Create a new unique TypeVar type, allocated from the environment's type arena
    /// so that TypeIds are consistent with identifier type slots.
    pub fn make_type(&mut self) -> Type<'a> {
        let type_id = self.env.make_type();
        Type::Var { id: type_id }
    }

    /// Access the scope resolver.
    /// Returns the 'b reference to avoid conflicts with mutable borrows on self.
    pub fn scope(&self) -> &'b ScopeResolver<'b> {
        self.scope
    }

    /// Access the function scope (the scope of the function being compiled).
    pub fn function_scope(&self) -> ScopeId {
        self.function_scope
    }

    /// Access the component scope.
    pub fn component_scope(&self) -> ScopeId {
        self.component_scope
    }

    /// Borrow the disjoint environment and shared lowering state for lowering a
    /// nested closure without cloning maps.
    pub fn split_for_nested(&mut self) -> (&mut Environment<'a>, &mut LowerSharedState<'a>) {
        (&mut *self.env, &mut *self.shared)
    }

    /// Mark this function as depending on an enclosing lexical binding that is
    /// outside the compiled-function boundary.
    pub fn note_outer_lexical_reference(&mut self) {
        self.has_outer_lexical_reference = true;
    }

    /// Whether this function depends on an enclosing lexical binding outside
    /// the compiled-function boundary.
    pub fn has_outer_lexical_reference(&self) -> bool {
        self.has_outer_lexical_reference
    }

    /// Push an instruction onto the current block.
    ///
    /// Adds the instruction to the flat instruction table and records
    /// its InstructionId in the current block's instruction list.
    ///
    /// If an exception handler is active, also emits a MaybeThrow terminal
    /// after the instruction to model potential control flow to the handler,
    /// then continues in a new block.
    pub fn push(&mut self, instruction: Instruction<'a>) {
        let span = instruction.span;
        let instr_id = InstructionId::from_usize(self.instruction_table.len());
        self.instruction_table.push(instruction);
        self.current.instructions.push(instr_id);

        if let Some(&handler) = self.exception_handler_stack.last() {
            let continuation = self.reserve(self.current_block_kind());
            self.terminate_with_continuation(
                Terminal::MaybeThrow {
                    continuation: continuation.id,
                    handler: Some(handler),
                    id: EvaluationOrder::UNSET,
                    span,
                    effects: None,
                },
                continuation,
            );
        }
    }

    /// Insert `wip` into `completed` as a finished block terminated by `terminal`.
    ///
    /// Kept non-generic (and out-of-line) so the block-completion machinery compiles
    /// once instead of being duplicated into every generic `try_enter*` instantiation.
    #[inline(never)]
    fn complete_block(&mut self, wip: WipBlock, terminal: Terminal<'a>) {
        let alloc = self.env.allocator;
        self.completed.insert(
            wip.id,
            BasicBlock {
                kind: wip.kind,
                id: wip.id,
                instructions: ArenaVec::from_iter_in(wip.instructions, &alloc),
                terminal,
                preds: ArenaOrderedSet::new_in(alloc),
                phis: ArenaVec::new_in(&alloc),
            },
        );
    }

    /// Terminate the current block with the given terminal and start a new block.
    ///
    /// If `next_block_kind` is `Some`, a new current block is created with that kind.
    /// Returns the BlockId of the completed block.
    pub fn terminate(
        &mut self,
        terminal: Terminal<'a>,
        next_block_kind: Option<BlockKind>,
    ) -> BlockId {
        // The placeholder block created here (`BlockId::PLACEHOLDER`) is only used when
        // next_block_kind is None, meaning this is the final terminate() call.
        // It will never be read or completed because build() consumes self
        // immediately after, and no further operations should occur on the builder.
        let wip =
            std::mem::replace(&mut self.current, new_block(BlockId::PLACEHOLDER, BlockKind::Block));
        let block_id = wip.id;

        self.complete_block(wip, terminal);

        if let Some(kind) = next_block_kind {
            let next_id = self.env.next_block_id();
            self.current = new_block(next_id, kind);
        }
        block_id
    }

    /// Terminate the current block with the given terminal, and set
    /// a previously reserved block as the new current block.
    pub fn terminate_with_continuation(&mut self, terminal: Terminal<'a>, continuation: WipBlock) {
        let wip = std::mem::replace(&mut self.current, continuation);
        self.complete_block(wip, terminal);
    }

    /// Reserve a new block so it can be referenced before construction.
    /// Use `terminate_with_continuation()` to make it current, or `complete()` to
    /// save it directly.
    pub fn reserve(&mut self, kind: BlockKind) -> WipBlock {
        let id = self.env.next_block_id();
        new_block(id, kind)
    }

    /// Like `enter_reserved`, but the closure returns a `Result<Terminal, OxcDiagnostic>`.
    pub fn try_enter_reserved(
        &mut self,
        wip: WipBlock,
        f: impl FnOnce(&mut Self) -> Result<Terminal<'a>, OxcDiagnostic>,
    ) -> Result<(), OxcDiagnostic> {
        let prev = std::mem::replace(&mut self.current, wip);
        let terminal = f(self)?;
        let completed_wip = std::mem::replace(&mut self.current, prev);
        self.complete_block(completed_wip, terminal);
        Ok(())
    }

    /// Like `enter`, but the closure returns a `Result<Terminal, OxcDiagnostic>`.
    pub fn try_enter(
        &mut self,
        kind: BlockKind,
        f: impl FnOnce(&mut Self, BlockId) -> Result<Terminal<'a>, OxcDiagnostic>,
    ) -> Result<BlockId, OxcDiagnostic> {
        let wip = self.reserve(kind);
        let wip_id = wip.id;
        self.try_enter_reserved(wip, |this| f(this, wip_id))?;
        Ok(wip_id)
    }

    /// Like `enter_try_catch`, but the closure returns a `Result`.
    pub fn try_enter_try_catch(
        &mut self,
        handler: BlockId,
        f: impl FnOnce(&mut Self) -> Result<(), OxcDiagnostic>,
    ) -> Result<(), OxcDiagnostic> {
        self.exception_handler_stack.push(handler);
        let result = f(self);
        self.exception_handler_stack.pop();
        result
    }

    /// Return the top of the exception handler stack, or None.
    pub fn resolve_throw_handler(&self) -> Option<BlockId> {
        self.exception_handler_stack.last().copied()
    }

    /// Push a Loop scope, run the closure, pop and verify.
    pub fn loop_scope<T>(
        &mut self,
        label: Option<Ident<'a>>,
        continue_block: BlockId,
        break_block: BlockId,
        f: impl FnOnce(&mut Self) -> Result<T, OxcDiagnostic>,
    ) -> Result<T, OxcDiagnostic> {
        self.scopes.push(Scope::Loop { label, continue_block, break_block });
        let value = f(self)?;
        let last = self.scopes.pop().expect("Mismatched loop scope: stack empty");
        match &last {
            Scope::Loop { label: l, continue_block: c, break_block: b } => {
                assert!(
                    *l == label && *c == continue_block && *b == break_block,
                    "Mismatched loop scope"
                );
            }
            _ => {
                return Err(diagnostics::invariant_mismatched_loop_scope_expected_loop_got_other());
            }
        }
        Ok(value)
    }

    /// Push a Label scope, run the closure, pop and verify.
    pub fn label_scope<T>(
        &mut self,
        label: Ident<'a>,
        break_block: BlockId,
        f: impl FnOnce(&mut Self) -> Result<T, OxcDiagnostic>,
    ) -> Result<T, OxcDiagnostic> {
        self.scopes.push(Scope::Label { label, break_block });
        let value = f(self)?;
        let last = self.scopes.pop().expect("Mismatched label scope: stack empty");
        match &last {
            Scope::Label { label: l, break_block: b } => {
                assert!(*l == label && *b == break_block, "Mismatched label scope");
            }
            _ => {
                return Err(
                    diagnostics::invariant_mismatched_label_scope_expected_label_got_other(),
                );
            }
        }
        Ok(value)
    }

    /// Push a Switch scope, run the closure, pop and verify.
    pub fn switch_scope<T>(
        &mut self,
        label: Option<Ident<'a>>,
        break_block: BlockId,
        f: impl FnOnce(&mut Self) -> Result<T, OxcDiagnostic>,
    ) -> Result<T, OxcDiagnostic> {
        self.scopes.push(Scope::Switch { label, break_block });
        let value = f(self)?;
        let last = self.scopes.pop().expect("Mismatched switch scope: stack empty");
        match &last {
            Scope::Switch { label: l, break_block: b } => {
                assert!(*l == label && *b == break_block, "Mismatched switch scope");
            }
            _ => {
                return Err(
                    diagnostics::invariant_mismatched_switch_scope_expected_switch_got_other(),
                );
            }
        }
        Ok(value)
    }

    /// Look up the break target for the given label (or the innermost
    /// loop/switch if label is None).
    pub fn lookup_break(&self, label: Option<&str>) -> Result<BlockId, OxcDiagnostic> {
        self.scopes
            .iter()
            .rev()
            .find(|scope| match label {
                None => matches!(scope, Scope::Loop { .. } | Scope::Switch { .. }),
                Some(_) => scope.label() == label,
            })
            .and_then(Scope::break_block)
            .ok_or_else(diagnostics::invariant_expected_loop_or_switch_scope_break)
    }

    /// Look up the continue target for the given label (or the innermost
    /// loop if label is None). Only loops support continue.
    pub fn lookup_continue(&self, label: Option<&str>) -> Result<BlockId, OxcDiagnostic> {
        let mut passed = None;
        for scope in self.scopes.iter().rev() {
            match scope {
                Scope::Loop { label: scope_label, continue_block, .. } => {
                    if label.is_none() || label == scope_label.as_deref() {
                        return Ok(*continue_block);
                    }
                    passed = Some(*continue_block);
                }
                _ => {
                    if label.is_some() && scope.label() == label {
                        // A loop has one label here, and those before it are scopes of their own (`a: b: for (;;) {}`).
                        // Upstream gives up on it.
                        return passed.ok_or_else(
                            diagnostics::invariant_continue_may_only_refer_labeled_loop,
                        );
                    }
                }
            }
        }
        Err(diagnostics::invariant_expected_loop_scope_continue())
    }

    /// Start the code that a [`Finally`] is around.
    pub fn enter_finally(&mut self, returned: Place) {
        self.scopes.push(Scope::Finally(Finally { exits: Vec::new(), returned }));
    }

    /// End that code.
    pub fn leave_finally(&mut self) -> Finally {
        match self.scopes.pop() {
            Some(Scope::Finally(finally)) => finally,
            _ => unreachable!("each statement ends the scopes that it starts"),
        }
    }

    /// Where the code that was started last goes to take `exit`.
    pub fn way_out(&mut self, exit: Exit) -> BlockId {
        match self.scopes.last_mut() {
            Some(Scope::Finally(finally)) => finally.exit(self.env, exit),
            _ => unreachable!("each statement ends the scopes that it starts"),
        }
    }

    /// Where a jump to `target`, a block of a statement around, goes: to the innermost [`Finally`] on the way, if any.
    pub fn way_to(&mut self, target: BlockId, variant: GotoVariant) -> BlockId {
        for scope in self.scopes.iter_mut().rev() {
            if let Scope::Finally(finally) = scope {
                return finally.exit(self.env, Exit::Jump { target, variant });
            }
            if scope.break_block() == Some(target) || scope.continue_block() == Some(target) {
                break;
            }
        }
        target
    }

    /// Where a `return` goes when there is a [`Finally`] around it, and the variable to leave the value in.
    pub fn way_to_return(&mut self) -> Option<(BlockId, Place)> {
        self.scopes.iter_mut().rev().find_map(|scope| match scope {
            Scope::Finally(finally) => {
                Some((finally.exit(self.env, Exit::Return), finally.returned))
            }
            _ => None,
        })
    }

    /// Create a temporary identifier with a fresh id, returning its IdentifierId.
    pub fn make_temporary(&mut self, span: Option<Span>) -> IdentifierId {
        let id = self.env.next_identifier_id();
        // Update the span on the allocated identifier
        self.env.identifiers[id].span = span;
        id
    }

    /// Record an error on the environment.
    /// Returns `Err` for Invariant errors (matching TS throw behavior).
    pub fn record_error(&mut self, error: OxcDiagnostic) -> Result<(), OxcDiagnostic> {
        self.env.record_error(error)
    }

    /// Record a diagnostic on the environment.
    pub fn record_diagnostic(&mut self, diagnostic: OxcDiagnostic) {
        self.env.record_diagnostic(diagnostic);
    }

    /// Return the kind of the current block.
    pub fn current_block_kind(&self) -> BlockKind {
        self.current.kind
    }

    /// Construct the final HIR and instruction table from the completed blocks.
    ///
    /// Performs these post-build passes:
    /// 1. Reverse-postorder sort + unreachable block removal
    /// 2. Remove unreachable for-loop updates
    /// 3. Remove dead do-while statements
    /// 4. Remove unnecessary try-catch
    /// 5. Number all instructions and terminals
    /// 6. Mark predecessor blocks
    pub fn build(mut self) -> BuildResult<'a> {
        let mut hir = HIR { blocks: std::mem::take(&mut self.completed), entry: self.entry };
        let mut instructions = std::mem::take(&mut self.instruction_table);

        // Single-block fast path: skip RPO, unreachable-block checks, and
        // unreachable-terminal cleanup when the function has only its entry block
        // with no fallthrough edge.
        if hir.blocks.len() == 1
            && let Some(entry_block) = hir.blocks.get(&hir.entry)
            && terminal_fallthrough(&entry_block.terminal).is_none()
        {
            let self_loops = each_terminal_successor(&entry_block.terminal).contains(&hir.entry);
            mark_instruction_ids(&mut hir, &mut instructions);
            if self_loops {
                mark_predecessors(&mut hir);
            } else if let Some(b) = hir.blocks.get_mut(&hir.entry) {
                b.preds.clear();
            }
            return Ok((hir, instructions));
        }

        // Upstream gives up on a function in unreachable code, as something before it can call it. Here a function is made at
        // the start of the block that declares it, so nothing needs what is unreachable.
        if reverse_postorder_blocks_in_place(&mut hir, self.env.allocator) {
            cleanup_unreachable_terminals(&mut hir);
        }

        mark_instruction_ids(&mut hir, &mut instructions);
        mark_predecessors(&mut hir);

        Ok((hir, instructions))
    }

    // -----------------------------------------------------------------------
    // M3: Binding resolution methods
    // -----------------------------------------------------------------------

    /// Map a symbol to an HIR IdentifierId.
    ///
    /// On first encounter, creates a new Identifier with the given name and a fresh id.
    /// On subsequent encounters, returns the cached IdentifierId.
    /// Handles name collisions by appending `_0`, `_1`, etc.
    pub fn resolve_binding_with_span(
        &mut self,
        name: Ident<'a>,
        symbol_id: SymbolId,
        span: Option<Span>,
    ) -> Result<IdentifierId, OxcDiagnostic> {
        // If we've already resolved this binding, return the cached IdentifierId
        if let Some(&identifier_id) = self.shared.bindings.get(&symbol_id) {
            return Ok(identifier_id);
        }

        if is_always_reserved_word(name.as_str()) {
            // Match TS behavior: makeIdentifierName throws for reserved words.
            return Err(diagnostics::reserved_identifier(name.as_str(), span));
        }

        // Find a unique name: start with the original name, then try name_0, name_1, ...
        // Resuming from `used_name_counters` keeps repeated shadowing O(1) amortized.
        let mut candidate = name;
        let mut index = self.shared.used_name_counters.get(&name).copied().unwrap_or(0);
        let mut used_suffix = false;
        while let Some(&existing_symbol_id) = self.shared.used_names.get(&candidate) {
            if existing_symbol_id == symbol_id {
                // Same binding, use this name
                break;
            }
            // Name collision with a different binding, try the next suffix
            candidate = format_ident!(self.env.allocator, "{name}_{index}");
            index += 1;
            used_suffix = true;
        }
        if used_suffix {
            self.shared.used_name_counters.insert(name, index);
        }

        // Record the rename on each resolved reference of the binding, so codegen
        // can rename matching identifiers inside preserved TS type annotations.
        if candidate != name {
            for &reference_id in self.scope.reference_ids(symbol_id) {
                self.env.renames.insert(reference_id, candidate);
            }
        }

        // Allocate identifier in the arena
        let id = self.env.next_identifier_id();
        // Update the name and span on the allocated identifier
        self.env.identifiers[id].name = Some(IdentifierName::Named(candidate));
        // Prefer the binding's declaration span over the reference span.
        // This matches TS behavior where Babel's resolveBinding returns the
        // binding identifier's original span (the declaration site).
        self.env.identifiers[id].span = Some(self.scope.symbol_span(symbol_id));

        self.shared.used_names.insert(candidate, symbol_id);
        self.shared.bindings.insert(symbol_id, id);
        Ok(id)
    }

    /// Set the span on an identifier to the declaration-site span.
    /// This overrides any previously-set span (which may have come from a reference site).
    pub fn set_identifier_declaration_span(&mut self, id: IdentifierId, span: Span) {
        self.env.identifiers[id].span = Some(span);
    }

    /// Resolve an identifier reference to a VariableBinding.
    ///
    /// Uses the scope resolver to determine whether the reference is:
    /// - Global (no binding found)
    /// - ImportDefault, ImportSpecifier, ImportNamespace (program-scope import binding)
    /// - ModuleLocal (program-scope non-import binding)
    /// - Identifier (local binding, resolved via resolve_binding)
    pub fn resolve_identifier(
        &mut self,
        name: Ident<'a>,
        span: Span,
        symbol: Option<SymbolId>,
    ) -> Result<VariableBinding<'a>, OxcDiagnostic> {
        let Some(symbol_id) = symbol else {
            // No binding found: this is a global
            return Ok(VariableBinding::Global { name });
        };
        if self.scope.is_ambient_binding(symbol_id) {
            return Ok(VariableBinding::Global { name });
        }
        let symbol_scope = self.scope.symbol_scope(symbol_id);
        if symbol_scope == self.scope.program_scope() {
            // Module-level binding: check import info
            Ok(match self.scope.import_data_in(symbol_id, self.env.allocator) {
                Some(import_info) => match import_info.kind {
                    ImportBindingKind::Default => {
                        VariableBinding::ImportDefault { name, module: import_info.source }
                    }
                    ImportBindingKind::Named => VariableBinding::ImportSpecifier {
                        name,
                        module: import_info.source,
                        imported: import_info.imported.unwrap_or(name),
                    },
                    ImportBindingKind::Namespace => {
                        VariableBinding::ImportNamespace { name, module: import_info.source }
                    }
                },
                None => VariableBinding::ModuleLocal { name, symbol_id },
            })
        } else if !self.is_scope_within_compiled_function(symbol_scope) {
            self.has_outer_lexical_reference = true;
            Ok(VariableBinding::ModuleLocal { name, symbol_id })
        } else {
            let binding_kind = crate::react_compiler_lowering::convert_binding_kind(
                &self.scope.binding_kind(symbol_id),
            );
            let identifier_id = self.resolve_binding_with_span(name, symbol_id, Some(span))?;
            Ok(VariableBinding::Identifier { identifier: identifier_id, binding_kind })
        }
    }
}

// ---------------------------------------------------------------------------
// Post-build helper functions
// ---------------------------------------------------------------------------

/// Reorder `hir.blocks` in place into reverse postorder of reachable blocks,
/// moving `BasicBlock`s with zero clones and returning `true` if any unreachable
/// block was dropped.
pub fn reverse_postorder_blocks_in_place<'a>(hir: &mut HIR<'a>, alloc: &'a Allocator) -> bool {
    !reverse_postorder_blocks_in_place_taking_dropped(hir, alloc).is_empty()
}

/// Like [`reverse_postorder_blocks_in_place`], returning any unreachable blocks
/// that were removed so callers (such as `HirBuilder::build`) can inspect them.
fn reverse_postorder_blocks_in_place_taking_dropped<'a>(
    hir: &mut HIR<'a>,
    alloc: &'a Allocator,
) -> OrderedMap<BlockId, BasicBlock<'a>> {
    if hir.blocks.len() <= 1
        && hir.blocks.get(&hir.entry).is_some_and(|b| terminal_fallthrough(&b.terminal).is_none())
    {
        return OrderedMap::default();
    }

    let mut visited: FxHashSet<BlockId> = FxHashSet::default();
    let mut used: FxHashSet<BlockId> = FxHashSet::default();
    let mut used_fallthroughs: FxHashSet<BlockId> = FxHashSet::default();
    let mut postorder: Vec<BlockId> = Vec::with_capacity(hir.blocks.len());

    enum Visit {
        Enter { block_id: BlockId, is_used: bool },
        Exit(BlockId),
    }

    // Keep DFS state on the heap: even shallow generated source can lower to
    // a long chain of blocks that exceeds the native or WebAssembly call stack.
    let mut stack = vec![Visit::Enter { block_id: hir.entry, is_used: true }];
    while let Some(visit) = stack.pop() {
        let (block_id, is_used) = match visit {
            Visit::Enter { block_id, is_used } => (block_id, is_used),
            Visit::Exit(block_id) => {
                postorder.push(block_id);
                continue;
            }
        };
        let was_used = used.contains(&block_id);
        let was_visited = visited.contains(&block_id);
        visited.insert(block_id);
        if is_used {
            used.insert(block_id);
        }
        if was_visited && (was_used || !is_used) {
            continue;
        }

        let block = hir
            .blocks
            .get(&block_id)
            .unwrap_or_else(|| panic!("[HIRBuilder] expected block {:?} to exist", block_id));

        // A fallthrough first visited as unused must be traversed again when
        // reached by a used successor, but must only be emitted once.
        if !was_visited {
            stack.push(Visit::Exit(block_id));
        }

        // LIFO visits successors in reverse order, so reversing postorder
        // restores source order. Push fallthrough last to visit it first.
        for successor in each_terminal_successor(&block.terminal) {
            stack.push(Visit::Enter { block_id: successor, is_used });
        }

        let fallthrough = terminal_fallthrough(&block.terminal);

        // Visit fallthrough first (marking as not-yet-used) to ensure its
        // block ID is emitted in the correct position.
        if let Some(ft) = fallthrough {
            if is_used {
                used_fallthroughs.insert(ft);
            }
            stack.push(Visit::Enter { block_id: ft, is_used: false });
        }
    }

    // Fast path: already in exact RPO and every block is used (zero moves/allocations).
    if postorder.len() == hir.blocks.len()
        && used.len() == hir.blocks.len()
        && postorder.iter().rev().zip(hir.blocks.keys()).all(|(a, b)| a == b)
    {
        return OrderedMap::default();
    }

    let mut old_blocks = std::mem::take(&mut hir.blocks);
    let mut blocks = OrderedMap::with_capacity(postorder.len());
    for block_id in postorder.into_iter().rev() {
        if used.contains(&block_id) {
            let block = old_blocks.swap_remove(&block_id).unwrap();
            blocks.insert(block_id, block);
        } else if used_fallthroughs.contains(&block_id) {
            let block = old_blocks.swap_remove(&block_id).unwrap();
            blocks.insert(
                block_id,
                BasicBlock {
                    kind: block.kind,
                    id: block_id,
                    instructions: ArenaVec::new_in(&alloc),
                    terminal: Terminal::Unreachable {
                        id: block.terminal.evaluation_order(),
                        span: block.terminal.span().copied(),
                    },
                    preds: block.preds,
                    phis: ArenaVec::new_in(&alloc),
                },
            );
        }
        // otherwise this block stays in `old_blocks` and is returned as dropped
    }

    hir.blocks = blocks;
    old_blocks
}

/// Fused single-pass unreachable-terminal cleanup replacing the 3 separate
/// `remove_unreachable_for_updates`, `remove_dead_do_while_statements`, and
/// `remove_unnecessary_try_catch` scans without allocating temporary `FxHashSet`s.
pub fn cleanup_unreachable_terminals(hir: &mut HIR) {
    let mut for_updates_to_clear: Vec<BlockId> = Vec::new();
    let mut dead_do_whiles: Vec<BlockId> = Vec::new();
    let mut try_replacements: Vec<(BlockId, BlockId, BlockId, BlockId, Option<Span>)> = Vec::new();

    for (&block_id, block) in &hir.blocks {
        match &block.terminal {
            Terminal::For { update: Some(update_id), .. }
                if !hir.blocks.contains_key(update_id) =>
            {
                for_updates_to_clear.push(block_id);
            }
            Terminal::DoWhile { test, .. } if !hir.blocks.contains_key(test) => {
                dead_do_whiles.push(block_id);
            }
            Terminal::Try { block: try_block, handler, fallthrough, span, .. }
                if !hir.blocks.contains_key(handler) =>
            {
                try_replacements.push((block_id, *try_block, *handler, *fallthrough, *span));
            }
            _ => {}
        }
    }

    for block_id in for_updates_to_clear {
        if let Some(block) = hir.blocks.get_mut(&block_id)
            && let Terminal::For { update, .. } = &mut block.terminal
        {
            *update = None;
        }
    }

    for block_id in dead_do_whiles {
        if let Some(block) = hir.blocks.get_mut(&block_id)
            && let Terminal::DoWhile { loop_block, id, span, .. } = std::mem::replace(
                &mut block.terminal,
                Terminal::Unreachable { id: EvaluationOrder::UNSET, span: None },
            )
        {
            block.terminal =
                Terminal::Goto { block: loop_block, variant: GotoVariant::Break, id, span };
        }
    }

    for (block_id, try_block, handler_id, fallthrough_id, span) in try_replacements {
        if let Some(block) = hir.blocks.get_mut(&block_id) {
            block.terminal = Terminal::Goto {
                block: try_block,
                id: EvaluationOrder::UNSET,
                span,
                variant: GotoVariant::Break,
            };
        }
        if let Some(fallthrough) = hir.blocks.get_mut(&fallthrough_id) {
            if fallthrough.preds.len() == 1 && fallthrough.preds.contains(&handler_id) {
                hir.blocks.shift_remove(&fallthrough_id);
            } else {
                fallthrough.preds.shift_remove(&handler_id);
            }
        }
    }
}

/// Sequentially number all instructions and terminals starting from 1.
pub fn mark_instruction_ids(hir: &mut HIR, instructions: &mut [Instruction]) {
    let mut order: u32 = 0;
    for block in hir.blocks.values_mut() {
        for &instr_id in &block.instructions {
            order += 1;
            instructions[instr_id.index()].id = EvaluationOrder::from_usize(order as usize);
        }
        order += 1;
        block.terminal.set_evaluation_order(EvaluationOrder::from_usize(order as usize));
    }
}

/// DFS from entry, for each successor add the predecessor's id to
/// the successor's preds set.
///
/// Note: This only visits direct successors (via `each_terminal_successor`),
/// not fallthrough blocks. Fallthrough blocks are reached indirectly via
/// Goto terminals from within branching blocks, matching the TypeScript
/// `markPredecessors` behavior.
pub fn mark_predecessors(hir: &mut HIR) {
    // Clear all preds first
    for block in hir.blocks.values_mut() {
        block.preds.clear();
    }

    let mut visited: FxHashSet<BlockId> = FxHashSet::default();

    let mut stack = vec![(hir.entry, None)];
    while let Some((block_id, prev_block_id)) = stack.pop() {
        // Add predecessor
        if let Some(prev_id) = prev_block_id {
            if let Some(block) = hir.blocks.get_mut(&block_id) {
                block.preds.insert(prev_id);
            } else {
                continue;
            }
        }

        if visited.contains(&block_id) {
            continue;
        }
        visited.insert(block_id);

        // Get successors before mutating
        let successors = if let Some(block) = hir.blocks.get(&block_id) {
            each_terminal_successor(&block.terminal)
        } else {
            continue;
        };

        // Preserve the recursive DFS's predecessor insertion order, including
        // edges to already-visited blocks. Phi operand order depends on it.
        for successor in successors.into_iter().rev() {
            stack.push((successor, Some(block_id)));
        }
    }
}

// ---------------------------------------------------------------------------
// Public helper functions
// ---------------------------------------------------------------------------

/// Create a temporary Place with a fresh identifier allocated in the arena.
pub fn create_temporary_place(env: &mut Environment<'_>, span: Option<Span>) -> Place {
    let id = env.next_identifier_id();
    // Update the span on the allocated identifier
    env.identifiers[id].span = span;
    Place { identifier: id, reactive: false, effect: Effect::Unknown, span: None }
}
