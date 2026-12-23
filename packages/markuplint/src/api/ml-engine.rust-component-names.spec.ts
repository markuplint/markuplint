import type { ParityCase } from '../../test/rust-parity.js';

import specs from '@markuplint/html-spec';

import { describeParity, itAgrees } from '../../test/rust-parity.js';

/** `Link`, `Table`, `Title` …: a component may have the name of any element. */
const names = specs.specs
	.map(({ name }) => name)
	.filter(name => !name.includes(':'))
	.map(name => `${name[0]!.toUpperCase()}${name.slice(1)}`);

const components = names.map(name => `<${name} role="button" href="a">a</${name}><div><${name} /></div>`).join('\n');

/** The rules that read what the specification says of an element by its name. */
const config = {
	rules: Object.fromEntries(
		[
			'head-element-order',
			'no-disallowed-ancestor',
			'no-disallowed-attr',
			'no-duplicate-h1',
			'no-invalid-attr-value',
			'no-obsolete-element',
			'no-redundant-role',
			'no-unknown-attr',
			'permitted-contents',
			'permitted-roles',
			'require-ancestor',
			'require-datetime',
			'require-end-tag',
		].map(name => [name, true]),
	),
};

const parity = (name: string, fileName: string, sourceCode: string): ParityCase => ({
	name,
	fileName,
	sourceCode,
	config,
	expected: [],
});

describeParity('experimentalRustCore does not take a component for the element of the same name', () => {
	itAgrees([
		parity('JSX', 'a.jsx', `<>${components}</>`),
		parity('Vue', 'a.vue', `<template>${components}</template>`),
		parity('Svelte', 'a.svelte', components),
		parity('Astro', 'a.astro', components),
	]);

	/** The same names in lower case are those of the elements. On a line of its own: the columns are the same in all. */
	const elements = '\n<table href="a"></table><time>b</time><font />\n';
	const expected = [
		'2:25 error require-datetime Need the "datetime" attribute',
		'2:39 error no-obsolete-element The "font" element is obsolete',
		'2:8 error no-unknown-attr The "href" attribute is disallowed',
	];
	itAgrees([
		{ ...parity('JSX, in lower case', 'a.jsx', `<>${elements}</>`), expected },
		{ ...parity('Vue, in lower case', 'a.vue', `<template>${elements}</template>`), expected },
		{ ...parity('Svelte, in lower case', 'a.svelte', elements), expected },
		{ ...parity('Astro, in lower case', 'a.astro', elements), expected },
	]);
});
