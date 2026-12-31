# FAQ

## Getting started

### I am a beginner. Is it OK to use it?

Absolutely. With VS Code, just install [the extension](https://marketplace.visualstudio.com/items?itemName=markuplint.markuplint-vscode) and open an HTML file. You don't need to know Node.js or the command line. You can also try it on the [Playground](https://playground.markuplint.dev) without installing anything.

### Can I use it with React?

Of course. Markuplint supports React (JSX), Vue, Svelte, Astro, Alpine.js, HTMX, Pug, PHP, and more via official parser plugins. See [Beyond HTML](/docs/guides/beyond-html) for details, or the [React use case](/docs/configuration/usecases/react-project) for a configuration you can copy and paste.

### Is Angular not supported? {#does-it-seem-that-angular-is-not-supported}

We do not have official support for Angular, but a volunteer has created [`markuplint-angular-parser`](https://www.npmjs.com/package/markuplint-angular-parser). Please use this.

### Is VS Code the only editor that is supported?

The officially supported editor is VS Code, but VS Code-based editors such as Cursor, Windsurf, and VSCodium are also expected to work since they support VS Code extensions. For other editors, `@markuplint/language-server` runs Markuplint as a language server that any [LSP](https://microsoft.github.io/language-server-protocol/) client can use. See [Using with AI](/docs/guides/ai#language-server) for the setup of Claude Code and OpenCode, and [the package README](https://github.com/markuplint/markuplint/tree/main/packages/@markuplint/language-server) for Neovim. [The source code for the VS Code extension](https://github.com/markuplint/markuplint/tree/main/vscode) is also available to the public.

## I want to resolve a warning

### Warned at OGP

The Open Graph protocol is a different specification from HTML and is not supported by the standard. Please refer to [a possible configuration to support the protocol](/docs/rules/no-unknown-attr#the-open-graph-protocol).

### Warned by `no-unknown-attr` rule

[`no-unknown-attr`](/docs/rules/no-unknown-attr) warns when an attribute does not exist in the HTML specification. This is common when using frameworks. You can allow specific attributes using the [`allowAttrs`](/docs/rules/no-unknown-attr#setting-allow-attrs-option) option.

For React and Vue, spec plugins prevent warnings on framework-specific attributes. (See: [Why need the spec plugins?](/docs/guides/beyond-html#why-need-the-spec-plugins))

### Warned by `no-unescaped-char` rule

By default, [`no-unescaped-char`](/docs/rules/no-unescaped-char) only flags a literal `<`, which HTML requires you to escape in ordinary text. With the [`strict`](/docs/rules/no-unescaped-char#setting-strict-option) option enabled, it also flags `>`, `"`, and a bare `&`. These are technically valid unescaped, and flagging them may cause false positives with some template engines. In that case, you can [disable the rule](/docs/guides/ignoring-code) for affected areas, or [report the situation as an Issue](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix).

### Warned by `require-accessible-name` rule

You can provide [accessible names](https://w3c.github.io/accname/#dfn-accessible-name) using `aria-label`, but you _SHOULD NOT_ use it as your first solution. The [accessible name computation](https://w3c.github.io/accname/) is complex, and the preferred source depends on the element:

| Element    | Preferred name source | Using `aria-label`         |
| ---------- | --------------------- | -------------------------- |
| `a`        | Content               | Permit (_NOT RECOMMENDED_) |
| `img`      | The `alt` attribute   | Permit (_NOT RECOMMENDED_) |
| `h1`–`h6`  | Content               | Permit (_NOT RECOMMENDED_) |
| `button`   | Content               | Permit (_NOT RECOMMENDED_) |
| `input`    | The `label` element   | Permit (_NOT RECOMMENDED_) |
| `select`   | The `label` element   | Permit (_NOT RECOMMENDED_) |
| `textarea` | The `label` element   | Permit (_NOT RECOMMENDED_) |

### I don't know how to fix the code that gave me the warning

Basically, add the elements and attributes that Markuplint says are required, and remove the ones it says are not allowed. If that affects the styling, fix the styles. HTML has rules about elements and attributes, but no rules about which element you style. Following the rules has many benefits, such as accessibility and compatibility.

You need to know HTML to decide how to fix the code. We recommend looking up the elements and attributes you were warned about, a few at a time. The [HTML Standard](https://html.spec.whatwg.org/multipage/) is the authoritative source, but [MDN's HTML guide](https://developer.mozilla.org/en-US/docs/Learn/HTML) is a good starting point.

### It's not incorrect, but I get a warning

This is likely a bug, but please check the following first:

- Is it a template whose markup is completed by the output of a tag or by another file? See [what can be checked in template languages](/docs/guides/beyond-html#template-languages).
- Does the page of the rule list the case under "What can't be detected" or "Not supported yet"?
- Is the version of your framework in the table of [supported syntaxes](/docs/guides/beyond-html#supported-syntaxes)?

If the case can't be detected or is not supported yet, turn off the rule for that file or element. Otherwise, please [report it to us](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix). See [the support policy](/community/support-policy#bugs-and-unsupported) for how we tell a bug from what is not supported yet.

## I want to know more

### Does Markuplint work as an accessibility checker?

Markuplint checks accessibility issues that can be found statically in the code:

- Whether HTML, SVG, and WAI-ARIA comply with specifications
- Missing accessible names, incorrect ARIA roles, improper landmark structure
- Project-specific rules you configure

Accessibility also involves information architecture, visual design, and content strategy, which static code analysis can't check. We hope that leaving the code to Markuplint gives you more time for the rest.

### What makes it different from HTMLHint and eslint-plugin-jsx-a11y?

The main differences:

- Markuplint checks the parent-child relationships of elements (content models).
- You can choose which elements a rule applies to with CSS selectors, extended pseudo-classes, and regular expressions.
- Markuplint supports more than 17 syntaxes besides HTML and JSX.

[HTMLHint](https://htmlhint.com/) and [eslint-plugin-jsx-a11y](https://github.com/jsx-eslint/eslint-plugin-jsx-a11y) also have features of their own. You can use all of them together.

### Is JSON output supported?

Yes. Use the `--format` option in the CLI:

```shell
markuplint "**/*.html" --format JSON
```

### Can it be used for E2E testing?

Yes. Markuplint is designed mainly for checking components, but it can also lint rendered HTML. It uses its own HTML parser, not a browser's, so you need to pass the HTML as a string. Pass either the HTML string returned by the server or the browser's DOM tree serialized to a string to the [Markuplint API](/docs/api).

### The glob format does not work as expected in the CLI

Some shells expand glob patterns before passing them to the CLI. Always enclose globs in quotation marks:

```shell
# ❌ Shell may expand this before Markuplint sees it
markuplint **/*.html

# ✅ Passed to Markuplint as a string and expanded there
markuplint "**/*.html"
```

### Markuplint cannot load its native code {#the-jsx-parser-cannot-load-its-native-code}

`@markuplint/jsx-parser` and `@markuplint/tagged-template-literal-parser` run native code, and so does `@markuplint/pretenders`, for every scan (`pretenders.scan`, `pretenders.auto`, `pretenders.globalComponents` or `npx @markuplint/pretenders`) and for a pretender that has a `filePath`. A project of Vue, Svelte or Astro needs it too if it uses one of these. Each platform has its own package for it, such as `@markuplint/js-native-linux-x64-gnu`, and the package manager installs the one for your platform as an optional dependency. The error lists the packages that were tried and why each one failed. Up to v5.11, the parsers were written in JavaScript and had no such package.

- If the package is not installed: reinstall the dependencies on the machine that runs Markuplint, including the optional ones (don't use `npm install --omit=optional`). A `node_modules` created on another platform doesn't contain the package. This happens when you copy it into a container or restore it from a CI cache. Debian and Alpine images also count as different platforms, because their C libraries differ. If the package is still missing, your `package-lock.json` may have been written on another platform by npm earlier than 11.3.0 ([npm/cli#4828](https://github.com/npm/cli/issues/4828)). Remove `package-lock.json` and `node_modules`, and install again with a newer npm.
- If you install on one platform and run on another: tell the package manager which platform you run on. Use `npm install --os=linux --cpu=x64 --libc=musl`, or the `supportedArchitectures` setting of [pnpm](https://pnpm.io/settings#supportedarchitectures) and [Yarn](https://yarnpkg.com/configuration/yarnrc#supportedArchitectures).
- If your platform is not supported: native code is available for macOS, Windows and Linux on x64 and arm64. Linux also needs glibc 2.28 or later, or musl. On any other platform, install the WebAssembly build. Use the version shown in the error (the version of `@markuplint/js-native`):

  ```shell npm2yarn
  npm install -D @markuplint/js-native-wasm32@<version>
  ```

  The results are the same, but it is slower. JSX nested hundreds of levels deep is a `parse-error` with both builds, and the WebAssembly build reaches its limit at a shallower depth. When you update `@markuplint/jsx-parser`, `@markuplint/tagged-template-literal-parser` or `@markuplint/pretenders`, update this package to the version of `@markuplint/js-native` too. It is not loaded if the versions differ.

- If you use Deno: allow it to load native code with `--allow-ffi`. You also need a local `node_modules` directory (`"nodeModulesDir": "auto"` in `deno.json`), because [Deno supports native code](https://docs.deno.com/runtime/fundamentals/node/) only there.
- If you use WebContainer (e.g., StackBlitz): it cannot load native code, so the WebAssembly build is downloaded with pnpm on the first run. If the download fails, install `@markuplint/js-native-wasm32` in the project as described above.
- If your editor still shows the error after the installation: the language server keeps using the previous result until it restarts. In VS Code, run the command "Markuplint: Restart Language Server".

## I found a bug

Thank you for using Markuplint. First, you can [disable the rule](/docs/guides/ignoring-code#disable-by-selector) that's causing the issue right away. If the problem only affects certain elements, use a selector to disable the rule just for them. The rest of your code is still checked.

Then please [create an issue](https://github.com/markuplint/markuplint/issues/new?assignees=%40YusukeHirao&labels=Bug&template=bug_report.md&title=Fix) to let us know. If you aren't sure whether it is a bug, create the issue all the same, and we will sort it out. You can also reach out on [X (Twitter)](https://x.com/markuplint). We also look for posts that mention "Markuplint".

## Something I use is not supported {#not-supported-yet}

If an existing feature doesn't handle a syntax, a version, a selector, a platform or a proposed specification that you use, look for it in [the Issues of what is not supported yet](https://github.com/markuplint/markuplint/issues?q=is%3Aissue+is%3Aopen+label%3AUnsupported). If you find it, add a 👍 or tell us about your case there. If not, please [create an Issue](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md). For a new rule or option, [request a feature](https://github.com/markuplint/markuplint/issues/new?template=feature.md) instead.

What isn't supported yet is not a bug. [The support policy](/community/support-policy#bugs-and-unsupported) explains the difference.
