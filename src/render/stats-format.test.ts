import { describe, expect, it } from 'vitest';
import { createWorld } from '../sim/world';
import type { ColonyState, GathererState, SimState } from '../sim/types';
import { colonyTable, formatGeneValue, gathererTable } from './stats-format';

function singleColonyWorld(seed: number): { state: SimState; colony: ColonyState; gatherer: GathererState } {
  const state = createWorld({ seed, colonyCount: 1, startingGatherers: 3 });
  const colony = state.colonies[0];
  const gatherer = state.gatherers.find((item) => item.colonyId === colony.id)!;
  return { state, colony, gatherer };
}

function rowsOf(table: { rows: Array<Array<{ label: string; value: string; unit: string; swatch?: number }>> }): Map<string, { value: string; unit: string; swatch?: number }[]> {
  const map = new Map<string, { value: string; unit: string }[]>();
  for (const row of table.rows) {
    for (const cell of row) {
      const list = map.get(cell.label) ?? [];
      list.push(cell);
      map.set(cell.label, list);
    }
  }
  return map;
}

describe('formatGeneValue', () => {
  it('formats integer genes as integers and the rest with 2 decimals', () => {
    expect(formatGeneValue('startingMaxPopulation', 12.4)).toBe('12');
    expect(formatGeneValue('villagerMaxSpeed', 2.3456)).toBe('2.35');
    expect(formatGeneValue('evolutionRate', 0.2)).toBe('0.20');
  });
});

describe('colonyTable', () => {
  it('shows generation, population, cap, food, vacuoles, and every gene', () => {
    const { state, colony } = singleColonyWorld(42);
    colony.food = 12.7;
    const table = colonyTable(state, colony);
    const rows = rowsOf(table);
    expect(rows.get('Color')![0].swatch).toBe(((colony.r & 255) << 16) | ((colony.g & 255) << 8) | (colony.b & 255));
    expect(rows.get('Generation')![0].value).toBe('0');
    expect(rows.get('Population')![0].value).toBe('3');
    expect(Number(rows.get('Population cap')![0].value)).toBeGreaterThanOrEqual(colony.genes.startingMaxPopulation);
    expect(rows.get('Food')![0].value).toBe('12');
    expect(rows.get('Vacuoles')![0].value).toBe(`0 / ${colony.genes.maxVacuoles}`);
    expect(rows.get('Gatherer max speed')).toBeDefined();
    expect(rows.get('Evolution rate')).toBeDefined();
    expect(rows.get('Individual variation')).toBeDefined();
    const speed = table.rows.flat().find((row) => row.label === 'Gatherer max speed')!;
    expect(speed.value).toBe(colony.genes.villagerMaxSpeed.toFixed(2));
    expect(speed.unit).toBe('world units per tick');
  });

  it('grows the effective population cap with vacuoles', () => {
    const { state, colony } = singleColonyWorld(42);
    state.vacuoles.push({
      id: 999,
      colonyId: colony.id,
      x: colony.x + 100,
      y: colony.y,
      radius: 20,
      alive: true,
    });
    const rows = rowsOf(colonyTable(state, colony));
    const cap = Number(rows.get('Population cap')![0].value);
    expect(cap).toBe(colony.genes.startingMaxPopulation + colony.genes.vacuolePopulationCredit);
    expect(rows.get('Vacuoles')![0].value).toBe(`1 / ${colony.genes.maxVacuoles}`);
  });
});

describe('gathererTable', () => {
  it('shows age, remaining lifetime in seconds, carrying, and traits against colony genes', () => {
    const { state, colony, gatherer } = singleColonyWorld(42);
    state.tick = gatherer.bornTick + 120;
    gatherer.deathTick = state.tick + 600;
    gatherer.carryingId = null;
    const table = gathererTable(state, gatherer);
    const rows = rowsOf(table);
    expect(rows.get('Color')![0].swatch).toBe(((colony.r & 255) << 16) | ((colony.g & 255) << 8) | (colony.b & 255));
    expect(rows.get('Age')![0]).toEqual({ label: 'Age', value: '2.0', unit: 'seconds' });
    expect(rows.get('Lifetime left')![0]).toEqual({ label: 'Lifetime left', value: '10.0', unit: 'seconds' });
    expect(rows.get('Carrying')![0]).toEqual({ label: 'Carrying', value: 'no', unit: 'condition' });
    const speed = table.rows.flat().find((row) => row.label === 'Gatherer max speed')!;
    expect(Number(speed.value)).toBeGreaterThanOrEqual(
      Math.min(colony.genes.villagerMaxSpeed * (1 - colony.genes.individualVariation), colony.genes.villagerMaxSpeed) - 0.51,
    );
    expect(speed.unit).toBe('world units per tick');
    expect(rows.get('Colony gene')!.length).toBeGreaterThan(0);
  });

  it('reports carrying when the gatherer holds a nutrient', () => {
    const { state, gatherer } = singleColonyWorld(42);
    gatherer.carryingId = 7;
    const rows = rowsOf(gathererTable(state, gatherer));
    expect(rows.get('Carrying')![0].value).toBe('yes');
  });
});