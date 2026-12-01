import { describe, expect, it } from 'vitest';
import { frameTiming } from './frame-timing';

describe('frame timing', () => {
  it('uses the full elapsed time for slow-frame FPS but clamps simulation and input time', () => {
    expect(frameTiming(0.1)).toEqual({ dt: 0.05, instantFps: 10 });
    expect(frameTiming(0.2)).toEqual({ dt: 0.05, instantFps: 5 });
  });

  it('preserves fast-frame timing and handles a zero-duration frame', () => {
    expect(frameTiming(1 / 60)).toEqual({ dt: 1 / 60, instantFps: 60 });
    expect(frameTiming(0)).toEqual({ dt: 0, instantFps: 60 });
  });
});
