# AGENTS.md

Rules for coding agents working in this repo. Follow them exactly.

## Definition of done

A task is done only when ALL of these are true:

1. `npm run verify` passes locally (exit code 0).
2. Only expected files changed. Confirm with `scripts/check-changed-files` (run `git fetch origin main` first). It must exit 0.
3. The change is committed and pushed on a branch (never on `main`).
4. A pull request against `main` is open with a clear description of what changed and why.
5. All GitHub checks on the PR are green: `gh pr checks <n> --watch`.
6. The PR preview loads with HTTP 200: `https://megazear7.github.io/primordial/pr-preview/pr-<n>/` (it can lag a few minutes after checks pass; retry).

Use the `finish-a-pr` skill to walk through these steps. Use the `fix-failing-ci` skill when a check fails.

## Hard rules

- Never claim success without running the checks. Paste their real output.
- Make small, scoped changes. One task per PR.
- If requirements are unclear, STOP and ask. If the task appears to be already done, STOP and say so. Never open an empty PR.
- Never edit anything under `.github/workflows/` unless the task explicitly says so.
- Do not add unrelated files: no build output, no `dist/`, no `node_modules/`, no generated files (such as `src/build-info.ts`), no logs, no `.env*`, no scratch or notes files.
- Stage files by name. Do not use `git add -A` or `git add .`.
- Never merge a PR, force-push, or push to `main`.
- Do not skip, delete, or weaken tests to make checks pass.

## Reading failing CI

```bash
gh pr checks <n>                                  # which checks failed
gh run list --branch <branch> --limit 5           # find the run id
gh run view <run-id> --log-failed                 # read the failing log lines
```

Fix the cause, run `npm run verify`, commit, push, and run `gh pr checks <n> --watch` again. Repeat until green.

## Documenting parameters

- Every parameter table in `docs/` must have a "Defined at" column, and every row must cite the definition as `path:line` (for example `src/sim/world.ts:197`). A range `path:start–end` is allowed only for multi-line definitions.
- The Units column describes the value itself. Use one of: world units; world units per tick; world units per tick²; ticks; seconds; count; energy; probability (only for a chance in [0,1] that something happens per event or per time step); ratio or dimensionless factor (a multiplier); spread (a ± fractional range such as 0.2 meaning ±20%); condition (a boolean predicate such as `pop === 0`); unitless; unclear.
- Never label a spread, a multiplier, or a predicate as a probability.
- A row's units, value and description must agree with each other. Do not describe a row two contradictory ways.

## Project overview

Primordial is a browser microbial colony simulation (a PWA) deployed to GitHub Pages.

- Language: TypeScript (strict mode), ES modules. Node 22.
- Rendering: Pixi.js v8 with a custom WebGL water filter.
- Build: Vite with `vite-plugin-pwa`. Config: `vite.config.ts`.
- Tests: Vitest, Node environment. Test files sit next to the code as `src/**/*.test.ts`.
- No linter is configured.

### Commands

| Command | What it does |
| --- | --- |
| `npm ci` | Install exact dependencies from `package-lock.json`. |
| `npm run dev` | Dev server at http://localhost:5173/. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | `vitest run` (all `src/**/*.test.ts`). |
| `npm run build` | Typecheck plus production build into `dist/`. |
| `npm run verify` | Typecheck, tests, then build. Stops at the first failure. Run before every push. |

### Directories

- `src/main.ts`: app entry. Wires Pixi, camera, HUD, input, and the fixed 60 Hz simulation loop.
- `src/sim/`: simulation (world rules, math, seeded RNG, types, serialize). Must NOT import Pixi or touch the DOM. State is plain JSON.
- `src/render/`: camera, Pixi scene, water filter, textures, HUD, field guide, input, quality presets, water settings.
- `src/layout.ts`, `src/storage.ts`, `src/pwa.ts`: device layout, `localStorage` helpers, service worker registration.
- `public/`: static icons. `scripts/`: helper scripts. `docs/`: design notes.
- `.github/workflows/`: Pages deploy and PR preview. Do not edit.
- `.opencode/skill/`: OpenCode skills for this repo.

### Conventions

- 2-space indent, single quotes, semicolons, trailing commas in multiline literals.
- File names are kebab-case (`frame-timing.ts`). Functions and variables camelCase, types and classes PascalCase, constants UPPER_SNAKE_CASE.
- Use `import type` for type-only imports.
- Physics constants are per fixed tick. Never scale them by elapsed time. Read "Physics Rules" in `README.md` before changing simulation code.
- Add or update a colocated `*.test.ts` when you change behavior in `src/sim/` or `src/render/` logic.
- Update `README.md` when you change controls, commands, or documented behavior.
- Commit messages: short imperative summary (for example `Add desktop keyboard shortcuts`).
