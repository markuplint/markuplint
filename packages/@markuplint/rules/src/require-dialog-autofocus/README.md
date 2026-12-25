---
id: require-dialog-autofocus
description: Requires a dialog shown via the show-modal command to contain an element with the autofocus attribute
---

# `require-dialog-autofocus`

Requires a `<dialog>` element shown via the `show-modal` command to contain a descendant (or itself) with the `autofocus` attribute.

When a modal dialog is shown via [`showModal()`](https://html.spec.whatwg.org/multipage/interactive-elements.html#dom-dialog-showmodal), the browser runs the [dialog focusing steps](https://html.spec.whatwg.org/multipage/interactive-elements.html#dialog-focusing-steps). Without `autofocus`, focus moves to the first focusable descendant, or to the `<dialog>` element itself if there is none. This works, but it is not ideal for accessibility: screen reader users may miss the dialog content, and keyboard users may need extra tab presses to reach interactive elements.

> Authors should use the autofocus attribute on the descendant element of the dialog that the user is expected to immediately interact with after the dialog opens.

Cite: [HTML Living Standard: The dialog element](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element)

This rule uses the [Invoker Commands API](https://open-ui.org/components/invokers.explainer/) to detect modal dialogs statically. A `<dialog>` element is treated as a modal when a `<button>` with `command="show-modal"` refers to it with `commandfor`.

> [!WARNING]
> The default severity is `warning` because the HTML specification recommends (`should`) but does not require (`must`) `autofocus`. Without `autofocus`, the dialog focusing steps still move focus to the first focusable descendant or to the dialog element.

> [!NOTE]
> This rule depends on the [Invoker Commands API](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API) (`command`/`commandfor` attributes). If your project doesn't use this API (e.g., you open dialogs via `dialog.showModal()` in JavaScript), this rule reports nothing. The Invoker Commands API reached [Baseline support](https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API) in early 2026.

A `<dialog>` with unknown content is not checked, because the content may include an element with `autofocus`. Unknown content is an expression such as `{children}` or a component without a matching [pretender](/docs/guides/beyond-html#pretenders). For a `<dialog>` that a component itself renders, it is also an element whose content the pretender doesn't declare. An `autofocus` that a component renders in the `<dialog>` counts.

## Rule details

❌ Examples of **incorrect** code for this rule

```html
<button command="show-modal" commandfor="my-dialog">Open</button>
<dialog id="my-dialog">
  <p>This dialog has no autofocus element.</p>
  <button command="close" commandfor="my-dialog">Close</button>
</dialog>
```

✅ Examples of **correct** code for this rule

```html
<!-- autofocus on an input descendant -->
<button command="show-modal" commandfor="my-dialog">Open</button>
<dialog id="my-dialog">
  <input type="text" autofocus />
  <button command="close" commandfor="my-dialog">Close</button>
</dialog>
```

```html
<!-- autofocus on a button descendant -->
<button command="show-modal" commandfor="my-dialog">Open</button>
<dialog id="my-dialog">
  <button autofocus command="close" commandfor="my-dialog">Close</button>
</dialog>
```

```html
<!-- autofocus on the dialog itself -->
<button command="show-modal" commandfor="my-dialog">Open</button>
<dialog id="my-dialog" autofocus>
  <p>Content without interactive elements.</p>
</dialog>
```

## Scope

This rule only checks `<dialog>` elements that are referenced by a `<button>` with `command="show-modal"`. It doesn't check other `command` values (e.g., `close`, `toggle-popover`).

Dialogs that are opened via `showModal()` in JavaScript and dialogs without a declarative trigger are not checked. **If your project does not use the Invoker Commands API, this rule reports nothing.**

Non-dialog elements referenced by `commandfor` are not checked either. The `command` value is compared case-insensitively, per the HTML specification.

## Known limitations

- Dialogs opened via `dialog.showModal()` in JavaScript without the Invoker Commands API can't be detected by static analysis.
- An `autofocus` that JavaScript adds dynamically (e.g., `element.setAttribute('autofocus', '')`) can't be detected.
- This rule only checks whether `autofocus` exists. It doesn't check whether it is on the most appropriate element. For guidance on where to place initial focus, see the [WAI-ARIA APG: Modal Dialog Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

## See also

- [Issue #689](https://github.com/markuplint/markuplint/issues/689)
- [HTML Living Standard: The dialog element](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element)
- [HTML Living Standard: Dialog focusing steps](https://html.spec.whatwg.org/multipage/interactive-elements.html#dialog-focusing-steps)
- [WAI-ARIA APG: Modal Dialog Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- [Invoker Commands API Explainer](https://open-ui.org/components/invokers.explainer/)
- [MDN: autofocus](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/autofocus)
