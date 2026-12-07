# Primordial

A hands-off microbial colony simulation. Glowing colonies send flagellates out through a much larger watery world to gather drifting nutrients, bring them home, and grow. You watch, pan, and zoom. The rules are the old [village](https://github.com/megazear7/canvas-play) simulation (homes, gatherers, ripening apples, outposts, splits) recast as a microscope slide.

This is stage 1: the running world and field guide, without save slots.

## Physics Rules

The simulation advances one fixed step per 60 Hz tick, and every physics constant is per tick. The world clock (`state.tick`) only drives time-varying effects such as the water currents. It is never an integration step: a spring scaled by elapsed time gets stiffer the longer the world runs, until it goes unstable.

Nutrients follow these rules:

1. **A state change never moves a nutrient.** Pickup, drop-off, and every other release (a carrier dying, a nutrient rotting) zero `vx`, `vy`, `ax`, and `ay` and leave `x`/`y` where they are. The new state's forces start from that exact spot, so nothing has to correct a position gap.
2. **Carried nutrients are towed.** A gentle spring (0.02) pulls the nutrient toward a point 14 px from its gatherer along the tow line. The line starts where the nutrient was grabbed and leans into the gatherer's wake (0.25 × its velocity), so the nutrient swings round to trail behind instead of cutting across the gatherer. Damping (0.85) acts on motion relative to the gatherer, so the nutrient keeps pace rather than lagging further behind at speed.
3. **Free nutrients drift by direct position nudges.** Water flow adds `flow × 0.01` to the position, and the soft walls nudge it by 0.08. Currents never build up velocity.
4. **Delivered nutrients ease toward the drop point and stick where they touch its edge.** Drop-off sets a push of 0.01 × the distance to the colony or vacuole center. Each tick the velocity is damped by 0.9 and the push decays by 0.9, which adds up to exactly that distance with no overshoot. The slide happens in the body's frame, so a moving colony or vacuole carries the nutrient along. The moment the nutrient's rim touches the drawn edge it stops and stays at that contact point: same direction from the center and same distance past the edge, so it follows the body as it moves, grows, or shrinks until it fades out or rots. If the body dies, the nutrient stays where it was.

Gatherers and colonies steer with limited acceleration (agility) and a top speed.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173/).

```bash
npm test
npm run build
npm run preview
```

## Controls

The same build serves phones, tablets, desktops, and televisions.

| Input | Action |
| --- | --- |
| One finger or mouse drag | Pan |
| Tap or click a colony or gatherer | Open its statistics pop-up; tap empty space, the same entity again, or press Escape to close it |
| Pinch, mouse wheel, or trackpad scroll | Zoom toward the pointer |
| Arrow keys or WASD | Pan (hold to accelerate) |
| `+` / `−`, numpad, Page Up / Page Down, channel or media skip keys | Zoom toward the center |
| Home | Recenter the slide |
| Enter on the slide | Open the menu |
| Arrow keys in the menu | Navigate controls; scroll the field guide |
| Escape or Back | Return to the menu or slide |
| Water settings sliders | Arrow keys adjust; Tab moves between controls |
| Minimap drag or click | Jump the view |

Quality is Low, Medium, or High. The first visit picks a default from screen size, pixel ratio, memory, and CPU count, and remembers a manual choice in `localStorage`. The slide always draws at the screen's full pixel density, so creatures, edges, and text stay crisp on phones, tablets, and high-DPI displays. Quality only lowers the resolution of the costly caustic light web, which is smoothly upscaled; a 4K television starts on Medium so the caustics are not a full 8-megapixel shader unless you ask for High.
The corner menu also contains live statistics and a field guide. The minimap shows colonies, their membrane territories and vacuoles, and the current viewport, but not individual gatherers or nutrients.

Tapping or clicking a colony or gatherer opens a statistics pop-up beside it: colony genes, gatherer traits, and live counters such as population, food, age, and generation. It follows the entity, clamps itself inside the viewport, scrolls when content is tall, and never pauses the simulation. Close it by tapping empty space, tapping the same entity again, or pressing Escape.

Open **Water settings** from the menu to tune the strength, scale, and speed of each water effect. Changes apply immediately and are remembered locally where storage is available. For a TV remote without Tab, enable **TV arrow navigation**: up/down move between controls and left/right adjust sliders. Turn it off to restore normal four-arrow slider adjustment. **Restore defaults** resets all values to 1; **Copy JSON** copies the current settings (or displays them for manual copying if clipboard access is unavailable). **Water-only view** hides the simulation to make tuning easier; use **Show simulation** in settings or **Exit water-only view** beside the menu to return, even after closing the panel. Reduced-motion preferences and graphics quality still apply.

## GitHub Pages

The site is meant to be served at `https://megazear7.github.io/primordial/`.

1. In the repository, open **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions**.
3. Merge this project to `main`.

`.github/workflows/pages.yml` rebuilds production and every open same-repository PR and deploys them together with `actions/deploy-pages`. It always runs from `main`, because the `github-pages` environment rejects `refs/pull/<number>/merge`. Opening, updating, reopening, or closing a PR runs `.github/workflows/pr-preview.yml` on `pull_request`, which only checks the PR; `pages.yml` follows it through `workflow_run` and deploys. Each deploy writes `/primordial/pr-preview/manifest.json`, and `workflow_run` deploys skip the build when `main` and every open PR head already match it, so a failed preview is retried on the PR's next commit, the next `main` change, or a manual run. If a PR run is held at `action_required` (for example a Copilot push awaiting approval) and GitHub sends no `workflow_run` event for it, approving the run or turning off the Copilot cloud agent's "Require approval for workflow runs" setting lets the preview deploy. The workflow comments on each eligible PR with its public `/primordial/pr-preview/pr-<number>/` link. Fork PRs are excluded. Each preview is built by merging the PR head onto current `main`, so even older branches get the preview isolation changes; conflicts must be resolved before deployment. Closing or merging a PR removes its preview on the next successful deployment. All builds must succeed before deployment, so a broken or conflicting PR delays production updates and preview cleanup rather than silently deleting other previews. The shared Pages concurrency group serializes deployments. PRs targeting a different base branch receive automatic updates only if that base has the workflow, and the `github-pages` environment must allow deployments from that branch.

Production uses `BASE_PATH=/primordial/`; each preview uses its own base and settings keys. Previews intentionally have no service worker or offline support, so revisiting a preview fetches the latest deployment. The production worker excludes preview navigations. Visitors with an older production worker may need to accept the production update or unregister that worker before opening a preview for the first time. There is no `CNAME` yet.

## Install and offline

The production build is a progressive web app. It precaches the page, scripts, styles, and icons, so the slide opens with no network after one online visit. A newer deploy waits until you choose **Update**, then the new service worker takes over and reloads once onto the fresh cache.

Manifest scope, start URL, and the service worker follow Vite's `base`:

- GitHub Pages sets `BASE_PATH=/primordial/`.
- `primordial.alexlockhart.me` should be built with `BASE_PATH=/` or with the variable unset. The app does not hardcode `/primordial/`.

Install it from the browser (Chrome and Edge show an install icon; on iPhone use Share → Add to Home Screen). Icons include 192 and 512 any-purpose, maskable copies of both, and a 180px Apple touch icon. Display is standalone and orientation is any, so landscape and portrait both work.

`npm run dev` does not register a service worker. Use `npm run build` and `npm run preview` to try the offline app. For the Pages path, build and preview with `BASE_PATH=/primordial/`.

iOS does not offer an install prompt, ignores maskable icons, and can evict the cache after a long time unused. A new version is picked up the next time the home-screen app is opened, not while it sits in the background.

The build targets ES2020, but older Samsung Tizen and Fire TV Silk browsers may still lack required JavaScript APIs, WebGL support, or shader features. The full-screen water filter may also be slow on TV GPUs; try Low quality. Compatibility and the 30 FPS target have not been verified on representative TVs.

## Layout

- `src/sim` is the simulation. It does not import Pixi. State is plain JSON (`version: 1`) via `serialize` / `deserialize`.
- `src/render` is the camera, Pixi scene, water filter, HUD, and input.
- Fixed 60 Hz simulation steps, independent of the display rate. A slow frame runs at most three steps so it cannot spiral.
- The world is 6400×4200. The camera starts centered on a colony, zoomed so gatherers stay readable on a phone and a television. Drag, pinch, wheel, and keys pan and zoom, clamped to the slide. The minimap sits in a corner and scales with the layout.
- Nutrient physics integrate one fixed step per tick and never teleport a nutrient when it is picked up or dropped off. See [Physics Rules](#physics-rules).
- One full-screen WebGL filter at native resolution does ripple refraction, world-locked caustics (rendered in a separate quality-scaled pass) whose light web slowly drifts and morphs (Caustics Speed sets how fast it evolves), bloom, film grain, and an elliptical microscope vignette. Quality turns those down. Foreground and background debris are blurred on Medium and High.

Warriors, thieves, and predators are not simulated yet. Colony genes already store strength, heroism, and aggressiveness for them. Vacuoles are the budded drop-off points (the old outposts), and overcrowded colonies split into mutated daughters. Births pause above 500 gatherers so a long session stays smooth. That ceiling is a stage-1 guard, not a rule from the original village.
