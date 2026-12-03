import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultWaterSettings, loadWaterSettings, normalizeWaterSettings, saveWaterSettings, WATER_EFFECTS } from './water-settings';

afterEach(() => vi.unstubAllGlobals());

describe('water settings', () => {
  it('creates independent defaults for every effect', () => {
    const first = defaultWaterSettings();
    const second = defaultWaterSettings();
    expect(Object.keys(first)).toEqual([...WATER_EFFECTS]);
    for (const effect of WATER_EFFECTS) {
      expect(first[effect]).toEqual(effect === 'caustics'
        ? { strength: 0.15, scale: 0.5, speed: 1 }
        : { strength: 1, scale: 1, speed: 1 });
    }
    first.flow.strength = 0;
    expect(first.caustics.strength).toBe(0.15);
    first.caustics.strength = 2;
    expect(second.caustics.strength).toBe(0.15);
    expect(second.flow.strength).toBe(1);
  });

  it('clamps valid values and falls back for missing, invalid and unknown data', () => {
    const result = normalizeWaterSettings({
      flow: { strength: -1, scale: 9, speed: 0.1 },
      caustics: { strength: NaN, scale: '1.5', speed: 1.52 },
      extra: { strength: 2 },
    });
    expect(result.flow).toEqual({ strength: 0, scale: 2, speed: 0.25 });
    expect(result.caustics).toEqual({ strength: 0.15, scale: 0.5, speed: 1.5 });
    expect(Object.keys(result)).toEqual([...WATER_EFFECTS]);
    expect(normalizeWaterSettings(null)).toEqual(defaultWaterSettings());
  });

  it('persists settings and recovers from malformed data and storage failures', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    };
    vi.stubGlobal('localStorage', storage);
    expect(loadWaterSettings()).toEqual(defaultWaterSettings());
    values.set('primordial.water', JSON.stringify({ caustics: { strength: 1, scale: 1, speed: 1 } }));
    expect(loadWaterSettings().caustics).toEqual({ strength: 1, scale: 1, speed: 1 });
    expect(storage.setItem).not.toHaveBeenCalled();
    const settings = defaultWaterSettings();
    settings.sheen.strength = 1.5;
    saveWaterSettings(settings);
    expect(loadWaterSettings()).toEqual(settings);
    values.set('primordial.water', '{oops');
    expect(loadWaterSettings()).toEqual(defaultWaterSettings());
    storage.getItem.mockImplementation(() => { throw new Error('denied'); });
    storage.setItem.mockImplementation(() => { throw new Error('denied'); });
    expect(loadWaterSettings()).toEqual(defaultWaterSettings());
    expect(() => saveWaterSettings(settings)).not.toThrow();
  });
});
