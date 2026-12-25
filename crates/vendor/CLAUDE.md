# crates/vendor/ — sources and licences of other repositories

- What is here, from which commit, and which files are changed: `upstream.json`. How it is checked and how to move to another commit: module JSDoc of `scripts/vendored-crates/vendored.ts`.
- Do not format, lint or tidy a file here: each difference from upstream has to be brought together by hand at the next update. Change only what our own crates need, put the reason in `upstream.json`, and put new code in a crate of ours beside this directory.
- A bug found in upstream is reported there as well as fixed here.
