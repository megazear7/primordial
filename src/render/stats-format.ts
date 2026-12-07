import { GENE_NAMES, TRAIT_NAMES } from '../sim/genes';
import type { GeneKey } from '../sim/genes';
import { rgbHex } from '../sim/math';
import type { ColonyState, GathererState, SimState } from '../sim/types';

export interface StatRow {
  label: string;
  value: string;
  unit: string;
  swatch?: number;
}

export interface StatTable {
  title: string;
  columns: string[];
  rows: StatRow[][];
}

/**
 * Formats one gene (or trait) value: integers show as integers, everything else
 * with 2 decimals.
 */
export function formatGeneValue(key: GeneKey, value: number): string {
  const range = GENE_RANGE_OF(key);
  return range.integer ? String(Math.round(value)) : value.toFixed(2);
}

const INTEGER_GENES: readonly GeneKey[] = ['startingMaxPopulation', 'maxVacuoles', 'vacuolePopulationCredit'];

function GENE_RANGE_OF(key: GeneKey): { integer: boolean } {
  return { integer: INTEGER_GENES.includes(key) };
}

const GENE_UNITS: Record<GeneKey, string> = {
  adventurousness: 'probability',
  startingMaxPopulation: 'count',
  maxAge: 'ticks',
  homeSpeed: 'world units per tick',
  villagerAgility: 'world units per tick²',
  villagerMaxSpeed: 'world units per tick',
  villagerAggressiveness: 'probability',
  villagerHeroism: 'unclear',
  villagerStrength: 'unclear',
  expansionRate: 'probability',
  colonyAgility: 'world units per tick²',
  maxVacuoles: 'count',
  vacuolePopulationCredit: 'count',
  vacuoleSizeFactor: 'multiplier',
  sensingBase: 'world units',
  sensingScale: 'world units',
  longHaulFactor: 'multiplier',
  wanderMin: 'world units',
  wanderRange: 'world units',
  gathererCostFactor: 'multiplier',
  splitSearchDistance: 'world units',
  budSearchDistance: 'world units',
  evolutionRate: 'spread',
  individualVariation: 'spread',
};

const GENE_LABELS: Record<GeneKey, string> = {
  adventurousness: 'Adventurousness',
  startingMaxPopulation: 'Max population',
  maxAge: 'Gatherer lifetime',
  homeSpeed: 'Home speed',
  villagerAgility: 'Gatherer agility',
  villagerMaxSpeed: 'Gatherer max speed',
  villagerAggressiveness: 'Aggressiveness',
  villagerHeroism: 'Heroism',
  villagerStrength: 'Strength',
  expansionRate: 'Expansion rate',
  colonyAgility: 'Colony agility',
  maxVacuoles: 'Max vacuoles',
  vacuolePopulationCredit: 'Vacuole population credit',
  vacuoleSizeFactor: 'Vacuole size factor',
  sensingBase: 'Sensing base',
  sensingScale: 'Sensing scale',
  longHaulFactor: 'Long-haul factor',
  wanderMin: 'Wander distance floor',
  wanderRange: 'Wander distance range',
  gathererCostFactor: 'Gatherer cost factor',
  splitSearchDistance: 'Split search distance',
  budSearchDistance: 'Bud search distance',
  evolutionRate: 'Evolution rate',
  individualVariation: 'Individual variation',
};

/** Human-readable name for a gene or trait key. */
export function geneLabel(key: GeneKey): string {
  return GENE_LABELS[key];
}

/** Units string for a gene or trait key (matches docs/colony-parameters.md). */
export function geneUnits(key: GeneKey): string {
  return GENE_UNITS[key];
}

/** Colony pop-up contents: color, generation, population, food, vacuoles, then every gene. */
export function colonyTable(state: SimState, colony: ColonyState): StatTable {
  const population = state.gatherers.reduce((sum, item) => sum + (item.alive && item.colonyId === colony.id ? 1 : 0), 0);
  const vacuoles = state.vacuoles.reduce((sum, item) => sum + (item.alive && item.colonyId === colony.id ? 1 : 0), 0);
  const maxPop = colony.genes.startingMaxPopulation + vacuoles * colony.genes.vacuolePopulationCredit;
  const rows: StatRow[][] = [
    [{ label: 'Color', value: '', unit: '', swatch: rgbHex(colony.r, colony.g, colony.b) }, { label: 'Generation', value: String(colony.generation), unit: 'count' }],
    [
      { label: 'Population', value: String(population), unit: 'count' },
      { label: 'Population cap', value: String(maxPop), unit: 'count' },
    ],
    [
      { label: 'Food', value: String(Math.floor(colony.food)), unit: 'energy' },
      { label: 'Vacuoles', value: `${vacuoles} / ${colony.genes.maxVacuoles}`, unit: 'count' },
    ],
  ];
  for (const key of GENE_NAMES) {
    rows.push([{ label: geneLabel(key), value: formatGeneValue(key, colony.genes[key]), unit: geneUnits(key) }]);
  }
  return { title: 'Colony', columns: ['Gene', 'Value', 'Units'], rows };
}

/** Gatherer pop-up contents: colony color, age, remaining lifetime, carrying, then its traits. */
export function gathererTable(state: SimState, gatherer: GathererState): StatTable {
  const colony = state.colonies.find((item) => item.id === gatherer.colonyId) ?? null;
  const ageTicks = Math.max(0, state.tick - gatherer.bornTick);
  const remainingTicks = Math.max(0, gatherer.deathTick - state.tick);
  const rows: StatRow[][] = [
    [
      colony ? { label: 'Color', value: '', unit: '', swatch: rgbHex(colony.r, colony.g, colony.b) } : { label: 'Colony', value: 'gone', unit: '' },
      { label: 'Colony', value: colony ? `gen ${colony.generation}` : 'lost', unit: 'count' },
    ],
    [
      { label: 'Age', value: (ageTicks / 60).toFixed(1), unit: 'seconds' },
      { label: 'Lifetime left', value: (remainingTicks / 60).toFixed(1), unit: 'seconds' },
    ],
    [
      { label: 'Carrying', value: gatherer.carryingId != null ? 'yes' : 'no', unit: 'condition' },
    ],
  ];
  for (const name of TRAIT_NAMES) {
    const geneValue = colony ? colony.genes[name] : 0;
    rows.push([
      { label: geneLabel(name), value: formatGeneValue(name, gatherer.traits[name]), unit: geneUnits(name) },
      { label: 'Colony gene', value: colony ? formatGeneValue(name, geneValue) : '—', unit: geneUnits(name) },
    ]);
  }
  return { title: 'Gatherer', columns: ['Trait', 'This gatherer', 'Colony gene', 'Units'], rows };
}