import { maybeUnknown } from './marks.ts';
import { Writer } from './writer.ts';

/** What a program can have or not, besides variables, branches and loops. */
const PARTS = [
	'binding-patterns',
	'case-declarations',
	'case-tests',
	'catch-patterns',
	'classes',
	'computed-keys',
	'constants',
	'failing-patterns',
	'finally',
	'for-initializers',
	'function-names',
	'functions',
	'generators',
	'iterators',
	'labels',
	'loop-variables',
	'methods',
	'operands',
	'properties',
	'redeclarations',
	'throw',
	'types',
	'using',
	'var',
] as const;

type Part = (typeof PARTS)[number];

interface Variable {
	readonly name: string;
	readonly kind: 'const' | 'let' | 'var';
}

/** One at least */
type Variables = readonly [Variable, ...Variable[]];

/** What there is at a place of a program. */
interface Place {
	readonly variables: Variable[];
	/** What a second `var`, or a function declaration at the top of the function, can name again */
	readonly redeclarable: Variable[];
	readonly functions: string[];
	/** Constants that hold an object of the input */
	readonly objects: string[];
	readonly labels: readonly { readonly name: string; readonly isLoop: boolean }[];
	readonly inLoop: boolean;
	readonly inSwitch: boolean;
	readonly inTry: boolean;
}

/** The place in a block, or in what else has variables of its own: they are not there after it. */
function inside(place: Place, changes: Partial<Place> = {}): Place {
	const { variables, functions, objects } = place;
	return { ...place, variables: [...variables], functions: [...functions], objects: [...objects], ...changes };
}

/** The place in the body of a function. */
function inFunction(place: Place): Place {
	return inside(place, { redeclarable: [], labels: [], inLoop: false, inSwitch: false, inTry: false });
}

/** Writes a program with some of all there is in the language. */
export class LargeWriter extends Writer {
	/** How many functions there are around what is written, besides `A` */
	#functions = 0;
	readonly #parts: ReadonlySet<Part>;
	/** How much is written already, so that blocks in blocks come to an end */
	#size = 0;

	constructor(random: () => number) {
		super(random);
		this.#parts = new Set(PARTS.filter(() => this.chance(0.25)));
	}

	program(): string {
		const place: Place = {
			variables: [],
			redeclarable: [],
			functions: [],
			objects: [],
			labels: [],
			inLoop: false,
			inSwitch: false,
			inTry: false,
		};
		const start = this.chance(0.5) ? 'export ' : '';
		if (this.chance(0.1)) {
			const names = Array.from({ length: this.below(4) }, () => this.name('v'));
			const parameters = names.map(name => `, ${name} = ${this.#element()}`).join('');
			this.#declare(
				place,
				names.map(name => ({ name, kind: 'let' })),
			);
			return `${start}const A = (p${parameters}) => ${this.#expression(place)};`;
		}
		const [parameters, body] = this.chance(0.8)
			? this.#aboutOneVariable(place)
			: ['p', this.#ofManyVariables(place)];
		return `${start}function A(${parameters}) { ${body} }`;
	}

	#aboutOneVariable(place: Place): [parameters: string, body: string] {
		const isRedeclared = this.#parts.has('redeclarations');
		const kind = (isRedeclared || this.#parts.has('var')) && this.chance(0.4) ? 'var' : 'let';
		const isParameter = this.chance(isRedeclared ? 0.5 : 0.2);
		let declaration: string;
		let variables: Variables;
		if (this.#parts.has('binding-patterns') && this.chance(0.5)) {
			[declaration, variables] = this.#bindingPattern(place, kind, 1);
			declaration += ` = p.any(${this.#element()})`;
		} else {
			declaration = this.name('v');
			variables = [{ name: declaration, kind }];
			declaration += isParameter || this.chance(0.8) ? ` = ${this.#element()}` : '';
		}
		const [{ name }] = variables;
		this.#declare(place, variables, isParameter);
		const parameters = isParameter ? ['p', declaration] : ['p'];
		const statements = isParameter ? [] : [`${kind} ${declaration};`];
		if (isParameter && this.#parts.has('functions') && this.chance(0.5)) {
			// It sees the parameters, and not the variables of the body with their names
			const functionName = this.name('f');
			const body = this.#inFunction(() => this.#block(inFunction(place), 1, 2));
			parameters.push(`${functionName} = () => ${body}`);
			place.functions.push(functionName);
		}
		if (isRedeclared || this.#parts.has('constants')) {
			const other = this.name('v');
			place.variables.push({ name: other, kind: 'let' });
			statements.push(`let ${other} = ${this.#literal()};`);
		}
		for (let count = 1 + this.below(isRedeclared ? 4 : 3); count > 0; count--) {
			const known = place.functions.length;
			statements.push(this.#statement(place, 0));
			const added = place.functions.slice(known);
			statements.push(...added.filter(() => this.chance(0.8)).map(name => `${name}();`));
		}
		if (this.#parts.has('constants')) {
			statements.push(`if (${this.#ofConstants(place)}) ${name} = ${this.#element()};`);
		}
		const result = isRedeclared ? this.pick(place.variables).name : name;
		return [parameters.join(', '), `${statements.join(' ')} return ${result};`];
	}

	#declare(place: Place, variables: readonly Variable[], isParameter = false): void {
		place.variables.push(...variables);
		place.redeclarable.push(...variables.filter(({ kind }) => isParameter || kind === 'var'));
	}

	#ofManyVariables(place: Place): string {
		const statements = Array.from({ length: 2 + this.below(5) }, () => this.#statement(place, 0));
		const isVariable = place.variables.length > 0 && this.chance(0.7);
		return `${statements.join(' ')} return ${isVariable ? this.pick(place.variables).name : this.#expression(place)};`;
	}

	#statement(place: Place, nesting: number): string {
		this.#size++;
		const { functions, labels } = place;
		const nested = nesting < 4 ? 1 : 0;
		const expression = () => this.#expression(place);
		const block = () => this.#body(place, nesting + 1);
		const otherwise = () => (this.chance(0.5) ? ` else ${block()}` : '');
		const hasVariable = assignable(place).length > 0 ? 1 : 0;
		return this.choose([
			[3, () => this.#declaration(place)],
			[hasVariable * 4, () => `${this.#assignable(place)} = ${expression()};`],
			[hasVariable, () => `${this.#destructuring(place)};`],
			[0.8, () => `${expression()};`],
			[nested * 2, () => `if (${this.#test(place, 'p.is()')}) ${block()}${otherwise()}`],
			[nested * 0.4, () => `if (${this.pick(['true', 'false', '1 > 2', '!0'])}) ${block()}${otherwise()}`],
			[this.#if('properties', 3), () => `${this.#writtenProperty(place)} = ${maybeUnknown(expression())};`],
			[this.#if('properties', 0.5), () => `delete ${this.#writtenProperty(place)};`],
			[
				this.#if('properties', 1.5),
				() => {
					const object = this.#object(place);
					const name = this.name('o');
					place.objects.push(name);
					return `const ${name} = ${object};`;
				},
			],
			[nested * 1.6, () => this.#loop(place, nesting)],
			[nested * 0.8, () => this.#switch(place, nesting)],
			[nested * 0.6, () => this.#labelled(place, nesting)],
			[nested * 1.4, () => this.#try(place, nesting)],
			[nested * (this.#parts.has('functions') ? 4 : 0.8), () => this.#function(place, nesting)],
			[this.#if('redeclarations', nesting === 0 ? 6 : 0), () => this.#function(place, nesting)],
			[functions.length > 0 ? (this.#parts.has('functions') ? 6 : 1.5) : 0, () => `${this.pick(functions)}();`],
			[place.inLoop || place.inSwitch ? 0.8 : 0, () => 'break;'],
			[place.inLoop ? 0.6 : 0, () => 'continue;'],
			[
				labels.length > 0 ? 0.8 : 0,
				() => {
					const { name, isLoop } = this.pick(labels);
					return `${isLoop && this.chance(0.5) ? 'continue' : 'break'} ${name};`;
				},
			],
			[nesting === 0 ? 0.02 : 0.5, () => `return ${expression()};`],
			[place.inTry ? this.#if('throw', 0.8) : 0.15, () => `throw ${maybeUnknown(expression())};`],
		]);
	}

	#declaration(place: Place): string {
		const kind = this.pick([
			'let',
			'let',
			'const',
			...(this.#parts.has('var') ? (['var', 'var'] as const) : []),
		] as const);
		const value = () => ` = ${this.#expression(place)}`;
		if (kind === 'var' && place.redeclarable.length > 0 && this.chance(0.5)) {
			return `var ${this.pick(place.redeclarable).name}${this.chance(0.7) ? value() : ''};`;
		}
		if (this.#parts.has('binding-patterns') && this.chance(0.5)) {
			const [pattern, variables] = this.#bindingPattern(place, kind, 1);
			const text = `${kind} ${pattern} = p.any(${this.#expression(place, 1)});`;
			this.#declare(place, variables);
			return text;
		}
		const name = this.name('v');
		const text = `${kind} ${name}${kind === 'const' || this.chance(0.7) ? value() : ''};`;
		this.#declare(place, [{ name, kind }]);
		return text;
	}

	#function(place: Place, nesting: number): string {
		const body = this.#inFunction(() => this.#block(inFunction(place), nesting + 1, 2));
		const { redeclarable } = place;
		if (this.#parts.has('redeclarations') && nesting === 0 && redeclarable.length > 0 && this.chance(0.5)) {
			return `function ${this.pick(redeclarable).name}() ${body}`;
		}
		const name = this.name('f');
		place.functions.push(name);
		return this.choose([
			[1, () => `const ${name} = () => ${body};`],
			[1, () => `const ${name} = function () ${body};`],
			[
				this.#if('function-names', place.variables.length > 0 ? 3 : 0),
				() => {
					// In the function, that name is the function itself
					const { name: own } = this.pick(place.variables);
					const value = this.chance(0.5)
						? `function ${own}() ${body}`
						: `() => new (class ${own} { constructor() ${body} })()`;
					return `const ${name} = ${value};`;
				},
			],
			[this.#parts.has('redeclarations') ? 4 : 1, () => `function ${name}() ${body}`],
			[this.#if('classes', 1), () => `class C${name} { static m() ${body} } const ${name} = () => C${name}.m();`],
			[this.#if('generators', 1), () => `const ${name} = () => [...(function* () ${body})()];`],
		]);
	}

	/** What a branch or a loop has: a block, or a statement by itself. */
	#body(place: Place, nesting: number): string {
		const hasVariable = assignable(place).length > 0;
		return hasVariable && this.chance(0.1)
			? `${this.#assignable(place)} = ${this.#expression(place)};`
			: this.#block(place, nesting);
	}

	#block(place: Place, nesting: number, most = 3): string {
		const isUsing = this.#parts.has('using') && this.chance(0.3);
		const using = isUsing ? `using ${this.name('u')} = p.resource(); ` : '';
		return `{ ${using}${this.#statements(inside(place), nesting, most)} }`;
	}

	#statements(place: Place, nesting: number, most = 3): string {
		const statements: string[] = [];
		for (let count = 1 + this.below(most); count > 0 && this.#size < 90; count--) {
			statements.push(this.#statement(place, nesting));
		}
		return statements.join(' ');
	}

	/**
	 * A condition, or something else and then the condition.
	 *
	 * @param limit - What the condition cannot go without, so that a loop ends
	 */
	#test(place: Place, condition: string, limit?: string): string {
		let test = condition;
		if (this.#parts.has('constants') && this.chance(0.6)) {
			test = limit === undefined ? this.#ofConstants(place) : `${limit} && ${this.#ofConstants(place)}`;
		}
		return this.#parts.has('operands') && this.chance(0.3) ? `(${this.#expression(place, 1)}, ${test})` : test;
	}

	/** A condition that the analysis can decide when it knows the constants that the variables hold. */
	#ofConstants(place: Place): string {
		const operand = () => {
			const variable = place.variables.length > 0 && this.chance(0.7);
			return variable ? this.pick(place.variables).name : this.#literal();
		};
		return this.pick([
			operand,
			() => `!${operand()}`,
			() => `(${operand()} ${this.pick(['===', '!==', '==', '!='])} ${this.#literal()})`,
			() => `(${operand()} ${this.pick(['===', '!=='])} ${operand()})`,
			() => `(${operand()} ${this.pick(['+', '-', '*', '%'])} ${this.#literal()} ${this.pick(['<', '>='])} 1)`,
			() => `(1 / ${operand()} > 0)`,
			() => `(\`\${${operand()}}\` === '0')`,
		])();
	}

	#literal(): string {
		return this.pick(['0', '(-0)', '1', '2', "''", "'a'", "'1'", 'true', 'false', 'null', 'undefined']);
	}

	#loop(place: Place, nesting: number, labels: readonly string[] = []): string {
		const inner = inside(place, {
			labels: [...place.labels, ...labels.map(name => ({ name, isLoop: true }))],
			inLoop: true,
			inSwitch: false,
		});
		const block = () => this.#body(inner, nesting + 1);
		const expression = () => this.#expression(place, 2);
		const items = () => Array.from({ length: this.below(3) }, () => maybeUnknown(expression()));
		const list = () => this.#list(items());
		const constant = () => {
			const name = this.name('v');
			inner.variables.push({ name, kind: 'const' });
			return name;
		};
		/** One that the loop declares, and can write to */
		const variable = (kinds: readonly ('let' | 'var')[]) => {
			const kind = this.pick(kinds);
			const name = this.name('v');
			this.#declare(kind === 'var' ? place : inner, [{ name, kind }]);
			if (kind === 'var') {
				inner.variables.push({ name, kind });
			}
			return [kind, name] as const;
		};
		const hasVariable = assignable(place).length > 0 ? 1 : 0;
		return this.choose([
			[1, () => `while (${this.#test(place, 'p.goesOn()', 'p.goesOn()')}) ${block()}`],
			[1, () => `do ${block()} while (${this.#test(place, 'p.goesOn()', 'p.goesOn()')});`],
			[1, () => `for (let i = 0; p.goesOn(); i++) ${block()}`],
			[1, () => `for (;;) { if (!p.goesOn()) break; ${block()} }`],
			[hasVariable, () => `for (; p.goesOn(); ${this.#assignable(place)} = ${expression()}) ${block()}`],
			[
				this.#if('for-initializers', hasVariable),
				() => `for (${this.#assignable(place)} = ${expression()}; p.goesOn(); ) ${block()}`,
			],
			[1, () => `for (const ${constant()} of ${list()}) ${block()}`],
			[1, () => `for (const ${this.name('k')} in ${this.#test(place, 'p.maybe() ?? {}')}) ${block()}`],
			[
				this.#if('loop-variables', 4),
				() => {
					const start = expression();
					const [kind, name] = variable(['let', 'let', 'var']);
					// Those in the update see the variable of the next round
					const next = this.#expression(inner, 2);
					return this.chance(0.8)
						? `for (${kind} ${name} = ${start}; p.goesOn(); ${name} = ${next}) ${block()}`
						: `for (${kind} ${name} = ${start}; ; ${name} = ${next}) { if (!p.goesOn()) break; ${block()} }`;
				},
			],
			[
				this.#if('loop-variables', 2),
				() => {
					const text = list();
					return `for (${variable(['let', 'var']).join(' ')} of ${text}) ${block()}`;
				},
			],
			[
				this.#if('loop-variables', 1),
				() => {
					const [kind, name] = variable(['let', 'var']);
					return `for (${kind} ${name} in p.maybe() ?? {}) ${block()}`;
				},
			],
			[
				this.#if('binding-patterns', 2),
				() => {
					const text = `[${items().join(', ')}]`;
					const [pattern, variables] = this.#bindingPattern(place, this.pick(['const', 'let']), 2);
					this.#declare(inner, variables);
					return `for (${variables[0].kind} ${pattern} of ${text}.map(p.any)) ${block()}`;
				},
			],
			[hasVariable, () => `for (${this.#assignable(place)} of ${list()}) ${block()}`],
			[hasVariable * 0.3, () => `for (${this.#assignable(place)} in p.maybe() ?? {}) ${block()}`],
			[0.1, () => `for (p.box(1)[(${expression()}, 'v')] ${this.pick(['in p.maybe() ??', 'of'])} []) ${block()}`],
			[
				hasVariable * 0.5,
				() => `for ({ a: ${this.#assignable(place)} } of [{ a: ${maybeUnknown(expression())} }]) ${block()}`,
			],
		]);
	}

	/** An array, or something that can throw when it is read and when it is left before its end. */
	#list(items: readonly string[]): string {
		return this.#parts.has('iterators') ? `p.list(${items.join(', ')})` : `[${items.join(', ')}]`;
	}

	#switch(place: Place, nesting: number): string {
		const count = 1 + this.below(3);
		const defaultAt = this.chance(0.7) ? this.below(count) : -1;
		// What one of them declares is there for all of them
		const shared = this.#parts.has('case-declarations') ? inside(place, { inSwitch: true }) : undefined;
		const cases = Array.from({ length: count }, (_, index) => {
			const isComputed = this.#parts.has('case-tests') && this.chance(0.3);
			const value = this.#parts.has('constants') && this.chance(0.5) ? this.#literal() : index;
			const test = isComputed ? `(${this.#expression(place, 2)}, ${value})` : value;
			const body = shared
				? this.#statements(shared, nesting + 1, 2)
				: this.#block(inside(place, { inSwitch: true }), nesting + 1, 2);
			return `${index === defaultAt ? 'default' : `case ${test}`}: ${body}${this.chance(0.5) ? ' break;' : ''}`;
		});
		const { variables } = place;
		const isOfVariable = this.#parts.has('constants') && variables.length > 0 && this.chance(0.4);
		const discriminant = isOfVariable ? this.pick(variables).name : this.#test(place, 'p.index()');
		return `switch (${discriminant}) { ${cases.join(' ')} }`;
	}

	#labelled(place: Place, nesting: number): string {
		const name = this.name('l');
		const inner = inside(place, { labels: [...place.labels, { name, isLoop: false }] });
		return this.choose([
			[1, () => `${name}: ${this.#loop(place, nesting, [name])}`],
			[1, () => `${name}: ${this.#block(inner, nesting + 1)}`],
			[
				this.#if('labels', 1),
				() => {
					const second = this.name('l');
					return `${name}: ${second}: ${this.#loop(place, nesting, [name, second])}`;
				},
			],
			[this.#if('labels', 1), () => `${name}: ${this.#switch(inner, nesting)}`],
			[this.#if('labels', 1), () => `${name}: ${this.#try(inner, nesting)}`],
			[
				this.#if('labels', 1),
				() => `${name}: if (p.is()) ${this.#body(inner, nesting + 1)} else ${this.#body(inner, nesting + 1)}`,
			],
		]);
	}

	#try(place: Place, nesting: number): string {
		const body = this.#block(inside(place, { inTry: true }), nesting + 1);
		const hasFinally = this.#parts.has('finally') && this.chance(0.5);
		let handler = '';
		if (!hasFinally || this.chance(0.5)) {
			const inner = inside(place);
			let parameter = '';
			let first = '';
			if (this.chance(0.6)) {
				const name = this.name('v');
				inner.variables.push({ name, kind: 'let' });
				const isPattern = this.#parts.has('catch-patterns') && this.chance(0.4);
				parameter = isPattern ? ` ({ message: ${name} = 1 })` : ` (${name})`;
				if (!isPattern && this.#parts.has('redeclarations') && this.chance(0.5)) {
					// The variable is one of the function, and the value goes to the parameter
					first = `var ${name} = ${this.#expression(inner, 1)}; `;
					place.variables.push({ name, kind: 'var' });
				}
			}
			handler = ` catch${parameter} { ${first}${this.#statements(inside(inner), nesting + 1)} }`;
		}
		return `try ${body}${handler}${hasFinally ? ` finally ${this.#block(place, nesting + 1)}` : ''}`;
	}

	#element(): string {
		const element = this.element();
		// What a function inside writes to a variable of the ones around it may be unknown
		return this.#functions > 0 ? maybeUnknown(element) : element;
	}

	#expression(place: Place, nesting = 0): string {
		this.#size++;
		const { variables } = place;
		const nested = nesting < 3 ? 1 : 0;
		const inner = () => this.#expression(place, nesting + 1);
		const returned = () => this.#inFunction(() => this.#expression(inFunction(place), nesting + 1));
		const hasVariable = assignable(place).length > 0 ? nested : 0;
		return this.choose([
			[4, () => this.#element()],
			[variables.length > 0 ? 5 : 0, () => this.pick(variables).name],
			[0.6, () => this.pick(['null', 'undefined'])],
			[this.#if('constants', 4), () => this.#literal()],
			[this.#if('properties', 4), () => this.#property(place)],
			[
				this.#if('properties', nested),
				() => `(${this.#writtenProperty(place)} ${this.pick(['=', '||=', '??='])} ${maybeUnknown(inner())})`,
			],
			[
				this.#if('constants', hasVariable),
				() => {
					const name = this.#assignable(place);
					return this.pick([`(${name}++)`, `(${name}--)`, `(++${name})`, `(--${name})`, `(${name} += 1)`]);
				},
			],
			[this.#if('constants', nested), () => `(${this.#ofConstants(place)} ? ${inner()} : ${inner()})`],
			[nested, () => `(p.is() ? ${inner()} : ${inner()})`],
			[nested * 0.7, () => `(p.is() && ${inner()}, ${inner()})`],
			[nested * 0.7, () => `(${inner()} ${this.pick(['||', '&&', '??'])} ${inner()})`],
			[hasVariable * 1.2, () => `(${this.#assignable(place)} = ${inner()})`],
			[hasVariable * 0.3, () => `(${this.#assignable(place)} ${this.pick(['||=', '&&=', '??='])} ${inner()})`],
			[nested * 0.4, () => `p.throws(${inner()})`],
			[nested * 0.3, () => `p.maybe()?.[(${inner()}, 'x')]`],
			[nested * 0.3, () => maybeUnknown(`(() => ${returned()})()`)],
			[this.#if('operands', nested * 1.5), () => this.#operands(place, nesting)],
			[this.#if('types', nested), () => `((${inner()})${this.pick(['\uE008', '\uE009', '\uE00A'])})`],
			[
				this.#if('types', nested * 0.5),
				() =>
					`(delete p.maybe()\uE008?.[(${inner()}, 'x')]\uE008, (p.maybe()?.f)\uE008?.(${inner()}), ${inner()})`,
			],
			[this.#if('methods', nested * 0.3), () => maybeUnknown(`({ get a() { return ${returned()}; } }).a`)],
			[
				this.#if('methods', hasVariable * 0.3),
				() => `(({ set a(value) { ${this.#assignable(place)} = ${maybeUnknown('value')}; } }).a = ${inner()})`,
			],
			[
				this.#if('methods', nested * 0.3),
				() => {
					const [kind, call] = this.pick([['', '()'] as const, ['get ', ''] as const]);
					return maybeUnknown(`({ ${kind}[(${inner()}, 'a')]() { return ${returned()}; } }).a${call}`);
				},
			],
			[
				this.#if('classes', nested * 0.3),
				() => maybeUnknown(`new (class { constructor() { return p.box(${returned()}); } })().v`),
			],
			[
				this.#if('classes', nested * 0.3),
				() =>
					maybeUnknown(`(class { static [(${inner()}, 'k')] = ${returned()}; static { ${returned()}; } }).k`),
			],
			[
				this.#if('classes', nested * 0.3),
				() => {
					const heritage = this.chance(0.5) ? ` extends (${inner()}, Object)` : '';
					return maybeUnknown(`new (class${heritage} { [(${inner()}, 'k')] = ${returned()}; })().k`);
				},
			],
			[
				this.#if('classes', nested * 0.3),
				() =>
					maybeUnknown(`new (class { #a = ${returned()}; [(${inner()}, 'm')]() { return this.#a; } })().m()`),
			],
		]);
	}

	/** An object that the input has. */
	#object(place: Place): string {
		return this.pick(['p.o', 'p.o', 'p.o.a', ...place.objects, ...place.objects]);
	}

	#property(place: Place): string {
		const isOfVariable = place.variables.length > 0 && this.chance(0.3);
		const object = isOfVariable ? `(${this.pick(place.variables).name} ?? p.o)` : this.#object(place);
		return `${object}.${this.pick(['a', 'b'])}`;
	}

	/** One to write to. It is not of an element, as that is no longer followed then. */
	#writtenProperty(place: Place): string {
		const object = this.#object(place);
		return `${this.chance(0.2) ? `p.box(${object}).v` : object}.${this.pick(['a', 'b'])}`;
	}

	/** An expression with several in it, which are evaluated one after the other. The last one is most often its value. */
	#operands(place: Place, nesting: number): string {
		const operand = () => this.#expression(place, nesting + 1);
		const returned = () => this.#inFunction(() => this.#expression(inFunction(place), nesting + 1));
		const expressions: readonly (() => string)[] = [
			() => `p.last(${operand()}, ${operand()})`,
			() => `p.last(...[${operand()}, ${operand()}])`,
			() => `new p.Box(${operand()}).v`,
			() => `p.box(${operand()})[(${operand()}, 'v')]`,
			() => `(p.box(${operand()})[(${operand()}, 'z')] = ${operand()})`,
			() => `[${maybeUnknown(operand())}, ${maybeUnknown(operand())}][p.is() ? 0 : 1]`,
			() => `({ [(${operand()}, 'a')]: ${maybeUnknown(operand())}, ...(${operand()}, {}) }).a`,
			() => `p.maybe()?.[(${operand()}, 'z')]?.[(${operand()}, 'z')]`,
			() => `(p.maybe()?.f(${operand()}), ${operand()})`,
			() => `(p.maybe()?.[p.is() ? 'f' : 'g']?.(${operand()}), ${operand()})`,
			() => `(delete p.maybe()?.[(${operand()}, 'x')], ${operand()})`,
			() => `(delete p.maybe()?.f[(${operand()}, 'x')], ${operand()})`,
			() => `(delete p.box(${operand()})[(${operand()}, 'v')], ${operand()})`,
			() => `((${operand()}, 'a') in (${operand()}, {}), ${operand()})`,
			() => maybeUnknown(`(({ a, b: { c } }) => p.is() ? a : c)({ a: ${operand()}, b: { c: ${operand()} } })`),
			() => `(p.maybe() ?? ${operand()}, ${operand()})`,
			() => `(\`\${(${operand()}, 1)}\`, ${operand()})`,
			() => `(p.tag\`\${${operand()}} \${${operand()}}\`, ${operand()})`,
			() => `(\uE002${operand()}\uE003(${operand()}, {})\uE004${operand()}\uE005, ${operand()})`,
			() => `(\uE006${operand()}\uE007, ${operand()})`,
			() => `(typeof ${operand()}, ${operand()})`,
			() => `(void ${operand()}, ${operand()})`,
			() => `((${operand()}, 1) + (${operand()}, 2), ${operand()})`,
			() => `(({ a: 1 }).a += (${operand()}, 1), ${operand()})`,
			() => `(p.box(1)[(${operand()}, 'v')] += (${operand()}, 1), ${operand()})`,
			() => `(p.box(1)[(${operand()}, 'v')]++, ${operand()})`,
			() => `(p.box(p.is())[(${operand()}, 'v')] ||= ${operand()}, ${operand()})`,
			() => `(p.box(null)[(${operand()}, 'v')] ??= ${operand()}, ${operand()})`,
			() => `(p.is() ? ${operand()} : p.is() && ${operand()})`,
			() => `(!(p.is() && (${operand()}, p.is())) ? ${operand()} : ${operand()})`,
			() => maybeUnknown(`((first, ...rest) => rest[0])(1, ${operand()})`),
			() => maybeUnknown(`((value = ${returned()}) => value)(${operand()})`),
			() => maybeUnknown(`(({ a: value = ${returned()} }) => value)({ a: ${operand()} })`),
		];
		const patterns = [() => `(${this.#pattern(place, nesting + 1)}, ${this.#assignable(place)})`];
		return this.pick(assignable(place).length > 0 ? [...expressions, ...patterns, ...patterns] : expressions)();
	}

	/** A statement that writes to variables by a pattern. */
	#destructuring(place: Place): string {
		const variable = () => this.#assignable(place);
		const value = () => maybeUnknown(this.#expression(place, 1));
		const other = () => this.#expression(place, 2);
		if (this.#parts.has('failing-patterns') && this.chance(0.4)) {
			const failing = () => `p.failing(${other()})`;
			return this.pick([
				() => `[${variable()}] = ${failing()}`,
				() => `({ a: ${variable()} } = ${failing()})`,
				() => `[${variable()}, ${variable()}] = ${failing()}`,
				() => `({ a: ${variable()}, b: ${variable()} } = ${failing()})`,
				() => `({ a: ${variable()}, b: { a: ${variable()} } } = ${failing()})`,
				() => `(${this.pick(['{}', '[]', '[,]'])} = ${this.#literal()})`,
				() => `({ a: ${variable()} = p.throws(${other()}), b: ${variable()} } = ${failing()})`,
				() => `[${variable()} = p.throws(${other()}), ...${variable()}] = ${failing()}`,
				() =>
					`({ [p.throws('a')]: ${variable()}, [(p.throws(${other()}), 'b')]: ${variable()} } = ${failing()})`,
			])();
		}
		if (this.#parts.has('operands') && this.chance(0.5)) {
			return this.#pattern(place, 1);
		}
		return this.choose([
			[1, () => `({ a: ${variable()} } = { a: ${value()} })`],
			[1, () => `[${variable()}] = ${this.#list([value()])}`],
			[1, () => `({ a: ${variable()} = ${other()} } = { a: ${value()} })`],
			[
				1,
				() => {
					const { name } = this.pick(assignable(place));
					const pattern = this.chance(0.5) ? name : `${name} = ${other()}`;
					return `({ ${pattern} } = { ${name}: ${value()} })`;
				},
			],
			[this.#if('computed-keys', 1), () => `({ [(${other()}, 'a')]: ${variable()} } = { a: ${value()} })`],
			[this.#if('properties', 1), () => `({ a: ${variable()} } = ${this.#object(place)})`],
		]);
	}

	/** An assignment to a pattern whose keys, targets and defaults are expressions. */
	#pattern(place: Place, nesting: number): string {
		const expression = () => this.#expression(place, nesting + 1);
		const variable = () => this.#assignable(place);
		const target = () =>
			this.choose([
				[4, variable],
				[1, () => `p.box(1)[(${expression()}, 'v')]`],
				[1, () => 'p.box(1).v'],
			]);
		return `(${this.#patternOf(place, nesting, target, variable)} = p.any(${expression()}))`;
	}

	/** A pattern that declares variables. */
	#bindingPattern(place: Place, kind: Variable['kind'], nesting: number): [pattern: string, variables: Variables] {
		const variables: Variable[] = [];
		const variable = () => {
			const name = this.name('v');
			variables.push({ name, kind });
			return name;
		};
		const pattern = this.#patternOf(place, nesting, variable, variable);
		const [first, ...others] = variables;
		if (first) {
			return [pattern, [first, ...others]];
		}
		const name = this.name('v');
		return [`[${name}]`, [{ name, kind }]];
	}

	#patternOf(place: Place, nesting: number, target: () => string, variable: () => string): string {
		const expression = () => this.#expression(place, nesting + 1);
		const pattern = (level: number): string => {
			const isArray = this.chance(0.5);
			const items = Array.from({ length: 1 + this.below(3) }, () => {
				if (isArray && this.chance(0.1)) {
					return '';
				}
				const item = level < 2 && this.chance(0.15) ? pattern(level + 1) : target();
				return `${item}${this.chance(0.4) ? ` = ${expression()}` : ''}`;
			});
			const rest = this.chance(0.2) ? `, ...${variable()}` : '';
			if (isArray) {
				return `[${items.join(', ')}${rest}]`;
			}
			const properties = items.map((item, index) => {
				const name = 'abc'.charAt(index);
				const isComputed = this.#parts.has('computed-keys') && this.chance(0.3);
				return `${isComputed ? `[(${expression()}, '${name}')]` : name}: ${item}`;
			});
			return `{ ${properties.join(', ')}${rest} }`;
		};
		return pattern(0);
	}

	#assignable(place: Place): string {
		const { name } = this.pick(assignable(place));
		return this.#parts.has('types') && this.chance(0.4)
			? this.pick([`${name}\uE008`, `(${name}\uE009)`, `(${name})`])
			: name;
	}

	#inFunction(write: () => string): string {
		this.#functions++;
		const text = write();
		this.#functions--;
		return text;
	}

	/** The weight of a choice that only a program with this part has. */
	#if(part: Part, weight: number): number {
		return this.#parts.has(part) ? weight : 0;
	}
}

function assignable(place: Place): Variable[] {
	return place.variables.filter(({ kind }) => kind !== 'const');
}
