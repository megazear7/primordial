---
name: fix-failing-ci
description: Diagnose and fix failing GitHub Actions checks on a pull request using gh. Use when gh pr checks shows a failure, a check is red, or CI did not pass.
---

# Fix failing CI

1. See which checks failed:
   ```bash
   gh pr checks <n>
   ```

2. Find the failed run for your branch:
   ```bash
   gh run list --branch "$(git branch --show-current)" --limit 5
   ```

3. Read only the failing log lines:
   ```bash
   gh run view <run-id> --log-failed
   ```
   Find the first real error (TypeScript error, failing test name, build error). Ignore warnings.

4. Reproduce locally:
   ```bash
   npm run verify
   ```
   CI runs `npm ci`, `npm test`, and `npm run build` on Node 22. If CI fails but local passes, run `npm ci`, then `npm run verify` again.

5. Fix the cause in the code. Do not:
   - skip, delete, or weaken tests to make them pass;
   - edit `.github/workflows/` (unless the task explicitly says so);
   - commit generated files to work around a build error.

6. Confirm the fix and push:
   ```bash
   npm run verify
   scripts/check-changed-files
   git add <changed files>
   git commit -m "Fix <what failed>"
   git push
   ```

7. Watch the checks again:
   ```bash
   gh pr checks <n> --watch
   ```
   Repeat from step 1 until every check is green.

If the failure is outside this repo's code (GitHub outage, Pages environment approval, a run stuck at `action_required`), STOP and report it with the run URL. Do not keep pushing.
