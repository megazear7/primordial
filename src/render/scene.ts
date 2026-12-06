import { BlurFilter, Container, Graphics, Sprite, Text } from 'pixi.js';
import type { LayoutMode } from '../layout';
import { colonyRadius, lerpColor, rgbHex } from '../sim/math';
import type { ColonyState, GathererState, SimState } from '../sim/types';
import { foodRange } from '../sim/world';
import type { Camera, ScreenSize } from './camera';
import type { QualityPreset } from './quality';
import type { Textures } from './textures';
import type { WaterFilter } from './water';
import type { WaterSettings } from './water-settings';

interface GathererView {
  body: Sprite;
  halo: Sprite;
  angle: number;
  trail: Array<{ x: number; y: number }>;
}

interface ColonyView {
  boundary: Graphics;
  label: Text;
  lobes: Sprite[];
}

interface VacuoleView {
  sprite: Sprite;
  boundary: Graphics;
}

interface NutrientView {
  sprite: Sprite;
  boundary: Graphics;
}

interface DriftSprite {
  sprite: Sprite;
  x: number;
  y: number;
  parallax: number;
  phase: number;
  drift: number;
  size: number;
  alpha: number;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
  radius: number;
  kind: 'wake' | 'split' | 'feed';
}

interface CreatureSnapshot {
  x: number;
  y: number;
  tick: number;
  lastWake: number;
}

const RADIAL = 256;

export class Scene {
  readonly root = new Container();
  readonly world = new Container();
  private readonly membraneLayer = new Container();
  private readonly bodyLayer = new Container();
  private readonly nutrientLayer = new Container();
  private readonly gathererLayer = new Container();
  private readonly labelLayer = new Container();
  private readonly trails = new Graphics();
  private readonly rippleLayer = new Graphics();
  private readonly bgDebris = new Container();
  private readonly fgDebris = new Container();
  private readonly motes: DriftSprite[] = [];
  private readonly bgBits: DriftSprite[] = [];
  private readonly fgBits: DriftSprite[] = [];
  private readonly bgBlur = new BlurFilter({ strength: 8, quality: 2, kernelSize: 5 });
  private readonly fgBlur = new BlurFilter({ strength: 14, quality: 2, kernelSize: 7 });
  private readonly colonies = new Map<number, ColonyView>();
  private readonly vacuoleViews = new Map<number, VacuoleView>();
  private readonly nutrientViews = new Map<number, NutrientView>();
  private currentZoom = 1;
  private readonly gatherers = new Map<number, GathererView>();
  private moteLimit = 100;
  private bgLimit = 16;
  private fgLimit = 6;
  private rippleLimit = 40;
  private rippleBudget = 8;
  private emissionsLeft = 0;
  private readonly ripples: Ripple[] = [];
  private readonly feedEvents: Array<{ x: number; y: number }> = [];
  private readonly creatureSnapshots = new Map<number, CreatureSnapshot>();
  private readonly colonyIds = new Set<number>();
  private lastTick: number | null = null;
  private lastTime = 0;
  private rippleTime = 0;
  private particleTime = 0;
  private lastParticleTime: number | null = null;
  private wakeCursor = 0;
  private particleSettings = { strength: 1, scale: 1, speed: 1 };
  private rippleSettings = { strength: 1, scale: 1, speed: 1 };
  private waterOnly = false;

  constructor(
    private readonly textures: Textures,
    private readonly water: WaterFilter,
    worldWidth: number,
    worldHeight: number,
  ) {
    const background = new Sprite(textures.water);
    background.width = worldWidth;
    background.height = worldHeight;
    this.world.addChild(background);
    this.world.addChild(this.bgDebris);
    this.world.addChild(this.rippleLayer);
    this.world.addChild(this.membraneLayer);
    this.world.addChild(this.bodyLayer);
    this.world.addChild(this.nutrientLayer);
    this.world.addChild(this.trails);
    this.world.addChild(this.gathererLayer);
    this.world.addChild(this.labelLayer);
    this.world.addChild(this.fgDebris);
    this.root.addChild(this.world);
    this.root.filters = [water.filter];
    this.trails.blendMode = 'add';
    this.rippleLayer.blendMode = 'add';
    this.seedDrift(worldWidth, worldHeight);
  }

  resizeBackground(worldWidth: number, worldHeight: number): void {
    const background = this.world.children[0] as Sprite;
    background.width = worldWidth;
    background.height = worldHeight;
  }

  setQuality(preset: QualityPreset): void {
    this.moteLimit = preset.motes;
    this.bgLimit = preset.bgDebris;
    this.fgLimit = preset.fgDebris;
    this.rippleLimit = preset.name === 'low' ? 16 : preset.name === 'medium' ? 40 : 64;
    this.rippleBudget = preset.name === 'low' ? 4 : 8;
    if (this.ripples.length > this.rippleLimit) this.ripples.splice(0, this.ripples.length - this.rippleLimit);
    this.bgBlur.strength = Math.max(1, preset.debrisBlur);
    this.fgBlur.strength = Math.max(1, preset.debrisBlur + 4);
    this.bgDebris.filters = preset.debrisBlur > 0 ? [this.bgBlur] : null;
    this.fgDebris.filters = preset.debrisBlur > 0 ? [this.fgBlur] : null;
    this.motes.forEach((mote, index) => {
      mote.sprite.visible = index < preset.motes;
    });
    this.bgBits.forEach((bit, index) => {
      bit.sprite.visible = index < preset.bgDebris;
    });
    this.fgBits.forEach((bit, index) => {
      bit.sprite.visible = index < preset.fgDebris;
    });
  }

  setWaterSettings(settings: WaterSettings): void {
    this.particleSettings = { ...settings.particles };
    this.rippleSettings = { ...settings.ripples };
    for (const item of [...this.motes, ...this.bgBits, ...this.fgBits]) {
      item.sprite.alpha = item.alpha * this.particleSettings.strength;
      item.sprite.scale.set(item.size * this.particleSettings.scale / RADIAL);
    }
    if (this.rippleSettings.strength === 0) {
      this.ripples.length = 0;
      this.feedEvents.length = 0;
      this.rippleLayer.clear();
      this.water.setRipples([]);
    }
  }

  setWaterOnly(value: boolean): void {
    this.waterOnly = value;
    if (value) {
      this.ripples.length = 0;
      this.feedEvents.length = 0;
      this.water.setRipples([]);
    }
    for (const layer of [this.membraneLayer, this.bodyLayer, this.nutrientLayer, this.trails,
      this.gathererLayer, this.labelLayer, this.rippleLayer]) {
      layer.visible = !value;
    }
  }

  recordFeed(x: number, y: number, camera: Camera, screen: ScreenSize): void {
    if (!this.waterOnly && this.rippleSettings.strength > 0 && this.feedEvents.length < this.rippleBudget
      && inView(x, y, camera, screen, 100)) this.feedEvents.push({ x, y });
  }

  sync(
    state: SimState,
    camera: Camera,
    time: number,
    screen: ScreenSize,
    layout: LayoutMode,
  ): void {
    camera.applyTo(this.world, screen);
    this.water.setCamera(camera);
    if (this.lastParticleTime !== null) {
      this.particleTime += Math.max(0, time - this.lastParticleTime) * this.particleSettings.speed * this.water.motionScale;
    }
    this.lastParticleTime = time;
    this.placeDrift(this.motes, this.moteLimit, camera, this.particleTime);
    this.placeDrift(this.bgBits, this.bgLimit, camera, this.particleTime);
    this.placeDrift(this.fgBits, this.fgLimit, camera, this.particleTime);
    this.syncRipples(state, time, camera, screen);

    const counts = new Map<number, number>();
    for (const gatherer of state.gatherers) {
      if (!gatherer.alive) continue;
      counts.set(gatherer.colonyId, (counts.get(gatherer.colonyId) ?? 0) + 1);
    }
    const { max } = foodRange(state);
    const labelPx = layout === 'tv' ? 28 : layout === 'phone' ? 13 : 16;

    this.syncColonies(state, counts, camera, labelPx);
    this.syncVacuoles(state, time, camera);
    this.syncNutrients(state, time, max, camera, screen);
    this.syncGatherers(state, time, camera, screen);
  }

  private syncRipples(state: SimState, time: number, camera: Camera, screen: ScreenSize): void {
    this.emissionsLeft = this.rippleBudget;
    if ((this.lastTick !== null && state.tick < this.lastTick) || time < this.lastTime) {
      this.creatureSnapshots.clear();
      this.colonyIds.clear();
      this.ripples.length = 0;
      this.lastTick = null;
      this.rippleTime = 0;
      this.wakeCursor = 0;
    }
    const initialized = this.lastTick !== null;
    if (initialized) this.rippleTime += (time - this.lastTime) * this.rippleSettings.speed * this.water.motionScale;
    const rippleTime = this.rippleTime;
    const enabled = !this.waterOnly && this.rippleSettings.strength > 0;
    const events: Ripple[] = [];
    const wakes: Array<{ x: number; y: number; snapshot: CreatureSnapshot }> = [];
    const nextColonies = new Set<number>();
    for (const colony of state.colonies) {
      nextColonies.add(colony.id);
      if (enabled && initialized && !this.colonyIds.has(colony.id) && colony.parentId !== null
        && inView(colony.x, colony.y, camera, screen, 150)) {
        if (events.length < this.rippleBudget) {
          events.push({ x: colony.x, y: colony.y, born: rippleTime, radius: 28, kind: 'split' });
        }
      }
    }
    this.colonyIds.clear();
    for (const id of nextColonies) this.colonyIds.add(id);
    if (enabled) {
      for (const feed of this.feedEvents) {
        if (events.length >= this.rippleBudget) break;
        events.push({ ...feed, born: rippleTime, radius: 14, kind: 'feed' });
      }
    }
    this.feedEvents.length = 0;
    const seen = new Set<number>();
    const gathererCount = state.gatherers.length;
    const start = gathererCount ? this.wakeCursor % gathererCount : 0;
    for (let offset = 0; offset < gathererCount; offset++) {
      const gatherer = state.gatherers[(start + offset) % gathererCount];
      seen.add(gatherer.id);
      const previous = this.creatureSnapshots.get(gatherer.id);
      const visible = inView(gatherer.x, gatherer.y, camera, screen, 100);
      if (enabled && visible && previous) {
        const moved = Math.hypot(gatherer.x - previous.x, gatherer.y - previous.y);
        const ticks = Math.max(1, state.tick - previous.tick);
        if (moved > 0.5 * ticks && rippleTime - previous.lastWake >= 0.65) {
          wakes.push({ x: gatherer.x, y: gatherer.y, snapshot: previous });
        }
      }
      const snapshot = previous ?? { x: gatherer.x, y: gatherer.y, tick: state.tick, lastWake: rippleTime };
      snapshot.x = gatherer.x;
      snapshot.y = gatherer.y;
      snapshot.tick = state.tick;
      this.creatureSnapshots.set(gatherer.id, snapshot);
    }
    if (gathererCount) this.wakeCursor = (start + this.rippleBudget) % gathererCount;
    const initialEvents = wakes.length ? Math.ceil(this.rippleBudget / 2) : this.rippleBudget;
    let eventIndex = 0;
    const emitEvent = () => {
      const event = events[eventIndex++];
      this.addRipple(event.x, event.y, event.born, event.radius, event.kind);
    };
    while (eventIndex < events.length && eventIndex < initialEvents) emitEvent();
    for (const wake of wakes) {
      if (!this.addRipple(wake.x, wake.y, rippleTime, 8, 'wake')) break;
      wake.snapshot.lastWake = rippleTime;
    }
    while (eventIndex < events.length && this.emissionsLeft > 0) emitEvent();
    for (const id of this.creatureSnapshots.keys()) {
      if (!seen.has(id)) this.creatureSnapshots.delete(id);
    }
    this.lastTick = state.tick;
    this.lastTime = time;

    this.rippleLayer.clear();
    const shaderRings: Array<{ x: number; y: number; radius: number; strength: number }> = [];
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const ring = this.ripples[i];
      const age = rippleTime - ring.born;
      if (age >= 1.8 || age < 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const fade = (1 - age / 1.8) * this.rippleSettings.strength * this.water.motionScale;
      const radius = (ring.radius + age * (ring.kind === 'split' ? 46 : 25)) * this.rippleSettings.scale;
      if (enabled && shaderRings.length < 8 && inView(ring.x, ring.y, camera, screen, radius + 16)) {
        shaderRings.push({
          x: (ring.x - camera.x) * camera.zoom + screen.w / 2,
          y: (ring.y - camera.y) * camera.zoom + screen.h / 2,
          radius: radius * camera.zoom,
          strength: fade,
        });
      }
      this.rippleLayer.circle(ring.x, ring.y, radius);
      this.rippleLayer.stroke({ width: 1.5 * this.rippleSettings.scale, color: 0xb9fff0, alpha: 0.2 * fade });
    }
    this.water.setRipples(shaderRings);
  }

  private addRipple(x: number, y: number, born: number, radius: number, kind: Ripple['kind']): boolean {
    if (this.emissionsLeft <= 0) return false;
    this.emissionsLeft--;
    if (this.ripples.length >= this.rippleLimit) this.ripples.shift();
    this.ripples.push({ x, y, born, radius, kind });
    return true;
  }

  private syncColonies(
    state: SimState,
    counts: Map<number, number>,
    camera: Camera,
    labelPx: number,
  ): void {
    this.currentZoom = camera.zoom;
    const seen = new Set<number>();
    for (const colony of state.colonies) {
      seen.add(colony.id);
      const view = this.colonyView(colony);
      const pop = counts.get(colony.id) ?? 0;
      const radius = colonyRadius(pop);
      const tint = rgbHex(colony.r, colony.g, colony.b);
      view.boundary.position.set(colony.x, colony.y);
      view.boundary.clear()
        .circle(0, 0, radius)
        .fill({ color: tint, alpha: 0.85 })
        .stroke({ color: lerpColor(tint, 0xffffff, 0.5), alpha: 0.9, width: 2 / camera.zoom });
      const foodText = Math.floor(colony.food).toString();
      const popText = pop.toString();
      if (view.label.text !== popText) view.label.text = popText;
      view.label.visible = false;
    }
    this.dropUnused(this.colonies, seen, (view) => {
      view.boundary.destroy();
      view.label.destroy();
      view.lobes.forEach((lobe) => lobe.destroy());
    });
  }

  private syncVacuoles(state: SimState, time: number, camera: Camera): void {
    const colors = new Map(state.colonies.map((colony) => [colony.id, colony]));
    const seen = new Set<number>();
    for (const vacuole of state.vacuoles) {
      seen.add(vacuole.id);
      let view = this.vacuoleViews.get(vacuole.id);
      if (!view) {
        view = {
          sprite: new Sprite(this.textures.radial),
          boundary: new Graphics(),
        };
        view.sprite.anchor.set(0.5);
        view.sprite.blendMode = 'add';
        view.boundary.alpha = 0.6;
        this.membraneLayer.addChild(view.boundary);
        this.membraneLayer.addChild(view.sprite);
        this.vacuoleViews.set(vacuole.id, view);
      }
      const colony = colors.get(vacuole.colonyId);
      const wobble = 1 + Math.sin(time * 1.6 + vacuole.id) * 0.04;
      view.sprite.position.set(vacuole.x, vacuole.y);
      view.sprite.tint = colony ? rgbHex(colony.r, colony.g, colony.b) : 0x88e0c8;
      view.sprite.alpha = 0.55;
      view.sprite.scale.set((118 / RADIAL) * wobble);
      const tint = view.sprite.tint;
      view.boundary.position.set(vacuole.x, vacuole.y);
      view.boundary.clear()
        .circle(0, 0, vacuole.radius * wobble)
        .fill({ color: tint, alpha: 0.35 })
        .stroke({ color: lerpColor(tint, 0xffffff, 0.5), alpha: 0.4, width: 2 / camera.zoom });
    }
    this.dropUnused(this.vacuoleViews, seen, (view) => {
      view.sprite.destroy();
      view.boundary.destroy();
    });
  }

  private syncNutrients(
    state: SimState,
    time: number,
    maxFood: number,
    camera: Camera,
    screen: ScreenSize,
  ): void {
    const seen = new Set<number>();
    for (const nutrient of state.nutrients) {
      seen.add(nutrient.id);
      let view = this.nutrientViews.get(nutrient.id);
      if (!view) {
        view = {
          sprite: new Sprite(this.textures.radial),
          boundary: new Graphics(),
        };
        view.sprite.anchor.set(0.5);
        view.sprite.blendMode = 'add';
        view.boundary.alpha = 0.6;
        this.nutrientLayer.addChild(view.boundary);
        this.nutrientLayer.addChild(view.sprite);
        this.nutrientViews.set(nutrient.id, view);
      }
      const visible = inView(nutrient.x, nutrient.y, camera, screen, 40);
      view.sprite.visible = visible;
      if (!visible) continue;
      const rotten = nutrient.phase === 'rotten';
      const t = nutrient.food / maxFood;
      view.sprite.tint = nutrientTint(nutrient.phase);
      const pulse = 1 + Math.sin(time * 2.4 + nutrient.phaseSeed) * 0.06;
      // Make nutrients smaller: base size 12 for rotten, 10 + t*8 for ripe
      const size = (rotten ? 12 : 10 + t * 8) * pulse;
      let alpha = rotten ? 0.38 : 0.9;
      if (nutrient.carrierId == null && nutrient.deliverFadeTicks > 0) {
        alpha = (nutrient.deliverFadeTicks / 600) * 0.9;
      }
      view.sprite.alpha = alpha;
      view.sprite.scale.set(size / RADIAL);
      view.sprite.position.set(nutrient.x, nutrient.y);
      const tint = view.sprite.tint;
      view.boundary.position.set(nutrient.x, nutrient.y);
      const wobble = 1 + Math.sin(time * 3.2 + nutrient.id) * 0.04;
      const radius = size * wobble;
      view.boundary.clear()
        .circle(0, 0, radius / 2)
        .fill({ color: tint, alpha: 0.3 })
        .stroke({ color: lerpColor(tint, 0xffffff, 0.5), alpha: 0.5, width: 1.5 / camera.zoom });
    }
    this.dropUnused(this.nutrientViews, seen, (view) => {
      view.sprite.destroy();
      view.boundary.destroy();
    });
  }

  private syncGatherers(state: SimState, time: number, camera: Camera, screen: ScreenSize): void {
    const colors = new Map(state.colonies.map((colony) => [colony.id, rgbHex(colony.r, colony.g, colony.b)]));
    const seen = new Set<number>();
    this.trails.clear();
    for (const gatherer of state.gatherers) {
      seen.add(gatherer.id);
      const view = this.gathererView(gatherer);
      const visible = inView(gatherer.x, gatherer.y, camera, screen, 80);
      view.body.visible = visible;
      view.halo.visible = visible;
      if (!visible) continue;
      const speed = Math.hypot(gatherer.vx, gatherer.vy);
      if (speed > 0.08) view.angle = Math.atan2(gatherer.vy, gatherer.vx);
      const wobble = Math.sin(time * 7.2 + gatherer.id * 1.7);
      const tint = colors.get(gatherer.colonyId) ?? 0xb6fff0;
      const base = 40 / this.textures.body.width;
      view.body.position.set(gatherer.x, gatherer.y);
      view.body.rotation = view.angle;
      view.body.tint = tint;
      view.body.scale.set(base * (1 + wobble * 0.16), base * (1 - wobble * 0.12));
      view.halo.position.set(gatherer.x, gatherer.y);
      view.halo.tint = tint;
      view.halo.alpha = 0.45 + wobble * 0.08;
      view.halo.scale.set((34 / RADIAL) * (1 + wobble * 0.08));
      this.pushTrail(view, gatherer);
      this.drawTrail(view, tint, time);
    }
    this.dropUnused(this.gatherers, seen, (view) => {
      view.body.destroy();
      view.halo.destroy();
    });
  }

  private pushTrail(view: GathererView, gatherer: GathererState): void {
    const last = view.trail[view.trail.length - 1];
    if (!last || (last.x - gatherer.x) ** 2 + (last.y - gatherer.y) ** 2 > 9) {
      view.trail.push({ x: gatherer.x, y: gatherer.y });
      if (view.trail.length > 9) view.trail.shift();
    }
  }

  private drawTrail(view: GathererView, tint: number, time: number): void {
    const trail = view.trail;
    if (trail.length > 1) {
      this.trails.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) this.trails.lineTo(trail[i].x, trail[i].y);
      this.trails.stroke({ width: 5, color: tint, alpha: 0.16, cap: 'round', join: 'round' });
    }
    const angle = view.angle;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const sideX = -dirY;
    const sideY = dirX;
    const originX = view.body.x - dirX * 16;
    const originY = view.body.y - dirY * 16;
    for (let tail = 0; tail < 2; tail++) {
      const phase = time * 8 + view.body.position.x * 0.01 + tail * 1.8;
      const sign = tail === 0 ? 1 : -1;
      this.trails.moveTo(originX, originY);
      const segments = 6;
      for (let i = 1; i <= segments; i++) {
        const t = i / segments;
        const along = t * 28;
        const wave = Math.sin(t * 8.5 - phase) * (2.2 + t * 6) * sign;
        this.trails.lineTo(originX - dirX * along + sideX * wave, originY - dirY * along + sideY * wave);
      }
      this.trails.stroke({ width: 1.7, color: tint, alpha: 0.72, cap: 'round', join: 'round' });
    }
  }

  private colonyView(colony: ColonyState): ColonyView {
    let view = this.colonies.get(colony.id);
    if (view) return view;
    const boundary = new Graphics();
    const label = new Text({
      text: '0',
      style: {
        fontFamily: 'Georgia, Palatino, serif',
        fontSize: 48,
        fill: '#f3fffb',
        stroke: { color: '#021014', width: 8 },
        align: 'center',
      },
    });
    label.anchor.set(0.5);
    this.membraneLayer.addChild(boundary);
    this.labelLayer.addChild(label);
    view = { boundary, label, lobes: [] };
    this.colonies.set(colony.id, view);
    return view;
  }

  private gathererView(gatherer: GathererState): GathererView {
    let view = this.gatherers.get(gatherer.id);
    if (view) return view;
    const body = new Sprite(this.textures.body);
    const halo = new Sprite(this.textures.radial);
    body.anchor.set(0.62, 0.5);
    halo.anchor.set(0.5);
    halo.blendMode = 'add';
    this.gathererLayer.addChild(halo, body);
    view = { body, halo, angle: 0, trail: [] };
    this.gatherers.set(gatherer.id, view);
    return view;
  }

  private seedDrift(worldWidth: number, worldHeight: number): void {
    for (let i = 0; i < 160; i++) {
      this.motes.push(this.makeDrift(this.bgDebris, worldWidth, worldHeight, 0.62, 3 + (i % 5), 0.15 + (i % 7) * 0.03));
    }
    for (let i = 0; i < 26; i++) {
      this.bgBits.push(this.makeDrift(this.bgDebris, worldWidth, worldHeight, 0.42, 2 + (i % 3), 0.08));
    }
    for (let i = 0; i < 10; i++) this.fgBits.push(this.makeDrift(this.fgDebris, worldWidth, worldHeight, 1.18, 7 + i % 5, 0.12));
  }

  private makeDrift(
    layer: Container,
    worldWidth: number,
    worldHeight: number,
    parallax: number,
    size: number,
    alpha: number,
  ): DriftSprite {
    const sprite = new Sprite(this.textures.radial);
    sprite.anchor.set(0.5);
    sprite.blendMode = 'add';
    sprite.tint = size > 40 ? 0x7eb8c4 : 0xd7fff4;
    sprite.alpha = alpha;
    sprite.scale.set(size / RADIAL);
    layer.addChild(sprite);
    const unit = hashUnit(layer.children.length * 97 + size);
    return {
      sprite,
      x: unit * worldWidth,
      y: hashUnit(size * 13 + layer.children.length) * worldHeight,
      parallax,
      phase: unit * Math.PI * 2,
      drift: (0.15 + unit * 0.4) * parallax,
      size,
      alpha,
    };
  }

  private placeDrift(items: DriftSprite[], limit: number, camera: Camera, time: number): void {
    const centerX = camera.worldWidth / 2;
    const centerY = camera.worldHeight / 2;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (i >= limit) continue;
      const x = wrap(item.x + Math.sin(time * item.drift + item.phase) * 30, camera.worldWidth);
      const y = wrap(item.y + Math.cos(time * item.drift * 0.8 + item.phase) * 24, camera.worldHeight);
      item.sprite.position.set(
        x + (camera.x - centerX) * (1 - item.parallax),
        y + (camera.y - centerY) * (1 - item.parallax),
      );
    }
  }

  private dropUnused<T>(map: Map<number, T>, seen: Set<number>, destroy: (value: T) => void): void {
    for (const [id, value] of map) {
      if (seen.has(id)) continue;
      destroy(value);
      map.delete(id);
    }
  }
}

export function nutrientTint(phase: 'ripe' | 'rotten'): number {
  return phase === 'ripe' ? 0xff0000 : 0x00cc44;
}

function inView(x: number, y: number, camera: Camera, screen: ScreenSize, margin: number): boolean {
  const halfW = screen.w / camera.zoom / 2 + margin;
  const halfH = screen.h / camera.zoom / 2 + margin;
  return Math.abs(x - camera.x) <= halfW && Math.abs(y - camera.y) <= halfH;
}

function wrap(value: number, size: number): number {
  if (size <= 0) return 0;
  return ((value % size) + size) % size;
}

function hashUnit(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
