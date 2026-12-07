---
name: finish-a-pr
description: Step-by-step checklist to take a finished code change to a green, previewable pull request. Use when you are about to commit, push, open a PR, or say a task is done.
---

# Finish a PR

Do every step. Paste the real output of each command into your reply. Never say "done" based on what you expect a command to print.

1. Confirm you are on a feature branch, not `main`:
   ```bash
   git branch --show-current
   ```
   If it prints `main`, create a branch: `git checkout -b <type>/<short-name>` (for example `feat/minimap-zoom`, `fix/nutrient-drift`).

2. Run the full local check. It must end with exit code 0:
   ```bash
   npm run verify
   ```
   If it fails, fix the code and run it again. Do not continue until it passes.

3. Check that only expected files changed:
   ```bash
   git fetch origin main
   scripts/check-changed-files
   ```
   - Every listed file must belong to this task. Revert or delete anything else.
   - If it exits nonzero, remove the suspicious files. Do not commit build output, `dist/`, `node_modules/`, logs, `.env*`, or generated files.

4. If the diff is empty, STOP. Tell the user the task appears to be already done. Do not open an empty PR.

5. If any file under `docs/` changed, re-read each changed doc top to bottom and check:
   - Every parameter row has units from the AGENTS.md list ("Documenting parameters") and the units match the description.
   - No row contradicts itself or another row.
   - `npm run check:docs` passes.
   Fix problems before pushing.

6. Commit only the expected files (list them explicitly, do not use `git add -A`):
   ```bash
   git add <file1> <file2>
   git commit -m "<Imperative summary of the change>"
   git push -u origin HEAD
   ```

7. Open the PR against `main`:
   ```bash
   gh pr create --base main --title "<summary>" --body "<what changed, why, and how it was verified>"
   ```
   Note the PR number `<n>` it prints.

8. Wait for every check to finish:
   ```bash
   gh pr checks <n> --watch
   ```
   If any check fails, load the `fix-failing-ci` skill and follow it. Repeat until all checks pass.

9. Confirm the preview loads. Previews deploy a few minutes after checks pass; retry every 30 seconds for up to 10 minutes:
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://megazear7.github.io/primordial/pr-preview/pr-<n>/
   ```
   It must print `200`.

10. Report: PR URL, list of changed files, `npm run verify` result, `gh pr checks` result, and the preview HTTP status. Report any failure honestly.

Never merge the PR. The repository owner merges.
