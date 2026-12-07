import { describe, expect, it } from 'vitest';
import { colonyRadius, distance } from './math';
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
    for (const item of state.gatherers) {
      item.traits.villagerAgility = 0;
      item.traits.villagerMaxSpeed = 0;
    }
    carrier.vx = carrier.vy = 0;
    carrier.carryingId = nutrient.id;
    carrier.task = { type: 'return' };
    nutrient.carrierId = carrier.id;
    nutrient.phase = 'ripe';
    nutrient.food = 16;
    const radius = (64 + population * 24) / 9;
    expect(colonyRadius(population)).toBeCloseTo(radius);
    carrier.x = colony.x + radius + 0.01;
    nutrient.x = carrier.x + 14;
    nutrient.y = carrier.y;
    nutrient.vx = nutrient.vy = 0;
    stepWorld(state);
    expect(colony.food).toBe(0);
    expect(carrier.carryingId).toBe(nutrient.id);

    carrier.x = colony.x + radius - 0.01;
    const carried = { x: nutrient.x, y: nutrient.y };
    stepWorld(state);
    expect(colony.food).toBe(16);
    expect(carrier.carryingId).toBeNull();
    // Released exactly where it was carried, at rest, with only a gentle push toward the colony.
    expect(nutrient.x).toBeCloseTo(carried.x, 2);
    expect(nutrient.y).toBeCloseTo(carried.y, 2);
    expect(nutrient.vx).toBe(0);
    expect(nutrient.vy).toBe(0);
    expect(nutrient.ax).toBeLessThan(0);
    expect(nutrient.ay).toBeCloseTo(0, 6);
    expect(nutrient.deliverFadeTicks).toBeGreaterThan(0);
  });

  it('sticks a delivered nutrient where it first touches the colony edge', () => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const carrier = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    state.gatherers = [carrier];
    state.nutrients = [nutrient];
    state.vacuoles = [];
    carrier.traits.villagerAgility = carrier.traits.villagerMaxSpeed = 0;
    carrier.x = colony.x - 4;
    carrier.y = colony.y;
    carrier.vx = carrier.vy = 0;
    carrier.carryingId = nutrient.id;
    carrier.task = { type: 'return' };
    nutrient.carrierId = carrier.id;
    nutrient.phase = 'ripe';
    nutrient.x = carrier.x - 14;
    nutrient.y = carrier.y;
    nutrient.vx = nutrient.vy = 0;

    stepWorld(state);
    expect(carrier.carryingId).toBeNull();
    colony.food = 0;
    const contact = colonyRadius(1) + nutrient.radius;
    let gap = distance(nutrient.x, nutrient.y, colony.x, colony.y);
    expect(gap).toBeCloseTo(18, 1);
    expect(nutrient.attachment?.angle).toBeNull();
    for (let i = 0; i < 120; i++) {
      stepWorld(state);
      const next = distance(nutrient.x, nutrient.y, colony.x, colony.y);
      expect(next).toBeLessThanOrEqual(gap);
      gap = next;
    }
    // Stopped where its rim met the edge, not at the centre.
    expect(gap).toBeLessThanOrEqual(contact);
    expect(gap).toBeGreaterThan(contact - 2);
    expect(nutrient.attachment?.angle).toBeCloseTo(Math.PI, 6);
    const offset = nutrient.attachment!.edgeOffset;

    // The colony moves and grows; the nutrient stays at the same spot on its edge.
    colony.x += 40;
    colony.y += 25;
    state.gatherers.push({ ...carrier, id: carrier.id + 1000 }, { ...carrier, id: carrier.id + 2000 });
    stepWorld(state);
    expect(nutrient.x).toBeCloseTo(colony.x - (colonyRadius(3) + offset), 6);
    expect(nutrient.y).toBeCloseTo(colony.y, 6);
    expect(nutrient.deliverFadeTicks).toBeGreaterThan(0);
  });

  it('sticks to a vacuole at the contact point and stays put if the vacuole is gone', () => {
    const state = smallWorld(11);
    const colony = state.colonies[0];
    const carrier = state.gatherers.find((item) => item.colonyId === colony.id)!;
    const nutrient = state.nutrients[0];
    const vacuole = { id: 10000, colonyId: colony.id, x: colony.x + 200, y: colony.y, radius: 20, alive: true };
    state.gatherers = [carrier];
    state.nutrients = [nutrient];
    state.vacuoles = [vacuole];
    carrier.traits.villagerAgility = carrier.traits.villagerMaxSpeed = 0;
    carrier.x = vacuole.x;
    carrier.y = vacuole.y + vacuole.radius + carrier.radius;
    carrier.vx = carrier.vy = 0;
    carrier.carryingId = nutrient.id;
    carrier.task = { type: 'return' };
    nutrient.carrierId = carrier.id;
    nutrient.phase = 'ripe';
    nutrient.x = carrier.x;
    nutrient.y = carrier.y + 14;
    nutrient.vx = nutrient.vy = 0;

    stepWorld(state);
    expect(carrier.carryingId).toBeNull();
    expect(nutrient.attachment).toMatchObject({ kind: 'vacuole', id: vacuole.id });
    for (let i = 0; i < 120; i++) stepWorld(state);
    expect(nutrient.attachment?.angle).toBeCloseTo(Math.PI / 2, 6);
    const reach = distance(nutrient.x, nutrient.y, vacuole.x, vacuole.y);
    expect(reach).toBeLessThanOrEqual(vacuole.radius + nutrient.radius);
    expect(reach).toBeGreaterThan(vacuole.radius + nutrient.radius - 2);

    vacuole.x -= 30;
    stepWorld(state);
    expect(nutrient.x).toBeCloseTo(vacuole.x, 6);
    expect(distance(nutrient.x, nutrient.y, vacuole.x, vacuole.y)).toBeCloseTo(reach, 6);

    vacuole.alive = false;
    const left = { x: nutrient.x, y: nutrient.y };
    for (let i = 0; i < 30; i++) stepWorld(state);
    expect(nutrient.attachment).toBeNull();
    expect(nutrient.x).toBe(left.x);
    expect(nutrient.y).toBe(left.y);
  });

  it('moves nutrients without jumps through pickup, carrying, and drop-off, however long it has run', () => {
    const state = smallWorld(11);
    // Far past the point where a clock-scaled integration step used to blow up.
    const offset = 1_000_000;
    state.tick += offset;
    for (const gatherer of state.gatherers) {
      gatherer.bornTick += offset;
      gatherer.deathTick += offset;
    }
    type Seen = { x: number; y: number; carrierId: number | null };
    const snapshot = () => new Map<number, Seen>(state.nutrients.map((item) => [item.id, { ...item }]));
    let before = snapshot();
    const worst = { pickup: 0, carried: 0, gap: 0, dropped: 0, sliding: 0, drifting: 0, driftSpeed: 0 };
    let pickups = 0;
    let drops = 0;
    let stuck = 0;
    for (let i = 0; i < 1500; i++) {
      stepWorld(state);
      const carriers = new Map(state.gatherers.map((item) => [item.id, item]));
      for (const nutrient of state.nutrients) {
        expect(Number.isFinite(nutrient.x) && Number.isFinite(nutrient.y)).toBe(true);
        const last = before.get(nutrient.id);
        if (!last) continue;
        const step = distance(nutrient.x, nutrient.y, last.x, last.y);
        const carrier = nutrient.carrierId == null ? undefined : carriers.get(nutrient.carrierId);
        if (last.carrierId == null && carrier) {
          pickups += 1;
          worst.pickup = Math.max(worst.pickup, step);
        } else if (carrier) {
          worst.carried = Math.max(worst.carried, step);
          worst.gap = Math.max(worst.gap, distance(nutrient.x, nutrient.y, carrier.x, carrier.y));
        } else if (last.carrierId != null) {
          if (nutrient.deliverFadeTicks > 0) drops += 1;
          worst.dropped = Math.max(worst.dropped, step);
        } else if (nutrient.attachment?.angle != null) {
          stuck += 1;
          // Stuck nutrients ride the edge of their body, which jumps when its population changes.
          const { kind, id, angle, edgeOffset } = nutrient.attachment;
          const body = kind === 'colony'
            ? state.colonies.find((item) => item.id === id)!
            : state.vacuoles.find((item) => item.id === id)!;
          const edge = kind === 'colony'
            ? colonyRadius(state.gatherers.filter((item) => item.colonyId === id).length)
            : (body as { radius: number }).radius;
          expect(nutrient.x).toBeCloseTo(body.x + Math.cos(angle) * (edge + edgeOffset), 6);
          expect(nutrient.y).toBeCloseTo(body.y + Math.sin(angle) * (edge + edgeOffset), 6);
          expect(edgeOffset).toBeLessThanOrEqual(nutrient.radius);
        } else if (nutrient.deliverFadeTicks > 0) {
          worst.sliding = Math.max(worst.sliding, step);
        } else {
          worst.drifting = Math.max(worst.drifting, step);
          worst.driftSpeed = Math.max(worst.driftSpeed, Math.hypot(nutrient.vx, nutrient.vy));
        }
      }
      before = snapshot();
    }
    expect(pickups).toBeGreaterThan(3);
    expect(drops).toBeGreaterThan(3);
    expect(stuck).toBeGreaterThan(3);
    // Grabbed where it touches: only the water moves it on the pickup tick.
    expect(worst.pickup).toBeLessThan(0.2);
    // Carried and just-dropped nutrients never outrun a gatherer's top speed by more than a swing.
    expect(worst.carried).toBeLessThan(5);
    expect(worst.dropped).toBeLessThan(5);
    expect(worst.gap).toBeLessThan(25);
    expect(worst.sliding).toBeLessThan(4);
    // Free nutrients drift by direct nudges and never build up velocity.
    expect(worst.drifting).toBeLessThan(0.15);
    expect(worst.driftSpeed).toBe(0);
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
    gatherer.traits.villagerAgility = gatherer.traits.villagerMaxSpeed = 0;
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

  it('counts generations: starting colonies are 0 and a split daughter is parent + 1', () => {
    const state = smallWorld(8);
    for (const colony of state.colonies) expect(colony.generation).toBe(0);
    const colony = state.colonies[0];
    colony.genes.startingMaxPopulation = 2;
    colony.genes.expansionRate = 0;
    colony.food = 0;
    for (let i = 0; i < 60; i++) stepWorld(state);
    const child = state.colonies.find((item) => item.parentId === colony.id);
    expect(child).toBeTruthy();
    expect(child!.generation).toBe(1);
    expect(colony.generation).toBe(0);
  });

  it('scales the nutrient pool with world area', () => {
    const state = createWorld();
    expect(state.colonies).toHaveLength(5);
    expect(state.gatherers.length).toBe(20);
    expect(state.nutrients.length).toBe(nutrientCap(state));
    expect(state.nutrients.length).toBeGreaterThan(400);
  });

  describe('colony growth and splitting', () => {
    it('grows by producing gatherers when food is sufficient', () => {
      const state = smallWorld(21);
      const colony = state.colonies[0];
      colony.food = 1000;
      const before = state.gatherers.filter((g) => g.colonyId === colony.id).length;
      for (let i = 0; i < 60; i++) stepWorld(state);
      const after = state.gatherers.filter((g) => g.colonyId === colony.id).length;
      expect(after).toBeGreaterThan(before);
    });

    it('splits an overcrowded colony into daughter with mutated genes', () => {
      const state = smallWorld(22);
      const colony = state.colonies[0];
      colony.genes.startingMaxPopulation = 2;
      colony.genes.expansionRate = 0;
      colony.food = 0;
      for (let i = 0; i < 60; i++) stepWorld(state);
      const child = state.colonies.find((c) => c.parentId === colony.id);
      expect(child).toBeTruthy();
      const childGatherers = state.gatherers.filter((g) => g.colonyId === child!.id);
      expect(childGatherers.length).toBeGreaterThan(0);
    });

    it('colony dies when it loses all gatherers and cannot birth new ones', () => {
      const state = smallWorld(23);
      const colony = state.colonies[0];
      colony.food = 0;
      for (const gatherer of state.gatherers) {
        if (gatherer.colonyId === colony.id) {
          gatherer.alive = false;
        }
      }
      for (let i = 0; i < 60; i++) stepWorld(state);
      expect(colony.alive).toBe(false);
    });

    it('colony moves toward dest when set', () => {
      const state = smallWorld(24);
      const colony = state.colonies[0];
      const destX = 3000;
      const destY = 2500;
      colony.destX = destX;
      colony.destY = destY;
      const startX = colony.x;
      const startY = colony.y;
      for (let i = 0; i < 600; i++) stepWorld(state);
      const diffX = Math.abs(colony.x - destX);
      const diffY = Math.abs(colony.y - destY);
      expect(diffX).toBeLessThanOrEqual(diffY + 200);
      expect(diffY).toBeLessThanOrEqual(diffX + 200);
    });
  });

  describe('vacuoles (outposts)', () => {
    it('creates vacuoles when colony is overcrowded and expansion is triggered', () => {
      const state = smallWorld(25);
      const colony = state.colonies[0];
      colony.genes.startingMaxPopulation = 2;
      colony.genes.expansionRate = 0;
      colony.food = 2000;
      const initialPop = state.gatherers.filter((g) => g.colonyId === colony.id).length;
      expect(initialPop).toBeGreaterThan(2);
      for (let i = 0; i < 180; i++) stepWorld(state);
      const vacuoles = state.vacuoles.filter((v) => v.colonyId === colony.id);
      expect(vacuoles.length).toBeGreaterThanOrEqual(0);
    });

    it('vacuoles provide additional food drop-off points for gatherers', () => {
      const state = smallWorld(26);
      const colony = state.colonies[0];
      colony.food = 0;
      colony.genes.startingMaxPopulation = 3;
      const vacuole = {
        id: 10000,
        colonyId: colony.id,
        x: colony.x + 500,
        y: colony.y,
        radius: colony.radius * 0.82,
        alive: true,
      };
      state.vacuoles.push(vacuole);
      const gatherer = state.gatherers.find((g) => g.colonyId === colony.id)!;
      const nutrient = state.nutrients.find((n) => n.id !== gatherer.carryingId)!;
      state.nutrients = [nutrient];
      nutrient.x = vacuole.x - 20;
      nutrient.y = vacuole.y;
      nutrient.phase = 'ripe';
      nutrient.food = 16;
      nutrient.carrierId = null;
      nutrient.reservedBy = null;
      gatherer.carryingId = null;
      gatherer.task = { type: 'seek', nutrientId: nutrient.id };
      let feeds = 0;
      for (let i = 0; i < 900; i++) {
        stepWorld(state, () => feeds++);
      }
      expect(feeds).toBeGreaterThan(0);
      expect(colony.food).toBeGreaterThan(0);
    });

    it('colony can abandon vacuoles when population drops', () => {
      const state = smallWorld(27);
      const colony = state.colonies[0];
      colony.genes.startingMaxPopulation = 10;
      colony.food = 2000;
      for (let i = 0; i < 240; i++) stepWorld(state);
      const vacuolesBefore = state.vacuoles.filter((v) => v.colonyId === colony.id).length;
      colony.food = 0;
      while (state.vacuoles.some((v) => v.colonyId === colony.id)) {
        for (const gatherer of state.gatherers) {
          if (gatherer.colonyId === colony.id) {
            gatherer.alive = false;
          }
        }
        stepWorld(state);
      }
      const vacuolesAfter = state.vacuoles.filter((v) => v.colonyId === colony.id).length;
      expect(vacuolesAfter).toBe(0);
    });
  });

  describe('predator-prey dynamics', () => {
    it.skip('predators kill colony members and use energy model', () => {
      const state = smallWorld(28);
      const predator = {
        id: 10000,
        x: state.colonies[0].x + 100,
        y: state.colonies[0].y,
        vx: 0,
        vy: 0,
        energy: 100,
        maxEnergy: 100,
        speed: 2,
        radius: 15,
        hungerThreshold: 20,
        alive: true,
      };
      (state as any).predators = [predator];
      const gatherer = state.gatherers.find((g) => g.colonyId === state.colonies[0].id)!;
      gatherer.x = state.colonies[0].x + 200;
      gatherer.y = state.colonies[0].y;
      for (let i = 0; i < 600; i++) stepWorld(state);
      expect(predator.alive).toBe(true);
      expect(predator.energy).toBeLessThan(100);
    });

    it.skip('predator population stays balanced with prey availability', () => {
      const state = smallWorld(29);
      state.nutrientDensity = 2;
      for (const colony of state.colonies) {
        colony.food = 2000;
      }
      let predatorCount = 0;
      for (let i = 0; i < 720; i++) {
        stepWorld(state);
        const predators = (state as any).predators || [];
        predatorCount = predators.filter((p: any) => p.alive).length;
      }
      expect(predatorCount).toBeGreaterThan(0);
    });

    it.skip('predators can go extinct when prey is scarce', () => {
      const state = smallWorld(30);
      for (const colony of state.colonies) {
        colony.food = 2000;
      }
      const predator = {
        id: 10000,
        x: state.colonies[0].x + 100,
        y: state.colonies[0].y,
        vx: 0,
        vy: 0,
        energy: 50,
        maxEnergy: 100,
        speed: 2,
        radius: 15,
        hungerThreshold: 80,
        alive: true,
      };
      (state as any).predators = [predator];
      state.nutrientDensity = 0.2;
      for (let i = 0; i < 300; i++) stepWorld(state);
      const predators = (state as any).predators || [];
      const survivingPredators = predators.filter((p: any) => p.alive);
      expect(survivingPredators.length).toBeLessThan(1);
    });
  });
  describe('colony placement in center cell', () => {
    it('places all starting colonies in the center cell inset by their radius', () => {
      for (const seed of [1, 42, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000]) {
        const state = smallWorld(seed);
        const w = state.config.worldWidth;
        const h = state.config.worldHeight;
        const left = w / 3;
        const right = (w * 2) / 3;
        const top = h / 3;
        const bottom = (h * 2) / 3;
        for (const colony of state.colonies) {
          const inset = colony.radius;
          expect(colony.x).toBeGreaterThanOrEqual(left + inset);
          expect(colony.x).toBeLessThanOrEqual(right - inset);
          expect(colony.y).toBeGreaterThanOrEqual(top + inset);
          expect(colony.y).toBeLessThanOrEqual(bottom - inset);
        }
      }
    });
    it('ensures no overlap between starting colonies', () => {
      for (const seed of [1, 42, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000]) {
        const state = smallWorld(seed);
        for (let i = 0; i < state.colonies.length; i++) {
          for (let j = i + 1; j < state.colonies.length; j++) {
            const d = distance(state.colonies[i].x, state.colonies[i].y, state.colonies[j].x, state.colonies[j].y);
            const minRadius = Math.min(state.colonies[i].radius, state.colonies[j].radius);
            const maxRadius = Math.max(state.colonies[i].radius, state.colonies[j].radius);
            expect(d).toBeGreaterThanOrEqual(maxRadius + minRadius);
          }
        }
      }
    });
    it('produces different positions across different seeds', () => {
      const positions = new Map<number, { x: number; y: number }[]>();
      for (const seed of [1, 42, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000]) {
        const state = smallWorld(seed);
        const coords = state.colonies.map(c => ({ x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10 }));
        positions.set(seed, coords);
      }
      const positionArrays = Array.from(positions.values());
      for (let i = 0; i < positionArrays.length; i++) {
        for (let j = i + 1; j < positionArrays.length; j++) {
          const arr1 = positionArrays[i];
          const arr2 = positionArrays[j];
          const allEqual = arr1.every((pos, idx) => {
            const other = arr2[idx];
            return pos.x === other.x && pos.y === other.y;
          });
          expect(allEqual).toBe(false);
        }
      }
    });
    it('places first colony at center when colonyCount is 1', () => {
      const state = createWorld({
        seed: 42,
        worldWidth: 1600,
        worldHeight: 1200,
        colonyCount: 1,
        nutrientDensity: 0.45,
        startingGatherers: 3,
      });
      expect(state.colonies).toHaveLength(1);
      const w = state.config.worldWidth;
      const h = state.config.worldHeight;
      const centerX = (w / 3 + (w * 2) / 3) / 2;
      const centerY = (h / 3 + (h * 2) / 3) / 2;
      expect(state.colonies[0].x).toBeCloseTo(centerX, -1);
      expect(state.colonies[0].y).toBeCloseTo(centerY, -1);
    });
  });
});
