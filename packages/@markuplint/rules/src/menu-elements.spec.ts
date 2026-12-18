import { MLEngine } from 'markuplint';
import { describe, expect, test } from 'vitest';

import rules from './index.js';

/*
 * The menu elements of the proposal (#5171; the pull request whatwg/html#12011 defines them, and the markup below is adapted from
 * the explainer of Open UI) are experimental elements that no rule but `no-experimental-features` reports on markup that the
 * pull request gives them. Every rule is enabled, as `scripts/spec-baseline/diagnostics.ts` does.
 */

async function lint(body: string) {
	const engine = await MLEngine.fromCode(
		`<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1>${body}</body></html>`,
		{
			name: 'fixture.html',
			config: { rules: Object.fromEntries(Object.keys(rules).map(name => [name, true])) },
			locale: 'en',
			ignoreExt: true,
			importPresetRules: true,
		},
	);
	const result = await engine.exec();
	return (result?.violations ?? []).map(v => `${v.ruleId}: ${v.message}`);
}

const EXPERIMENTAL = (name: string) => `no-experimental-features: The "${name}" element is experimental`;
const EXPERIMENTAL_ATTR = (name: string) => `no-experimental-features: The "${name}" attribute is experimental`;

describe('the menu elements', () => {
	test('a menubar of submenus, with a separator, a checkbox and a group of radios, is reported only as experimental', async () => {
		expect(
			await lint(
				'<menubar><submenu><menuitem>File</menuitem><menulist><menuitem>New</menuitem><menuitem>Open</menuitem><hr><menuitemcheckbox>Auto save</menuitemcheckbox><fieldset><legend>Zoom</legend><menuitemradio defaultchecked>100%</menuitemradio><menuitemradio>200%</menuitemradio></fieldset></menulist></submenu><submenu><menuitem>Edit</menuitem><menulist><menuitem>Copy</menuitem><menuitem disabled>Paste</menuitem></menulist></submenu></menubar>',
			),
		).toStrictEqual([
			EXPERIMENTAL('menubar'),
			EXPERIMENTAL('submenu'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL('menulist'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL('menuitemcheckbox'),
			EXPERIMENTAL('menuitemradio'),
			EXPERIMENTAL_ATTR('defaultchecked'),
			EXPERIMENTAL('menuitemradio'),
			EXPERIMENTAL('submenu'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL('menulist'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL_ATTR('disabled'),
		]);
	});

	test('a menulist invoked by a button, with a menuitem that opens a dialog, is reported only as experimental', async () => {
		expect(
			await lint(
				'<button command="toggle-popover" commandfor="m" type="button">Actions</button><menulist id="m"><menuitem command="show-modal" commandfor="d">Delete</menuitem><menuitem>Rename</menuitem></menulist><dialog id="d"><p>Sure?</p></dialog>',
			),
		).toStrictEqual([
			EXPERIMENTAL('menulist'),
			EXPERIMENTAL('menuitem'),
			EXPERIMENTAL_ATTR('command'),
			EXPERIMENTAL_ATTR('commandfor'),
			EXPERIMENTAL('menuitem'),
		]);
	});
});
