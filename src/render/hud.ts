import type { LayoutMode, Orientation } from '../layout';
import type { Camera, ScreenSize } from './camera';
import type { QualityName } from './quality';
import type { SimState } from '../sim/types';
import { WATER_EFFECTS, WATER_PARAMETERS, defaultWaterSettings, normalizeWaterSettings } from './water-settings';
import type { WaterEffect, WaterParameter, WaterSettings } from './water-settings';
import { commitHash, buildDate } from '../build-info';

export interface Hud {
  element: HTMLElement;
  setLayout(layout: LayoutMode): void;
  setQuality(quality: QualityName, quiet?: boolean): void;
  setWaterSettings(settings: WaterSettings): void;
  update(state: SimState, fps: number, layout: LayoutMode): void;
  drawMap(state: SimState, camera: Camera, screen: ScreenSize): void;
  isMenuFocused(): boolean;
  isMinimapFocused(): boolean;
  focusSlide(canvas: HTMLCanvasElement): void;
  openMenu(): void;
  focusMenu(): void;
  closeMenu(): void;
  moveMenu(dx: number, dy: number): boolean;
  isGuideOpen(): boolean;
}

export function mountHud(
  parent: HTMLElement,
  canvas: HTMLCanvasElement,
  camera: Camera,
  getScreen: () => ScreenSize,
  onQuality: (quality: QualityName) => void,
  onUser: () => void,
  onWaterSettings: (settings: WaterSettings) => void,
  onWaterOnly: (enabled: boolean) => void,
): Hud {
  const element = document.createElement('div');
  element.className = 'hud';
  element.innerHTML = `
    <div class="top">
      <div class="menu">
        <button type="button" class="menu-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="menu-panel">☰</button>
        <section class="panel menu-panel" id="menu-panel" aria-label="Menu" hidden>
          <div class="menu-settings">
            <h1>Primordial</h1>
            <p class="stats" id="stats"></p>
            <p class="hint" id="hint"></p>
            <div class="quality" role="radiogroup" aria-label="Graphics quality">
              <span class="quality-label">Quality</span>
              <div class="quality-row">
                <button type="button" role="radio" data-quality="low" aria-checked="false">Low</button>
                <button type="button" role="radio" data-quality="medium" aria-checked="false">Medium</button>
                <button type="button" role="radio" data-quality="high" aria-checked="false">High</button>
              </div>
            </div>
            <button type="button" class="guide-open">Field guide</button>
            <button type="button" class="water-open">Water settings</button>
          </div>
          <p class="build-version" id="build-version">Build: <span class="commit-hash"></span> (<span class="build-date"></span>)</p>
          <div class="guide-page" hidden>
            <button type="button" class="guide-back">← Menu</button>
            <h2>Field guide</h2>
            <div class="guide-list" tabindex="0" aria-label="Field guide entries">
              <article><canvas data-example="0" width="160" height="160" aria-hidden="true"></canvas><div><h3>Colony</h3><p>A living home that stores food and grows gatherers.</p></div></article>
              <article><canvas data-example="1" width="160" height="160" aria-hidden="true"></canvas><div><h3>Gatherer</h3><p>A swimming cell that collects nutrients for its colony.</p></div></article>
              <article><canvas data-example="2" width="160" height="160" aria-hidden="true"></canvas><div><h3>Ripe nutrient</h3><p>Red food that gatherers can collect.</p></div></article>
              <article><canvas data-example="3" width="160" height="160" aria-hidden="true"></canvas><div><h3>Rotten nutrient</h3><p>Food that has decayed and will disappear.</p></div></article>
              <article><canvas data-example="4" width="160" height="160" aria-hidden="true"></canvas><div><h3>Vacuole</h3><p>A budded drop-off point for a colony's gatherers.</p></div></article>
              <article><canvas data-example="5" width="160" height="160" aria-hidden="true"></canvas><div><h3>Membrane territory</h3><p>The glowing area surrounding a colony.</p></div></article>
              <article><div class="placeholder">Coming soon</div><div><h3>Warrior</h3><p>A future colony defender; not yet in the simulation.</p></div></article>
              <article><div class="placeholder">Coming soon</div><div><h3>Thief</h3><p>A future food raider; not yet in the simulation.</p></div></article>
              <article><div class="placeholder">Coming soon</div><div><h3>Predator</h3><p>A future threat to colonies; not yet in the simulation.</p></div></article>
            </div>
          </div>
          <div class="water-page" hidden>
            <button type="button" class="water-back">← Menu</button>
            <h2>Water settings</h2>
            <p class="water-hint" id="water-keyboard-hint">Sliders use arrow keys to adjust. For remotes without Tab, turn on TV arrow navigation: up/down move between controls, left/right adjust sliders.</p>
            <button type="button" class="water-only-toggle" aria-pressed="false">Water-only view</button>
            <button type="button" class="water-navigation" aria-pressed="false" aria-describedby="water-keyboard-hint">TV arrow navigation: off</button>
            <div class="water-controls">
              ${WATER_EFFECTS.map((effect) => `
                <fieldset><legend>${effect[0].toUpperCase() + effect.slice(1)}</legend>
                  ${(Object.keys(WATER_PARAMETERS) as WaterParameter[]).map((parameter) => {
                    const { min, max, step } = WATER_PARAMETERS[parameter];
                    return `<label><span>${parameter[0].toUpperCase() + parameter.slice(1)}</span>
                      <input type="range" min="${min}" max="${max}" step="${step}" value="1" data-effect="${effect}" data-parameter="${parameter}" aria-label="${effect} ${parameter}" aria-describedby="water-keyboard-hint">
                      <output>1.00</output></label>`;
                  }).join('')}
                </fieldset>`).join('')}
            </div>
            <div class="water-actions">
              <button type="button" class="water-reset">Restore defaults</button>
              <button type="button" class="water-copy">Copy JSON</button>
            </div>
            <p class="water-status" role="status" aria-live="polite"></p>
            <pre class="water-json" hidden></pre>
          </div>
        </section>
        <button type="button" class="water-exit" hidden>Exit water-only view</button>
        </div>
    </div>
    <div class="bottom">
      <div class="minimap-frame" id="minimap-frame" tabindex="0" role="group" aria-label="Minimap. Drag to move the view. Arrow keys pan the slide. Up focuses the menu.">
        <canvas id="minimap" aria-hidden="true"></canvas>
      </div>
    </div>
  `;
  parent.appendChild(element);

  const stats = element.querySelector<HTMLElement>('#stats')!;
  const hint = element.querySelector<HTMLElement>('#hint')!;
  const buttons = [...element.querySelectorAll<HTMLButtonElement>('.quality button')];
  const menu = element.querySelector<HTMLElement>('.menu')!;
  const toggle = element.querySelector<HTMLButtonElement>('.menu-toggle')!;
  const panel = element.querySelector<HTMLElement>('.menu-panel')!;
  const settings = element.querySelector<HTMLElement>('.menu-settings')!;
  const guide = element.querySelector<HTMLElement>('.guide-page')!;
  const guideOpen = element.querySelector<HTMLButtonElement>('.guide-open')!;
  const guideBack = element.querySelector<HTMLButtonElement>('.guide-back')!;
  const guideList = element.querySelector<HTMLElement>('.guide-list')!;
  const waterPage = element.querySelector<HTMLElement>('.water-page')!;
  const waterOpen = element.querySelector<HTMLButtonElement>('.water-open')!;
  const waterBack = element.querySelector<HTMLButtonElement>('.water-back')!;
  const waterOnlyToggle = element.querySelector<HTMLButtonElement>('.water-only-toggle')!;
  const waterNavigation = element.querySelector<HTMLButtonElement>('.water-navigation')!;
  const waterExit = element.querySelector<HTMLButtonElement>('.water-exit')!;
  const waterReset = element.querySelector<HTMLButtonElement>('.water-reset')!;
  const waterCopy = element.querySelector<HTMLButtonElement>('.water-copy')!;
  const waterStatus = element.querySelector<HTMLElement>('.water-status')!;
  const waterJson = element.querySelector<HTMLElement>('.water-json')!;
  const buildVersion = element.querySelector<HTMLElement>('.build-version')!;
  const commitHashEl = element.querySelector<HTMLElement>('.commit-hash')!;
  const buildDateEl = element.querySelector<HTMLElement>('.build-date')!;
  const sliders = [...element.querySelectorAll<HTMLInputElement>('.water-controls input')];
  const frame = element.querySelector<HTMLElement>('#minimap-frame')!;
  const map = element.querySelector<HTMLCanvasElement>('#minimap')!;
  let statsText = '';
  let hintText = '';
  let dragging = false;
  let waterSettings = defaultWaterSettings();
  let waterOnly = false;
  let tvArrowNavigation = false;

  commitHashEl.textContent = commitHash;
  buildDateEl.textContent = buildDate;

  const displayWaterSettings = (next: WaterSettings) => {
    waterSettings = normalizeWaterSettings(next);
    for (const slider of sliders) {
      const effect = slider.dataset.effect as WaterEffect;
      const parameter = slider.dataset.parameter as WaterParameter;
      const value = waterSettings[effect][parameter];
      slider.value = String(value);
      slider.parentElement!.querySelector('output')!.textContent = value.toFixed(2);
    }
  };
  const publishWaterSettings = () => {
    waterJson.hidden = true;
    waterStatus.textContent = '';
    onWaterSettings(normalizeWaterSettings(waterSettings));
  };
  for (const slider of sliders) {
    slider.addEventListener('input', () => {
      const effect = slider.dataset.effect as WaterEffect;
      const parameter = slider.dataset.parameter as WaterParameter;
      waterSettings[effect][parameter] = slider.valueAsNumber;
      displayWaterSettings(waterSettings);
      publishWaterSettings();
    });
  }
  const setWaterOnly = (enabled: boolean) => {
    waterOnly = enabled;
    waterOnlyToggle.setAttribute('aria-pressed', String(enabled));
    waterOnlyToggle.textContent = enabled ? 'Show simulation' : 'Water-only view';
    waterExit.hidden = !enabled;
    frame.hidden = enabled;
    onWaterOnly(enabled);
  };
  waterOnlyToggle.addEventListener('click', () => setWaterOnly(!waterOnly));
  waterNavigation.addEventListener('click', () => {
    tvArrowNavigation = !tvArrowNavigation;
    waterNavigation.setAttribute('aria-pressed', String(tvArrowNavigation));
    waterNavigation.textContent = `TV arrow navigation: ${tvArrowNavigation ? 'on' : 'off'}`;
  });
  waterExit.addEventListener('click', () => {
    setWaterOnly(false);
    if (panel.hidden) toggle.focus({ preventScroll: true });
  });
  waterReset.addEventListener('click', () => {
    displayWaterSettings(defaultWaterSettings());
    publishWaterSettings();
    waterStatus.textContent = 'Water settings restored to defaults.';
  });
  waterCopy.addEventListener('click', async () => {
    const json = JSON.stringify(waterSettings, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      waterJson.hidden = true;
      waterStatus.textContent = 'Water settings copied.';
    } catch {
      waterJson.textContent = json;
      waterJson.hidden = false;
      waterStatus.textContent = 'Clipboard unavailable. Select and copy the JSON below.';
    }
  });

  const applyChecked = (quality: QualityName) => {
    for (const button of buttons) {
      const selected = button.dataset.quality === quality;
      button.setAttribute('aria-checked', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const quality = button.dataset.quality as QualityName;
      applyChecked(quality);
      onQuality(quality);
      onUser();
    });
  }

  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (!open) {
      guide.hidden = true;
      waterPage.hidden = true;
      settings.hidden = false;
    }
  };
  const checkedButton = () => buttons.find((button) => button.getAttribute('aria-checked') === 'true') ?? buttons[1];
  toggle.addEventListener('click', () => setOpen(Boolean(panel.hidden)));
  guideOpen.addEventListener('click', () => {
    settings.hidden = true;
    guide.hidden = false;
    guideBack.focus({ preventScroll: true });
  });
  guideBack.addEventListener('click', () => {
    guide.hidden = true;
    settings.hidden = false;
    guideOpen.focus({ preventScroll: true });
  });
  waterOpen.addEventListener('click', () => {
    settings.hidden = true;
    waterPage.hidden = false;
    waterBack.focus();
  });
  waterBack.addEventListener('click', () => {
    waterPage.hidden = true;
    settings.hidden = false;
    waterOpen.focus({ preventScroll: true });
  });

  const panMap = (clientX: number, clientY: number) => {
    const rect = frame.getBoundingClientRect();
    const nx = clamp01((clientX - rect.left) / rect.width);
    const ny = clamp01((clientY - rect.top) / rect.height);
    camera.x = nx * camera.worldWidth;
    camera.y = ny * camera.worldHeight;
    camera.clamp(getScreen());
    onUser();
  };

  frame.addEventListener('pointerdown', (event) => {
    dragging = true;
    frame.setPointerCapture(event.pointerId);
    panMap(event.clientX, event.clientY);
  });
  frame.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    panMap(event.clientX, event.clientY);
  });
  const endDrag = () => {
    dragging = false;
  };
  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);

  return {
    element,
    setLayout(layout) {
      const next = hintFor(layout);
      if (next !== hintText) {
        hint.textContent = next;
        hintText = next;
      }
    },
    setQuality(quality) {
      applyChecked(quality);
    },
    setWaterSettings(next) {
      displayWaterSettings(next);
    },
    update(state, fps, layout) {
      const seconds = Math.floor(state.tick / 60);
      const clock = `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
      const vacuoles = state.vacuoles.length ? ` · ${state.vacuoles.length} vacuoles` : '';
      const text = `${state.colonies.length} colonies · ${state.gatherers.length} gatherers · ${state.nutrients.length} nutrients${vacuoles} · ${clock} · ${Math.round(fps)} fps`;
      if (text !== statsText) {
        stats.textContent = text;
        statsText = text;
      }
      this.setLayout(layout);
    },
    drawMap(state, activeCamera, screen) {
      drawMinimap(map, state, activeCamera, screen);
    },
    isMenuFocused() {
      return menu.contains(document.activeElement);
    },
    isMinimapFocused() {
      return document.activeElement === frame;
    },
    focusSlide(slide) {
      slide.focus({ preventScroll: true });
    },
    openMenu() {
      setOpen(true);
      checkedButton().focus({ preventScroll: true });
    },
    focusMenu() {
      toggle.focus({ preventScroll: true });
    },
    closeMenu() {
      if (!guide.hidden) {
        guideBack.click();
      } else if (!waterPage.hidden) {
        waterBack.click();
      } else {
        setOpen(false);
        canvas.focus({ preventScroll: true });
      }
    },
    moveMenu(dx, dy) {
      if (!panel.hidden && !waterPage.hidden) {
        const controls: HTMLElement[] = [waterBack, waterOnlyToggle, waterNavigation, ...sliders, waterReset, waterCopy];
        const index = controls.indexOf(document.activeElement as HTMLElement);
        if (index >= 0 && sliders.includes(controls[index] as HTMLInputElement) && sliderUsesNativeArrow(dx, dy, tvArrowNavigation)) return false;
        if (dy !== 0 && index >= 0) controls[Math.max(0, Math.min(controls.length - 1, index + dy))].focus();
        else if (document.activeElement === toggle && dy > 0) waterBack.focus();
        else if (document.activeElement === waterExit && dy < 0) waterCopy.focus();
        return true;
      }
      const index = buttons.findIndex((button) => button === document.activeElement);
      if (index >= 0 && dx !== 0) {
        const next = buttons[Math.max(0, Math.min(buttons.length - 1, index + dx))];
        next.focus({ preventScroll: true });
        next.click();
        return true;
      }
      if (!dy) return true;
      if (document.activeElement === guideList) {
        if (dy < 0 && guideList.scrollTop === 0) {
          guideBack.focus({ preventScroll: true });
          return true;
        }
        return false;
      }
      if (panel.hidden) {
        if (document.activeElement === toggle && dy > 0) (waterOnly ? waterExit : frame).focus({ preventScroll: true });
        else if (document.activeElement === waterExit && dy < 0) toggle.focus({ preventScroll: true });
      } else if (!guide.hidden) {
        if (document.activeElement === guideBack && dy > 0) guideList.focus({ preventScroll: true });
      } else if (document.activeElement === toggle && dy > 0) checkedButton().focus({ preventScroll: true });
      else if (index >= 0) (dy > 0 ? guideOpen : toggle).focus({ preventScroll: true });
      else if (document.activeElement === guideOpen) (dy < 0 ? checkedButton() : waterOpen).focus({ preventScroll: true });
      else if (document.activeElement === waterOpen && dy < 0) guideOpen.focus({ preventScroll: true });
      return true;
    },
    isGuideOpen() {
      return !panel.hidden && !guide.hidden;
    },
  };

  function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
  }
}

function hintFor(layout: LayoutMode): string {
  if (layout === 'phone') return 'Drag to pan · pinch to zoom';
  if (layout === 'tablet') return 'Drag to pan · pinch or scroll to zoom';
  if (layout === 'tv') return 'Arrows pan · +/− zoom · Enter options · Esc back';
  return 'Drag to pan · scroll to zoom · arrows pan · +/− zoom';
}

export function drawMinimap(canvas: HTMLCanvasElement, state: SimState, camera: Camera, screen: ScreenSize): void {
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  if (cssWidth < 2 || cssHeight < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 4);
  const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const gradient = ctx.createLinearGradient(0, 0, 0, cssHeight);
  gradient.addColorStop(0, '#11464e');
  gradient.addColorStop(1, '#062026');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const sx = cssWidth / state.config.worldWidth;
  const sy = cssHeight / state.config.worldHeight;
  const populations = new Map<number, number>();
  for (const gatherer of state.gatherers) {
    populations.set(gatherer.colonyId, (populations.get(gatherer.colonyId) ?? 0) + 1);
  }
  for (const colony of state.colonies) {
    const population = populations.get(colony.id) ?? 0;
    ctx.fillStyle = `rgba(${colony.r},${colony.g},${colony.b},0.18)`;
    ctx.beginPath();
    ctx.ellipse(colony.x * sx, colony.y * sy, (128 + population * 14) * sx / 2, (128 + population * 14) * sy / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.85;
  for (const vacuole of state.vacuoles) {
    const colony = state.colonies.find((item) => item.id === vacuole.colonyId);
    ctx.fillStyle = colony ? `rgb(${colony.r},${colony.g},${colony.b})` : '#9adfd0';
    ctx.beginPath();
    ctx.arc(vacuole.x * sx, vacuole.y * sy, Math.max(2, cssWidth * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const colony of state.colonies) {
    ctx.fillStyle = `rgb(${colony.r},${colony.g},${colony.b})`;
    ctx.beginPath();
    ctx.arc(colony.x * sx, colony.y * sy, Math.max(3.5, cssWidth * 0.02), 0, Math.PI * 2);
    ctx.fill();
  }
  const view = camera.viewRect(screen);
  ctx.strokeStyle = 'rgba(236, 255, 248, 0.95)';
  ctx.lineWidth = Math.max(1.5, cssWidth * 0.008);
  ctx.strokeRect(view.x * sx, view.y * sy, Math.max(4, view.w * sx), Math.max(4, view.h * sy));
}

export type { Orientation };

export function sliderUsesNativeArrow(dx: number, dy: number, tvArrowNavigation: boolean): boolean {
  return dx !== 0 || (dy !== 0 && !tvArrowNavigation);
}
