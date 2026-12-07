# Colony Parameter Reference

This page inventories every tunable value that governs colonies and the units they spawn. Everything below was read from the source; line numbers refer to the current `main`.

**Where parameters live:**

- Named constants and the default world config: `src/sim/types.ts` (`DEFAULT_CONFIG` at line 167, gene bases at lines 147–165).
- Behavior constants and inline magic numbers: `src/sim/world.ts` (constants at lines 34–46; many gameplay values are hard-coded inline at their use sites — these are flagged *inline magic number* below).
- Per-colony randomization ranges: the gene clamps in `src/sim/world.ts` (`clampGenes`, lines 222–235) and the gene bases in `src/sim/types.ts`.

**Settings UI:** none of these parameters are exposed in the in-game menu. The settings UI (`src/render/hud.ts`) only exposes render quality and water filter settings. All simulation values are fixed at startup; `createWorld()` accepts a `SimConfig` override, but the shipped app never overrides anything except in the field guide demo (`src/render/guide.ts:15`).

**Units:** the simulation runs at a fixed 60 Hz (`TICK_HZ`, `src/sim/types.ts:147`). Speeds are in world units **per tick**, not per second. Lifetimes are in ticks (60 ticks = 1 second). Probabilities are per-event unless noted.

---

## Colony

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| `radius` (start) | 30 | world units | `src/sim/world.ts:197` | Initial drawn size of every colony; the state field exists but the drawn size is computed from population instead (see formula below). |
| Colony drawn radius | formula | world units | `src/sim/math.ts:17` | `colonyRadius(pop) = (64 + pop × 24) / 9`; the colony graphic grows with its live gatherer count. |
| Colony move speed | `2.4 × (homeSpeed / BASE_HOME_SPEED)` | world units per tick | `src/sim/world.ts:324` | How fast a colony body swims toward a split destination; **2.4 is an inline magic number**, scaled by the `homeSpeed` gene (base 100, clamp 40–180). |
| Colony steer agility | 0.35 | world units per tick | `src/sim/world.ts:325` | Per-tick acceleration cap toward the destination; **inline magic number**. Acts like max acceleration in the `steer()` model (`src/sim/math.ts:37`). |
| Colony arrival distance | 6 | world units | `src/sim/world.ts:330` | Colony snaps to its destination and stops when within this distance. |
| Colony minimum separation | `min(780, w × 0.22, h × 0.28)` | world units | `src/sim/world.ts:127` | Minimum distance between starting colonies, where `w`/`h` are world width/height; **780 is an inline magic number**. |
| Start placement inset | 30 | world units | `src/sim/world.ts:140–143` | Colonies spawn in the middle third of the world, inset by this amount. |
| Start placement attempts | 48 | count | `src/sim/world.ts:139` | Rejection-sampling tries per colony; falls back to the probe furthest from all existing colonies. |
| `genes.startingMaxPopulation` | base 12, clamp 6–24 | count | `src/sim/types.ts:31`, `src/sim/world.ts:225` | Population trigger for the colony: once live gatherers exceed it, the colony buds a vacuole or splits. |
| Population cap (effective) | formula | count | `src/sim/world.ts:651` | `maxPop = startingMaxPopulation + vacuoles × OUTPOST_POPULATION`; each vacuole raises the cap by 3. |
| `genes.maxAge` (gatherer lifetime) | base `48 × TICK_HZ` = 2880 ticks, clamp 1200–6600 ticks | ticks | `src/sim/types.ts:33`, `src/sim/world.ts:226` | How long each gatherer born to this colony lives before dying of old age. |
| Colony lifespan | **not present** | — | — | Colonies do not age or die of old age; a colony dies only when its population hits 0 (`src/sim/world.ts:652–655`), which also kills its vacuoles. |
| Colony death condition | pop === 0 | condition | `src/sim/world.ts:652–655` | Colony is removed and all its vacuoles killed when no living gatherers remain. |
| Colony drag | **not present** | — | — | Colony movement is velocity-steered with no drag term; velocity is zeroed on arrival. |
| Colony food capacity | none | — | — | `colony.food` is an uncapped accumulator of nutrient value; there is no storage limit. |
| Gatherer spawn rule | `food > cost` | energy | `src/sim/world.ts:641` | Checked once per second (every `MAJOR_EVERY` ticks): if the colony can pay a gatherer it spawns one. |
| Gatherer cost (`villagerCost`) | formula | energy | `src/sim/world.ts:106–117` | `cost = (homeSpeed/100 + 2×agility/0.1 + 12×maxSpeed/2 + 6×maxAge/2880 + 2×maxPop/12 + 3×strength/7 + vacuoles²) × 0.8`; genes are priced against their base values, and each existing vacuole squares up the cost. The `0.8` multiplier is an inline magic number. |
| New-gatherer spawn offset | 16 | world units | `src/sim/world.ts:645–646` | Distance from the colony center where a newly born gatherer appears. |
| Split color drift | ±42, clamp 40–255 | unitless (0–255 color) | `src/sim/world.ts:725–727` | Per-channel color mutation when a colony splits. |
| Split destination search | 460 | world units | `src/sim/world.ts:730` | Distance hint for finding a split destination; fallback offset if no spot is found is `+360, +240` world units (`src/sim/world.ts:735–736`). |
| Vacuole bud spot search | 150 | world units | `src/sim/world.ts:709` | Distance hint when picking where a new vacuole buds. |
| `genes.adventurousness` | base 0.2, clamp 0.05–0.9 | probability | `src/sim/types.ts:30`, `src/sim/world.ts:224` | How far from home a colony places new vacuoles and split destinations, and how often its gatherers take long-haul foraging trips. |
| `genes.expansionRate` | base 0.5, clamp 0.08–0.85 | probability per second | `src/sim/world.ts:233`, `types.ts:159` | Per-second chance an overcrowded colony with no vacuoles buds its first one, instead of splitting. |
| `genes.villagerAggressiveness` | base 0.1, clamp 0.02–0.55 | probability per second | `src/sim/types.ts:37`, `src/sim/world.ts:230` | Per-second chance an overcrowded colony reabsorbs (kills) its newest vacuole instead of budding more. |
| Vacuole reabsorb margin | 2 | count | `src/sim/world.ts:669` | A vacuole is culled only when population is below `maxPop − OUTPOST_POPULATION − 2`. |
| `genes.villagerStrength` | base 7, clamp 3–14 | unclear | `src/sim/types.ts:39`, `src/sim/world.ts:232` | Stored per colony for future warrior combat; **not read by any current behavior** (only priced into `villagerCost`). |
| `genes.villagerHeroism` | base 0.01, clamp 0–0.08 | unclear | `src/sim/types.ts:38`, `src/sim/world.ts:231` | Stored per colony for future warrior behavior; **not read by any current behavior**. |
| Gene mutation rate | 0.2 | spread | `src/sim/types.ts:158` | Each split, every gene is multiplied by a random factor within ±20% (multiplicative per gene). |
| Starting gene variability | 0.5 | spread | `src/sim/types.ts:160` | Spread applied to each colony's starting genes: each gene is scaled by a random factor within ±50%. |

## Gatherer

There is no separate "Gatherer" constant block; the values below are per-entity fields set at creation plus behavior constants at use sites.

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| `radius` | 10 | world units | `src/sim/world.ts:272` | **Inline magic number.** Gatherer drawn/hit radius; also sets the pickup distance (gatherer rim touching a nutrient rim grabs it, `src/sim/world.ts:564`). |
| `deathTick` | `bornTick + floor(genes.maxAge)` | ticks | `src/sim/world.ts:271` | Old-age death; checked every tick in `stepWorld` (`src/sim/world.ts:90`). |
| Initial gatherer lifetime | `maxAge × (0.42 + random × 0.58)` | ticks | `src/sim/world.ts:173–175` | Starting gatherers spawn already mid-life: 42%–100% of a full lifetime remaining. |
| Initial gatherer spawn offsets | 54 horizontal, 42 vertical | world units | `src/sim/world.ts:172` | **Inline magic numbers.** Starting gatherers are placed in a ring around the colony at these offsets. |
| Movement: max speed | `genes.villagerMaxSpeed` | world units per tick | `src/sim/types.ts:153`, `src/sim/world.ts:229` | Base 2, clamp 0.8–3.4; per-gatherer top speed (it is the colony's gene, shared by all its gatherers). |
| Movement: max acceleration | `genes.villagerAgility` | world units per tick² | `src/sim/types.ts:154`, `src/sim/world.ts:228` | Base 0.1, clamp 0.04–0.35; the `steer()` model caps each tick's velocity change at this amount (`src/sim/math.ts:37–42`). |
| Turning / drag | **not present** | — | — | There is no separate turning-rate or drag constant; `steer()` caps the step toward the target by agility, which implicitly bounds turning. |
| Sensing / detection radius | `280 + adventurousness × 980` | world units | `src/sim/world.ts:778` | **Inline magic numbers (280, 980).** How far a gatherer looks for a free nutrient to target; there is no per-tick vision scan — food targeting is instant when a task is assigned, limited only by this search radius. |
| Long-haul trip probability | `adventurousness × 0.85` | probability | `src/sim/world.ts:777` | Chance a new task is a random far-away nutrient instead of the nearest one. |
| Wander target distance | `80 + random × 220` | world units | `src/sim/world.ts:789` | **Inline magic numbers.** Where a gatherer wanders when no food is in range. |
| Wander arrival distance | 16 | world units | `src/sim/world.ts:606` | Wander task re-picks when the gatherer gets within this distance. |
| Random nutrient sampling steps | 48 | count | `src/sim/world.ts:839` | How many nutrients are scanned looking for a random unreserved one. |
| Spatial hash cell | 200 | world units | `src/sim/world.ts:34` | **Inline magic number.** Lookup grid cell size used for nutrient searches. |
| World margin | 28 | world units | `src/sim/world.ts:35` | Gatherers, colonies, and nutrients are clamped this far inside the world edge. |
| Lifespan (old age) | from colony `maxAge` gene | ticks | `src/sim/types.ts:149` | See colony table; there is no starvation death — gatherers only die of age or when their colony dies (`src/sim/world.ts:343–345`). |
| Safety cap | 500 | count | `src/sim/types.ts:165` | No new gatherers are born once 500 are alive worldwide. |

## Vacuole (outpost / drop-off point)

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| Spawn cost | none | energy | `src/sim/world.ts:656–666` | Budding is free of food cost: it happens as the overcrowding response when population exceeds the cap, without deducting `colony.food` (only gatherer spawn deducts `villagerCost`). |
| Spawn interval | 1 per second, at most | ticks | `src/sim/world.ts:96`, `src/sim/types.ts:148` | Colony logic (bud/split) runs once per `MAJOR_EVERY = 60` ticks; at most one bud or split per colony per major tick. |
| Cap per colony (`MAX_VACUOLES`) | 6 | count | `src/sim/types.ts:163` | A colony never buds more than 6 vacuoles. |
| Population credit (`OUTPOST_POPULATION`) | 3 | count | `src/sim/types.ts:161` | Each vacuole raises the colony's effective population cap by 3, which suppresses splitting. |
| `radius` | `colony.radius × 0.82` | world units | `src/sim/world.ts:716` | **Inline magic number (0.82).** Drawn size of the vacuole; also the drop-off pickup radius for gatherers (gatherer rim + vacuole rim, `src/sim/world.ts:885`). |
| Placement distance | `adventurousness`-scaled | world units | `src/sim/world.ts:760–768` | New vacuoles land roughly at the colony's furthest vacuole distance (or `distanceHint/2` for the first) plus up to `2 × adventurousness × distanceHint` extra; 10 placement attempts with a 110-world-unit world margin. |
| Lifespan / health | **not present** | — | — | Vacuoles have no lifespan, health, or death conditions other than being culled when a colony is under its reduced cap (`src/sim/world.ts:667–673`) or dying with the colony (`src/sim/world.ts:654`). |
| Movement / drag / sensing | **not present** | — | — | Vacuoles are static drop-off points; they store only position and radius. |

## Warrior

**Not present.** Warriors, thieves, and predators are not simulated yet (see `src/render/hud.ts:68` and `src/sim/types.ts:5`). There is no damage, range, health, cooldown, or vision code for any combat unit. The colony genes `villagerStrength`, `villagerHeroism`, and `villagerAggressiveness` exist for future use; of these only aggressiveness affects current behavior (vacuole culling, see colony table).

## Nutrient (colony food source — included because it governs the colony economy)

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| Food value range | `min = appleValue × 10`, `max = 2 × min` | energy | `src/sim/world.ts:101–104` | How much food value each nutrient carries when ripe; with default `appleValue = 1` this is 10–20 energy. |
| `appleValue` | 1 | multiplier | `src/sim/types.ts:172` | Scales the food value of every nutrient. |
| `appleAgeRate` | 1 | ratio or dimensionless factor | `src/sim/types.ts:173`, `src/sim/world.ts:615` | A dimensionless factor (not an energy amount): ripe nutrients gain `rate × 0.1` food per major tick (the 0.1 is an inline magic number) until they hit `max` and rot. |
| Rot countdown (`rotLeft`) | 5 | major ticks | `src/sim/world.ts:623` | **Inline magic number.** Rotten nutrients vanish after 5 major ticks (5 seconds). |
| `radius` | 7 | world units | `src/sim/world.ts:298` | **Inline magic number.** Drawn and pickup radius of a nutrient. |
| Delivered fade (`deliverFadeTicks`) | 600 | ticks | `src/sim/world.ts:590` | **Inline magic number.** A delivered nutrient sticks to the colony/vacuole for 600 ticks (10 s) before fading. |
| World cap (`nutrientCap`) | formula | count | `src/sim/world.ts:119–123` | `round(clamp(worldArea / 42000 × nutrientDensity, 40, 720))`; the 42000 area divisor and 40/720 clamps are inline magic numbers. |
| Refill rate | `min(8, max(0, ceil(missing / 4)))` per major tick | count per second | `src/sim/world.ts:684–685` | **Inline magic numbers.** New nutrients spawn back at up to 8 per second when below the cap. |
| `nutrientDensity` | 1 (drifts 0.99–1.01 per major tick) | multiplier | `src/sim/types.ts:171`, `src/sim/world.ts:676–682` | Live food supply; drifts up when under the gatherer cap and down when over it, bounded to 0.5×–2× the start value. |
| Gatherer world cap | `(worldWidth × worldHeight / 30000) × villagerDensity` | count | `src/sim/world.ts:676` | **Inline magic number (30000).** Drives the density feedback above; not a hard limit. |
| `villagerDensity` | 1 | multiplier | `src/sim/types.ts:174` | Scales the gatherer world cap. |
| `startingGatherers` | 4 | count | `src/sim/types.ts:176` | Gatherers each colony starts with. |
| Carry physics: `CARRY_TAIL` | 14 | world units | `src/sim/world.ts:38` | Tow-line length behind a carrying gatherer. |
| Carry physics: `CARRY_SPRING` | 0.02 | per tick² (per unit distance) | `src/sim/world.ts:39` | Spring stiffness pulling a carried nutrient toward its tow point. |
| Carry physics: `CARRY_DAMPING` | 0.85 | per tick | `src/sim/world.ts:40` | Damping of a carried nutrient's motion relative to its carrier. |
| Carry physics: `CARRY_WAKE_PULL` | 0.25 | per unit velocity | `src/sim/world.ts:41` | How much the carrier's velocity leans the tow line into its wake. |
| Drop physics: `DROP_SLIDE_SPRING` | 0.01 | per tick² (per unit distance) | `src/sim/world.ts:42` | Push given to a delivered nutrient toward the drop point. |
| Drop physics: `DROP_SLIDE_DAMPING` | 0.9 | per tick | `src/sim/world.ts:43` | Velocity damping during the delivered slide; combined with the decay it sums to exactly the slide distance. |
| Drop physics: `DROP_SLIDE_DECAY` | 0.9 | per tick | `src/sim/world.ts:44` | Decay of the delivered push each tick. |
| Water flow: `WATER_FLOW` | 0.01 | per tick (position nudge) | `src/sim/world.ts:45` | Scales free-nutrient current drift. |
| Soft-wall nudge: `WALL_NUDGE` | 0.08 | world units per tick | `src/sim/world.ts:46` | Nudge pushing free nutrients away from an 80-world-unit border band (the 80 is an inline magic number). |
| Current clock scale | 0.016 | per tick | `src/sim/world.ts:363` | **Inline magic number.** Converts ticks to the water-current phase clock; the flow shape constants on lines 401–406 are also inline magic numbers. |
| Feeding-ground seed | 8 nutrients at 78–150 world units | count / world units | `src/sim/world.ts:309–311` | **Inline magic numbers.** Each starting colony gets 8 nutrients seeded in a ring at `78 + (k % 3) × 36` units. |

## World config (`SimConfig`, `src/sim/types.ts:167–177`)

| Name | Default | Units | Defined at | Controls |
|---|---|---|---|---|
| `worldWidth` | 6400 | world units | `src/sim/types.ts:168` | World size in world units; also feeds colony placement and the nutrient/gatherer caps. |
| `worldHeight` | 4200 | world units | `src/sim/types.ts:169` | World size in world units. |
| `colonyCount` | 5 | count | `src/sim/types.ts:170` | How many colonies start the simulation. |
| `seed` | 0x51de01 | unitless | `src/sim/types.ts:175` | RNG seed for world generation. |

## Not present

Values you might expect but which do not exist anywhere in the code:

- **Colony lifespan / aging:** colonies never age; they only die when population reaches 0.
- **Colony max speed / max acceleration as named constants:** the colony's per-tick speed (`2.4 × homeSpeed ratio`) and agility (`0.35`) are inline magic numbers in `src/sim/world.ts:324–325`, not exported constants.
- **Colony food capacity:** `colony.food` is uncapped.
- **Gatherer starvation:** gatherers die only of old age or colony loss; food never feeds gatherers directly, it feeds the colony.
- **Warriors, combat, damage, health, cooldowns, vision cones:** not simulated yet.
- **Vacuole lifespan/health/movement:** vacuoles are static and immortal except by culling or colony death.
- **Spawn intervals as timers:** colony reproduction is evaluated once per second (every `MAJOR_EVERY` ticks), not on a per-colony cooldown.