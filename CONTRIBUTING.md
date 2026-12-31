# Contributing

Thank you for your interest in contributing.

You can:

- [Report a bug](https://github.com/markuplint/markuplint/issues/new?template=bug_report.md).
- [Tell us what is not supported yet](https://github.com/markuplint/markuplint/issues/new?template=unsupported.md): a syntax, a version, a selector, a platform or a proposed specification that an existing feature doesn't handle. See [how we tell it from a bug](https://markuplint.dev/community/support-policy#bugs-and-unsupported).
- Update [schemas](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src) to follow changes in the W3C/WHATWG specs.
- [Request or propose a new feature](https://github.com/markuplint/markuplint/issues/new?template=feature.md).
- Improve APIs and CLIs.
- Review the design of the linting against the specs.
- Improve the documentation and [the website](https://markuplint.dev/).
- Redesign and improve DevOps.
- Improve [testing](https://github.com/markuplint/markuplint/actions?query=workflow%3ATest) and [coverage](https://coveralls.io/github/markuplint/markuplint?branch=main).
- Create and develop plugins.

We want every developer to be able to write better markup in a way that fits their own project. Those projects are diverse, so we need your ideas and your contributions.

## Before you open a pull request

Pull requests that do not meet the conditions below may be closed without review. Opening many pull requests across many repositories in a short time is treated as spam, and those pull requests are closed regardless of their content.

### Which issues accept a pull request

Open a pull request only for an issue that has the `Pull Request Wanted` label.

Other issues are usually being worked on by a maintainer already, and a pull request for them duplicates that work. If there is no issue for your change, open one first. The only exception is a change that does not alter behavior, such as a typo fix.

### What the pull request body must contain

1. The issue: `Fixes #N`. For a change with no issue (the typo-fix exception above), say that the change does not alter behavior.
2. The cause: why the problem happened, in your own words. A description of what the diff changes is not a cause.
3. Verification: how you reproduced the problem before the change, and which tests you ran after it.
4. AI assistance: whether you used AI tools. If you did, write what you used them for (code, tests, the description) and what review you had them do on the change. Write "None" if you did not.

### Using AI tools

You may use AI tools, but you are still responsible for the change. You must understand every line of it and be able to answer review questions in your own words. A pull request whose author cannot explain the change will be closed.

## Code contribution

You need:

- Node.js v24 or later (the exact version is pinned in `.mise.toml`; install [mise](https://mise.jdx.dev/) and run `mise install` to match it)
- Rust, the current stable version (install [rustup](https://rustup.rs/)). The parsers of JSX and of tagged template literals are written in Rust, and the tests run the version that you built
- Yarn 4.x (pinned in both `.mise.toml` and `package.json#packageManager`. Update them together, because CI takes the Yarn version of the sandbox from the latter)

If you only want to run the markuplint of your clone, you can use Docker instead of installing these tools. The [Dockerfile](https://github.com/markuplint/markuplint/blob/dev/Dockerfile) builds the CLI as an image.

After you write code:

- Format and lint it with `yarn lint`.
- Check that `yarn build` succeeds. The native code has its own command, `yarn build:js-native`. Run it before the first test, and again whenever something in `crates/` changes.
- Test it with `yarn test`, which also type-checks the spec files. CI tests a pull request on Linux and Node.js 26 only. If you changed the native code, that code is tested on Linux x64 and as WebAssembly on the pull request, and on the other platforms in the merge queue (it runs on macOS on arm64 only after the merge). macOS, Windows, Node.js 24, Bun, Deno and the package-manager sandboxes are tested on `dev` once a day by `.github/workflows/nightly.yml`, so check them yourself if your change affects them. The Docker image is built on the pull request if you changed the image itself (such as the `Dockerfile`), and in the merge queue (on the pull request if it is against `v6`) if you changed what is installed and built in it (such as `yarn.lock`). With any other change, it is built on `dev` once a day.
- Push your topic branch and open a pull request against `dev` (against `v6` when the issue has only the `v6` label) with the body described in [What the pull request body must contain](#what-the-pull-request-body-must-contain). Reviewers are assigned automatically.

### nu-validator compatibility benchmark

`tests/external/` has a benchmark that compares markuplint with
[Nu Html Checker](https://validator.github.io/validator/). You run it locally;
CI does not run it. See [`tests/external/CLAUDE.md`](https://github.com/markuplint/markuplint/blob/dev/tests/external/CLAUDE.md)
for the setup, the commands, and how to use Docker and `excluded-ids.json`.

## Publishing the VS Code extension

The npm packages are published automatically from CI (npm trusted publisher).
The VS Code extension is published **manually**, after the core packages
are on npm. See [`vscode/CLAUDE.md`](https://github.com/markuplint/markuplint/blob/dev/vscode/CLAUDE.md#release-policy-mandatory)
for why stable and prerelease versions are distributed through different
channels.

### Publisher

The extension is published under the `markuplint` publisher
(Marketplace ID: `markuplint.markuplint-vscode`).

The legacy `yusukehirao.vscode-markuplint` listing was deleted from the
Marketplace at the v5.0.0 release (see `vscode/CLAUDE.md` for why it could
not simply be left deprecated).

`yarn vscode:login` runs `vsce login markuplint`, so the Azure DevOps
Personal Access Token you authenticate with must have rights on the
`markuplint` publisher.

### Versioning

All packages, including the VS Code extension, share a single version
because Lerna runs in fixed mode. The extension version
always matches the core version (e.g. `5.0.0`, `5.0.0-rc.4`).

### Workflow

Only stable versions (`X.Y.Z` without a prerelease suffix) are published
to the Marketplace.

1. Wait for the core packages to be published to npm by CI
2. Pull the release tag locally (`git pull --tags`)
3. (First time only) `yarn vscode:login` to authenticate with Marketplace
4. Run `yarn vscode:release`

`yarn vscode:package` creates a local `.vsix` without publishing it. Use it to
try the extension before you publish.

`vscode/scripts/install.mjs` accepts two modes: `package` and `release`.

### Reference

- [@vscode/vsce](https://github.com/microsoft/vscode-vsce)
