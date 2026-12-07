import { describe, expect, it } from 'vitest';
import { clampGeneValue, mutateGenes, startingGenes, GENE_NAMES } from './genes';
import { createWorld, stepWorld } from './world';
import type { SimState } from './types';
import type { Genes } from './types';

function smallWorld(seed: number): SimState {
  return createWorld({
    seed,
    worldWidth: 1600,
    worldHeight: 1200,
    colonyCount: 2,
    nutrientDensity: 0.45,
    startingGatherers: 3,
  });
}

function rngFrom(seed: number): SimState {
  return { rngState: seed >>> 0 } as unknown as SimState;
}

const INTEGER_GENES: Array<keyof Genes> = ['startingMaxPopulation', 'maxVacuoles', 'vacuolePopulationCredit'];
const isIntegerGene = (key: keyof Genes): boolean => INTEGER_GENES.includes(key);

describe('colony genetics', () => {
  it('keeps every starting colony gene within its clamp for several seeds', () => {
    for (const seed of [1, 7, 42, 100, 777, 3141]) {
      const state = smallWorld(seed);
      for (const colony of state.colonies) {
        for (const key of GENE_NAMES) {
          const value = colony.genes[key];
          const clamped = clampGeneValue(key, value);
          expect(value).toBe(clamped);
        }
      }
    }
  });

  it('rolls integer genes as integers', () => {
    for (const seed of [1, 7, 42, 100, 777, 3141]) {
      const state = smallWorld(seed);
      for (const colony of state.colonies) {
        for (const key of INTEGER_GENES) {
          expect(Number.isInteger(colony.genes[key])).toBe(true);
        }
      }
    }
  });

  it('at least one gene differs between two seeds', () => {
    const a = smallWorld(1).colonies[0].genes;
    const b = smallWorld(2).colonies[0].genes;
    expect(GENE_NAMES.some((key) => a[key] !== b[key])).toBe(true);
  });

  it('splits a colony within the parent evolutionRate window', () => {
    const parent = startingGenes(rngFrom(5), 0.5);
    const child = mutateGenes(rngFrom(6), parent, false);
    for (const key of GENE_NAMES) {
      const lo = parent[key] * (1 - parent.evolutionRate);
      const hi = parent[key] * (1 + parent.evolutionRate);
      const slack = isIntegerGene(key) ? 0.5 : 0;
      expect(child[key]).toBeGreaterThanOrEqual(Math.min(lo, hi) - slack);
      expect(child[key]).toBeLessThanOrEqual(Math.max(lo, hi) + slack);
    }
  });

  it('leaves the parent genome unchanged after a split mutation', () => {
    const parent = startingGenes(rngFrom(9), 0.5);
    const snapshot = { ...parent };
    mutateGenes(rngFrom(10), parent, false);
    expect(parent).toEqual(snapshot);
  });

  it('evolves evolutionRate across several generations of splits', () => {
    let genes = startingGenes(rngFrom(11), 0.5);
    const seen = new Set<number>();
    seen.add(genes.evolutionRate);
    let seed = 12;
    for (let generation = 0; generation < 40; generation++) {
      genes = mutateGenes(rngFrom(seed), genes, false);
      seen.add(genes.evolutionRate);
      seed += 1;
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('moves two identical colonies different distances when a speed gene differs', () => {
    const state = createWorld({ seed: 21, worldWidth: 6400, worldHeight: 4200, colonyCount: 1 });
    const colony = state.colonies[0];
    state.gatherers = [];
    state.nutrients = [];
    state.vacuoles = [];
    colony.x = 100;
    colony.y = 100;
    colony.vx = colony.vy = 0;
    colony.genes.colonyAgility = 0.175;
    colony.genes.villagerMaxSpeed = 0.8;
    colony.destX = 6300;
    colony.destY = 4100;
    for (let i = 0; i < 30; i++) stepWorld(state);
    const slowTravel = Math.hypot(colony.x - 100, colony.y - 100);

    colony.x = 100;
    colony.y = 100;
    colony.vx = colony.vy = 0;
    colony.genes.colonyAgility = 0.7;
    colony.genes.villagerMaxSpeed = 3.4;
    for (let i = 0; i < 30; i++) stepWorld(state);
    const fastTravel = Math.hypot(colony.x - 100, colony.y - 100);

    expect(fastTravel).toBeGreaterThan(slowTravel);
  });
});