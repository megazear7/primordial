# Colony Parameter Reference

This page inventories every tunable value that governs colonies and the units they spawn. Everything below was read from the source; line numbers refer to the current `main`.

**Where parameters live:**

- The genome type: `Genes` in `src/sim/types.ts:29`.
- Gene base values: the `BASE_*` constants in `src/sim/types.ts` (lines 175–199) and `DEFAULT_CONFIG` at `src/sim/types.ts:203`.
- Gene clamps (per-gene min/max and integer flag): `GENE_RANGES` in `src/sim/genes.ts:59`.
- Starting-gene and split-mutation rules: `src/sim/genes.ts:104` and `src/sim/genes.ts:116`.
- Behavior constants and inline magic numbers: `src/sim/world.ts` (constants at lines 28–40; some gameplay values are hard-coded inline at their use sites — these are flagged *inline magic number* below).

Every gene is stored per colony and read from the owning colony's `genes` object at each behavior site. Genes with base = today's value and clamp `[0.5 × base, 2 × base]` were moved out of inline magic numbers or global constants; existing genes keep their names, bases, and clamps.

**Settings UI:** none of these parameters are exposed in the in-game menu. The settings UI (`src/render/hud.ts`) only exposes render quality and water filter settings. All simulation values are fixed at startup; `createWorld()` accepts a `SimConfig` override, but the shipped app never overrides anything except in the field guide demo (`src/render/guide.ts:15`).

**Units:** the simulation runs at a fixed 60 Hz (`TICK_HZ`, `src/sim/types.ts:173`). Speeds are in world units **per tick**, not per second. Lifetimes are in ticks (60 ticks = 1 second). Probabilities are per-event unless noted.

---

## Genome mechanics

- **Starting genes:** each gene is `clamp(base × (1 + u × STARTING_VARIABILITY))` with `u` uniform in [-1, 1] drawn from the seeded RNG, one draw per gene per colony (`src/sim/genes.ts:104`). `STARTING_VARIABILITY` = 0.5 is a spread (`src/sim/types.ts:199`).
- **Split mutation:** when a colony splits, the daughter's genes are `clamp(parent_gene × (1 + u × parent.evolutionRate))` with a fresh `u` per gene (`src/sim/genes.ts:116`). The mutation rate is itself the `evolutionRate` gene (base 0.2, clamp 0.02–0.6); there is no separate global mutation constant.
- **Integer genes:** `startingMaxPopulation`, `maxVacuoles`, and `vacuolePopulationCredit` are rounded to the nearest integer after every roll or mutation, then clamped.

## Colony genes

| Gene | Base | Clamp | Units | Defined at | Controls |
|---|---|---|---|---|---|
| `homeSpeed` | 100 | 40–180 | world units per tick (scaled) | `src/sim/types.ts:34`, `src/sim/genes.ts:63` | Colony body move speed is `2.4 × homeSpeed / 100` (the 2.4 is an inline magic number, `src/sim/world.ts:259`); also priced into `villagerCost`. |
| `colonyAgility` | 0.35 | 0.175–0.7 | world units per tick² | `src/sim/types.ts:42`, `src/sim/genes.ts:70` | Per-tick acceleration cap of the colony body toward its split destination (`src/sim/world.ts:260`). |
| `villagerAgility` | 0.1 | 0.04–0.35 | world units per tick² | `src/sim/types.ts:35`, `src/sim/genes.ts:64` | Per-gatherer max acceleration; `steer()` caps each tick's velocity change (`src/sim/world.ts:288`). |
| `villagerMaxSpeed` | 2 | 0.8–3.4 | world units per tick | `src/sim/types.ts:36`, `src/sim/genes.ts:65` | Per-gatherer top speed (`src/sim/world.ts:289`). |
| `maxAge` | 2880 ticks (48 × `TICK_HZ`) | 1200–6600 ticks | ticks | `src/sim/types.ts:33`, `src/sim/genes.ts:62` | Gatherer old-age death (`src/sim/world.ts:206`). |
| `startingMaxPopulation` | 12 | 6–24 (integer) | count | `src/sim/types.ts:31`, `src/sim/genes.ts:61` | Population trigger: once live gatherers exceed it, the colony buds a vacuole or splits (`src/sim/world.ts:586`). |
| `maxVacuoles` | 6 | 3–12 (integer) | count | `src/sim/types.ts:44`, `src/sim/genes.ts:71` | How many vacuoles the colony may bud (`src/sim/world.ts:594`). |
| `vacuolePopulationCredit` | 3 | 2–6 (integer) | count | `src/sim/types.ts:46`, `src/sim/genes.ts:72` | Each vacuole raises the colony's effective population cap by this amount (`src/sim/world.ts:586`). |
| `vacuoleSizeFactor` | 0.82 | 0.41–1.0 | multiplier | `src/sim/types.ts:48`, `src/sim/genes.ts:73` | Vacuole radius = colony radius × this factor (`src/sim/world.ts:651`). |
| `adventurousness` | 0.2 | 0.05–0.9 | probability | `src/sim/types.ts:30`, `src/sim/genes.ts:60` | Scales long-haul foraging, sensing reach, vacuole placement, and split destinations. |
| `sensingBase` | 280 | 140–560 | world units | `src/sim/types.ts:50`, `src/sim/genes.ts:74` | Nutrient search radius floor: search = `sensingBase + adventurousness × sensingScale` (`src/sim/world.ts:713`). |
| `sensingScale` | 980 | 490–1960 | world units | `src/sim/types.ts:52`, `src/sim/genes.ts:75` | Nutrient search radius scale (`src/sim/world.ts:713`). |
| `longHaulFactor` | 0.85 | 0.425–1.0 | ratio or dimensionless factor | `src/sim/types.ts:54`, `src/sim/genes.ts:76` | Long-haul chance = `adventurousness × longHaulFactor` (a probability, `src/sim/world.ts:712`). |
| `wanderMin` | 80 | 40–160 | world units | `src/sim/types.ts:56`, `src/sim/genes.ts:77` | Wander distance floor: wander = `wanderMin + random × wanderRange` (`src/sim/world.ts:726`). |
| `wanderRange` | 220 | 110–440 | world units | `src/sim/types.ts:58`, `src/sim/genes.ts:78` | Wander distance range (`src/sim/world.ts:726`). |
| `gathererCostFactor` | 0.8 | 0.4–1.6 | multiplier | `src/sim/types.ts:60`, `src/sim/genes.ts:79` | Final multiplier in `villagerCost` (`src/sim/world.ts:109`). |
| `splitSearchDistance` | 460 | 230–920 | world units | `src/sim/types.ts:62`, `src/sim/genes.ts:80` | Distance hint when a split colony searches for its destination (`src/sim/world.ts:665`). |
| `budSearchDistance` | 150 | 75–300 | world units | `src/sim/types.ts:64`, `src/sim/genes.ts:81` | Distance hint when the colony searches where to bud a vacuole (`src/sim/world.ts:644`). |
| `evolutionRate` | 0.2 | 0.02–0.6 | spread | `src/sim/types.ts:66`, `src/sim/genes.ts:82` | Per-gene split-mutation spread: each gene scales by `(1 + u × evolutionRate)` (`src/sim/genes.ts:117`). Replaces the former fixed mutation-rate constant. |
| `expansionRate` | 0.5 | 0.08–0.85 | probability per second | `src/sim/types.ts:40`, `src/sim/genes.ts:69` | Per-second chance an overcrowded colony with no vacuoles buds its first one, instead of splitting (`src/sim/world.ts:595`). |
| `villagerAggressiveness` | 0.1 | 0.02–0.55 | probability per second | `src/sim/types.ts:37`, `src/sim/genes.ts:66` | Per-second chance an overcrowded colony reabsorbs (kills) its newest vacuole (`src/sim/world.ts:605`). |
| `villagerStrength` | 7 | 3–14 | unclear | `src/sim/types.ts:39`, `src/sim/genes.ts:68` | Stored per colony for future warrior combat; only priced into `villagerCost` today. |
| `villagerHeroism` | 0.01 | 0–0.08 | unclear | `src/sim/types.ts:38`, `src/sim/genes.ts:67` | Stored per colony for future warrior behavior; not read by any current behavior. |
| Starting gene variability | 0.5 | — | spread | `src/sim/types.ts:199` | Spread applied to each colony's starting genes: each gene scales by `(1 + u × 0.5)` with `u` uniform in [-1, 1]. |

## Colony

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| `radius` (start) | 30 | world units | `src/sim/world.ts:191` | Initial drawn size of every colony; the drawn size is computed from population instead (see formula below). |
| Colony drawn radius | formula | world units | `src/sim/math.ts:16` | `colonyRadius(pop) = (64 + pop × 24) / 9`; the colony graphic grows with its live gatherer count. |
| Colony move speed | `2.4 × (homeSpeed / BASE_HOME_SPEED)` | world units per tick | `src/sim/world.ts:259` | How fast a colony body swims toward a split destination; **2.4 is an inline magic number**, scaled by the `homeSpeed` gene. |
| Colony arrival distance | 6 | world units | `src/sim/world.ts:265` | Colony snaps to its destination and stops when within this distance. |
| Colony minimum separation | `min(780, w × 0.22, h × 0.28)` | world units | `src/sim/world.ts:121` | Minimum distance between starting colonies; **780 is an inline magic number**. |
| Start placement inset | 30 | world units | `src/sim/world.ts:134` | Colonies spawn in the middle third of the world, inset by this amount. |
| Start placement attempts | 48 | count | `src/sim/world.ts:133` | Rejection-sampling tries per colony; falls back to the probe furthest from all existing colonies. |
| Population cap (effective) | formula | count | `src/sim/world.ts:586` | `maxPop = startingMaxPopulation + vacuoles × vacuolePopulationCredit`; each vacuole raises the cap by the gene's value. |
| Colony lifespan | **not present** | — | — | Colonies do not age or die of old age; a colony dies only when its population hits 0 (`src/sim/world.ts:587`), which also kills its vacuoles. |
| Colony death condition | pop === 0 | condition | `src/sim/world.ts:587` | Colony is removed and all its vacuoles killed when no living gatherers remain. |
| Colony drag | **not present** | — | — | Colony movement is velocity-steered with no drag term; velocity is zeroed on arrival. |
| Colony food capacity | none | — | — | `colony.food` is an uncapped accumulator of nutrient value; there is no storage limit. |
| Gatherer spawn rule | `food > cost` | energy | `src/sim/world.ts:576` | Checked once per second (every `MAJOR_EVERY` ticks): if the colony can pay a gatherer it spawns one. |
| Gatherer cost (`villagerCost`) | formula | energy | `src/sim/world.ts:100` | `cost = (homeSpeed/100 + 2×agility/0.1 + 12×maxSpeed/2 + 6×maxAge/2880 + 2×maxPop/12 + 3×strength/7 + vacuoles²) × gathererCostFactor`; genes are priced against their base values, and each existing vacuole squares up the cost. |
| New-gatherer spawn offset | 16 | world units | `src/sim/world.ts:580` | Distance from the colony center where a newly born gatherer appears. |
| Split color drift | ±42, clamp 40–255 | unitless (0–255 color) | `src/sim/world.ts:660` | Per-channel color mutation when a colony splits. |
| Split destination search | `splitSearchDistance` gene | world units | `src/sim/world.ts:665` | Distance hint for finding a split destination; fallback offset if no spot is found is `+360, +240` world units (`src/sim/world.ts:670`). |
| Vacuole bud spot search | `budSearchDistance` gene | world units | `src/sim/world.ts:644` | Distance hint when picking where a new vacuole buds. |
| Vacuole reabsorb margin | 2 | count | `src/sim/world.ts:604` | A vacuole is culled only when population is below `maxPop − vacuolePopulationCredit − 2`. |

## Gatherer

There is no separate "Gatherer" constant block; the values below are per-entity fields set at creation plus behavior constants at use sites.

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| `radius` | 10 | world units | `src/sim/world.ts:207` | **Inline magic number.** Gatherer drawn/hit radius; also sets the pickup distance (gatherer rim touching a nutrient rim grabs it, `src/sim/world.ts:499`). |
| `deathTick` | `bornTick + floor(genes.maxAge)` | ticks | `src/sim/world.ts:206` | Old-age death; checked every tick in `stepWorld`. |
| Initial gatherer lifetime | `maxAge × (0.42 + random × 0.58)` | ticks | `src/sim/world.ts:167` | Starting gatherers spawn already mid-life: 42%–100% of a full lifetime remaining. |
| Initial gatherer spawn offsets | 54 horizontal, 42 vertical | world units | `src/sim/world.ts:166` | **Inline magic numbers.** Starting gatherers are placed in a ring around the colony at these offsets. |
| Movement: max speed | `genes.villagerMaxSpeed` | world units per tick | `src/sim/world.ts:289` | See genome table. |
| Movement: max acceleration | `genes.villagerAgility` | world units per tick² | `src/sim/world.ts:288` | See genome table. |
| Turning / drag | **not present** | — | — | There is no separate turning-rate or drag constant; `steer()` caps the step toward the target by agility, which implicitly bounds turning. |
| Sensing / detection radius | `sensingBase + adventurousness × sensingScale` | world units | `src/sim/world.ts:713` | How far a gatherer looks for a free nutrient to target; food targeting is instant when a task is assigned, limited only by this search radius. |
| Long-haul trip probability | `adventurousness × longHaulFactor` | probability | `src/sim/world.ts:712` | Chance a new task is a random far-away nutrient instead of the nearest one. |
| Wander target distance | `wanderMin + random × wanderRange` | world units | `src/sim/world.ts:726` | Where a gatherer wanders when no food is in range. |
| Wander arrival distance | 16 | world units | `src/sim/world.ts:541` | Wander task re-picks when the gatherer gets within this distance. |
| Random nutrient sampling steps | 48 | count | `src/sim/world.ts:776` | How many nutrients are scanned looking for a random unreserved one. |
| Spatial hash cell | 200 | world units | `src/sim/world.ts:28` | **Inline magic number.** Lookup grid cell size used for nutrient searches. |
| World margin | 28 | world units | `src/sim/world.ts:29` | Gatherers, colonies, and nutrients are clamped this far inside the world edge. |
| Lifespan (old age) | from colony `maxAge` gene | ticks | `src/sim/types.ts:175` | See colony table; there is no starvation death — gatherers only die of age or when their colony dies. |
| Safety cap | 500 | count | `src/sim/types.ts:201` | No new gatherers are born once 500 are alive worldwide. |

## Vacuole (outpost / drop-off point)

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| Spawn cost | none | energy | `src/sim/world.ts:643` | Budding is free of food cost: it happens as the overcrowding response when population exceeds the cap, without deducting `colony.food` (only gatherer spawn deducts `villagerCost`). |
| Spawn interval | 1 per second, at most | ticks | `src/sim/world.ts:90`, `src/sim/types.ts:174` | Colony logic (bud/split) runs once per `MAJOR_EVERY = 60` ticks; at most one bud or split per colony per major tick. |
| Cap per colony | `genes.maxVacuoles` | count | `src/sim/world.ts:594` | See genome table. |
| Population credit | `genes.vacuolePopulationCredit` | count | `src/sim/world.ts:586` | See genome table. |
| `radius` | `colony.radius × genes.vacuoleSizeFactor` | world units | `src/sim/world.ts:651` | Drawn size of the vacuole; also the drop-off pickup radius for gatherers (gatherer rim + vacuole rim, `src/sim/world.ts:822`). |
| Placement distance | `adventurousness`-scaled | world units | `src/sim/world.ts:697` | New vacuoles land roughly at the colony's furthest vacuole distance (or `distanceHint/2` for the first) plus up to `2 × adventurousness × distanceHint` extra; 10 placement attempts with a 110-world-unit world margin. |
| Lifespan / health | **not present** | — | — | Vacuoles have no lifespan, health, or death conditions other than being culled when a colony is under its reduced cap (`src/sim/world.ts:604`) or dying with the colony. |
| Movement / drag / sensing | **not present** | — | — | Vacuoles are static drop-off points; they store only position and radius. |

## Warrior

**Not present.** Warriors, thieves, and predators are not simulated yet (see `src/render/hud.ts:68` and `src/sim/types.ts:5`). There is no damage, range, health, cooldown, or vision code for any combat unit. The colony genes `villagerStrength`, `villagerHeroism`, and `villagerAggressiveness` exist for future use; of these only aggressiveness affects current behavior (vacuole culling, see colony table).

## Nutrient (colony food source — included because it governs the colony economy)

| Name | Value | Units | Defined at | Controls |
|---|---|---|---|---|
| Food value range | `min = appleValue × 10`, `max = 2 × min` | energy | `src/sim/world.ts:95` | How much food value each nutrient carries when ripe; with default `appleValue = 1` this is 10–20 energy. |
| `appleValue` | 1 | multiplier | `src/sim/types.ts:208` | Scales the food value of every nutrient. |
| `appleAgeRate` | 1 | ratio or dimensionless factor | `src/sim/types.ts:209`, `src/sim/world.ts:550` | A dimensionless factor (not an energy amount): ripe nutrients gain `rate × 0.1` food per major tick (the 0.1 is an inline magic number) until they hit `max` and rot. |
| Rot countdown (`rotLeft`) | 5 | major ticks | `src/sim/world.ts:558` | **Inline magic number.** Rotten nutrients vanish after 5 major ticks (5 seconds). |
| `radius` | 7 | world units | `src/sim/world.ts:233` | **Inline magic number.** Drawn and pickup radius of a nutrient. |
| Delivered fade (`deliverFadeTicks`) | 600 | ticks | `src/sim/world.ts:525` | **Inline magic number.** A delivered nutrient sticks to the colony/vacuole for 600 ticks (10 s) before fading. |
| World cap (`nutrientCap`) | formula | count | `src/sim/world.ts:113` | `round(clamp(worldArea / 42000 × nutrientDensity, 40, 720))`; the 42000 area divisor and 40/720 clamps are inline magic numbers. |
| Refill rate | `min(8, max(0, ceil(missing / 4)))` per major tick | count per second | `src/sim/world.ts:620` | **Inline magic numbers.** New nutrients spawn back at up to 8 per second when below the cap. |
| `nutrientDensity` | 1 (drifts 0.99–1.01 per major tick) | multiplier | `src/sim/types.ts:207`, `src/sim/world.ts:613` | Live food supply; drifts up when under the gatherer cap and down when over it, bounded to 0.5×–2× the start value. |
| Gatherer world cap | `(worldWidth × worldHeight / 30000) × villagerDensity` | count | `src/sim/world.ts:611` | **Inline magic number (30000).** Drives the density feedback above; not a hard limit. |
| `villagerDensity` | 1 | multiplier | `src/sim/types.ts:210` | Scales the gatherer world cap. |
| `startingGatherers` | 4 | count | `src/sim/types.ts:212` | Gatherers each colony starts with. |
| Carry physics: `CARRY_TAIL` | 14 | world units | `src/sim/world.ts:32` | Tow-line length behind a carrying gatherer. |
| Carry physics: `CARRY_SPRING` | 0.02 | per tick² (per unit distance) | `src/sim/world.ts:33` | Spring stiffness pulling a carried nutrient toward its tow point. |
| Carry physics: `CARRY_DAMPING` | 0.85 | per tick | `src/sim/world.ts:34` | Damping of a carried nutrient's motion relative to its carrier. |
| Carry physics: `CARRY_WAKE_PULL` | 0.25 | per unit velocity | `src/sim/world.ts:35` | How much the carrier's velocity leans the tow line into its wake. |
| Drop physics: `DROP_SLIDE_SPRING` | 0.01 | per tick² (per unit distance) | `src/sim/world.ts:36` | Push given to a delivered nutrient toward the drop point. |
| Drop physics: `DROP_SLIDE_DAMPING` | 0.9 | per tick | `src/sim/world.ts:37` | Velocity damping during the delivered slide; combined with the decay it sums to exactly the slide distance. |
| Drop physics: `DROP_SLIDE_DECAY` | 0.9 | per tick | `src/sim/world.ts:38` | Decay of the delivered push each tick. |
| Water flow: `WATER_FLOW` | 0.01 | per tick (position nudge) | `src/sim/world.ts:39` | Scales free-nutrient current drift. |
| Soft-wall nudge: `WALL_NUDGE` | 0.08 | world units per tick | `src/sim/world.ts:40` | Nudge pushing free nutrients away from an 80-world-unit border band (the 80 is an inline magic number). |
| Current clock scale | 0.016 | per tick | `src/sim/world.ts:298` | **Inline magic number.** Converts ticks to the water-current phase clock; the flow shape constants on lines 337–341 are also inline magic numbers. |
| Feeding-ground seed | 8 nutrients at 78–150 world units | count / world units | `src/sim/world.ts:246` | **Inline magic numbers.** Each starting colony gets 8 nutrients seeded in a ring at `78 + (k % 3) × 36` units. |

## World config (`SimConfig`, `src/sim/types.ts:17`)

| Name | Default | Units | Defined at | Controls |
|---|---|---|---|---|
| `worldWidth` | 6400 | world units | `src/sim/types.ts:204` | World size in world units; also feeds colony placement and the nutrient/gatherer caps. |
| `worldHeight` | 4200 | world units | `src/sim/types.ts:205` | World size in world units. |
| `colonyCount` | 5 | count | `src/sim/types.ts:206` | How many colonies start the simulation. |
| `seed` | 0x51de01 | unitless | `src/sim/types.ts:211` | RNG seed for world generation. |

## Not present

Values you might expect but which do not exist anywhere in the code:

- **Colony lifespan / aging:** colonies never age; they only die when population reaches 0.
- **A global mutation-rate constant:** the mutation rate is now the per-colony `evolutionRate` gene (`src/sim/types.ts:197`); the former `MUTATION_RATE` constant was removed.
- **Colony food capacity:** `colony.food` is uncapped.
- **Gatherer starvation:** gatherers die only of old age or colony loss; food never feeds gatherers directly, it feeds the colony.
- **Warriors, combat, damage, health, cooldowns, vision cones:** not simulated yet.
- **Vacuole lifespan/health/movement:** vacuoles are static and immortal except by culling or colony death.
- **Spawn intervals as timers:** colony reproduction is evaluated once per second (every `MAJOR_EVERY` ticks), not on a per-colony cooldown.