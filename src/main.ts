import { Application } from 'pixi.js';
import './style.css';
import { classifyLayout, defaultZoom, orientationFor, readLayoutHints, usePhoneWater } from './layout';
import type { LayoutMode } from './layout';
import { Camera } from './render/camera';
import { frameTiming } from './render/frame-timing';
import { createGuide } from './render/guide';
import { mountHud } from './render/hud';
import { attachInput } from './render/input';
import { chooseCausticResolution, chooseRenderResolution, currentDeviceProfile, loadQuality, QUALITY_PRESETS, saveQuality } from './render/quality';
import type { QualityName } from './render/quality';
import { Scene } from './render/scene';
import { createTextures } from './render/textures';
import { WaterFilter } from './render/water';
import { loadWaterSettings, saveWaterSettings } from './render/water-settings';
import { listenForAppUpdate } from './pwa';
import { createWorld, stepWorld } from './sim/world';

const state = createWorld();
const camera = new Camera(state.config.worldWidth, state.config.worldHeight);
let layout: LayoutMode = 'desktop';
let quality: QualityName = 'high';
let reducedMotion = false;
let cameraTouched = false;

const appRoot = document.querySelector<HTMLElement>('#app');
if (!appRoot) throw new Error('Missing #app');

listenForAppUpdate();
void boot(appRoot);

async function boot(root: HTMLElement): Promise<void> {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  quality = loadQuality();
  const profile = currentDeviceProfile();
  const resolution = chooseRenderResolution(profile.width, profile.height, profile.dpr);

  const app = new Application();
  try {
    await app.init({
      preference: 'webgl',
      resizeTo: window,
      background: 0x01080a,
      antialias: true,
      autoDensity: true,
      resolution,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    root.textContent = 'Primordial needs WebGL to draw the slide.';
    console.error(error);
    return;
  }

  app.canvas.tabIndex = 0;
  app.canvas.setAttribute(
    'aria-label',
    'Primordial microscope. Drag or use arrow keys to pan. Pinch, scroll, or plus and minus to zoom. Enter opens the menu. Escape returns to the slide.',
  );
  app.stage.eventMode = 'none';
  root.appendChild(app.canvas);

  const water = new WaterFilter();
  let waterSettings = loadWaterSettings();
  const textures = createTextures();
  const scene = new Scene(textures, water, state.config.worldWidth, state.config.worldHeight);
  scene.resizeBackground(state.config.worldWidth, state.config.worldHeight);
  scene.setQuality(QUALITY_PRESETS[quality]);
  water.applyPreset(QUALITY_PRESETS[quality], reducedMotion);
  water.setSettings(waterSettings);
  scene.setWaterSettings(waterSettings);
  app.stage.addChild(scene.root);

  const screenOf = () => ({ w: window.innerWidth, h: window.innerHeight });
  const hud = mountHud(document.body, app.canvas, camera, screenOf, (next) => {
    quality = next;
    saveQuality(next);
    applyQuality(app, scene, water);
  }, () => {
    cameraTouched = true;
  }, (next) => {
    waterSettings = next;
    saveWaterSettings(next);
    water.setSettings(next);
    scene.setWaterSettings(next);
  }, (enabled) => {
    scene.setWaterOnly(enabled);
  });
  hud.setQuality(quality);
  hud.setWaterSettings(waterSettings);
  hud.setPaused(state.paused);
  const drawGuide = createGuide(app, textures, hud.element);

  const input = attachInput({
    canvas: app.canvas,
    camera,
    getScreen: screenOf,
    getLayout: () => layout,
    isMenuFocused: () => hud.isMenuFocused(),
    isMinimapFocused: () => hud.isMinimapFocused(),
    onMenuArrow: (dx, dy) => hud.moveMenu(dx, dy),
    onOpenMenu: () => hud.openMenu(),
    onFocusMenu: () => hud.focusMenu(),
    onCloseMenu: () => hud.closeMenu(),
    onFocusSlide: () => hud.focusSlide(app.canvas),
    onUser: () => {
      cameraTouched = true;
    },
    onTogglePause: () => {
      state.paused = !state.paused;
      hud.setPaused(state.paused);
    },
    onResetCamera: () => {
      camera.x = camera.worldWidth / 2;
      camera.y = camera.worldHeight / 2;
      camera.zoom = defaultZoom(window.innerWidth, window.innerHeight, layout);
      camera.clamp(screenOf());
      camera.setViewport(screenOf());
      cameraTouched = false;
    },
  });

  const frame = () => {
    const hints = readLayoutHints();
    layout = classifyLayout(window.innerWidth, window.innerHeight, hints);
    document.documentElement.dataset.layout = layout;
    document.documentElement.dataset.orientation = orientationFor(window.innerWidth, window.innerHeight);
    if (!cameraTouched) camera.zoom = defaultZoom(window.innerWidth, window.innerHeight, layout);
    camera.setViewport(screenOf());
    water.setPhoneMode(usePhoneWater(layout, hints));
    applyQuality(app, scene, water);
  };

  window.addEventListener('resize', frame);
  window.visualViewport?.addEventListener('resize', frame);
  window.addEventListener('orientationchange', frame);
  watchDevicePixelRatio(frame);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    reducedMotion = event.matches;
    water.applyPreset(QUALITY_PRESETS[quality], reducedMotion);
    water.setSettings(waterSettings);
  });

  frame();
  app.canvas.focus({ preventScroll: true });

  let last = performance.now();
  let accumulator = 0;
  let fps = 60;
  const step = 1 / 60;
  app.ticker.add(() => {
    const now = performance.now();
    const { dt, instantFps } = frameTiming((now - last) / 1000);
    last = now;
    fps += (instantFps - fps) * 0.08;
    input.update(dt);
    accumulator += dt;
    let steps = 0;
    while (accumulator >= step && steps < 3 && !state.paused) {
      stepWorld(state, (x, y) => scene.recordFeed(x, y, camera, screenOf()));
      accumulator -= step;
      steps += 1;
    }
    if (steps === 3) accumulator = 0;
    const screen = screenOf();
    camera.setViewport(screen);
    const motion = reducedMotion ? 0.35 : 1;
    water.time = now / 1000;
    water.setResolution(app.renderer.width, app.renderer.height);
    scene.sync(state, camera, now / 1000, screen, layout);
    water.renderCaustics(app.renderer);
    hud.update(state, fps, layout);
    hud.drawMap(state, camera, screen);
    if (hud.isGuideOpen()) drawGuide((now / 1000) * motion);
  });

  window.addEventListener('pagehide', () => input.destroy());
}

function applyQuality(app: Application, scene: Scene, water: WaterFilter): void {
  const dpr = window.devicePixelRatio || 1;
  app.renderer.resize(window.innerWidth, window.innerHeight, chooseRenderResolution(window.innerWidth, window.innerHeight, dpr));
  water.setCausticResolution(chooseCausticResolution(quality, window.innerWidth, window.innerHeight, dpr));
  scene.setQuality(QUALITY_PRESETS[quality]);
  water.applyPreset(QUALITY_PRESETS[quality], reducedMotion);
}

function watchDevicePixelRatio(onChange: () => void): void {
  const media = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  const handler = () => {
    media.removeEventListener('change', handler);
    onChange();
    watchDevicePixelRatio(onChange);
  };
  media.addEventListener('change', handler);
}
