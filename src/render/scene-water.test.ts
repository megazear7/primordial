import { Graphics, Sprite, Texture } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { createWorld } from '../sim/world';
import { colonyRadius } from '../sim/math';
import type { SimState } from '../sim/types';
import { Camera, type ScreenSize } from './camera';
import { QUALITY_PRESETS } from './quality';
import { Scene } from './scene';
import type { WaterFilter } from './water';
import { defaultWaterSettings } from './water-settings';

vi.mock('pixi.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('pixi.js')>(),
  BlurFilter: class {
    strength = 0;
  },
}));

type SceneInternals = {
  syncRipples(state: SimState, time: number, camera: Camera, screen: ScreenSize): void;
  ripples: Array<{ kind: string; x: number; y: number }>;
  creatureSnapshots: Map<number, { lastWake: number }>;
  particleTime: number;
  colonies: Map<number, { boundary: Graphics; label: { text: string; visible: boolean }; lobes: Sprite[] }>;
  gatherers: Map<number, { body: Sprite; halo: Sprite }>;
};

function setup() {
  const setRipples = vi.fn();
  const setCamera = vi.fn();
  const water = { filter: null, motionScale: 1, setRipples, setCamera } as unknown as WaterFilter;
  const scene = new Scene({ radial: Texture.EMPTY, body: Texture.EMPTY, water: Texture.EMPTY }, water, 1000, 1000);
  const internals = scene as unknown as SceneInternals;
  const camera = new Camera(1000, 1000);
  const screen = { w: 1000, h: 1000 };
  const state = createWorld({ colonyCount: 1, startingGatherers: 1 });
  state.nutrients = [];
  state.vacuoles = [];
  state.colonies[0].x = 500;
  state.colonies[0].y = 500;
  const gatherer = state.gatherers[0];
  gatherer.x = 500;
  gatherer.y = 500;
  const sync = (time: number) => internals.syncRipples(state, time, camera, screen);
  return { scene, internals, state, gatherer, sync, setRipples, setCamera, camera };
}

describe('world frame', () => {
  it('updates the water camera on each scene sync', () => {
    const { scene, state, camera, setCamera } = setup();
    const screen = { w: 1000, h: 1000 };
    scene.sync(state, camera, 0, screen, 'desktop');
    expect(setCamera).toHaveBeenLastCalledWith(camera);
    camera.x = 600;
    camera.zoom = 2;
    scene.sync(state, camera, 1, screen, 'desktop');
    expect(setCamera).toHaveBeenCalledTimes(2);
    expect(setCamera).toHaveBeenLastCalledWith(camera);
  });

  it('does not add a microscope rim on creation, resize, or water-only toggles', () => {
    const { scene } = setup();
    const expectNoRim = () => expect(scene.world.children.some((child) => child.label === 'rim')).toBe(false);
    expectNoRim();
    scene.resizeBackground(1200, 800);
    expectNoRim();
    scene.setWaterOnly(true);
    scene.setWaterOnly(false);
    expectNoRim();
  });
});

describe('colony boundaries', () => {
  it('sizes each colony from its own gatherers, including empty colonies', () => {
    const { scene, internals, state, gatherer, camera } = setup();
    const smallId = state.colonies[0].id;
    const largeId = smallId + 100;
    const emptyId = largeId + 100;
    state.colonies.push(
      { ...state.colonies[0], id: largeId, x: 700 },
      { ...state.colonies[0], id: emptyId, x: 300 },
    );
    state.gatherers.push(...Array.from({ length: 4 }, (_, index) => ({
      ...gatherer, id: gatherer.id + index + 100, colonyId: largeId,
    })));
    scene.sync(state, camera, 0, { w: 1000, h: 1000 }, 'desktop');
    const small = internals.colonies.get(smallId)!;
    const large = internals.colonies.get(largeId)!;
    const empty = internals.colonies.get(emptyId)!;
    expect(small.label.text).toBe('1');
    expect(large.label.text).toBe('4');
    expect(empty.label.text).toBe('0');
    expect(parseInt(large.label.text)).toBeGreaterThan(parseInt(small.label.text) * 1.8);
    expect(small.label.visible).toBe(false);
    expect(large.label.visible).toBe(false);
    expect(empty.label.visible).toBe(false);
    state.gatherers.push({ ...gatherer, id: 1000, colonyId: largeId });
    scene.sync(state, camera, 0, { w: 1000, h: 1000 }, 'desktop');
    expect(small.label.text).toBe('1');
    expect(large.label.text).toBe('5');
    expect(small.label.visible).toBe(false);
    expect(large.label.visible).toBe(false);
  });

  describe('gatherer size', () => {
    it('uses the original body and halo scales', () => {
      const { scene, internals, state, gatherer, camera } = setup();
      scene.sync(state, camera, 0, { w: 1000, h: 1000 }, 'desktop');
      const view = internals.gatherers.get(gatherer.id)!;
      const wobble = Math.sin(gatherer.id * 1.7);
      expect(view.body.scale.x).toBeCloseTo((40 / Texture.EMPTY.width) * (1 + wobble * 0.16));
      expect(view.body.scale.y).toBeCloseTo((40 / Texture.EMPTY.width) * (1 - wobble * 0.12));
      expect(view.halo.scale.x).toBeCloseTo((34 / 256) * (1 + wobble * 0.08));
    });
  });

  it('draws a closed, population-sized edge with a constant screen-space stroke and cleans it up', () => {
    const { scene, internals, state, camera } = setup();
    scene.sync(state, camera, 0, { w: 1000, h: 1000 }, 'desktop');
    const boundary = internals.colonies.get(state.colonies[0].id)!.boundary;
    expect(boundary).toBeInstanceOf(Graphics);
    expect(boundary.position.x).toBe(state.colonies[0].x);
    expect(boundary.position.y).toBe(state.colonies[0].y);
    const circle = vi.spyOn(boundary, 'circle');
    const fill = vi.spyOn(boundary, 'fill');
    const stroke = vi.spyOn(boundary, 'stroke');
    camera.zoom = 0.5;
    scene.sync(state, camera, 1, { w: 1000, h: 1000 }, 'desktop');
    expect(circle).toHaveBeenLastCalledWith(0, 0, (64 + 24) / 18);
    expect(colonyRadius(1)).toBeCloseTo(((64 + 24) / 6) / 3);
    expect(fill).toHaveBeenLastCalledWith(expect.objectContaining({ alpha: 0.85 }));
    expect(stroke).toHaveBeenLastCalledWith(expect.objectContaining({ alpha: 0.9, width: 4 }));
    expect(boundary.context.instructions).toHaveLength(2);
    state.colonies = [];
    scene.sync(state, camera, 2, { w: 1000, h: 1000 }, 'desktop');
    expect(boundary.destroyed).toBe(true);
    expect(internals.colonies.size).toBe(0);
  });
});

describe('creature water ripples', () => {
  it('emits wakes only on movement and sends camera-projected rings to the filter', () => {
    const { internals, gatherer, sync, setRipples, camera } = setup();
    sync(0);
    sync(1);
    expect(internals.ripples).toHaveLength(0);
    gatherer.x += 10;
    sync(2);
    expect(internals.ripples.map((ring) => ring.kind)).toEqual(['wake']);
    expect(setRipples).toHaveBeenLastCalledWith([expect.objectContaining({ x: 510, y: 500, strength: 1 })]);
    camera.x += 100;
    sync(2.1);
    expect(setRipples.mock.lastCall?.[0][0].x).toBe(410);
  });

  it('uses movement per simulation tick to identify fast wakes', () => {
    const { internals, state, gatherer, sync } = setup();
    sync(0);
    state.tick += 3;
    gatherer.x += 1.2;
    sync(1);
    expect(internals.ripples).toHaveLength(0);
    state.tick += 3;
    gatherer.x += 1.8;
    sync(2);
    expect(internals.ripples.map((ring) => ring.kind)).toEqual(['wake']);
  });

  it('emits split and recorded delivery rings', () => {
    const { scene, internals, state, gatherer, sync, camera } = setup();
    sync(0);
    scene.recordFeed(gatherer.x, gatherer.y, camera, { w: 1000, h: 1000 });
    state.colonies.push({ ...state.colonies[0], id: 1000, parentId: state.colonies[0].id });
    sync(0.1);
    expect(internals.ripples.map((ring) => ring.kind)).toEqual(['split', 'feed']);
    sync(0.2);
    expect(internals.ripples.filter((ring) => ring.kind === 'feed')).toHaveLength(1);
  });

  it('bounds and filters recorded delivery events', () => {
    const { scene, internals, sync, camera } = setup();
    const screen = { w: 1000, h: 1000 };
    scene.setQuality(QUALITY_PRESETS.low);
    scene.recordFeed(5000, 5000, camera, screen);
    for (let i = 0; i < 10; i++) scene.recordFeed(500, 500, camera, screen);
    sync(0);
    expect(internals.ripples.filter((ring) => ring.kind === 'feed')).toHaveLength(4);
    scene.recordFeed(500, 500, camera, screen);
    scene.setWaterOnly(true);
    scene.setWaterOnly(false);
    sync(0.1);
    expect(internals.ripples).toHaveLength(0);
  });

  it('bounds emissions per frame and active rings, and clears them when disabled', () => {
    const { scene, internals, state, gatherer, sync, setRipples } = setup();
    scene.setQuality(QUALITY_PRESETS.low);
    state.gatherers = Array.from({ length: 30 }, (_, id) => ({ ...gatherer, id: id + 100 }));
    sync(0);
    for (let frame = 1; frame <= 8; frame++) {
      for (const creature of state.gatherers) creature.x += 2;
      const before = internals.ripples.length;
      sync(frame * 0.7);
      expect(internals.ripples.length - before).toBeLessThanOrEqual(4);
      expect(internals.ripples.length).toBeLessThanOrEqual(16);
    }
    for (let frame = 0; frame < 5; frame++) {
      state.colonies.push(...Array.from({ length: 10 }, (_, index) => ({
        ...state.colonies[0], id: 10000 + frame * 10 + index, parentId: state.colonies[0].id,
      })));
      const before = internals.ripples.length;
      sync(5.61 + frame * 0.01);
      expect(internals.ripples.length - before).toBeLessThanOrEqual(4);
    }
    expect(internals.ripples).toHaveLength(16);
    const settings = defaultWaterSettings();
    settings.ripples.strength = 0;
    scene.setWaterSettings(settings);
    sync(6);
    expect(internals.ripples).toHaveLength(0);
    expect(setRipples).toHaveBeenLastCalledWith([]);
    settings.ripples.strength = 1;
    scene.setWaterSettings(settings);
    scene.setWaterOnly(true);
    expect(setRipples).toHaveBeenLastCalledWith([]);
  });

  it('rotates a bounded wake budget without marking rejected wakes as emitted', () => {
    const { scene, internals, state, gatherer, sync } = setup();
    scene.setQuality(QUALITY_PRESETS.low);
    state.gatherers = Array.from({ length: 12 }, (_, index) => ({ ...gatherer, id: index + 100, x: 300 + index * 20 }));
    sync(0);
    for (const creature of state.gatherers) creature.x += 2;
    sync(0.7);
    expect([...internals.creatureSnapshots.values()].filter((item) => item.lastWake === 0)).toHaveLength(8);
    for (let frame = 1; frame <= 2; frame++) {
      for (const creature of state.gatherers) creature.x += 2;
      sync(0.7 + frame * 0.01);
    }
    expect([...internals.creatureSnapshots.values()].every((item) => item.lastWake > 0)).toBe(true);
    expect(new Set(internals.ripples.filter((ring) => ring.kind === 'wake').map((ring) => Math.round(ring.x / 20))).size).toBe(12);
  });

  it('reserves wake opportunities even during sustained split bursts', () => {
    const { scene, internals, state, gatherer, sync } = setup();
    scene.setQuality(QUALITY_PRESETS.low);
    state.gatherers = Array.from({ length: 12 }, (_, index) => ({ ...gatherer, id: index + 100 }));
    sync(0);
    for (let frame = 0; frame < 6; frame++) {
      for (const creature of state.gatherers) creature.x += 2;
      state.colonies.push(...Array.from({ length: 4 }, (_, index) => ({
        ...state.colonies[0], id: 10000 + frame * 4 + index, parentId: state.colonies[0].id,
      })));
      sync(0.7 + frame * 0.01);
    }
    expect([...internals.creatureSnapshots.values()].every((item) => item.lastWake > 0)).toBe(true);
    expect(internals.ripples.length).toBeLessThanOrEqual(16);
  });

  it('keeps particle and existing ripple phases continuous across speed changes', () => {
    const { scene, internals, state, gatherer, sync, setRipples, camera } = setup();
    sync(100);
    gatherer.x += 2;
    sync(101);
    sync(101.2);
    const before = setRipples.mock.lastCall?.[0][0];
    const settings = defaultWaterSettings();
    settings.ripples.speed = 2;
    settings.particles.speed = 2;
    scene.setWaterSettings(settings);
    sync(101.2);
    expect(setRipples.mock.lastCall?.[0][0]).toEqual(before);
    sync(101.3);
    expect(setRipples.mock.lastCall?.[0][0].radius - before.radius).toBeCloseTo(5);

    state.colonies = [];
    state.gatherers = [];
    const screen = { w: 1000, h: 1000 };
    scene.sync(state, camera, 100, screen, 'desktop');
    scene.sync(state, camera, 101, screen, 'desktop');
    expect(internals.particleTime).toBeCloseTo(2);
    settings.particles.speed = 0.25;
    scene.setWaterSettings(settings);
    scene.sync(state, camera, 101, screen, 'desktop');
    expect(internals.particleTime).toBeCloseTo(2);
    scene.sync(state, camera, 102, screen, 'desktop');
    expect(internals.particleTime).toBeCloseTo(2.25);
  });
});
