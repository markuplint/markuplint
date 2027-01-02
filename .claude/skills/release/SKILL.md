---
name: release
metadata:
  internal: true
description: >
  Release markuplint — branch promotion, version bump (lerna fixed mode), tag
  push, publish workflow monitoring, npm-state verification, GitHub Release
  notes, and X post drafting. Use when asked to release, publish, or cut a new
  version.
disable-model-invocation: true
---

# Preconditions

- **Fixed versioning**: all packages share one version (`lerna.json` `version`).
- **The release branch is not the development branch.** See [Branch model](#branch-model) — getting this wrong is the single most common mistake in this repository.
- Pushing a `v*` tag triggers `.github/workflows/publish.yml`, which runs `lerna publish from-package` (it publishes only the packages whose version is not on the registry) with a dist-tag derived from the `lerna.json` version (`-alpha.*` → `alpha`, `-beta.*` → `beta`, `-rc.*` → `rc`) via npm OIDC Trusted Publishing. A stable version goes to `latest`, unless its major is below the major currently on `latest` (`npm view markuplint@latest version`): then it goes to `v<major>`, so a maintenance release never moves `latest` back. The workflow can also be started by hand on `main` (`workflow_dispatch`); see [step 10](#10-failure-handling).
- **Publishing cannot be undone.** Confirm with the user at each gate.
- **Run this in the user's main checkout, not in a worktree.** The worktree rule in the root `CLAUDE.md` is for topic-branch work; a release needs `main` checked out where the user runs `yarn release`, and a worktree holding `main` blocks the main checkout from switching to it. If this skill is invoked from a worktree session, stop before any checkout or merge and hand the steps to the user for the main checkout.
  - The exception is a maintenance release (see [Branch model](#branch-model)): it is cut on the line's own branch, so a worktree checked out on that branch works and keeps the main checkout on `dev`. In a worktree, `yarn release` needs the same prefix as `yarn build` — `NX_WORKSPACE_ROOT_PATH=<worktree-absolute-path> yarn release` — otherwise Lerna resolves the Nx workspace root to the main checkout and dies in `git diff --name-only <tag> -- ../../../packages/...` with "is outside repository".
- The VS Code extension ships separately (`yarn vscode:package` to verify the VSIX build locally, then `yarn vscode:release`) and is out of scope here.

# Branch model

| Release type | Cut from | How work gets there |
| --- | --- | --- |
| **Stable** (`X.Y.Z`) | `main` | Merge `dev` (or the prerelease branch) into `main` first, then run `yarn release` on `main` |
| **Prerelease** (`-rc.N` / `-beta.N` / `-alpha.N`) | A dedicated branch, e.g. `v5-rc`, `v5-alpha` | Branch off **the line being released**, run `yarn release:rc` there, then merge that branch back into that line |
| **Maintenance** (`4.x.y`, a patch of the `lts` line) | `v4` itself | Run `yarn release` on `v4`; `.husky/pre-commit` guards only the `stable` and `experimental` branches (`dev`, `v6`), and `publish.yml` publishes it under the `v4` dist-tag. Nothing is merged back: `v4` is never merged into another line |
| Development | `dev` (v5, `stable`), `v6` (next major, `experimental`) | — never released from directly |

Which branch carries which major in which role is defined in `scripts/release-lines/lines.ts`. `.github/workflows/release-reminder.yml` opens an Issue for an `lts` or `stable` line once a change that reaches npm users has waited three days unreleased on its branch; the Issue lists the changed packages and the vulnerability fixes, and closes by itself after the release.

Verify the claim rather than trusting this table if anything looks off:

```bash
git log --oneline main --grep="chore(release)"   # stable releases live on main
git log --oneline v5-rc --grep="chore(release)"  # rc.0–rc.4 live on v5-rc
```

Three consequences that matter:

- **`main` looking "stale" is normal.** It carries the last released version until the next release. Merging into `main` *is* the release act, not a chore someone forgot.
- **Never run `yarn release` on `dev`.** `.husky/pre-commit` rejects every commit on `dev`, and Lerna only passes `--no-verify` when `commitHooks` is `false` (it defaults to `true`), so the version commit is refused. `main` and the prerelease branches are not guarded.
- **Prereleases are rare** — the v5 cycle is the only one so far. Keep using a dedicated branch for them; the v6 line will need the same, cut from `v6` (not from `dev`).

## Releasing while two lines are live

`dev` (v5, the shipped major) and `v6` (the next major) are developed in parallel. Every one of the following is an open decision — **treat a request to release anything from the v6 line as blocked until the user has decided each point explicitly**, and say so rather than improvising:

- **`publish.yml` does not build the native addon of `@markuplint/core`.** It builds that of `@markuplint/js-native` only (`js-native.yml`) and runs `yarn build`, and `@markuplint/core` has no `build` script — only `build:napi` / `build:napi:debug` — so `lerna publish from-package` would ship `@markuplint/core` without its `*.node` binary, and no per-platform packages at all. Publishing cannot be undone, so a v6 publish is blocked until `publish.yml` cross-builds napi.
- **The version namespace is shared.** `lerna.json` is at the same version on both branches and versioning is fixed-mode, so both lines derive their next version from conventional commits into the same `v*` tag namespace and the same CHANGELOG lineage. The v6 line cannot rely on automatic derivation to reach `6.0.0`; the target version is a decision, not an inference — the automatic derivation in step 4 applies to the v5 line only.
- **dist-tags are a single slot per name.** The tag comes from the version string alone (`-alpha.*` → `alpha`, and so on), so a v6 prerelease and a v5 prerelease using the same suffix overwrite each other's tag. Run `npm dist-tag ls markuplint` before any prerelease and confirm which line owns which tag.
- **Merging `v6` into `main` retires the v5 line in one step.** Per [What the `main` merge switches over](#what-the-main-merge-switches-over), that merge flips the production docs, the JSON Schema `$ref` URLs, and VS Code completion to v6 for every existing v5 user simultaneously. There is no staged path. Do not merge `v6` into `main` for a prerelease — use a dedicated prerelease branch, which leaves `main` alone.

## What the `main` merge switches over

For a stable release, merging into `main` flips four user-facing surfaces at once. There is no way to stage them separately, so treat the merge as the point of no return:

| Surface | Wiring |
| --- | --- |
| npm packages | the `v*` tag push fires `publish.yml` |
| markuplint.dev (production docs) | `website/config.js` — no `NEXT_VERSION` ⇒ production URL, editUrl `main` |
| JSON Schema | `config.schema.json` and every rule `schema.json` `$ref` a `raw.githubusercontent.com/.../main/...` URL |
| VS Code completion | `vscode/package.json` — `markuplint.defaultConfig` `$ref` and `jsonValidation[0].url` point at that same schema |

Website changes therefore reach production in the same step. Confirm with the user that the website is in a shippable state before merging.

A stable release of a new major (merging the `experimental` line into `main`) also rotates every line one role down: the `lts` line ends, the old `stable` line becomes `lts`, and Renovate, the workflows, the commit guard, the labels, the commitlint rule and the support policy all have to follow. That is the `major-rotation` skill; run it as part of that release, not afterwards.

# Steps

## 1. Determine the release type and target branch

Ask the user only for the release channel (stable / rc / beta / alpha) if it is not already clear — the semver bump is derived, see step 4 — then pick the branch from [Branch model](#branch-model). Everything below writes `<release-branch>` for that branch.

`git status` must be clean. Anything dirty: report and wait for instructions.

```bash
git fetch origin
git checkout <release-branch>
git pull origin <release-branch>
```

For a **stable** release, merge the source branch in first and let the user review the diff before continuing:

```bash
git merge origin/dev          # or the prerelease branch, e.g. origin/v5-rc
```

For a **prerelease**, create the branch from the line being released if it does not exist yet — `git checkout -b v5-rc origin/dev` for the v5 line, `git checkout -b v6-alpha origin/v6` for the next major. Cutting a v6 prerelease from `dev` silently drops everything the v6 line adds.

## 2. Unmerged PRs

```bash
gh pr list --base <source-branch> --state open
```

`<source-branch>` is the development branch the release draws from — `dev` for the v5 line, `v6` for the next major. Present anything that looks release-relevant; confirm whether to continue. (PRs target the development branch, not the release branch.)

## 3. Pre-checks

`yarn lint-check`, `yarn build`, `yarn test` must all pass **in this session, on the release branch after the merge**. This is the only real gate:

- On a release branch with a `crates/` directory, `yarn test` is not the whole gate: add `cargo fmt --check`, `cargo clippy --locked -- -D warnings`, and `cargo test --locked` in `crates/` (what `.github/workflows/rust.yml` enforces). Run `yarn build:js-native` before `yarn test`: the tests run what was built last. On a release branch that has `packages/@markuplint/core`, also confirm that it was built with `yarn build:napi` — `yarn build` alone does not produce the addon.
- The nightly tests (`.github/workflows/nightly.yml`, which says what each job runs) cover what `yarn test` here does not: Node.js 24, macOS and Windows, Bun, Deno, the package-manager sandboxes, the native code on every platform that it is published for, and the Docker image build. The push run of `test.yml` only builds, so it proves nothing. The evidence for `dev` is a green nightly run on its head: `gh run list --workflow=nightly.yml --branch dev --status success --limit 1 --json headSha,url`, the newest run that passed, with `headSha` equal to `git rev-parse origin/dev` (a run that was skipped because `dev` had not moved is green only after a run that passed on that commit, so it says the same). Any other answer (another commit, no run, only failed or cancelled runs) is no evidence. A run that is still going: wait for it with `gh run watch <id> --exit-status`.
- When there is no such run, start one on that commit with `gh workflow run nightly.yml --ref dev -f force=true`, wait a few seconds, and take the run that was created after you started it (`gh run list --workflow=nightly.yml --branch dev --event workflow_dispatch --limit 1 --json databaseId,createdAt`: a run of another branch may go at the same time, and the new run may not be listed yet, so compare `createdAt`), then `gh run watch <id> --exit-status`. It queues behind a run of `dev` that is going. A red run is not always `dev`: Bun, Deno and pnpm are `latest`, and Rust is the stable release of the day, so triage it as `test/isolated-env/CLAUDE.md` says before blocking the release on a commit.
- This is not evidence for `main` or a prerelease branch — those still need this session's own `yarn lint-check`, `yarn build`, and `yarn test`, each run as its own command. For a branch with a `crates/` directory, the nightly tests alone are not evidence either; `rust.yml` and `cargo-deny.yml` must be green too.
- Yarn 4 does not run arbitrary pre/post lifecycle hooks, so the root `prerelease` script (build + test) is NOT executed by any `yarn release*` variant.
- `publish.yml` does not run the tests either. It installs, builds, and publishes; of the native code it builds every platform and runs the packages there first (`js-native.yml`), and publishes nothing when one of them fails.
- **A package that is not on the registry yet cannot be published by `publish.yml`**: npm takes a trusted publisher only for a package that exists. `npx lerna list --json` lists the public packages; for each that `npm view <name> version` does not find, the user publishes a first version by hand and registers the publisher of that package (repository `markuplint/markuplint`, workflow `publish.yml`) before the tag is pushed. Its dependents are published in the same run and cannot be installed without it.
  - Publish that first version as `0.0.0`: no release will have that number, and a number that is on the registry cannot be published again. Make a new directory outside the repository with nothing in it but a `package.json` that has the `name`, the `version`, the `repository`, the `license` and a `description` that says that it is a placeholder, and run `npm publish --access public --tag placeholder` there. The tag keeps `latest` for the release, where npm lets it.
  - The names cannot be changed or taken back once they are published: show the user the whole list before.

If the release touches any rule the benchmark covers, also run the pre-release checklist in the `bench-xref` skill (including its `--dry-run` review before `--write`).

## 4. Present release contents

```bash
git describe --tags --abbrev=0
git log --oneline <last-tag>..HEAD
```

Show the current version (`lerna.json`). `yarn release` derives the next version from conventional commits automatically, so do **NOT** ask the user to choose a version bump — present the diff only as a "what's going in" check.

On the stable line, also scan the range for a breaking-change marker. The `no-breaking-change-on-stable-line` rule of `.commitlintrc.js` blocks it at commit time only; for a commit merged on GitHub this scan is the one gate, and one hit makes `yarn release` cut a major, the number the next-major line owns:

```bash
git log <last-tag>..HEAD --format=%s | grep -E '^[a-z]+(\([^)]*\))?!:'
git log <last-tag>..HEAD --format=%B | grep -iE '^(\* +)?BREAKING[ -]CHANGE:'
```

Stop and present any hit. If the user decides to release anyway, pass the bump explicitly — `yarn release minor` (or `patch`): `lerna version` takes a positional bump over the recommendation of `--conventional-commits` and still generates the changelog. That changelog carries a "BREAKING CHANGES" section from the commit's note, so the minor release announces a breaking change; say so when presenting the choice.

`yarn release` always gives a new version to the packages of the native code, and with them to their dependents. Lerna does not read the commits that touch `crates/` alone, though (`scripts/release/args.ts`): when the only `feat` of the range touches `crates/` and no package, pass the bump explicitly, `yarn release minor`. This lists those commits, and also the ones that touch a package too, which Lerna does read:

```bash
git log <last-tag>..HEAD --format='%h %s' -- crates
```

## 5. Version bump (user-executed)

Before handing over, remove `vscode/package-lock.json` if it exists. It is a gitignored leftover of an npm-based extension build (`vscode/scripts/install.mjs` deletes it only on success; a manual `vsce package` or an interrupted build leaves it behind). `lerna version` updates every per-package `package-lock.json` it finds and passes it to `git add`, which refuses ignored paths — the run then dies after every manifest and CHANGELOG has been rewritten and staged, one step short of the commit (v5.0.1).

```bash
ls vscode/package-lock.json
```

(No output and a non-zero exit mean there is nothing to remove; that is the normal case.)

If it exists, remove it:

```bash
rm vscode/package-lock.json
```

If the run does fail there anyway, nothing needs recomputing: the staged tree is exactly what Lerna was about to commit, so finish its last two steps by hand and continue with step 6.

```bash
git commit -m "chore(release): publish"   # keep hooks on; lint-staged restores lerna.json's tab indentation
git tag v<VERSION> -m v<VERSION>          # annotated, same as Lerna's gitTag
```

`lerna version` is an interactive command (selection/confirmation prompts) that cannot be driven through the `!` prefix — the prompt renders but accepts no input. Ask the user to:

1. Exit the Claude Code session (`exit`)
2. Confirm they are on `<release-branch>`, then run the release command directly in the terminal and answer the prompts
3. Return to this conversation with `claude --continue`

```
yarn release          # graduate (stable) — run on main; on v4 for a maintenance release
```

In a worktree (maintenance release), prefix it: `NX_WORKSPACE_ROOT_PATH=<worktree-absolute-path> yarn release` (see [Preconditions](#preconditions)).

For a prerelease, on the dedicated branch:

```
yarn release:rc       # RC prerelease
yarn release:beta     # beta prerelease
yarn release:alpha    # alpha prerelease
```

Notes:

- Graduating from a prerelease: `--conventional-graduate` targets every package carrying a prerelease id, and `semver.inc` returns the same base version for major, minor and patch alike — `5.0.0-rc.4` becomes `5.0.0` even when the range contains a `feat!`.
- All variants use `--no-push`: the version commit and tag stay local until step 6.

## 6. Push the version commit and tag

Check that every peer on a package of this repository is in the range that names it. Lerna does not rewrite a peer, and one may name the next minor before it is out (`peer-dependencies.spec.ts` in `@markuplint/test-tools`):

```bash
yarn release:check-peers
```

When it prints nothing, go on. When it names a peer, do not push. The release is only local, so undo it. `HEAD` has to be the version commit (`git log -1 --format=%s` prints `chore(release): publish`):

```bash
git tag -d v<VERSION>
git reset --hard HEAD^
```

Then, by what the check printed:

- The release is of a lower version than the peer names (`5.11.1` for `^5.12.0`): go back to step 5 with `yarn release minor`.
- The package of the peer got no version, as it has no change since the last release: no kind of bump gives it one. Correct the range in a pull request into the source branch, and start again from step 1.
- The release is a prerelease: only a range that names one of the same version has it (`^6.0.0-rc.0`). Ask the user how to go on.

Verify the tag exists locally, then push:

```bash
git tag --points-at HEAD
git push origin <release-branch> --follow-tags
git ls-remote --tags origin
```

## 7. Merge back

- **Stable**: merge `main` back into `dev` so the version commit is not lost. Then carry `dev` forward into `v6` — the version commit has to reach the next-major line too, and `dev` → `v6` is the only permitted direction.
- **Prerelease**: merge the prerelease branch into the line it was cut from (`dev` or `v6`), then, if it was `dev`, carry `dev` forward into `v6`.
- **Maintenance**: nothing. The version commit already sits on `v4`, which is never merged anywhere. Skip to step 8.

The merge back is pushed directly, not through a PR. `dev` is protected, but the admin bypass lets the push through (the output says "Bypassed rule violations"); opening a PR for it only produces a conflict-prone merge PR. The merge commit itself has to be made with `--no-verify`, because lint-staged's `yarn cli` task always fails on the fixtures that are meant to contain errors (`test/fixture/027.html` and friends) — so run `yarn lint-check`, `yarn build`, and `yarn test` on the merged tree first, then:

```bash
git checkout dev
git merge origin/main --no-edit --no-verify
git log --graph --oneline -3        # the merge commit must have two parents
git push origin dev
```

If the hook has dropped `MERGE_HEAD` and the commit has one parent, rebuild it with `git commit-tree <tree> -p <main> -p <dev>`. If the push is rejected because `dev` moved (Renovate lands often), `git fetch origin dev`, merge it in, and push again.

When carrying `dev` into `v6` afterwards, check for `@markuplint/*` dependencies still pinned to the previous version: a package that exists only on `v6` is never seen by Lerna on the release branch, so an exact pin on a workspace sibling there is not bumped by the release. If that sibling is private (`@markuplint/test-tools` and the like), the next `yarn install` fails with `@markuplint/<name>@npm:<old-version>: Package not found`. Run `grep -rn '"@markuplint/[a-z0-9-]*": "<old-version>"' --include=package.json packages` on the merged tree (the digit in the class matters: `@markuplint/i18n` is pinned exactly by several packages) and set any hit to the released version by hand before committing the merge.

Do this before step 8 so a failure in verification does not leave the branches diverged.

## 8. Watch the publish workflow

The `v*` tag push fires `publish.yml`:

```bash
gh run watch --exit-status
```

On failure, show the log URL and go to step 10.

## 9. Verify npm state (the actual success gate)

Workflow success only means the publish process exited 0. Verify the registry:

```bash
npm view markuplint version
npm view markuplint dist-tags
npm view @markuplint/rules dist-tags
```

- Version must match step 5; dist-tag must match the release channel (`latest` / `rc` / `beta` / `alpha`, or `v<major>` for a maintenance release). For a maintenance release also confirm `latest` still points at the current line.
- Every published package has to be on the registry with its provenance attestation (fixed mode can still publish only a part). For a release that is not one of `v4`:

  ```bash
  git switch <release-branch>
  yarn release:check-provenance
  ```

  Run it on the tree that was released, and switch back afterwards: `dev` and `v6` can have packages that the release does not. It asks for every published package at the version of its `package.json`, and names each version that is not on the registry, has no attestation, or could not be checked (run it again for those).

  A `v4` checkout has no such script: there, without switching branches, run `npm view <name>@<version> dist.attestations` in the released tree for each package of `npx lerna list --json`. It prints nothing for a version without one.

  A published version cannot be changed: report one without an attestation to the user, as only a later release gives the package an attested one.
- When the release has `@markuplint/js-native`, lint JSX in the [playground](https://playground.markuplint.dev/): it is the only place of ours that downloads the package of WebAssembly and runs it, which the command above does not.

**Do not report the release as done before this step passes.**

## 10. Failure handling

- **Workflow failed before anything published**: fix the cause, then run the workflow again (see below). A job of `js-native.yml` that got no runner (the annotations of `gh run view <run-id>` say so) has no cause to fix: `gh run rerun <run-id> --failed`, until it has run.
- **Partial publish**: published versions are immutable. The publish step runs `lerna publish from-package`, which publishes only the packages whose version is not on the registry, so running the workflow again continues where it stopped. The `publish.yml` of `v4` runs `from-git`, not `from-package`, so what is said here of `from-package` does not hold there. Ask the user before each run:
  - `gh run rerun <run-id>` runs the workflow file of the tagged commit. A fix to `publish.yml` made after the tag is not in it.
  - `gh workflow run publish.yml --ref main` runs the workflow file of `main`. The `publish` job runs only for a tag or `main`, and the dist-tag comes from `lerna.json`. A maintenance release on `v4` cannot use it: use `gh run rerun`.
  - Do not publish a release from a local machine. Where the packages have `publishConfig.provenance` (`publish-config.spec.ts` in `@markuplint/test-tools` holds them to it), only CI can make the attestation: outside it, `lerna publish` fails with `EUSAGE Automatic provenance generation not supported`. `v4` does not have the setting, so a local publish from it succeeds without provenance.
  - `TLOG_CREATE_ENTRY_ERROR ... (409) an equivalent entry already exists in the transparency log` comes from the provenance signing step and fails the package it hits; that package is not on the registry afterwards. Run the workflow again: it gives that package another attempt and skips the published ones. `--concurrency 1` on the publish step does not prevent it. A package Lerna reported as `success published` shows up in `npm view <pkg>@<version>` only minutes later, and a run started before that tries to publish it again and can fail with this 409, so wait until every reported package resolves.
- **Wrong version published**: unpublish is generally impossible. Propose `npm deprecate <package>@<version> "<reason>"` plus a corrected follow-up release — only with the user's explicit approval.

## 11. GitHub Release notes

Create a GitHub Release for the tag. All content in **English**.

Write the notes to a file in the scratchpad directory, then pass it with `--notes-file` (inline notes invite escaping bugs):

```bash
gh release create v<VERSION> --title "v<VERSION>" --notes-file "<path>"
```

For a maintenance release add `--latest=false`: `gh release create` marks the new release as "Latest" by default, which would take the badge away from the current line's release.

Format:

```markdown
## Highlights

- One-line summary of each major change (3-5 bullet points)

---

## Behavior changes

- What changed for a user, and what to do about it — one bullet per `Behavior change (…): …` paragraph in `git log <last-tag>..HEAD --grep='^Behavior change'`, an approved exception for a stable API first. Omit the section when there is none.

---

## Features

### @markuplint/<package>@<version>

- **Feature title** ([#PR](https://github.com/markuplint/markuplint/pull/N), [#Issue](https://github.com/markuplint/markuplint/issues/N))
  - Additional detail or context

---

## Bug Fixes

### @markuplint/<package>@<version>

- Fix description ([#PR](url))

---

## Other Changes

- `@markuplint/<package>`: Brief description of non-feature, non-fix changes

---

## Updated Packages

| Package | Version |
|---------|---------|
| markuplint | x.y.z |
| @markuplint/<package> | x.y.z |

---

**Full Changelog**: https://github.com/markuplint/markuplint/compare/vPREVIOUS...vCURRENT
```

Formatting rules:

- Group changes by package, with `### @markuplint/<package>@<version>` subheadings
- Bold the main description of each feature or fix
- What was not supported before and is now (an `Unsupported` issue) goes under `Features`, not under `Bug Fixes`
- Include PR and issue links where available; use external spec issue links (whatwg, w3c) when relevant
- Separate sections with `---` horizontal rules
- `Highlights` summarizes the most impactful changes (not every change)
- `Other Changes` uses a flat bullet list (no subheadings)
- `Updated Packages` lists only packages with version bumps in this release, without the private ones, which npm does not have (`npx lerna list --all` marks them)
- Omit sections that have no entries
- Check every numeric claim ("N rules", "M packages", "K new rules") against the tree at the tag before publishing the notes: count the directories under `packages/@markuplint/rules/src/` that have a `README.md` (the loose `.ts` files and the helper directories without one are not rules), and `npx lerna list` for packages (it leaves the private ones out). A count carried over from a draft or a CHANGELOG summary has been wrong before

## 12. X (Twitter) post

Generate an X post message and present it to the user for copying.

```
v<VERSION> released🎉 New features: <brief summary>. Bug fix for <brief summary>.
https://github.com/markuplint/markuplint/releases/tag/v<VERSION>
```

Rules:

- **280 characters or fewer** — count carefully; URLs always count as 23 characters (t.co)
- Summary is a single paragraph with no line breaks; URL goes on the next line
- Start with `v<VERSION> released🎉` (no space before 🎉)
- Omit the "Bug fix" sentence if there are no bug fixes; omit "New features" if there are none
- No hashtags or mentions
- End with the GitHub Release URL
