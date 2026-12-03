import { describe, expect, it, vi } from 'vitest';
import { Texture, TextureSource } from 'pixi.js';
import { QUALITY_PRESETS } from './quality';
import { Camera } from './camera';
import { WaterFilter } from './water';
import { defaultWaterSettings } from './water-settings';

const shader = vi.hoisted(() => ({ fragment: '' }));
vi.mock('pixi.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('pixi.js')>(),
  GlProgram: {
    from: (options: { fragment: string }) => {
      shader.fragment = options.fragment;
      return {};
    },
  },
  Filter: class {},
}));

type WaterInternals = {
  uniforms: { uEffectTime: Float32Array; uSheenTime: number; uTime: number; uCamera: Float32Array };
};

describe('water filter', () => {
  it('does not shade screen edges or draw a microscope eyepiece ring', () => {
    new WaterFilter();
    expect(shader.fragment).not.toContain('vec2 vigUv');
    expect(shader.fragment).not.toContain('float vignette');
    expect(shader.fragment).not.toContain('mix(0.12, 1.0, vignette)');
    expect(shader.fragment).not.toContain('float ring =');
    expect(shader.fragment).not.toContain('ring * vec3(0.62, 0.9, 0.86)');
    expect(shader.fragment).not.toContain('smoothstep(0.92, 1.2, dist)');
  });

  it('uses the padded filter origin and logical pooled-texture size for screen-space rings', () => {
    new WaterFilter();
    expect(shader.fragment).toContain('uv * uInputSize.xy + uOutputFrame.xy');
    expect(shader.fragment).toContain('vec2 delta = px - ripple.xy');
    const source = new TextureSource({ width: 800, height: 600, resolution: 2 });
    const texture = new Texture({ source });
    expect(source.pixelWidth).toBe(1600);
    expect(texture.frame.width).toBe(800);
    // Pixi's vertex shader maps the output frame into the pooled input texture.
    // Both uInputSize and uOutputFrame are logical units, even at resolution 2.
    const screenPoint = [333, 217];
    for (const [origin, frame, pooled] of [
      [[-4, -4], [808, 608], [1024, 1024]],
      [[110, 50], [500, 300], [768, 512]],
    ]) {
      for (let axis = 0; axis < 2; axis++) {
        const vertex = (screenPoint[axis] - origin[axis]) / frame[axis];
        const uv = vertex * frame[axis] / pooled[axis];
        expect(uv * pooled[axis] + origin[axis]).toBeCloseTo(screenPoint[axis]);
      }
    }
  });

  it('uses the current camera to sample both caustic layers in world space', () => {
    const water = new WaterFilter();
    const uniforms = (water as unknown as WaterInternals).uniforms;
    const camera = new Camera(6400, 4200);
    expect([...uniforms.uCamera]).toEqual([0, 0, 1]);
    camera.x = 1234;
    camera.y = 987;
    camera.zoom = 2;
    water.setCamera(camera);
    expect([...uniforms.uCamera]).toEqual([1234, 987, 2]);
    camera.x = 1400;
    camera.zoom = 0.5;
    water.setCamera(camera);
    expect([...uniforms.uCamera]).toEqual([1400, 987, 0.5]);
    expect(shader.fragment).toContain('vec2 world = (px - uResolution * 0.5) / uCamera.z + uCamera.xy');
    expect(shader.fragment).toContain('vec2 cuv = world * (0.008 / uCaustics.y)');
    expect(shader.fragment).toContain('caustics(cuv +');
    expect(shader.fragment).toContain('caustics(cuv * 0.73 +');
  });

  it('integrates speed and reduced motion without changing phase on setting changes', () => {
    const water = new WaterFilter();
    const uniforms = (water as unknown as WaterInternals).uniforms;
    water.time = 100;
    water.time = 102;
    expect([...uniforms.uEffectTime]).toEqual([2, 2, 2, 2]);
    const settings = defaultWaterSettings();
    settings.flow.speed = 2;
    settings.sheen.speed = 0.25;
    water.setSettings(settings);
    water.time = 102;
    expect(uniforms.uEffectTime[0]).toBe(2);
    expect(uniforms.uSheenTime).toBe(2);
    water.time = 103;
    expect(uniforms.uEffectTime[0]).toBe(4);
    expect(uniforms.uSheenTime).toBe(2.25);
    water.applyPreset(QUALITY_PRESETS.medium, true);
    water.time = 103;
    expect(uniforms.uEffectTime[0]).toBe(4);
    water.time = 104;
    expect(uniforms.uEffectTime[0]).toBeCloseTo(4.7);
    expect(uniforms.uTime).toBeCloseTo(3.35);
  });
});
