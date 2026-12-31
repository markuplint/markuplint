---
name: create-issue
metadata:
  internal: true
argument-hint: '[problem description]'
description: >
  Investigate a problem to its root cause and file it as a GitHub Issue with
  the right labels and an As is / To be / Why / How body backed by primary
  sources. Use when asked to file, create, or open an issue, or when the
  `impl` or `auto-impl` skill hands over a carry-over. Trigger keywords: create
  issue, file an issue, open an issue, report a bug as an issue.
---

Problem to file: $ARGUMENTS

This skill posts to GitHub, yet Claude may invoke it (the `impl`, `pr` and `pr-review` skills do), so the side effect is gated by step 6: nothing is posted before the user approves the draft. One exception: called from a multi-PR run of the `auto-impl` skill, whose invocation is the owner's approval of filing issues, Claude makes the decisions of step 1 (duplicate) and step 6 (draft) itself and records each as `auto-impl` describes.

A problem handed over from a carry-over ledger — a bullet of the plan file's `Carry-over` heading (`impl` step 12) or of a merged PR body's `## Not covered here` (`impl` step 15) — already records its reproduction: the minimal input, the observed output, the suspected cause and its file. That record satisfies step 2; do not investigate again what the bullet states, only what it lacks. Through `impl` step 15, the approval of step 6 covers two writes at once — creating the issue and marking the bullet in the PR body — and says so.

# Steps

1. **Understand the problem.** If the description above is empty, ask the user what is happening before anything else. Search for an existing report first — `gh issue list --search "<keywords>" --state all` and `gh pr list --search "<keywords>" --state all` — and when one matches, ask the user (kind: scope; Claude decides under the `auto-impl` exception above) whether the new report is the same problem or a different one; sessions run in parallel, so a duplicate is likely.
2. **Find the cause.** Unless the user explicitly says to skip investigation, reproduce the problem (a spec test or a temporary script that is discarded afterwards — record the input and the observed output) and locate the cause (file and behavior). The body never contains "not investigated", "cause unknown", or "to be investigated"; if you are about to write one, go back and investigate. For a feature or improvement, the equivalent is confirming what the current code does and where the change belongs.
3. **Collect primary sources.** Use the web search and fetch tools available in the session to find the primary source behind the claim: the specification text itself (WHATWG, W3C, WAI-ARIA, RFC, CSS), the paper for an algorithm, or the official documentation of the library. A blog post or a summary is not a primary source. Required for every feature or improvement; required for a bug whenever the spec text is what decides the expected behavior.
4. **Pick labels.** Run `gh label list --limit 100` and choose from what exists — never type a label from memory. One kind label (`Bug`, `Unsupported` or `Features: Proposal`; The kind of an issue, below), exactly one `Severity:` label when the kind is `Bug` and none otherwise (Severity of a bug, below), every area label that applies (`Rule`, `Parser`, `Core API`, `Specs`, `VS Code Extension`, `Configuration File`, …), and the line label for every line the issue applies to: `v5` for the `dev` line, `v6` for the next major (Branch Topology in the root `CLAUDE.md`). Both when the affected code exists on both lines; a file or behaviour that only one line has gets that line's label alone.
5. **Draft the body in English** with exactly this structure:

   ```markdown
   ## As is

   <!-- Current behavior. For a bug: environment (markuplint version, parser,
        Node.js, OS), minimal input, reproduction steps, observed output, and the
        severity with its grounds in one line. -->

   ## To be

   <!-- Expected behavior or desired outcome. -->

   ## Why

   <!-- Rationale with links to the primary sources: the spec section,
        the paper, the official doc. -->

   ## How

   <!-- Cause location and the proposed change: files, functions, approach. -->
   ```

   A skill that hands the issue over may add a section after `## How`, and says which (the `## Checklist` of a proposal that the `spec-check` skill tracks); nothing else goes into the body.

   Verify every path and package name you mention (`ls`, `npm view`) before it goes into the body. Pick a title that names the symptom or the capability, not the fix.

6. **Confirm with the user** through `AskUserQuestion` (kind: confirmation), not in the text of a response — a question in the text ends the turn. Show the title, the labels, and the full body, with a summary in the user's language if it is not English. Adjust and ask again if asked. Under the `auto-impl` exception above, skip the question and go to step 7.
7. **Create the issue.** Write the body to a file in the scratchpad directory and run:

   ```bash
   gh issue create --title "<title>" --label "<label>" --label "<label>" --body-file "<path>"
   ```

   `--body-file` avoids the escaping bugs an inline `--body` invites. No `--assignee`: it fails for a session whose token is not a collaborator, and the maintainer assigns during triage.
8. **Report** the created issue's number and URL. Issues and PRs share one number sequence, so read the number from the output rather than predicting it.

# The kind of an issue

`website/community/support-policy.mdx` ("Bugs, and what is not supported yet") defines the words for users. Take the first line that applies:

1. `--fix` damages a file, or linting never ends → `Bug`, inside the supported range or not.
2. The source and the configuration do not have the answer (a value at run time, the output of another file, CSS, what JavaScript does) → no issue. It is written in the documentation under "What can't be detected".
3. The result differs from the documentation or from the specification, inside the supported range → `Bug`. It makes no difference whether it is a false positive, a miss or a crash. A miss is one where a rule says that it checks this; a requirement that no rule says it checks is step 5.
4. An existing feature does not handle a syntax, a version, a selector, a platform or a proposed specification, outside the supported range → `Unsupported`. A crash with a parse error is one, too.
5. A new rule, a new option, or an improvement of the development → `Features: Proposal`.

How to tell the hard cases:

- **The range is not written anywhere**: decide the range first, and write it in the documentation. The owner decides it (kind: spec silent; Claude under the `auto-impl` exception above).
- **The documentation says that it is not supported**: `Unsupported`. That is a decision of the owner. A defect that Claude finds is not written down as a limitation without asking. Under the `auto-impl` exception, which has no question, it is filed as a `Bug`.
- **A specification**: the current text of the WHATWG, a W3C Working Group or the CSSWG, and of what they refer to (RFCs), is inside the range, and a proposal or a document of a Community Group alone is outside. `Specs` is an area label: a difference from a specification has `Bug` or `Unsupported` as well.
- **The syntax of a framework**: its official documentation and its compiler decide, as a specification does.
- **The cause is in a dependency or in a specification**: what the user sees decides the kind. Add `Waiting for Upstream`.
- **A known difference that waits for the next major version** is a `Bug`.
- **The v6 line gives another result than `dev`**: `Bug`, as its supported range is that of v5.
- **No kind label** for refactoring, a dependency update, a release, the documentation alone, or an issue that only follows a proposal whose data markuplint already has (`Specs` and `Waiting for Upstream`).

# Severity of a bug

The severity orders the work. It is never a reason to skip or defer a fix (Decision criteria in the root `CLAUDE.md`).

A vulnerability in this repository's code — one for which you can show how a third party exploits it — gets no label, because it gets no public issue: stop and report it to the user, who handles it as `SECURITY.md` says.

For every other bug, decide in this order. How likely it is comes before how bad it is.

1. **Does it happen in real project work** — linting the markup of a site or an application, in an editor, on the command line or in CI? Show it with a record (a report from a user, a workaround such as a rule turned off in a configuration, a hit of `gh search code`) or with markup or a configuration that ordinary projects write. When you can show neither, it is `Severity: Low`, even for a crash or a lost file: input made up for a test, a fuzzer's output, an extreme size. Judge a bug of a line that is not released yet as if it were.
2. **What does it do there?**
   - `Severity: Critical`: files are lost or broken, for example by `--fix`.
   - `Severity: High`: linting stops (a crash, a hang, a file that is not linted because valid markup is a parse error), or violations in common markup are missed without notice.
   - `Severity: Medium`: the user notices and can avoid it (a false positive, a wrong message, a valid setting that is rejected), or violations are missed in less common markup only.
   - `Severity: Low`: it does no harm (wording, appearance).

   A bug that fits two levels takes the higher one. One that reaches only some projects (one parser's rare syntax, one platform) goes one level down; a miss that is `Medium` because its markup is less common has already gone down.

A bug of the CI or of the tests goes by what it does to the work on this repository: `High` when it blocks every pull request or a release, or when a check is skipped without notice, `Medium` when a workaround keeps them moving, `Low` when it fails only under load.
