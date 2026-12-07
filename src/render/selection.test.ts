import { describe, expect, it } from 'vitest';
import type { ColonyState, GathererState } from '../sim/types';
import { hitTest, isGatherer, type HitTarget, type Selectable } from './selection';

function colony(id: number, x: number, y: number, radius = 30): ColonyState {
  return {
    id,
    parentId: null,
    generation: 0,
    x,
    y,
    vx: 0,
    vy: 0,
    destX: null,
    destY: null,
    food: 0,
    r: 100,
    g: 150,
    b: 200,
    radius,
    genes: {} as ColonyState['genes'],
    alive: true,
  } as ColonyState;
}

function gatherer(id: number, colonyId: number, x: number, y: number, radius = 10): GathererState {
  return {
    id,
    colonyId,
    x,
    y,
    vx: 0,
    vy: 0,
    bornTick: 0,
    deathTick: Infinity,
    traits: {} as GathererState['traits'],
    radius,
    carryingId: null,
    task: { type: 'wander', x, y },
    alive: true,
  } as GathererState;
}

function target(entity: Selectable): HitTarget {
  return { entity, worldX: entity.x, worldY: entity.y, worldRadius: entity.radius };
}

describe('hitTest', () => {
  it('hits an entity inside its world radius', () => {
    const c = colony(1, 100, 100, 30);
    const targets = [target(c)];
    // Tap radius = worldRadius + 24 / zoom = 30 + 12 = 42 world units.
    expect(hitTest(targets, 100, 100, 24, 2)).toBe(c);
    expect(hitTest(targets, 100 + 41, 100, 24, 2)).toBe(c);
    expect(hitTest(targets, 100 + 43, 100, 24, 2)).toBeNull();
  });

  it('enforces the 24 screen-px minimum target when zoomed out', () => {
    const g = gatherer(1, 1, 100, 100, 10);
    const targets = [target(g)];
    // Tap radius in world units is worldRadius + 24 / zoom. At zoom 0.5 that
    // is 10 + 48 = 58; at zoom 1 it is 34.
    expect(hitTest(targets, 100 + 57, 100, 24, 0.5)).toBe(g);
    expect(hitTest(targets, 100 + 59, 100, 24, 0.5)).toBeNull();
    expect(hitTest(targets, 100 + 33, 100, 24, 1)).toBe(g);
    expect(hitTest(targets, 100 + 35, 100, 24, 1)).toBeNull();
  });

  it('misses when no entity is under the point', () => {
    const c = colony(1, 0, 0, 30);
    const g = gatherer(2, 1, 0, 0, 10);
    const targets = [target(c), target(g)];
    expect(hitTest(targets, 500, 500, 24, 1)).toBeNull();
  });

  it('prefers a gatherer over the colony it overlaps', () => {
    const c = colony(1, 100, 100, 60);
    const g = gatherer(2, 1, 100, 100, 10);
    const targets = [target(c), target(g)];
    expect(hitTest(targets, 100, 100, 24, 1)).toBe(g);
  });

  it('picks the nearest of several same-kind entities', () => {
    const near = gatherer(2, 1, 100, 100, 40);
    const far = gatherer(3, 1, 140, 100, 40);
    const targets = [target(far), target(near)];
    expect(hitTest(targets, 110, 100, 24, 1)).toBe(near);
    expect(hitTest(targets, 135, 100, 24, 1)).toBe(far);
  });

  it('isGatherer distinguishes the two entity kinds', () => {
    expect(isGatherer(gatherer(1, 1, 0, 0))).toBe(true);
    expect(isGatherer(colony(1, 0, 0))).toBe(false);
  });
});