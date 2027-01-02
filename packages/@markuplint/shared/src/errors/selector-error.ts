/**
 * Error thrown when a CSS selector string is the fault of the user's configuration: it cannot be
 * parsed, the grammar of Selectors does not allow it (`.a,`, `p >`, `div*`), it uses syntax the selector engine
 * does not support (a nesting selector, the column combinator, a namespace prefix or a pseudo-class it
 * does not know), or an extended pseudo-class
 * (`:model()`, `:aria()`, `:role()`, `:display-size()`, `:allowed-in-body`,
 * `:ml-blank-attr()`) has an argument it does not accept.
 *
 * It is thrown when the selector is created, not when it meets an element.
 */
export class InvalidSelectorError extends Error {
	name = 'InvalidSelectorError';

	/**
	 * The text that caused this error: the selector (the item, for one of a list), or the pseudo-class itself
	 * (`:aria(foo)`) when its argument is not accepted.
	 */
	selector: string;

	/**
	 * @param selector - The text that caused this error (see {@link InvalidSelectorError.selector})
	 * @param message - An optional custom error message
	 */
	constructor(selector: string, message?: string) {
		super(message ?? `Invalid selector: "${selector}"`);
		this.selector = selector;
	}
}
