import { describe, expect, it } from 'vitest';
import { chooseCausticResolution, chooseRenderResolution, detectDefaultQuality, type DeviceProfile } from './quality';

function profile(partial: Partial<DeviceProfile>): DeviceProfile {
  return {
    width: 1440,
    height: 900,
    dpr: 1,
    memoryGB: 8,
    cores: 8,
    saveData: false,
    coarsePointer: false,
    ...partial,
  };
}

describe('quality', () => {
  it('defaults low-power phones to low and 4K buffers to medium', () => {
    expect(
      detectDefaultQuality(profile({ width: 390, height: 844, dpr: 3, memoryGB: 4, cores: 4, coarsePointer: true })),
    ).toBe('low');
    expect(detectDefaultQuality(profile({ width: 3840, height: 2160, dpr: 1, memoryGB: 8, cores: 8 }))).toBe('medium');
    expect(detectDefaultQuality(profile({ saveData: true }))).toBe('low');
    expect(detectDefaultQuality(profile({}))).toBe('high');
  });

  it('renders at the native screen density on phones, tablets and high-dpi desktops', () => {
    expect(chooseRenderResolution(384, 832, 2.8125)).toBe(2.81);
    expect(chooseRenderResolution(390, 844, 3)).toBe(3);
    expect(chooseRenderResolution(1024, 1366, 2)).toBe(2);
    expect(chooseRenderResolution(1728, 1117, 2)).toBe(2);
    expect(chooseRenderResolution(2560, 1440, 2)).toBe(2);
    expect(chooseRenderResolution(1920, 1080, 1)).toBe(1);
    expect(chooseRenderResolution(3840, 2160, 2)).toBeLessThan(2);
  });

  it('only lowers the caustic buffer resolution with quality, never above the screen density', () => {
    expect(chooseCausticResolution('medium', 3840, 2160, 1)).toBeLessThan(1);
    expect(chooseCausticResolution('medium', 3840, 2160, 1)).toBeGreaterThan(0.6);
    expect(chooseCausticResolution('high', 1440, 900, 2)).toBe(2);
    expect(chooseCausticResolution('low', 390, 844, 3)).toBe(1);
    expect(chooseCausticResolution('high', 3840, 2160, 1)).toBe(1);
    expect(chooseCausticResolution('high', 1440, 900, 1)).toBe(1);
  });
});
