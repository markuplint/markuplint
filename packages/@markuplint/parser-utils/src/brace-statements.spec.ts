import type { StatementEvent } from './types.js';

import { describe, expect, test } from 'vitest';

import { braceCodeRendersNothing, mayCallFunctionOfTemplate, readBraceStatements } from './brace-statements.js';

/** The events in short: `+if(a) {` opens, `>else {` goes on, `-{` ends, `break` leaves, and `?` is not known */
function short(events: readonly StatementEvent[]) {
	return events.map(event => {
		switch (event.kind) {
			case 'open': {
				return `+${event.type ?? ''}(${event.expression ?? ''}) ${event.name}`;
			}
			case 'next': {
				return `>${event.type}(${event.expression ?? ''})${event.mayFallInto ? ' falls' : ` ${event.name}`}`;
			}
			case 'leave': {
				return 'leave';
			}
			case 'close': {
				return `-${event.name}`;
			}
			case 'output': {
				return 'output';
			}
			case 'unknown': {
				return '?';
			}
		}
	});
}

describe.each(['js', 'php'] as const)('%s: a statement with braces', language => {
	test.each([
		['if (a) {', ['+if(a) {']],
		['if(a){', ['+if(a) {']],
		['} else if (b(1)) {', ['>if:elseif(b(1)) {']],
		['} else {', ['>else() {']],
		['}', ['-{']],
		['for (;;) {', ['+each(;;) {']],
		['while (a) {', ['+each(a) {']],
		['if (a) { for (;;) {', ['+if(a) {', '+each(;;) {']],
		['} } else {', ['-{', '>else() {']],
		// What starts and ends in the code
		['if (a) { b() }', []],
		['if (a) { b() } else { c() }', []],
		['if (a) { return b(function () { return 1 }) } if (c) {', ['+if(c) {']],
		['if (a) { b() } else {', ['+if(a) {', '>else() {']],
		// An `if` without braces has no content in the markup
		['if (a) b()', []],
		['if (a)', []],
		['else', []],
		// The `if` in the `else` of one without braces
		['if (a) b(); else if (c) {', ['+if(c) {']],
		['if (a) b(); else {', ['+() {']],
		['} else b()', ['-{']],
		['do {', ['+() {']],
		['} while (a)', ['-{']],
		['try {', ['+() {']],
		['} catch (e) {', ['-{', '+() {']],
		['switch (a) { case 1:', ['+switch() {', '>switch:case(1) falls']],
		['switch (a) { case 1: case 2:', ['+switch() {', '>switch:case(1) falls', '>switch:case(2) falls']],
		['break; case 2:', ['leave', '>switch:case(2) falls']],
		['break; default:', ['leave', '>else() falls']],
		['return', ['leave']],
		['a(); break', ['leave']],
		['if (a) { b() } break', ['leave']],
		['case 1: break', ['>switch:case(1) falls', 'leave']],
		// It is on a condition
		['if (a) break;', []],
		['if (a) b(); else break;', []],
		['if (a) { break }', []],
		['for (;;) continue;', []],
		// In a string or a comment
		['a("{", \'}\')', []],
		["// don't {\nif (a) {", ['+if(a) {']],
		['/* } */ if (a) { // {', ['+if(a) {']],
		[String.raw`a('\'{')`, []],
		['a(b[0])', []],
		['a(b[0]).c([', ['+() (', '+() [']],
		// The string and the comment go on after the end of the block
		['a("', ['+() (', '?']],
		['/* a', ['?']],
		['', []],
		['a = b ? c : d', []],
	])('%s', (code, expected) => {
		// Only the code of PHP may render something itself
		expect(short(readBraceStatements(code, language)).filter(event => event !== 'output')).toStrictEqual(expected);
	});
});

describe('js', () => {
	test.each([
		['xs.forEach(x => {', ['+() (', '+each(xs) {']],
		['xs.forEach((x, i) => {', ['+() (', '+each(xs) {']],
		['xs.forEach(function (x) {', ['+() (', '+each(xs) {']],
		['Object.keys(a.b).map(async key => {', ['+() (', '+each(Object.keys(a.b)) {']],
		['_.each(xs, function(x) {', ['+() (', '+each(_) {']],
		['})', ['-{', '-(']],
		['}) } else {', ['-{', '-(', '>else() {']],
		['if (a) { xs.forEach(x => {', ['+if(a) {', '+() (', '+each(xs) {']],
		// A function that is not known to run what is in it here
		['form(function () {', ['+() (', '+() {']],
		['const a = { b: 1 }', []],
		['const f = () => {', ['+() {']],
		// A regular expression and a division
		['if (/[/{]/.test(a)) {', ['+if(/[/{]/.test(a)) {']],
		['a = b / c; if (d / e) {', ['+if(d / e) {']],
		['a(`{${b ? `}` : "{"}`)', []],
		['a = `{', ['?']],
		['a = "\n"', ['?']],
		// A property is no keyword
		['a.if (b) {', ['+() {']],
		['a.default', []],
		['a.case', []],
		// It cannot be read
		['case 1', ['?']],
		['case 1; b()', ['?']],
		['a = { default: 1 }', []],
		['for (const a of b) {', ['+each(const a of b) {']],
		['for await (const a of b) {', ['+each(const a of b) {']],
		['let $if = {}', []],
		['a()\nbreak', ['leave']],
		['a[0]\nbreak', ['leave']],
		['a\nbreak', ['leave']],
		['if (a)\nbreak', []],
		['if (a) b()\nelse\nbreak', []],
	])('%s', (code, expected) => {
		expect(short(readBraceStatements(code, 'js'))).toStrictEqual(expected);
	});
});

describe('php', () => {
	test.each([
		['if ($a):', ['+if($a) if']],
		[
			'if ( have_posts() ) : while ( have_posts() ) : the_post();',
			['+if(have_posts()) if', '+each(have_posts()) while', 'output'],
		],
		['elseif ($b):', ['>if:elseif($b) if']],
		['else:', ['>else() if']],
		['else :', ['>else() if']],
		['endif', ['-if']],
		['endif;', ['-if']],
		['if ($a): b(); else: c(); endif; if ($d):', ['+if($d) if', 'output']],
		['endwhile; else :', ['-while', '>else() if']],
		['$b = 1; if ($i):', ['+if($i) if']],
		['foreach ($a as $k => $v):', ['+each($a as $k => $v) foreach']],
		['endforeach', ['-foreach']],
		['for ($i = 0; $i < 3; $i++):', ['+each($i = 0; $i < 3; $i++) for']],
		['endfor', ['-for']],
		['switch ($a): case 1:', ['+switch() switch', '>switch:case(1) falls']],
		['case A::B:', ['>switch:case(A::B) falls']],
		['case $a ? 1 : 2:', ['>switch:case($a ? 1 : 2) falls']],
		['case 1;', ['>switch:case(1) falls']],
		['case 1', ['>switch:case(1) falls']],
		['case $a ? 1 : 2; b();', ['>switch:case($a ? 1 : 2) falls', 'output']],
		['case 1; break; case 2;', ['>switch:case(1) falls', 'leave', '>switch:case(2) falls']],
		['default;', ['>else() falls']],
		['default', ['>else() falls']],
		['endswitch', ['-switch']],
		['declare(ticks=1):', ['+() declare']],
		['} elseif ($b) {', ['>if:elseif($b) {']],
		["# it's {\nif ($a):", ['+if($a) if']],
		['#[A] function a() {', ['+() {']],
		["$a = <<<EOT\n{ it's\n  EOT; if ($b):", ['+if($b) if']],
		["$a = <<<'EOT'\n{\nEOT;", []],
		['$a = <<<EOT\n{', ['?']],
		['$a = "\n{"', []],
		['$a->if ($b)', []],
		['$a = $b ?: $c', []],
		['match ($a) { default => 1 }', []],
		['exit', ['leave']],
		['a(); exit(1);', ['leave', 'output']],
		['return ($a);', ['leave']],
		['$a or exit;', []],
		['$a ? 1 : exit;', []],
		['else: exit;', ['>else() if', 'leave']],
		['if ($a): exit;', ['+if($a) if', 'leave']],
		// The keywords can be in upper case
		['IF ($A):', ['+if($A) if']],
		['ELSEIF ($B):', ['>if:elseif($B) if']],
		['Else:', ['>else() if']],
		['ENDIF;', ['-if']],
		['} ELSE {', ['>else() {']],
	])('%s', (code, expected) => {
		expect(short(readBraceStatements(code, 'php'))).toStrictEqual(expected);
	});
});

describe('php: a code that may render something beside the statement', () => {
	test.each([
		['the_title(); if ($a):', true],
		['echo "a"; if ($a):', true],
		['endif; include "a.php"', true],
		['endif; $a->b()', true],
		['endif; A::b()', true],
		['if (a()):', false],
		['} elseif (a(b())) {', false],
		['foreach (a() as $b):', false],
		['$a = array(1); if (isset($a)):', false],
		['$echo = $a->echo; if ($a):', false],
		['endif; // echo a()', false],
		['endif; $a = "echo a()"', false],
	])('%s', (code, expected) => {
		expect(readBraceStatements(code, 'php').some(({ kind }) => kind === 'output')).toBe(expected);
	});

	test('a scriptlet of JavaScript renders nothing', () => {
		expect(short(readBraceStatements('b(); if (a) {', 'js'))).toStrictEqual(['+if(a) {']);
	});

	test('a code with no part of a statement tells nothing', () => {
		expect(readBraceStatements('the_title();', 'php')).toStrictEqual([]);
	});
});

test('a long code is read in a short time', { timeout: 5000 }, () => {
	const code = 'if (a) { b("c") } else { d(`e`) }\n'.repeat(20_000);
	expect(readBraceStatements(code, 'js').length).toBe(0);
});

describe('braceCodeRendersNothing', () => {
	test.each([
		['js', 'const a = 1'],
		['js', 'a = b ? 1 : 2;'],
		['js', '// a'],
		['php', '$a = 1;'],
		['php', '/* a */'],
	] as const)('%s: nothing comes from `%s`', (language, code) => {
		expect(braceCodeRendersNothing(code, language)).toBe(true);
	});

	test.each([
		['js', 'if (a) {'],
		['js', '}'],
		['php', 'the_title();'],
		['php', 'echo $a;'],
		['php', 'if ($a):'],
		['php', 'endif;'],
	] as const)('%s: something may come from `%s`, or it is part of a statement', (language, code) => {
		expect(braceCodeRendersNothing(code, language)).toBe(false);
	});
});

describe('mayCallFunctionOfTemplate', () => {
	test.each([
		['js', 'item()'],
		['js', 'a && item(b)'],
		['js', 'await item()'],
		['js', 'xs.forEach(item)'],
		['js', 'xs.forEach(x => item(x))'],
		['js', '_.each(xs, item)'],
		['js', 'item.call(this, a)'],
		['js', 'items["a"]()'],
		['js', 'item?.()'],
		['js', '(a || b)()'],
		['js', 'if (a == item()) b = 1'],
		['php', 'the_title()'],
		['php', '$f("a")'],
		['php', '$this->a["b"]()'],
		['php', '($this->a)()'],
		['php', 'if (show()) $a = 1;'],
		['php', '$a = get()'],
	] as const)('%s: `%s` may', (language, code) => {
		expect(mayCallFunctionOfTemplate(code, language)).toBe(true);
	});

	test.each([
		['js', 'const a = 1'],
		['js', 'let a = b(c)'],
		['js', 'const a = await b(c)'],
		['js', 'const a = b.c(d)[0].filter(e)'],
		['js', 'function item(a) {'],
		['js', 'xs.push(a)'],
		['js', 'xs.forEach(x => { b += x; })'],
		['js', 'xs.slice(1)'],
		['js', 'if (a) (b)'],
		['js', 'new Item(a)'],
		['js', 'String(a)'],
		['js', '"item()"'],
		['php', '$a = (int) ($b);'],
		['php', 'if (isset($a)) $b = 1;'],
		['php', 'function item($a) {'],
	] as const)('%s: `%s` does not', (language, code) => {
		expect(mayCallFunctionOfTemplate(code, language)).toBe(false);
	});
});

describe('whether what is in the braces is rendered in another place', () => {
	/** What is told of the last `{` */
	const givesContent = (code: string, language: 'js' | 'php') =>
		readBraceStatements(code, language)
			.flatMap(event => (event.kind === 'open' && event.name === '{' ? [event.givesContent ?? false] : []))
			.at(-1);

	test.each([
		'item(() => {',
		'item(a => {',
		'item(async a => {',
		'item((a, { b }) => {',
		'item(a, function () {',
		'item(function* () {',
		'item(async function a() {',
		'item?.(() => {',
		'a.item(() => {',
		'a[b](() => {',
		'a(b)(() => {',
		'new Item(() => {',
		'item({ a: () => {',
		'item({ a() {',
		'item({ "a"() {',
		'item({ [a]() {',
		'item({ async a(b) {',
		'item([() => {',
		'}, () => {',
		'a ? item(() => {',
		'if (a) { item(() => {',
		'xs.forEach(x => { item(() => {',
		'function item() {',
		'async function item(a) {',
		'const item = () => {',
		'const item = function () {',
		'forEach(() => {',
		'a.from(b, () => {',
	])('js: a function that is given or kept: %s', code => {
		expect(givesContent(code, 'js')).toBe(true);
	});

	test.each([
		'xs.forEach(x => {',
		'xs?.forEach(x => {',
		'xs.filter(a).reduce((a, b) => {',
		'xs.some(function (x) {',
		'Array.from(xs, x => {',
		'item(() => { xs.forEach(x => {',
		'(() => {',
		'(async () => {',
		'await (async () => {',
		';(function () {',
		'!function () {',
		'void function () {',
		'{',
		'a: {',
		'do {',
		'try {',
		'} catch (e) {',
		'} finally {',
		'with (a) {',
		'if (a) {',
		'for (const a of b) {',
		'while (a()) {',
		'switch (a) {',
		'item({',
		'const a = {',
		'class A {',
	])('js: another block: %s', code => {
		expect(givesContent(code, 'js')).not.toBe(true);
	});

	test.each([
		'item(function () {',
		'item($a, function ($b) {',
		'item(static function () use ($a) {',
		'item(function &() {',
		'item(function (int $a): ?string {',
		'item(function () use ($a, &$b): int|string {',
		'item(function (): \\A\\B {',
		'$a->item(function () {',
		'A::item(function () {',
		'new Item(function () {',
		"add_action('a', function () {",
		"item(['a' => function () {",
		'$item = function () {',
		'function item() {',
		'function &item($a = []) {',
		'public static function item(): void {',
		'if ($a): item(function () {',
		'$array_map(function () {',
	])('php: a function that is given or kept: %s', code => {
		expect(givesContent(code, 'php')).toBe(true);
	});

	test.each([
		'array_map(function ($a) {',
		'\\array_map(function ($a) {',
		'Array_Walk($a, function ($b): void {',
		'call_user_func(function () {',
		'$a->each(function ($b) {',
		'$a?->map(function ($b) {',
		'A::times(3, function () {',
		'(function () {',
		'echo (function () {',
		'{',
		'do {',
		'try {',
		'} catch (A | B $e) {',
		'} finally {',
		'if ($a) {',
		'foreach (item($a) as $b) {',
		'if ($a): try {',
		'class A extends B {',
	])('php: another block: %s', code => {
		expect(givesContent(code, 'php')).not.toBe(true);
	});
});
