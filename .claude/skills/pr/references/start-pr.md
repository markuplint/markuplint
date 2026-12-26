# Start PR

The single definition of how work on an issue is announced: a draft pull request without a diff, opened as soon as the plan is written. The `issue`, `impl` and `auto-impl` skills follow it, `analyze-issue` uses its first section, and the `pr` skill finishes the PR it opens.

WHY: sessions and people work in parallel. Without the draft, the first sign that an issue is taken is the finished pull request, when the work has already been done twice.

## Check for work in progress

Run it twice: before the investigation, so that none is wasted, and again right before the draft is opened, because another session may have opened one while the plan was written.

- With an issue: `gh pr list --state open --search '"#<n>" in:body' --json number,isDraft,author,headRefName,body`. Drafts are listed too. Read each body: a PR counts only when it fixes the issue (`Fixes #<n>` or another closing keyword, in any case); a mere mention of the number does not. Do not rely on the `closedByPullRequestsReferences` of the issue alone: GitHub links only a PR into the default branch, so a `v6` PR is missing there.
- Without an issue: `gh pr list --state open --search '<keywords> in:title'`.
- The PR of the branch you are on, and one that the plan file of this run lists, are this run's own.

When another open PR fixes the issue, stop and ask the user (kind: scope), naming the PR, its author and its branch. In a multi-PR run of `auto-impl`, leave the issue out instead, as that skill says.

## Open the draft

One draft per PR, for the PR whose work starts now. The later PRs of a multi-PR plan get theirs when their turn comes: a draft for work that nobody has started tells others something false.

Do not open one for a vulnerability: the draft is public, and `SECURITY.md` keeps such a report private. Tell the user and stop.

**Who runs it.** In the `issue` and `impl` skills the user does: show the one line below with its values filled in, say in one sentence what it creates, and end the turn. Typing it is the approval of the push and the PR, so no `AskUserQuestion` precedes it, and it works in plan mode, where Claude cannot run it. The ban on `&&` in the root `CLAUDE.md` is for the commands that Claude runs. The output starts the next turn: read the PR number from it and go on. When it stopped halfway, show the rest as one line again. In the `auto-impl` skill Claude runs the three commands itself, one at a time.

```
! git commit --only --allow-empty -m 'chore: start work on #<n> [skip ci]' && git push -u origin HEAD && gh pr create --draft --base <base> --title '<title>' --body 'Fixes #<n>'
```

- **Branch**: a topic branch cut from the current `origin/<base>` (step 2 of the `pr` skill determines `<base>`). On a guarded branch, or on the branch of other work, make the topic branch first.
- **The empty commit** is there because GitHub refuses a PR without a commit of its own. `--only` keeps files that are already staged out of it.
- **`[skip ci]` only when the base is `dev`.** It saves a CI run on an empty diff; the push of the implementation runs CI as usual, and until then the required `ci-ok` stays pending, so the draft cannot be merged. Leave it out for `v6` and `v4`: a PR there may be squashed, the squash commit holds the messages of all the commits, and GitHub would skip the workflows of the push that the merge makes. Never write it in the PR title, which goes into the message of the merge commit.
- **Title**: English, in the form of the final one. The `pr` skill replaces it when it no longer fits.
- **Body**: `Fixes #<n>` for each issue (`Fixes #1, fixes #2`), and nothing of the plan, which is not reviewed yet. Without an issue, do not file one for this: put a short name of the work in the place of `#<n>` in the commit, and one sentence on the work in the body.
- **A stacked PR** of `auto-impl`: do not write `Depends on #<m>` yet. The `merged` skill takes a draft with that line for finished work and marks it ready.
- Do not open it in the browser: a tab tells the owner that a PR can be merged.

Write `Draft PR: #<number>` in the plan file, or in the response when there is none.

## When the scope changes or the work stops

- An issue joins or leaves the PR: update the `Fixes` of the body (`gh pr edit <number> --body-file "<path>"`), after the check above for one that joins.
- The work is given up: ask the user whether to close the draft (kind: irreversible). One that is left open keeps others away from the issue.
