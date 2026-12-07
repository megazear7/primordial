import { randomOf } from './rng';
import type { GathererTraits, SimState } from './types';
import {
  BASE_ADVENTUROUSNESS,
  BASE_INDIVIDUAL_VARIATION,
  BASE_BUD_SEARCH_DISTANCE,
  BASE_COLONY_AGILITY,
  BASE_EVOLUTION_RATE,
  BASE_GATHERER_COST_FACTOR,
  BASE_HOME_SPEED,
  BASE_LONG_HAUL_FACTOR,
  BASE_MAX_AGE,
  BASE_MAX_POP,
  BASE_MAX_VACUOLES,
  BASE_SENSING_BASE,
  BASE_SENSING_SCALE,
  BASE_SPLIT_SEARCH_DISTANCE,
  BASE_VACUOLE_POPULATION_CREDIT,
  BASE_VACUOLE_SIZE_FACTOR,
  BASE_VILLAGER_AGGRESSIVENESS,
  BASE_VILLAGER_AGILITY,
  BASE_VILLAGER_HEROISM,
  BASE_VILLAGER_MAX_SPEED,
  BASE_VILLAGER_STRENGTH,
  BASE_WANDER_MIN,
  BASE_WANDER_RANGE,
  EXPANSION_RATE,
} from './types';
import type { Genes } from './types';

export type GeneKey = keyof Genes;

const BASE_VALUES: Record<GeneKey, number> = {
  adventurousness: BASE_ADVENTUROUSNESS,
  startingMaxPopulation: BASE_MAX_POP,
  maxAge: BASE_MAX_AGE,
  homeSpeed: BASE_HOME_SPEED,
  villagerAgility: BASE_VILLAGER_AGILITY,
  villagerMaxSpeed: BASE_VILLAGER_MAX_SPEED,
  villagerAggressiveness: BASE_VILLAGER_AGGRESSIVENESS,
  villagerHeroism: BASE_VILLAGER_HEROISM,
  villagerStrength: BASE_VILLAGER_STRENGTH,
  expansionRate: EXPANSION_RATE,
  colonyAgility: BASE_COLONY_AGILITY,
  maxVacuoles: BASE_MAX_VACUOLES,
  vacuolePopulationCredit: BASE_VACUOLE_POPULATION_CREDIT,
  vacuoleSizeFactor: BASE_VACUOLE_SIZE_FACTOR,
  sensingBase: BASE_SENSING_BASE,
  sensingScale: BASE_SENSING_SCALE,
  longHaulFactor: BASE_LONG_HAUL_FACTOR,
  wanderMin: BASE_WANDER_MIN,
  wanderRange: BASE_WANDER_RANGE,
  gathererCostFactor: BASE_GATHERER_COST_FACTOR,
  splitSearchDistance: BASE_SPLIT_SEARCH_DISTANCE,
  budSearchDistance: BASE_BUD_SEARCH_DISTANCE,
  evolutionRate: BASE_EVOLUTION_RATE,
  individualVariation: BASE_INDIVIDUAL_VARIATION,
};

/** Per-gene hard clamps. Integer genes are rounded before being clamped. */
const GENE_RANGES: Record<GeneKey, { min: number; max: number; integer: boolean }> = {
  adventurousness: { min: 0.05, max: 0.9, integer: false },
  startingMaxPopulation: { min: 6, max: 24, integer: true },
  maxAge: { min: 20 * 60, max: 110 * 60, integer: false },
  homeSpeed: { min: 40, max: 180, integer: false },
  villagerAgility: { min: 0.04, max: 0.35, integer: false },
  villagerMaxSpeed: { min: 0.8, max: 3.4, integer: false },
  villagerAggressiveness: { min: 0.02, max: 0.55, integer: false },
  villagerHeroism: { min: 0, max: 0.08, integer: false },
  villagerStrength: { min: 3, max: 14, integer: false },
  expansionRate: { min: 0.08, max: 0.85, integer: false },
  colonyAgility: { min: 0.175, max: 0.7, integer: false },
  maxVacuoles: { min: 3, max: 12, integer: true },
  vacuolePopulationCredit: { min: 2, max: 6, integer: true },
  vacuoleSizeFactor: { min: 0.41, max: 1.0, integer: false },
  sensingBase: { min: 140, max: 560, integer: false },
  sensingScale: { min: 490, max: 1960, integer: false },
  longHaulFactor: { min: 0.425, max: 1.0, integer: false },
  wanderMin: { min: 40, max: 160, integer: false },
  wanderRange: { min: 110, max: 440, integer: false },
  gathererCostFactor: { min: 0.4, max: 1.6, integer: false },
  splitSearchDistance: { min: 230, max: 920, integer: false },
  budSearchDistance: { min: 75, max: 300, integer: false },
  evolutionRate: { min: 0.02, max: 0.6, integer: false },
  individualVariation: { min: 0, max: 0.3, integer: false },
};

const GENE_KEYS = Object.keys(GENE_RANGES) as GeneKey[];

/** The gene keys, in declaration order. */
export const GENE_NAMES: readonly GeneKey[] = GENE_KEYS;

export function clampGeneValue(key: GeneKey, value: number): number {
  return clampGene(key, value);
}

function clampGene(key: GeneKey, value: number): number {
  const range = GENE_RANGES[key];
  const clamped = Math.max(range.min, Math.min(range.max, value));
  return range.integer ? Math.round(clamped) : clamped;
}

/**
 * A new colony's starting genome: each gene is the base scaled by (1 + u × variability)
 * with u uniform in [-1, 1], then clamped (integer genes rounded first).
 */
export function startingGenes(state: SimState, variability: number): Genes {
  const genes = {} as Genes;
  for (const key of GENE_KEYS) {
    genes[key] = clampGene(key, BASE_VALUES[key] * (1 + signedDraw(state) * variability));
  }
  return genes;
}

/**
 * Split mutation: for every gene, child = clamp(parent × (1 + u × parent.evolutionRate))
 * with a fresh u uniform in [-1, 1] from the seeded RNG. The parent's genes are untouched.
 */
export function mutateGenes(state: SimState, parent: Genes, boostExpansion: boolean): Genes {
  const rate = parent.evolutionRate;
  const genes = {} as Genes;
  for (const key of GENE_KEYS) {
    const factor =
      key === 'expansionRate' && boostExpansion ? 1 + randomOf(state) * rate : 1 + signedDraw(state) * rate;
    genes[key] = clampGene(key, parent[key] * factor);
  }
  return genes;
}

function signedDraw(state: SimState): number {
  return randomOf(state) * 2 - 1;
}

/** Traits each gatherer reads per-gatherer: movement, sensing, targeting, wander, and aging. */
export const TRAIT_NAMES = [
  'villagerMaxSpeed',
  'villagerAgility',
  'maxAge',
  'sensingBase',
  'sensingScale',
  'longHaulFactor',
  'wanderMin',
  'wanderRange',
] as const satisfies readonly GeneKey[];

/**
 * A gatherer's own traits, set once at birth. Each trait is its colony gene clamped after scaling by
 * (1 + u × colony.individualVariation), with a fresh u uniform in [-1, 1] from the seeded RNG.
 */
export function rollTraits(state: SimState, genes: Genes): GathererTraits {
  const traits = {} as GathererTraits;
  for (const key of TRAIT_NAMES) {
    traits[key] = clampGene(key, genes[key] * (1 + signedDraw(state) * genes.individualVariation));
  }
  return traits;
}
