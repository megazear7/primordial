import { storageKey } from '../storage';

export const WATER_EFFECTS = ['flow', 'caustics', 'shafts', 'particles', 'murk', 'ripples', 'sheen'] as const;
export type WaterEffect = typeof WATER_EFFECTS[number];
export type WaterParameter = 'strength' | 'scale' | 'speed';
export type WaterSettings = Record<WaterEffect, Record<WaterParameter, number>>;

export const WATER_PARAMETERS: Record<WaterParameter, { min: number; max: number; step: number }> = {
  strength: { min: 0, max: 2, step: 0.05 },
  scale: { min: 0.25, max: 2, step: 0.05 },
  speed: { min: 0.25, max: 2, step: 0.05 },
};

const STORAGE_KEY = storageKey('primordial.water');

export function defaultWaterSettings(): WaterSettings {
  return Object.fromEntries(WATER_EFFECTS.map((effect) => [effect, effect === 'caustics'
    ? { strength: 0.15, scale: 0.5, speed: 1 }
    : { strength: 1, scale: 1, speed: 1 }])) as WaterSettings;
}

export function normalizeWaterSettings(value: unknown): WaterSettings {
  const result = defaultWaterSettings();
  if (!value || typeof value !== 'object') return result;
  for (const effect of WATER_EFFECTS) {
    const source = (value as Record<string, unknown>)[effect];
    if (!source || typeof source !== 'object') continue;
    for (const parameter of Object.keys(WATER_PARAMETERS) as WaterParameter[]) {
      const number = (source as Record<string, unknown>)[parameter];
      if (typeof number !== 'number' || !Number.isFinite(number)) continue;
      const { min, max, step } = WATER_PARAMETERS[parameter];
      const clamped = Math.max(min, Math.min(max, number));
      result[effect][parameter] = Number((min + Math.round((clamped - min) / step) * step).toFixed(2));
    }
  }
  return result;
}

export function loadWaterSettings(): WaterSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeWaterSettings(JSON.parse(saved)) : defaultWaterSettings();
  } catch {
    return defaultWaterSettings();
  }
}

export function saveWaterSettings(settings: WaterSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeWaterSettings(settings)));
  } catch {
    // Storage can be unavailable in private mode or on TVs.
  }
}
