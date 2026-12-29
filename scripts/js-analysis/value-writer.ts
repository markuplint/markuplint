import { maybeUnknown } from './marks.ts';
import { Writer } from './writer.ts';

/** What there is at a place of a program, by what it holds. */
interface Place {
	/** Something to return */
	readonly values: string[];
	/** Those of them that can be assigned */
	readonly variables: string[];
	readonly objects: string[];
	readonly objectVariables: string[];
	/** Objects that have another object as `o`, and lists of objects */
	readonly holders: string[];
	readonly listsOfObjects: string[];
	/** Lists of values */
	readonly lists: string[];
	/** Functions that return a value, by what they are called with: any number of values, or an object and a value */
	readonly ofValue: string[];
	readonly ofObject: string[];
	/** Functions that return an object. They are called with values */
	readonly makers: string[];
	/** Functions that return an object as well, but are called with one, which is what they mostly return */
	readonly passers: string[];
	readonly nesting: number;
}

function inside(place: Place, added: Partial<Place> = {}): Place {
	const merged = (name: Exclude<keyof Place, 'nesting'>) => [...place[name], ...(added[name] ?? [])];
	return {
		values: merged('values'),
		variables: merged('variables'),
		objects: merged('objects'),
		objectVariables: merged('objectVariables'),
		holders: merged('holders'),
		listsOfObjects: merged('listsOfObjects'),
		lists: merged('lists'),
		ofValue: merged('ofValue'),
		ofObject: merged('ofObject'),
		makers: merged('makers'),
		passers: merged('passers'),
		nesting: place.nesting + 1,
	};
}

const NOTHING: Place = {
	values: [],
	variables: [],
	objects: [],
	objectVariables: [],
	holders: [],
	listsOfObjects: [],
	lists: [],
	ofValue: [],
	ofObject: [],
	makers: [],
	passers: [],
	nesting: 0,
};

/**
 * Writes a program about what objects and lists have in them, and what functions return.
 *
 * What the analysis can lack here is a write: through another name of the object, by a function that is given it, or by
 * code from elsewhere that has got hold of it (`p.keep`). Nothing else is of interest, so nothing throws on purpose.
 *
 * Every element is marked, as it can always be right to say that something is unknown. How much is said to be so is held by
 * the numbers of `tests/returned/programs.rs`.
 */
export class ValueWriter extends Writer {
	/** How many statements can follow */
	#left: number;
	/** `arguments` is only in programs in strict mode: see `programs.ts` */
	readonly #isStrict: boolean;
	/** Functions after `A`, which it can call */
	readonly #functions: string[] = [];

	constructor(random: () => number) {
		super(random);
		this.#left = 3 + this.below(9);
		this.#isStrict = this.chance(0.5);
	}

	program(): string {
		const start = this.#isStrict ? 'export ' : '';
		const place = inside(NOTHING);
		for (let count = this.below(3); count > 0; count--) {
			const name = this.name('g');
			const [kind, text] = this.#function({ ...inside(NOTHING), nesting: 2 });
			this.#functions.push(this.chance(0.5) ? `const ${name} = ${text};` : `const ${name} = ((${text})\uE009);`);
			place[kind].push(name);
		}
		// The input has another name there, as the parameter is not in reach
		const functions = this.#functions.map(text => ` ${text.replaceAll(/\bp\./g, 'q.')}`).join('');
		return `${start}function A(p) { ${this.#object(place)} ${this.#statements(place)} return ${this.#value(place)}; }${functions}`;
	}

	#statements(place: Place): string {
		const statements: string[] = [];
		for (let count = 1 + this.below(place.nesting === 1 ? 8 : 3); count > 0 && this.#left > 0; count--) {
			this.#left--;
			statements.push(this.#statement(place));
		}
		return statements.join(' ');
	}

	#block(place: Place, added?: Partial<Place>): string {
		return `{ ${this.#statements(inside(place, added))} }`;
	}

	#element(): string {
		return maybeUnknown(this.element());
	}

	#key(): string {
		return this.pick(['a', 'b']);
	}

	#test(place: Place): string {
		return this.choose([
			[4, () => 'p.is()'],
			[1, () => this.#value(place)],
			[0.5, () => `!${this.#value(place)}`],
			[0.5, () => `Boolean(${this.#value(place)})`],
			[
				0.7,
				() =>
					`${this.#value(place)} ${this.pick(['===', '!==', '==', '!='])} ${this.pick(['undefined', 'null'])}`,
			],
		]);
	}

	/** An expression for something that a function can return. */
	#value(place: Place): string {
		const { values, objects, holders, lists, listsOfObjects, ofValue, ofObject, nesting } = place;
		const nested = nesting < 5 ? 1 : 0;
		const deeper = inside(place);
		const value = () => this.#value(deeper);
		const has = (list: readonly string[], weight = 1) => (list.length > 0 ? weight : 0);
		return this.choose([
			[2, () => this.#element()],
			[0.6, () => this.pick(['null', 'undefined', 'true', 'false', "''", "'c'"])],
			[has(values, 3), () => this.pick(values)],
			[has(objects, 5), () => `${this.pick(objects)}.${this.#key()}`],
			[has(objects, 0.4), () => `${this.pick(objects)}['${this.#key()}']`],
			[has(objects, 0.4), () => `${this.pick(objects)}[p.is() ? 'a' : 'b']`],
			[has(objects, 0.4), () => `${this.pick(objects)}?.${this.#key()}`],
			[has(objects, 0.8), () => `({ ...${this.pick(objects)} }).${this.#key()}`],
			[has(holders, 2), () => `${this.pick(holders)}.o.${this.#key()}`],
			[has(listsOfObjects), () => `${this.pick(listsOfObjects)}[0].${this.#key()}`],
			[has(lists, 1.5), () => `${this.pick(lists)}[${this.below(3)}]`],
			[has(lists, nested * 0.6), () => `${this.pick(lists)}.map(${this.#mapper(deeper)})[${this.below(2)}]`],
			[has(lists, 0.2), () => `({ ...${this.pick(lists)} })['${this.below(2)}']`],
			[0.2, () => `[1].flatMap(() => p.any(${this.element()}))[0]`],
			[has(lists, 0.4), () => `${this.pick(lists)}.filter(Boolean)[0]`],
			[has(lists, 0.3), () => `${this.pick(lists)}.slice(1)[0]`],
			[has(lists, nested * 0.3), () => `${this.pick(lists)}.flatMap(${this.#mapper(deeper)})[0]`],
			[has(ofValue, nested * 3), () => `${this.pick(ofValue)}(${this.#arguments(deeper)})`],
			[has(ofObject, nested * 3), () => `${this.pick(ofObject)}(${this.#objectExpression(deeper)}, ${value()})`],
			[nested, () => `(${this.#test(deeper)} ? ${value()} : ${value()})`],
			[nested, () => `(${value()} ${this.pick(['&&', '||', '??'])} ${value()})`],
			[nested * 0.4, () => `(${this.#mapper(deeper)})(${value()})`],
			[
				nested * 0.4,
				() =>
					`(({ a = ${value()}, ...rest }) => ${this.pick(['a', 'rest.a', 'rest.b'])})(${this.#objectExpression(deeper)})`,
			],
			[nested * 0.2, () => `((...rest) => rest[${this.below(2)}])(${this.#arguments(deeper)})`],
		]);
	}

	#arguments(place: Place): string {
		return Array.from({ length: this.below(3) }, () => this.#value(place)).join(', ');
	}

	/** An arrow function of one value. */
	#mapper(place: Place): string {
		const name = this.name('v');
		const body = this.#value(inside(place, { values: [name] }));
		return this.chance(0.3) ? `(${name} = ${this.#value(place)}) => ${body}` : `${name} => ${body}`;
	}

	/** An expression for an object with the properties `a` and `b`. */
	#objectExpression(place: Place): string {
		const { objects, holders, listsOfObjects, makers, passers, nesting } = place;
		const deeper = inside(place);
		const has = (list: readonly string[], weight = 1) => (list.length > 0 ? weight : 0);
		return this.choose([
			[nesting < 5 ? 2 : 0.5, () => this.#literal(deeper)],
			[has(objects, 3), () => this.pick(objects)],
			[has(holders), () => `${this.pick(holders)}.o`],
			[has(listsOfObjects, 0.5), () => `${this.pick(listsOfObjects)}[0]`],
			[has(makers, 2), () => `${this.pick(makers)}(${nesting < 5 ? this.#arguments(deeper) : ''})`],
			[
				has(passers, nesting < 5 ? 3 : 0),
				() => `${this.pick(passers)}(${this.#objectExpression(deeper)}, ${this.#value(deeper)})`,
			],
			[
				listsOfObjects.length > 0 ? has(passers) : 0,
				() => `${this.pick(listsOfObjects)}.map(${this.pick(passers)})[0]`,
			],
			// A function is an object too
			[0.15, () => '(() => null)'],
			[has(objects, 0.5), () => `Object.assign({}, ${this.pick(objects)})`],
			[
				has(objects, nesting < 5 ? 0.5 : 0),
				() => `(p.is() ? ${this.pick(objects)} : ${this.#objectExpression(deeper)})`,
			],
			[nesting < 5 ? 0.4 : 0, () => `Object.freeze(${this.#literal(deeper)})`],
		]);
	}

	#literal(place: Place): string {
		const { objects } = place;
		const parts = Array.from({ length: this.below(4) }, () =>
			this.choose([
				[4, () => `${this.#key()}: ${this.#value(place)}`],
				[0.4, () => `['${this.#key()}']: ${this.#value(place)}`],
				[0.3, () => `[p.is() ? 'a' : 'b']: ${this.#value(place)}`],
				[objects.length > 0 ? 2 : 0, () => `...${this.pick(objects)}`],
				[0.3, () => `...(${this.#test(place)} && { ${this.#key()}: ${this.#value(place)} })`],
				[0.2, () => `get ${this.#key()}() { return ${this.#value(place)}; }`],
				// What writes to the object that it is in, where nothing says that it is called, or by the name of a method
				// that lists have
				[0.15, () => `get c() { this.${this.#key()} = ${this.#value(place)}; return true; }`],
				[
					0.3,
					() =>
						`${this.pick(['map', 'find', 'push', 'toString'])}() { this.${this.#key()} = ${this.#value(place)}; return ''; }`,
				],
			]),
		);
		return `({ ${parts.join(', ')} })`;
	}

	/** Declares an object. */
	#object(place: Place): string {
		const name = this.name('o');
		const isConstant = this.chance(0.7);
		const text = `${isConstant ? 'const' : 'let'} ${name} = ${this.#objectExpression(place)};`;
		place.objects.push(name);
		if (!isConstant) {
			place.objectVariables.push(name);
		}
		return text;
	}

	/** A function, and what it is called with or returns. */
	#function(place: Place): ['makers' | 'ofObject' | 'ofValue' | 'passers', string] {
		const value = this.name('v');
		const object = this.name('o');
		const body = (inner: Place, result: () => string) =>
			this.chance(0.5) ? result() : `{ ${this.#statements(inner)} return ${result()}; }`;
		return this.pick([
			(): ['ofValue', string] => {
				const inner = inside(place, { values: [value], variables: [value] });
				return ['ofValue', `(${value}${this.#default(place)}) => ${body(inner, () => this.#value(inner))}`];
			},
			(): ['ofObject', string] => {
				const inner = inside(place, { objects: [object], values: [value] });
				return ['ofObject', `(${object}, ${value}) => ${body(inner, () => this.#value(inner))}`];
			},
			(): ['ofObject' | 'passers', string] => {
				const inner = inside(place, { objects: [object], values: [value] });
				if (this.#isStrict && this.chance(0.2)) {
					return [
						'ofObject',
						`function () { arguments[0].${this.#key()} = ${this.#value(place)}; return arguments[0].${this.#key()}; }`,
					];
				}
				const passed = () => (this.chance(0.6) ? object : this.#objectExpression(inner));
				return ['passers', `(${object}, ${value}) => ${body(inner, passed)}`];
			},
			(): ['makers', string] => {
				const inner = inside(place, { values: [value] });
				return [
					'makers',
					`(${value}) => { ${this.#object(inner)} ${this.#statements(inner)} return ${this.#objectExpression(inner)}; }`,
				];
			},
		])();
	}

	#default(place: Place): string {
		return this.chance(0.3) ? ` = ${this.#value(place)}` : '';
	}

	/** A write to an object, where there is one. */
	#write(place: Place, value = this.#value(place)): string {
		const { objects, holders, listsOfObjects, passers } = place;
		const key = this.#key();
		const has = (list: readonly string[], weight = 1) => (list.length > 0 ? weight : 0);
		if (objects.length + holders.length + listsOfObjects.length === 0) {
			return 'p.is();';
		}
		const object = this.choose([
			[has(objects, 4), () => this.pick(objects)],
			[has(holders, 2), () => `${this.pick(holders)}.o`],
			[has(listsOfObjects), () => `${this.pick(listsOfObjects)}[0]`],
			[objects.length > 0 ? has(passers, 3) : 0, () => `${this.pick(passers)}(${this.pick(objects)})`],
		]);
		return this.choose([
			[5, () => `${object}.${key} = ${value};`],
			[0.4, () => `${object}['${key}'] = ${value};`],
			[0.3, () => `${object}[p.is() ? 'a' : 'b'] = ${value};`],
			[0.3, () => `delete ${object}.${key};`],
			[0.5, () => `${object}.${key} ${this.pick(['||=', '&&=', '??='])} ${value};`],
		]);
	}

	#statement(place: Place): string {
		const {
			variables,
			objects,
			objectVariables,
			holders,
			lists,
			listsOfObjects,
			ofValue,
			ofObject,
			passers,
			nesting,
		} = place;
		const nested = nesting < 4 ? 1 : 0;
		const has = (list: readonly string[], weight = 1) => (list.length > 0 ? weight : 0);
		const declare = (list: string[], prefix: string, text: () => string, kind = 'const') => {
			const name = this.name(prefix);
			const declaration = `${kind} ${name} = ${text()};`;
			list.push(name);
			return declaration;
		};
		return this.choose([
			[5, () => this.#write(place)],
			[2, () => this.#object(place)],
			[
				1,
				() => {
					const declaration = declare(place.values, 'v', () => this.#value(place), 'let');
					place.variables.push(place.values.at(-1)!);
					return declaration;
				},
			],
			[has(variables, 1.5), () => `${this.pick(variables)} = ${this.#value(place)};`],
			[has(objectVariables, 2), () => `${this.pick(objectVariables)} = ${this.#objectExpression(place)};`],
			[1, () => declare(place.holders, 'h', () => `{ o: ${this.#objectExpression(place)} }`)],
			[has(holders), () => `${this.pick(holders)}.o = ${this.#objectExpression(place)};`],
			[0.8, () => declare(place.listsOfObjects, 'm', () => `[${this.#objectExpression(place)}]`)],
			[has(listsOfObjects, 0.5), () => `${this.pick(listsOfObjects)}.push(${this.#objectExpression(place)});`],
			[
				has(listsOfObjects),
				() => {
					const name = this.name('o');
					const inner = inside(place, { objects: [name] });
					return this.chance(0.5)
						? `for (const ${name} of ${this.pick(listsOfObjects)}) { ${this.#write(inner)} }`
						: `${this.pick(listsOfObjects)}.forEach(${name} => { ${this.#write(inner)} });`;
				},
			],
			[
				1,
				() =>
					declare(
						place.lists,
						'l',
						() =>
							`[${this.chance(0.1) ? ', ' : ''}${[...Array.from({ length: this.below(4) }, () => this.#value(place)), ...(lists.length > 0 && this.chance(0.3) ? [`...${this.pick(lists)}`] : [])].join(', ')}]`,
					),
			],
			[has(lists), () => `${this.pick(lists)}.push(${this.#value(place)});`],
			[has(lists, 0.2), () => `${this.pick(lists)}[0] = ${this.#value(place)};`],
			[has(lists, 0.2), () => `${this.pick(lists)}.reverse();`],
			[has(objects, 0.8), () => `Object.assign(${this.pick(objects)}, ${this.#objectExpression(place)});`],
			[
				0.8,
				() => {
					const [value, rest] = [this.name('v'), this.name('o')];
					const text = `const { ${this.#key()}: ${value}, ...${rest} } = ${this.#objectExpression(place)};`;
					place.values.push(value);
					place.objects.push(rest);
					return text;
				},
			],
			[
				nested * 1.5,
				() => {
					const name = this.name('f');
					const [kind, text] = this.#function(place);
					place[kind].push(name);
					return `const ${name} = ${text};`;
				},
			],
			[
				0.5,
				() => {
					const name = this.name('o');
					const write = this.#write(place);
					const text = `const ${name} = { f() { this.${this.#key()} = ${this.#value(place)}; ${write} }, a: ${this.#value(place)} }; ${name}.f();`;
					place.objects.push(name);
					return text;
				},
			],
			// What a test says of a variable, a function that is called after it can change
			[
				has(variables, 0.5),
				() => {
					const [variable, writes] = [this.pick(variables), this.name('f')];
					const value = this.pick([() => 'null', () => this.#value(place)])();
					const test = this.pick([variable, `${variable} !== null`]);
					return `const ${writes} = () => { ${variable} = ${value}; }; if (${test}) { ${writes}(); return ${variable}; }`;
				},
			],
			[has(objects, 0.8), () => `${this.pick(objects)}.${this.pick(['map', 'find', 'push'])}?.();`],
			[has(objects, 0.3), () => `${this.pick(objects)}.c;`],
			[has(objects, 0.3), () => `\`\${${this.pick(objects)}}\`;`],
			[
				listsOfObjects.length > 0 ? has(passers) : 0,
				() => `${this.pick(listsOfObjects)}.forEach(${this.pick(passers)});`,
			],
			[has(ofValue), () => `${this.pick(ofValue)}(${this.#arguments(place)});`],
			[
				has(ofObject, 3),
				() => `${this.pick(ofObject)}(${this.#objectExpression(place)}, ${this.#value(place)});`,
			],
			[
				nested * 2,
				() =>
					`if (${this.#test(place)}) ${this.#block(place)}${this.chance(0.5) ? ` else ${this.#block(place)}` : ''}`,
			],
			[nested, () => `while (p.goesOn()) ${this.#block(place)}`],
			[
				has([...objects, ...holders, ...listsOfObjects, ...lists], 0.8),
				() => `p.keep(${this.#kept(place)}, ${this.#element()});`,
			],
			[1, () => `p.is();`],
		]);
	}

	/** Something for code from elsewhere, which writes to what it is given whenever it runs. */
	#kept({ objects, holders, listsOfObjects, lists }: Place): string {
		const all = [...objects, ...holders, ...listsOfObjects, ...lists];
		const name = this.pick(all);
		return this.pick([name, name, `{ o: ${name} }`, `[${name}]`, `() => ${name}`]);
	}
}
