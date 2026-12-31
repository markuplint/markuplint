---
name: doc
metadata:
  internal: true
description: >
  Documentation policy — JSDoc-first; no code-derivable markdown. Use when
  writing or reviewing any repository documentation (JSDoc, README, markdown)
  or deciding where a piece of documentation belongs. Trigger keywords:
  documentation, JSDoc, README, markdown policy, docs, comment policy.
---

Maintain documentation under this repository's documentation policy. **The implementation is the absolute source of truth.**

# Documentation Policy

1. **Repository markdown must contain no WHAT or HOW that is derivable from code or scripts.** AI agents and contributors read code directly; restating it in markdown creates drift, not value. If a markdown section can be reconstructed by reading the code, delete it.
2. **WHY and non-derivable constraints live in JSDoc at the closest code.** Spec citations, invariants, intended contracts, and what the code does not handle (rule 10) belong in JSDoc on the symbol they constrain. Architecture-level WHY goes in module-level JSDoc at the owning package's entry point (`src/index.ts`).
3. **JSDoc scope depends on visibility:**
   - **Public API symbols** (exported from a published package entry point — lands in `.d.ts` and IDE hover) MAY contain WHAT for end users.
   - **Internal code** JSDoc must not restate WHAT — only WHY, constraints, and non-obvious contracts.
4. **Do NOT create new `ARCHITECTURE.md`, `docs/*.md`, or similar explanatory markdown.** That content belongs in JSDoc (rule 2).
5. **Exempt — rule READMEs** (`packages/@markuplint/rules/src/*/README.md` + `README.ja.md`): these are website source (user-facing). Both languages must stay in sync — updating only one is a recurring mistake.
6. **Exempt — package READMEs** (`packages/**/README.md`): npm-facing user documentation, not covered by rule 1.
7. **No plan-relative concepts** in JSDoc, test names, or documentation: Phase/Step numbers, "this PR", "the old implementation", "to be introduced". Write self-contained descriptions of current behavior and intentional absences.
8. **Repository policy that no code symbol owns** (dependency updates, release lines, CI) **goes beside what enforces it.** The WHY of a Renovate rule is its `description` field in `.github/renovate.json`; the WHY of a workflow step is a comment in the workflow; a policy that several configurations follow is defined once in a script under `scripts/` whose module JSDoc carries it, with a spec that fails when a configuration drifts (`scripts/release-lines/lines.ts` for which branch carries which major in which role). A procedure a maintainer runs is a skill. What users rely on — supported versions, how to report a vulnerability — is user-facing: a page under `website/community/` (en and ja) and `SECURITY.md`, exempt from rule 1 like package READMEs. `CLAUDE.md` holds only the pointer to these.
9. **No issue or PR numbers in code comments, JSDoc, or `describe` / `test` names.** A number means nothing without opening the tracker; write the reason instead. Existing code carries many such comments — do not imitate them. The exceptions are fixture file names that follow an existing pattern (`issue-4054.spec.ts`), and PR bodies and commit messages.
10. **Say which kind of limit it is, never "known limitation".** `website/community/support-policy.mdx` defines the kinds, and `packages/@markuplint/test-tools/src/limitation-wording.spec.ts` fails on the vague word.

    | Kind | In a README or on the website | In JSDoc |
    | --- | --- | --- |
    | Not supported yet | Under "Not supported yet" (「未対応」), with a link to its `Unsupported` issue | `Not supported yet: …` |
    | No linter can know it from the source | Under "What can't be detected" (「検出できないこと」), without an issue | `Can't be detected: …` |
    | A bug | Not written: it is an issue, or it is fixed. The exception is one that waits for the next major version | `Known bug: …`, only where a reader of the code needs it |
    | Out of the purpose, or a design choice | In the text that describes the feature | A plain sentence, without a label |

    What users can meet is in the user-facing documentation, not in JSDoc alone. Whether something is a limitation is the owner's decision: ask before a defect is written down as one.

# Rules

- Use the language specified in each document
- Do not modify the implementation when updating documentation — do not change function bodies, type definitions, export statements, or even the ordering of declarations
- Do not include specific dependency version numbers (e.g., a version of a parser library) — versions change frequently and cause maintenance burden. `package.json` is the source of truth. Specification versions like ARIA 1.3 are not dependencies and may be mentioned.
- If the intent of code or documentation is unclear, ask the user rather than guessing

# JSDoc

- Every exported function and type must have a JSDoc comment
- Required tags:
  - `@param` — for each parameter; type annotation may rely on TypeScript, but a description is mandatory
  - `@returns` — description of the return value is mandatory
  - `@template` — for each type parameter; include a description
- Do not add redundant type annotations that TypeScript already provides — describe purpose, semantics, and constraints

# Final Step

After all documentation changes are complete, run `yarn lint` and fix any errors before committing.

What `yarn lint` covers differs between branches — `package.json` `scripts.lint` is the source of truth.
