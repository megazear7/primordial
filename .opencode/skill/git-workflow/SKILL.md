---
name: git-workflow
description: Git development workflow for this repo - always branch from latest main, open a pull request, never merge your own PRs, and clean up branches after merge. Use before starting any new work or committing changes.
---

# Git Development Workflow

## Always start new work from latest main

1. Before starting any new work, ensure you're on the latest main branch:
   ```bash
   git checkout main
   git pull origin main
   ```

2. Create a new feature branch from main:
   ```bash
   git checkout -b feature/your-feature-name
   ```

3. Make your changes and commit them:
   ```bash
   git add <file1> <file2>   # stage files by name, never git add -A
   git commit -m "Descriptive commit message"
   ```

4. Push the branch to remote:
   ```bash
   git push origin feature/your-feature-name
   ```

5. Create a pull request on GitHub:
   ```bash
   gh pr create --title "Descriptive title" --body "Description of changes"
   ```

## Do not merge your own PRs

Always let the repository owner merge your pull requests. Do not use `gh pr merge` or merge via the GitHub UI.

## Clean up branches after merging

After a PR is merged, delete the feature branch locally and remotely:
```bash
git checkout main
git branch -D feature/your-feature-name
git push origin --delete feature/your-feature-name
```

## Summary

- Always branch from latest main
- Open PRs for all changes
- Never merge your own PRs
- Clean up branches after merge
