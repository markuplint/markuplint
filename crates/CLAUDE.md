# crates/ — the Rust workspace

`yarn test`, `yarn lint` and lint-staged do not touch this directory, except for four specs:

- `scripts/vendored-crates/vendored.spec.ts` compares `vendor/` with `vendor/upstream.lock`. The job `vendored-sources` of `.github/workflows/cargo-deny.yml` compares that file with upstream.
- `scripts/js-native/packages.spec.ts` compares the targets of `deny.toml` with the packages.
- `scripts/js-analysis/programs.spec.ts` makes the programs again that `markuplint-js-analysis/tests/returned/programs.rs` reads, and compares them with the committed ones.
- `packages/@markuplint/parser-utils/src/svg-element-list.spec.ts` compares the list in `markuplint-jsx-parser/src/svg.rs` with that of the package.

## Verification gate

Before committing a change under `crates/`, or to the fixtures that `markuplint-jsx-parser/tests/records.rs` reads, run from `crates/`:

```bash
cargo metadata --locked --format-version 1 > /dev/null
cargo fmt --check
cargo clippy --locked -- -D warnings
cargo test --locked
```

- `-D warnings` is what `.github/workflows/rust.yml` runs (a pull request gets it through `test.yml`, whose `ci-ok` needs it), so a clippy warning is a CI failure. The workspace enables `clippy::pedantic` (`Cargo.toml`), so lints such as `missing_errors_doc` and `match_same_arms` apply.
- **Keep the local toolchain current** (`rustup update stable`). Nothing in the repo pins a Rust version (`rust-version` in `vendor/Cargo.toml` is only the oldest one that the vendored crate builds with, and the image that `js-native.yml` names builds for musl alone), and CI installs whatever stable is current, so clippy's lint set moves even when no code changes — a stale local toolchain reports clean on exactly the code CI rejects. When CI names a lint that does not reproduce locally, compare `rustc --version` before looking for anything subtler.
- `cargo fmt` has no `--locked` flag, so the metadata call is what fails fast on a stale lock.
- Dependency changes also pass `cargo-deny` in CI (`deny.toml`, `.github/workflows/cargo-deny.yml`) — licences, sources, build scripts and advisories. Adding a crate means satisfying `deny.toml`.
- After a change to `markuplint-js-bindings` or to a crate that it uses, run `yarn build:js-native` and `yarn test` in the root: the packages run what was built last. For a change to `src/wasm.rs`, run the clippy above with `--target wasm32-unknown-unknown -p markuplint-js-bindings` as well (`rustup target add wasm32-unknown-unknown`), as `rust.yml` does.
- What is published is built by `.github/workflows/js-native.yml`, for the platforms of `scripts/js-native/targets.ts`. For a change to this directory, the pull request runs the part for Linux on x64 and WebAssembly, the merge queue all but the run on macOS on arm64, and the push to `dev` all of it, as do the nightly tests and a publication. So what is wrong on macOS, Windows or arm64 shows in the queue at the earliest, and what goes wrong only when the code runs on macOS on arm64 after the merge: to see it before, start the nightly tests on the branch (`gh workflow run nightly.yml --ref <branch>`). `js-native.yml` is the only place where musl, the oldest glibc and WebAssembly are tested. The specs run on macOS and Windows in the nightly tests too (`test-cross-os`).
- A crate that is linked into `markuplint-js-bindings` comes with the text of its licence (`scripts/js-native/notices.ts`), and `yarn build:js-native` fails for one whose text it does not find. Take the text in from the repository of the crate then, as that of napi is: a source in `vendor/upstream.json`, and a line in `VENDORED` of `notices.ts`.

## Supply chain

The root `CLAUDE.md` names three defences for npm: the lockfile, the package manager's publish-age gate, and Renovate's `minimumReleaseAge`. For crates the picture is:

- `Cargo.lock` is committed, and the cargo steps in CI run `--locked`, so a crate version changes only through a committed diff that CI has checked.
- Renovate opens per-crate update PRs, with its 7-day `minimumReleaseAge`, for the crates that our own manifests name. The crates that such an update brings into `Cargo.lock` are as old by `global-min-publish-age` in the root `.cargo/config.toml`. An update that keeps the major version merges without a review: the manifests and `Cargo.lock` have no owner in `.github/CODEOWNERS`. Lock file maintenance is off for cargo there, for the reason given in that rule's `description` (`.github/renovate.json`).
- The crates of Oxc are left out of that: they move together with the source in `vendor/`, by hand (module JSDoc of `scripts/vendored-crates/vendored.ts`).
- Most crates in `Cargo.lock` are there only for Oxc, for `napi` and for the source in `vendor/`, and nothing updates those by itself: no manifest of ours names them, and the preset that Renovate extends ignores `**/vendor/**`, which is also what keeps it from editing the vendored manifest. They move with Oxc, or by hand (`cargo update -p <crate>`) when the scheduled run of `cargo-deny.yml` fails for an advisory on one. Cargo passes over a fix that is younger than 7 days: take it with `--precise <version> --config 'resolver.incompatible-publish-age="allow"'`. That goes for those of `napi` too: an update of `napi` moves one only when it asks for a newer version.

## Commit scope and order

Use the `crates` scope for anything here (`.commitlintrc.js`); the crates are not Lerna packages and their per-crate names collide with the JS packages.
