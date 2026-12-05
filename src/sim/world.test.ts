import { describe, expect, it } from 'vitest';
import { colonyRadius } from './math';
import { deserialize, serialize } from './serialize';
import { foodRange, createWorld, nutrientCap, stepWorld, villagerCost } from './world';
import type { SimState } from './types';

function smallWorld(seed = 7): SimState {
  return createWorld({
    seed,
    worldWidth: 1600,
    worldHeight: 1200,
    colonyCount: 2,
    nutrientDensity: 0.45,
    startingGatherers: 3,
  });
}

describe('primordial simulation', () => {
  it('is deterministic for a shared seed', () => {
    const a = createWorld({ seed: 42 });
    const b = createWorld({ seed: 42 });
    for (let i = 0; i < 240; i++) {
      stepWorld(a);
      stepWorld(b);
    }
    expect(serialize(a)).toEqual(serialize(b));
  });

  it('round-trips through JSON and keeps stepping in lockstep', () => {
    const original = smallWorld(9);
    for (let i = 0; i < 90; i++) stepWorld(original);
    const restored = deserialize(serialize(original));
    stepWorld(original);
    stepWorld(restored);
    expect(serialize(restored)).toEqual(serialize(original));
  });

  it('ripens nutrients, then rots and removes them', () => {
    const state = smallWorld(3);
    state.gatherers = [];
    const nutrient = state.nutrients[0];
    const { min, max } = foodRange(state);
    nutrient.food = min;
    nutrient.phase = 'ripe';
    nutrient.carrierId = null;
    nutrient.reservedBy = null;
    for (let i = 0; i < 60; i++) stepWorld(state);
    const aged = state.nutrients.find((item) => item.id === nutrient.id);
    expect(aged).toBeTruthy();
    expect(aged!.food).toBeCloseTo(min + 0.1, 5);

    aged!.food = max;
    for (let i = 0; i < 60; i++) stepWorld(state);
    const rotten = state.nutrients.find((item) => item.id === nutrient.id);
    expect(rotten?.phase).toBe('rotten');

    for (let i = 0; i < 60 * 6; i++) stepWorld(state);
    expect(state.nutrients.some((item) => item.id === nutrient.id)).toBe(false);
  });

  it('lets a gatherer collect a nutrient and feed its colony', () => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const gatherer = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    state.nutrients = [nutrient];
    nutrient.x = gatherer.x + 24;
    nutrient.y = gatherer.y;
    nutrient.phase = 'ripe';
    nutrient.food = 16;
    nutrient.carrierId = null;
    nutrient.reservedBy = null;
    nutrient.alive = true;
    gatherer.carryingId = null;
    gatherer.task = { type: 'wander', x: gatherer.x, y: gatherer.y };
    colony.food = 0;

    for (let i = 0; i < 850; i++) stepWorld(state);
    expect(colony.food).toBeGreaterThan(0);
    expect(state.nutrients.some((item) => item.id === nutrient.id)).toBe(false);
  });

  it('reports a pickup and delivery occurring in the same tick', () => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const gatherer = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    state.gatherers = [gatherer];
    state.nutrients = [nutrient];
    state.vacuoles = [];
    gatherer.x = nutrient.x = colony.x;
    gatherer.y = nutrient.y = colony.y;
    gatherer.vx = gatherer.vy = nutrient.vx = nutrient.vy = 0;
    nutrient.phase = 'ripe';
    nutrient.carrierId = nutrient.reservedBy = null;
    gatherer.carryingId = null;
    gatherer.task = { type: 'seek', nutrientId: nutrient.id };
    const feeds: Array<{ x: number; y: number }> = [];
    stepWorld(state, (x, y) => feeds.push({ x, y }));
    expect(feeds).toEqual([{ x: gatherer.x, y: gatherer.y }]);
    expect(gatherer.carryingId).toBeNull();
    expect(state.nutrients).toHaveLength(1);
    expect(state.nutrients[0].carrierId).toBeNull();
    expect(state.nutrients[0].deliverFadeTicks).toBeGreaterThan(0);
  });

  it.each([1, 4])('delivers at the outer colony edge for population %i', (population) => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const gatherer = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    state.gatherers = Array.from({ length: population }, (_, i) => ({
      ...gatherer, id: gatherer.id + i * 1000, x: colony.x, y: colony.y,
    }));
    const carrier = state.gatherers[0];
    state.nutrients = [nutrient];
    state.vacuoles = [];
    colony.food = 0;
    colony.genes.villagerAgility = 0;
    colony.genes.villagerMaxSpeed = 0;
    carrier.vx = carrier.vy = 0;
    carrier.carryingId = nutrient.id;
    carrier.task = { type: 'return' };
    nutrient.carrierId = carrier.id;
    nutrient.phase = 'ripe';
    nutrient.food = 16;
    const radius = (64 + population * 24) / 9;
    expect(colonyRadius(population)).toBeCloseTo(radius);
    carrier.x = colony.x + radius + 0.01;
    stepWorld(state);
    expect(colony.food).toBe(0);
    expect(carrier.carryingId).toBe(nutrient.id);

    carrier.x = colony.x + radius - 0.01;
    stepWorld(state);
    expect(colony.food).toBe(16);
    expect(carrier.carryingId).toBeNull();
    // Nutrient now trails behind carrier with a smooth interpolation effect
    // The nutrient.x is slightly ahead of carrier.x due to the interpolation behavior
    // nutrient.y is within ~10 pixels of carrier.y (trailing effect)
    expect(nutrient.x).toBeGreaterThan(carrier.x);
    expect(Math.abs(nutrient.y - carrier.y)).toBeLessThan(20);
    expect(nutrient.deliverFadeTicks).toBeGreaterThan(0);
  });

  it('preserves delivery to the nearest vacuole', () => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const gatherer = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    state.gatherers = [gatherer];
    state.nutrients = [nutrient];
    state.vacuoles = [{ id: 10000, colonyId: colony.id, x: colony.x + 200, y: colony.y, radius: 20, alive: true }];
    colony.food = 0;
    colony.genes.villagerAgility = colony.genes.villagerMaxSpeed = 0;
    gatherer.x = colony.x + 200 + 20 + gatherer.radius;
    gatherer.y = colony.y;
    gatherer.vx = gatherer.vy = 0;
    gatherer.carryingId = nutrient.id;
    gatherer.task = { type: 'return' };
    nutrient.carrierId = gatherer.id;
    nutrient.phase = 'ripe';
    nutrient.food = 16;
    stepWorld(state);
    expect(colony.food).toBe(16);
    expect(gatherer.carryingId).toBeNull();
  });

  it('spends colony food to birth another gatherer', () => {
    const state = smallWorld(5);
    const colony = state.colonies[0];
    colony.food = 400;
    const before = state.gatherers.filter((item) => item.colonyId === colony.id).length;
    for (let i = 0; i < 60; i++) stepWorld(state);
    const after = state.gatherers.filter((item) => item.colonyId === colony.id).length;
    expect(after).toBe(before + 1);
    expect(colony.food).toBeLessThan(400);
  });

  it('splits an overcrowded colony into a mutated daughter', () => {
    const state = smallWorld(8);
    const colony = state.colonies[0];
    colony.genes.startingMaxPopulation = 2;
    colony.genes.expansionRate = 0;
    colony.food = 0;
    const owned = state.gatherers.filter((item) => item.colonyId === colony.id);
    expect(owned.length).toBeGreaterThan(2);
    const before = state.colonies.length;
    for (let i = 0; i < 60; i++) stepWorld(state);
    expect(state.colonies.length).toBe(before + 1);
    const child = state.colonies.find((item) => item.parentId === colony.id);
    expect(child).toBeTruthy();
    expect(state.gatherers.some((item) => item.colonyId === child!.id)).toBe(true);
    expect(villagerCost(colony.genes, 0)).toBeGreaterThan(5);
  });

  it('scales the nutrient pool with world area', () => {
    const state = createWorld();
    expect(state.colonies).toHaveLength(5);
    expect(state.gatherers.length).toBe(20);
    expect(state.nutrients.length).toBe(nutrientCap(state));
    expect(state.nutrients.length).toBeGreaterThan(400);
  });
});
