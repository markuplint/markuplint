# crates/vendor/ — sources and licences of other repositories

- What is here, from which commit, and which files are changed: `upstream.json`. How it is checked and how to move to another commit: module JSDoc of `scripts/vendored-crates/vendored.ts`.
- Do not format, lint or tidy a file here: each difference from upstream has to be brought together by hand at the next update. Change only what our own crates need, put the reason in `upstream.json`, and put new code in a crate of ours beside this directory, unless it has to be inside of a function of upstream, as the lowering of syntax that upstream gives up on has. Clippy and rustfmt do not look at such code.
- In a comment of ours, "upstream" is the repository that `upstream.json` names. In one that came with a file, it is often the React Compiler in TypeScript.
- A bug found in upstream is reported there as well as fixed here.
