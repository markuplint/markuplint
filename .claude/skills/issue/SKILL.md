---
name: issue
metadata:
  internal: true
description: >
  Analyze or create a GitHub Issue and build a TDD resolution plan. Use when
  given an Issue URL to work on, or when a problem report needs to be filed as
  an Issue first. Trigger keywords: issue, GitHub issue, file an issue, fix
  issue, resolve issue, issue triage.
disable-model-invocation: true
---

Input: $ARGUMENTS

Follow these steps in order:

## Step 1: Understand the Problem

**If a GitHub Issue URL is provided:**

1. Extract owner/repo/number from the Issue URL
2. Run `gh issue view <URL> --json number,title,body,labels,comments,assignees,state` to retrieve all Issue details
3. Run the check for work in progress of `.claude/skills/pr/references/start-pr.md`: when another open PR (a draft included) fixes the Issue, stop and ask before investigating
4. Proceed to **Step 2**

**If NO URL is provided (or input is empty/a keyword):**

1. Ask the user to describe the problem using AskUserQuestion or conversation:
   - What is happening? (bug, not supported yet, feature request, refactoring, etc.)
   - How to reproduce? (for bugs)
   - What is the expected behavior?
   - Which packages or rules are affected? (if known)
2. Gather enough context to form a clear problem statement before proceeding
3. Do NOT skip this step — do NOT guess or assume the problem
4. Proceed to **Step 1b**

## Step 1b: Register as a GitHub Issue (only when no URL was provided)

> This step runs ONLY when no Issue URL was provided in Step 1.

Run the `create-issue` skill with the problem description gathered in Step 1. It owns the investigation, labelling, drafting, the confirmation before posting, and the `gh issue create` call. Take the Issue number and URL from its report, and from this point forward treat the new Issue the same as if it had been provided via URL.

## Step 2: Ensure You Are in a Worktree

Do not work in the main working directory.

Branch work happens in a Claude Code–managed worktree (see Branch Topology and the Branch & Worktree Policy in the root `CLAUDE.md`). If this session is not already in one, set one up via the harness worktree feature before touching any file. Branch name: `issue/<number>-<slug>` (slug from title, lowercase, hyphens, max 50 chars — the Issue number is always available at this point).

Decide which line the fix belongs to before setting up: the harness cuts a new worktree from `dev`, so a v6 fix needs `git fetch origin v6` then `git reset --hard origin/v6` first. Then the fresh-worktree setup: `yarn install`, then `NX_WORKSPACE_ROOT_PATH=<worktree-absolute-path> yarn build`, then `yarn build:js-native` — plus whatever `crates/CLAUDE.md` requires if the branch has `packages/@markuplint/core/package.json`.

## Step 3: Analyze the Problem

Read through the Issue body and comments carefully, then organize the following:

1. **Summary**: What is happening / what is being requested, and whether the kind label is right: a reporter often takes what is not supported yet for a bug, and the other way round. Decide it by "The kind of an issue" of the `create-issue` skill; when it differs from the label, ask the user before changing the label (kind: irreversible)
2. **Reproduction**: For bugs, reproduction steps and environment
3. **Related Code**: Identify files, functions, and rules mentioned in the Issue and explore the codebase
4. **Impact Scope**: Packages and features potentially affected by the fix
5. **Issues to join**: run the `analyze-issue` skill on the Issue. When it proposes other issues for the same PR, ask the user whether to join them (scope question, its proposal as the recommended option, the joining condition as the reason). Joined issues are part of the plan of Step 4 and of the branch's scope.

## Step 4: Propose a Resolution Plan

Based on the analysis, present a resolution plan following **TDD (Test-Driven Development)**:

1. **Approach**: The chosen solution and rationale
2. **Files to Change**: List of files to modify or add
3. **Implementation Steps**: Follow the **Red-Green** cycle for each behavior unit:
   1. **Red**: Write failing tests first that define the expected behavior — as spec-file tests, never as throwaway reproduction scripts
   2. **Green**: Implement the minimal code to make the tests pass
4. **Risks**: Side effects and caveats

Once the plan is written, and before it is presented, open the draft PR that shows on the Issue that work has started: follow `.claude/skills/pr/references/start-pr.md` (its check again, then the one line that the user runs). Do not wait for the approval of the plan: another session can take the Issue in the meantime.

Then present the plan, with the number of the draft PR, to the user and wait for approval. When the user drops the plan, ask whether to close the draft.

## Step 5: Hand Off to /impl

Once the plan is approved, tell the user to run `/impl` — it works on the draft PR of Step 4 and owns the implementation pipeline (implement → carry-over approval → review → QA → lint/test → carry-over filing → commit → PR) and cannot be invoked by Claude. Do not re-negotiate the agreed scope there. Mention `/auto-impl` as the alternative that also opens the PR and fixes CI without stopping for approval.
