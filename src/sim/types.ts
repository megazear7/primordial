/**
 * Plain JSON save schema, version 1.
 *
 * The simulation is a bag of data. Rendering never writes these objects.
 * Later stages can add warriors, thieves, and predators as new arrays and
 * bump `version` (or tolerate missing arrays) without changing these records.
 *
 * Mapped from the old village sim:
 * - colonies  ← homes
 * - gatherers ← gatherer villagers
 * - nutrients ← apples (ripen, then rot)
 * - vacuoles  ← outposts / drop-off points
 * Genes that warriors and heroes will read later (strength, heroism,
 * aggressiveness) are already stored on each colony.
 */

export interface SimConfig {
  worldWidth: number;
  worldHeight: number;
  colonyCount: number;
  nutrientDensity: number;
  appleValue: number;
  appleAgeRate: number;
  villagerDensity: number;
  seed: number;
  startingGatherers: number;
}

export interface Genes {
  adventurousness: number;
  startingMaxPopulation: number;
  /** Lifetime of a gatherer, in simulation ticks (60 ticks = 1 second). */
  maxAge: number;
  homeSpeed: number;
  villagerAgility: number;
  villagerMaxSpeed: number;
  villagerAggressiveness: number;
  villagerHeroism: number;
  villagerStrength: number;
  expansionRate: number;
  /** Per-tick acceleration cap toward the colony's move destination (world units per tick²). */
  colonyAgility: number;
  /** How many vacuoles the colony may bud (count). */
  maxVacuoles: number;
  /** Extra effective population cap each vacuole grants (count). */
  vacuolePopulationCredit: number;
  /** Vacuole radius as a factor of the colony radius (multiplier). */
  vacuoleSizeFactor: number;
  /** Search radius floor: search = sensingBase + adventurousness × sensingScale (world units). */
  sensingBase: number;
  /** Search radius scale (world units). */
  sensingScale: number;
  /** Chance factor for long-haul foraging: adventurousness × longHaulFactor. */
  longHaulFactor: number;
  /** Wander distance floor: wanderMin + random × wanderRange (world units). */
  wanderMin: number;
  /** Wander distance range (world units). */
  wanderRange: number;
  /** Final multiplier applied to the gatherer spawn cost (multiplier). */
  gathererCostFactor: number;
  /** Distance hint used when a split colony searches for its destination (world units). */
  splitSearchDistance: number;
  /** Distance hint used when the colony searches where to bud a vacuole (world units). */
  budSearchDistance: number;
  /** Per-gene split-mutation spread: each gene scales by (1 + u × evolutionRate). */
  evolutionRate: number;
  /** Per-gatherer trait spread: each gatherer's trait is gene × (1 + u × individualVariation), u in [-1, 1]. */
  individualVariation: number;
}

export interface ColonyState {
  id: number;
  parentId: number | null;
  /** 0 for a starting colony; a split daughter gets parent.generation + 1. */
  generation: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  destX: number | null;
  destY: number | null;
  food: number;
  r: number;
  g: number;
  b: number;
  radius: number;
  genes: Genes;
  alive: boolean;
}

export type GathererTask =
  | { type: 'seek'; nutrientId: number }
  | { type: 'return' }
  | { type: 'wander'; x: number; y: number };

/**
 * Per-gatherer behavior traits, set once at birth. Each trait is that colony gene clamped by
 * `clamp_t(gene × (1 + u × colony.genes.individualVariation))` with a fresh u uniform in [-1, 1].
 */
export interface GathererTraits {
  /** Top speed (world units per tick). */
  villagerMaxSpeed: number;
  /** Max acceleration (world units per tick²). */
  villagerAgility: number;
  /** Lifetime (ticks). */
  maxAge: number;
  /** Nutrient search radius floor (world units). */
  sensingBase: number;
  /** Nutrient search radius scale (world units). */
  sensingScale: number;
  /** Long-haul chance factor: adventurousness × longHaulFactor. */
  longHaulFactor: number;
  /** Wander distance floor (world units). */
  wanderMin: number;
  /** Wander distance range (world units). */
  wanderRange: number;
}

export interface GathererState {
  id: number;
  colonyId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornTick: number;
  deathTick: number;
  traits: GathererTraits;
  radius: number;
  carryingId: number | null;
  task: GathererTask;
  alive: boolean;
}

export interface NutrientState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  food: number;
  phase: 'ripe' | 'rotten';
  /** Major-tick countdown once rotten. Removed at 0. */
  rotLeft: number;
  carrierId: number | null;
  reservedBy: number | null;
  phaseSeed: number;
  radius: number;
  alive: boolean;
  /** ticks remaining until fading out after delivery to colony */
  deliverFadeTicks: number;
  /** The colony or vacuole a delivered nutrient sticks to. Missing in older saves. */
  attachment?: NutrientAttachment | null;
}

/**
 * Where a delivered nutrient sits on the body it was dropped at. Until it touches the edge it
 * slides in the body's frame; once it touches, it stays at that contact point.
 */
export interface NutrientAttachment {
  kind: 'colony' | 'vacuole';
  id: number;
  /** Body centre as of the last tick, so a sliding nutrient rides along when the body moves. */
  bodyX: number;
  bodyY: number;
  /** Set on first contact: direction from the body centre to the contact point. */
  angle: number | null;
  /** Distance of the contact point past the body's edge, so it stays on the edge as the body grows. */
  edgeOffset: number;
}

/** Budded drop-off. Gatherers return food here when it is closer than the colony. */
export interface VacuoleState {
  id: number;
  colonyId: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

export interface SimState {
  version: 1;
  seed: number;
  rngState: number;
  tick: number;
  nextId: number;
  config: SimConfig;
  /** Live nutrient density. Drifts with population the way apple density did. */
  nutrientDensity: number;
  nutrientDensityStart: number;
  colonies: ColonyState[];
  gatherers: GathererState[];
  nutrients: NutrientState[];
  vacuoles: VacuoleState[];
  paused: boolean;
}

export const TICK_HZ = 60;
export const MAJOR_EVERY = 60;
export const BASE_MAX_AGE = 48 * TICK_HZ;
export const BASE_MAX_POP = 12;
export const BASE_HOME_SPEED = 100;
export const BASE_ADVENTUROUSNESS = 0.2;
export const BASE_VILLAGER_MAX_SPEED = 2;
export const BASE_VILLAGER_AGILITY = 0.1;
export const BASE_VILLAGER_AGGRESSIVENESS = 0.1;
export const BASE_VILLAGER_HEROISM = 0.01;
export const BASE_VILLAGER_STRENGTH = 7;
export const BASE_COLONY_AGILITY = 0.35;
/** Stage-1 guard so one colony cannot paint the whole slide before conflict exists. */
export const BASE_MAX_VACUOLES = 6;
export const BASE_VACUOLE_POPULATION_CREDIT = 3;
export const BASE_VACUOLE_SIZE_FACTOR = 0.82;
export const BASE_SENSING_BASE = 280;
export const BASE_SENSING_SCALE = 980;
export const BASE_LONG_HAUL_FACTOR = 0.85;
export const BASE_WANDER_MIN = 80;
export const BASE_WANDER_RANGE = 220;
export const BASE_GATHERER_COST_FACTOR = 0.8;
export const BASE_SPLIT_SEARCH_DISTANCE = 460;
export const BASE_BUD_SEARCH_DISTANCE = 150;
export const BASE_EVOLUTION_RATE = 0.2;
export const EXPANSION_RATE = 0.5;
export const STARTING_VARIABILITY = 0.5;
export const BASE_INDIVIDUAL_VARIATION = 0.1;
/** Births pause above this so a long session stays near 60fps. */
export const GATHERER_SAFETY_CAP = 500;

export const DEFAULT_CONFIG: SimConfig = {
  worldWidth: 6400,
  worldHeight: 4200,
  colonyCount: 5,
  nutrientDensity: 1,
  appleValue: 1,
  appleAgeRate: 1,
  villagerDensity: 1,
  seed: 0x51de01,
  startingGatherers: 4,
};
