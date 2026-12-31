# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Documentation Policy (JSDoc-first)

Repository markdown must not contain WHAT or HOW that is derivable by reading code. WHY and non-derivable constraints (spec citations, invariants, intended contracts, what is not supported yet) live in JSDoc at the closest code; architecture-level WHY lives in module-level JSDoc at the owning package's entry point. Do not create new `ARCHITECTURE.md` or `docs/*.md` files. See the [doc skill](.claude/skills/doc/SKILL.md) for the full policy and its exemptions (rule READMEs are website source; package READMEs are npm-facing; JSDoc on public API symbols may contain WHAT for IDE users).

Intentional decisions that look like mistakes (full WHY at the JSDoc cited):

- Every `catch` must guard with `isFatalError()` first; some catches are deliberately guard-less — see module JSDoc in `packages/@markuplint/shared/src/errors/index.ts`
- Error classes are defined in `@markuplint/shared` but re-exported from domain packages — same JSDoc

# Skills & Rules

Prefer this repo's skills over doing a task manually — Claude Code surfaces them automatically by description, so check for a matching one first.

Path-scoped constraints live next to the code they govern: package-level `CLAUDE.md` files (e.g. `packages/@markuplint/rules/`, `packages/@markuplint/html-spec/`, `tests/external/`) and cross-package rules in `.claude/rules/`. Everywhere else, read the code and its JSDoc.

The root `skills/` directory is not for this repository's development — it contains end-user skills distributed via `npx skills add markuplint/markuplint@<name>` and documented at `website/docs/guides/ai.md`.

# Branch Topology

Two major lines are developed in parallel:

| Branch | Line | Role                                                                                                          |
| ------ | ---- | ------------------------------------------------------------------------------------------------------------- |
| `main` | —    | Released stable. Releases of the stable line are cut here, never from `dev`.                                  |
| `dev`  | v5   | `stable`: the current stable major.                                                                           |
| `v6`   | v6   | `experimental`: the next major. Its core is in Rust: `@markuplint/core` and the crates that it is built from. |
| `v4`   | v4   | `lts`: the previous major; vulnerability fixes only, released from `v4` itself.                               |

What each role receives (dependency updates, release reminders) and how the roles rotate when a new major is released: module JSDoc of `scripts/release-lines/lines.ts`, the single definition of the lines; `consistency.spec.ts` beside it fails when a configuration that names a branch disagrees with it. The rotation itself is the `major-rotation` skill.

- Merges go `dev` → `v6` only; `v6` is never merged into `dev`.
- `Fixes #N` closes the issue only when the PR merges into the default branch (`dev`). After a PR into `v6` merges, check each linked issue with `gh issue view <n> --json state` and close the open ones by hand with `gh issue close <n> --reason completed`. Add `--comment "Fixed by #<PR> (merged into v6)."` only when someone other than the maintainer filed the issue — the same condition the `merged` skill applies to its post-merge report. A v6 PR is not done until its issues are closed.
- Tell a checkout's line by `packages/@markuplint/core/package.json`, which only `v6` has (`.commitlintrc.js` does). `crates/` is on both lines.
- The lines have diverged in which linters run, what the test gate covers, and which packages exist. Read the current branch's `package.json` before stating any of these; a fact from the other branch is not evidence.
- Guidance that applies to both lines lives in a shared file, worded with its condition explicit so it stays true on both. Guidance for one line lives in a file only that line has (`crates/markuplint-rules/CLAUDE.md` on `v6`). Divergent copies of the same paragraph conflict on every `dev` → `v6` merge, so do not create them.

# Verification Commands

### Test

- Full test: `yarn test` (no arguments), which type-checks the specs (`yarn test:types`) before running them. Vitest itself does not type-check a `*.spec.ts` (its `--typecheck` covers only `*.spec-d.ts`, of which there are none) and the package builds exclude specs, so `yarn test:types` is the only gate for a type error in a spec. It reads the built `lib/*.d.ts` of the packages the specs import: run `yarn build` first (without it `tsc` reports a wall of unrelated TS2307 "cannot find module" errors)
- Single file/directory: `npx vitest run <path>` — this does not type-check; only `yarn test` / `yarn test:types` do, and `tsc` runs over every spec at once
- Specs a change can affect: `yarn test:affected` (build first, and commit: it diffs the commits against `--base`, `origin/dev` by default and `origin/v6` on the v6 line). This is what a pull request runs in CI, which splits it in three when it is every spec; the reasoning, and what makes it run everything, are in the module JSDoc of `scripts/affected-tests/classify.ts`. It is also what to run locally before a push, instead of the full test: step 4 of the `pr` skill
- Do not use `npx lerna run test`, `yarn test --scope @markuplint/*`, or other variants
- Do not use `npx tsc --noEmit` against the root `tsconfig.json` — it does not work in this monorepo (no root `include`; `composite` conflicts with `--noEmit` in build mode). The spec check goes through `yarn test:types`, whose `tsconfig.spec.json` sets its own `include` and `noEmit`
- `yarn test` covers the TypeScript workspace only; `crates/` has a separate gate in `crates/CLAUDE.md`
- A pull request runs the specs a change can affect on Linux / Node.js 26 (in three shards when that is all of them), so a green pull request says nothing of Node.js 24, macOS and Windows (`vitest.cross-os.config.ts`), Bun, Deno, the package-manager sandboxes (`isolated-env` and `consumer`) or the Docker image build (a pull request into `dev` builds it only when it changes the image itself, such as the `Dockerfile`; the merge queue, and a pull request into a branch without one, also when a change touches what is installed and built in it, such as `yarn.lock`: `scripts/ci-gate/changes.ts`), nor of the VS Code extension unless the change touches it or the language server (the merge queue tests it for a change to any package: the same file), and neither does a green local `yarn test`: `.github/workflows/nightly.yml` runs them daily on `dev` and opens an Issue when it fails. For a change to `crates/` or the packages of the native code, `js-native.yml` runs that code by itself on Linux x64 and as WebAssembly in the pull request, and on the other platforms in the merge queue (it runs on macOS on arm64 only after the merge). The merge queue, which every merge into `dev` goes through (a repository admin can bypass it), runs the whole suite on Linux / Node.js 26
- A failure on the 10 s `testTimeout` (`vitest.config.ts`) is not evidence by itself: the CLI specs spawn processes, and the first run after `yarn install` / `yarn build` loads the Vue / Svelte / Astro scanners cold, so a loaded machine pushes them past the limit. Check `uptime`, re-run the failed spec alone, and confirm the change is on that spec's code path before concluding anything. Still suspect the current change first; load is the explanation only once the isolated re-run passes

### Lint

- Check only: `yarn lint-check` (no arguments). Auto-fix: `yarn lint` (no arguments), which also runs actionlint over workflow files
- Which linters these run is defined by `package.json` `scripts.lint` and differs between branches. Do not run linters individually (`npx oxlint ...`) — the root scripts are the only way to run the full set

### Build

- Full build: `yarn build` (no arguments)
- Single package: `yarn build --scope @markuplint/<package>`
- Native code of `@markuplint/js-native`: `yarn build:js-native`, which needs Rust. `yarn build` does not run it, and without it every spec that reads JSX or tagged template literals, or scans components, fails with `markuplint cannot load its native code`. Run it once in each checkout, and again after a change to `crates/` (a merge included)

# Rule Test ID Convention

Every behavior test of a rule (a `test()` of a spec under `packages/@markuplint/rules/src/<rule-name>/` that goes through the testing API) has a `[rule-name-NNN]` prefix, unique within the rule; no other test has one. See [`packages/@markuplint/rules/CLAUDE.md`](packages/@markuplint/rules/CLAUDE.md) for the full convention.

# Branch & Worktree Policy

Direct commits to `dev` and `v6` are rejected by the husky pre-commit hook; all work happens on a topic branch. `main` and the prerelease branches are unguarded because `lerna version` writes its release commit there — that is not a licence to commit to them by hand.

Except while the `release` skill runs, the main working directory stays on `dev`: do not `git checkout` / `git switch` / create a branch there. Branch work happens in a Claude Code–managed worktree (`claude --worktree` / the harness worktree feature), not one created by hand. The one standing exception is `.worktree/v6`, a long-lived worktree on `v6`; leave it in place and do not commit to it directly. The `release` skill runs in the main checkout, which must have the release branch (`main` or a prerelease branch) checked out for `yarn release`.

The harness cuts a new worktree from the default branch (`dev`). For v6 work, re-point it first — `git fetch origin v6`, then `git reset --hard origin/v6` — and open the PR against `v6`.

### Working in a worktree

- A fresh worktree has no `node_modules`. Run `yarn install`, then build with the workspace root pinned:

  ```bash
  NX_WORKSPACE_ROOT_PATH=<worktree-absolute-path> yarn build
  ```

  Then `yarn build:js-native` (see Build above).

  A plain `yarn build` from a worktree nested inside the main checkout resolves the Nx workspace root to the main checkout: it reports success while `packages/*/lib/` stays empty in the worktree.

- A branch that has `packages/@markuplint/core/package.json` needs more than `yarn install` (submodules, a native addon): follow its `crates/CLAUDE.md` before building.
- Husky hooks run in worktrees once `yarn install` has run (`core.hooksPath` is relative; the install recreates `.husky/_`). Exception: `git commit --amend` during an interactive rebase can fail hook resolution — only then is `--no-verify` acceptable, followed by a manual `yarn lint`.
- Run `cd` standalone (not `cd dir && cmd`), do not chain commands with `&&`, and do not use `git -C <path>` — each command is separate so permission prompts stay per-command.
- Bring a topic branch up to date with `git fetch origin <base>` then `git merge origin/<base>`. Never rebase: `git commit --amend` inside a rebase breaks husky's hook resolution in a worktree, and merge keeps the branch's history reviewable as-is.

# Pull Requests & Issues

- Reviewing an external contributor's PR: sort every finding into "must be fixed before merge" or "not asked for in this PR" (then do not comment on it) before presenting the review. A "non-blocking, but…" remark hands the decision to the contributor and the owner both. A pre-existing problem outside the PR's scope goes into a separate issue, not into the review.
- **Decision criteria.** Two things decide whether a change, a fix or a review finding is adopted: what a linter should be — the behavior the HTML, ARIA and other specs require — and accuracy — fewer false positives and fewer misses. For a change that is not lint behavior (tooling, docs, CI, skills), the criteria are correctness against the stated intent and consistency with the code. Implementation cost, diff size, the number of affected cases and "minor" are not criteria, and never a reason to skip, defer or ask.
- What the criteria decide is done without asking. A question is for what they do not decide and for a write outside the repository; the `impl` skill names the kinds. Claude does not decide to carry over, skip or leave something as is: those exist only as the user's answers to such a question, and a response, PR body or commit that says "later", "separate PR" or "intentionally unchanged" can point at the question and the answer.
- **A bug, or not supported yet.** A wrong result inside the published supported range is a bug, and one outside it is not supported yet: `website/community/support-policy.mdx` defines the range, and "The kind of an issue" in the `create-issue` skill gives the order of judgement. What is a limitation is the owner's decision: a defect that Claude finds is not written down as one without asking.
- A review finding is fixed, or put to the user with the evidence. "False positive", "pre-existing" and "as intended" are claims made to the user, never a way to close a finding alone.
- Exception to the three items above: in a multi-PR run of the `auto-impl` skill, whose invocation is the owner's approval of the pushes, PRs and issues it creates, Claude decides those questions itself by the criteria, except that a defect is never written down as a limitation: it is filed as a `Bug`. Each decision is recorded as a `claude:` state in the plan file and in the PR body's `## Decided without the owner`, so the owner reviews it before merging.

# Security

### Sensitive information

- Do not read, edit, or commit `.env`-like or otherwise gitignored credential files
- Before committing, scan `git diff --staged` for secrets (API keys, tokens, passwords)
- Sample values follow reserved conventions: domains from RFC 2606/6761 (`example.com`, `*.example`, `*.test`), IPs from TEST-NET ranges — not real unrelated domains or plausible made-up ones

### Supply chain

- `yarn dlx` is not used — it executes remote code without a lockfile
- `npx` is acceptable only for packages already installed in `node_modules` (e.g. `npx vitest` on a developer machine; a workflow starts Vitest through `yarn vitest`, which `packages/@markuplint/test-tools/src/workflow-vitest-invocation.spec.ts` holds it to); never for a package that would be fetched from the registry
- Version specifiers when adding dependencies: third-party `dependencies` of a published package take a caret range (`yarn add foo@^1.2.3`); `devDependencies`, private packages, and `@markuplint/*` siblings pin exact versions. An exact pin in a published package does not reach its dependencies' own dependencies, and it blocks consumers from taking upstream fixes until we release again. Supply-chain defence for what consumers install rests with their lockfile and package manager; this repo relies on `yarn.lock`, `npmMinimalAgeGate`, and Renovate's `minimumReleaseAge`
  - Exceptions in published `dependencies`: a package that ships breaking API changes in minor releases takes a tilde range; packages that must resolve to the same version as each other pin exact. The exceptions are enumerated, and the policy enforced, in `packages/@markuplint/test-tools/src/dependency-ranges.spec.ts` — add a new exception there
  - A sibling that a package loads only when a configuration needs it (`@markuplint/pretenders` and the parsers it reads), or on a platform without native code (`@markuplint/js-native-wasm32`), is not a dependency: npm, Yarn and pnpm install `dependencies` and `optionalDependencies` by default. It is an optional `peerDependencies` entry (`peerDependenciesMeta`), as a caret range of the sibling's major rather than an exact pin, because `lerna version` rewrites a peer only when it uses the `workspace:` protocol and an exact one would be left behind at the next release; the monorepo's own tests take the exact `devDependencies` pin, which `lerna version` does rewrite. Enforced by `packages/@markuplint/test-tools/src/peer-dependencies.spec.ts`; what installing `markuplint` brings is guarded by `install-closure.spec.ts` in the same directory
- A package that the published code loads is in the `dependencies` or the peers of the package that loads it, one loaded by a name in a string (`import(name)`) included. In this repository every package is in reach, so a missing entry shows only in a project with a strict layout (Yarn with `nodeLinker: pnp` or `pnpm`). Enforced by `packages/@markuplint/test-tools/src/loaded-packages.spec.ts`, and tried by the nightly tests in projects with such a layout (`scripts/consumer/index.ts`)
- Dependency install scripts are opt-in: `enableScripts: false` in `.yarnrc.yml`, and every dependency that has one is listed by name under `dependenciesMeta` in its project's `package.json` (the root workspace, or `website/` — a separate Yarn project that inherits the same `.yarnrc.yml`) with `built: true` to run it or `built: false` to skip it on purpose. `packages/@markuplint/test-tools/src/install-scripts.spec.ts` fails when an installed package with an install script has no entry or an entry has gone stale — add or remove the entry there; do not flip the setting
- Check a new package's trustworthiness first; do not hand-edit `yarn.lock`
- Renovate updates every line in `scripts/release-lines/lines.ts`; which updates automerge and which wait for the owner, per role, is in that file's module JSDoc, and the reason for each rule is its `description` in `.github/renovate.json`. Renovate reads the configuration from `dev` only, and a merged change shows on the Dependency Dashboard issue only after Renovate's next run there
