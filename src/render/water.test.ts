import { describe, expect, it, vi } from 'vitest';
import { Texture, TextureSource } from 'pixi.js';
import { QUALITY_PRESETS } from './quality';
import { Camera } from './camera';
import { WaterFilter } from './water';
import { defaultWaterSettings } from './water-settings';

const shader = vi.hoisted(() => ({ fragment: '', caustics: '' }));
vi.mock('pixi.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('pixi.js')>(),
  GlProgram: {
    from: (options: { fragment: string; name: string }) => {
      if (options.name === 'primordial-caustics') shader.caustics = options.fragment;
      else shader.fragment = options.fragment;
      return {};
    },
  },
  Filter: class {
    resolution: number | 'inherit' = 1;
    antialias: string = 'off';
    resources: Record<string, unknown> = {};
    constructor(options: Partial<{ resolution: number | 'inherit'; antialias: string; resources: Record<string, unknown> }> = {}) {
      Object.assign(this, options);
    }
  },
}));

type WaterInternals = {
  uniforms: {
    uEffectTime: Float32Array; uSheenTime: number; uTime: number; uCamera: Float32Array;
    uPhone: number;
    uFlow: Float32Array; uCaustics: Float32Array; uShafts: Float32Array; uMurk: Float32Array; uSheen: Float32Array;
  };
};

describe('water filter', () => {
  it('uses stable phone noise in both passes', () => {
    const water = new WaterFilter();
    const uniforms = (water as unknown as WaterInternals).uniforms;
    for (const fragment of [shader.fragment, shader.caustics]) {
      expect(fragment).toContain('if (uPhone > 0.5)');
      expect(fragment).toContain('fract(vec3(p.xyx) * 0.1031)');
      expect(fragment).toContain('return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453)');
    }
    water.setPhoneMode(true);
    expect(uniforms.uPhone).toBe(1);
    water.setPhoneMode(false);
    expect(uniforms.uPhone).toBe(0);
  });

  it('draws the scene under the water at full screen density with antialiasing on every device', () => {
    const water = new WaterFilter();
    expect(water.filter.resolution).toBe('inherit');
    expect(water.filter.antialias).toBe('inherit');
    for (const phone of [true, false]) {
      water.setPhoneMode(phone);
      expect(water.filter.resolution).toBe('inherit');
    }
    water.applyPreset(QUALITY_PRESETS.low, false);
    expect(water.filter.antialias).toBe('off');
    expect(water.filter.resolution).toBe('inherit');
    water.applyPreset(QUALITY_PRESETS.high, false);
    expect(water.filter.antialias).toBe('inherit');
  });

  it('renders caustics into a smoothly filtered buffer at their own resolution', () => {
    const water = new WaterFilter();
    const internals = water as unknown as { causticTexture: Texture };
    expect(water.filter.resources.uCausticTexture).toBe(internals.causticTexture.source);
    expect(internals.causticTexture.source.scaleMode).toBe('linear');
    expect(shader.fragment).toContain('uniform sampler2D uCausticTexture;');
    expect(shader.fragment).toContain('texture(uCausticTexture, clamp(screenUv, 0.0, 1.0)).r * 1.4');
    expect(shader.fragment).not.toContain('float caustics(');
    expect(shader.caustics).toContain('vec4(clamp(caustic / 1.4, 0.0, 1.0), 0.0, 0.0, 1.0)');

    const render = vi.fn();
    water.setResolution(390, 844);
    water.setCausticResolution(2);
    water.renderCaustics({ render } as unknown as Parameters<WaterFilter['renderCaustics']>[0]);
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ target: internals.causticTexture, clear: true }));
    expect(internals.causticTexture.source.pixelWidth).toBe(780);
    expect(internals.causticTexture.source.pixelHeight).toBe(1688);
    expect(internals.causticTexture.frame.width).toBe(390);
  });

  it('remaps only caustics settings when sending them to the shader', () => {
    const water = new WaterFilter();
    const uniforms = (water as unknown as WaterInternals).uniforms;
    const settings = defaultWaterSettings();
    water.setSettings(settings);
    expect(uniforms.uCaustics[0]).toBeCloseTo(0.15);
    expect(uniforms.uCaustics[1]).toBe(0.5);
    expect(uniforms.uCaustics[2]).toBe(1);
    expect(settings.caustics).toEqual({ strength: 1, scale: 1, speed: 1 });

    settings.caustics = { strength: 2, scale: 2, speed: 0.25 };
    for (const effect of ['flow', 'shafts', 'murk', 'sheen'] as const) {
      settings[effect] = { strength: 2, scale: 0.5, speed: 0.25 };
    }
    water.setSettings(settings);
    expect(uniforms.uCaustics[0]).toBeCloseTo(0.3);
    expect(uniforms.uCaustics[1]).toBe(1);
    expect(uniforms.uCaustics[2]).toBe(0.25);
    for (const uniform of [uniforms.uFlow, uniforms.uShafts, uniforms.uMurk, uniforms.uSheen]) {
      expect([...uniform]).toEqual([2, 0.5, 0.25]);
    }
    settings.caustics = { strength: 0, scale: 0.25, speed: 2 };
    water.setSettings(settings);
    expect([...uniforms.uCaustics]).toEqual([0, 0.125, 2]);
  });

  it('uses shallow teal murk without the strong dark depth mix', () => {
    new WaterFilter();
    expect(shader.fragment).toContain('mix(scene, vec3(0.137, 0.502, 0.537)');
    expect(shader.fragment).toContain('(0.03 + depth * 0.10)');
    expect(shader.fragment).not.toContain('vec3(0.025, 0.10, 0.11)');
  });

  it('washes golden sunlight diagonally from the upper-left of the screen, not the world', () => {
    new WaterFilter();
    expect(shader.fragment).toContain('vec2 screenUv = px / uResolution');
    const sunlight = shader.fragment.slice(shader.fragment.indexOf('float sunlight ='), shader.fragment.indexOf('float grain ='));
    expect(sunlight).toContain('1.0 - smoothstep(0.0, 1.0, dot(screenUv, vec2(0.8, 0.6)))');
    expect(sunlight).toContain('mix(color, vec3(0.886, 0.761, 0.478), sunlight * 0.82)');
    expect(sunlight).not.toMatch(/world|uCamera|cuv|uTime/);
  });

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
    expect(shader.caustics).toContain('vec2 world = (px - uResolution * 0.5) / uCamera.z + uCamera.xy');
    expect(shader.caustics).toContain('vec2 cuv = world * (0.008 / uCaustics.y)');
    expect(shader.caustics).toContain('caustics(cuv +');
    expect(shader.caustics).toContain('caustics(cuv * 1.37 +');
    for (const [x, y, zoom] of [[1234, 987, 2], [1400, 987, 0.5]]) {
      const world = [1500, 1100];
      const resolution = [800, 600];
      const px = world.map((coordinate, axis) => (coordinate - [x, y][axis]) * zoom + resolution[axis] * 0.5);
      expect(px.map((coordinate, axis) => (coordinate - resolution[axis] * 0.5) / zoom + [x, y][axis])).toEqual(world);
    }
  });

  it('draws narrow cellular edges as a bright web with warm sunlight', () => {
    new WaterFilter();
    const pattern = shader.caustics.slice(shader.caustics.indexOf('float caustics('), shader.caustics.indexOf('void main('));
    expect(pattern).toContain('float edge = nextNearest - nearest');
    expect(pattern).toContain('1.0 - smoothstep(0.01, 0.04, edge)');
    expect(pattern).not.toContain('abs(n - 0.52)');
    expect(shader.fragment).not.toContain('caustic *= mix(1.0, 0.3, depth)');
    expect(shader.fragment).toContain('mix(vec3(0.78, 1.0, 0.91), vec3(1.0, 0.95, 0.72), sunlight)');
    expect(shader.fragment).toContain('color += causticLight * caustic * uCaustic * uCaustics.x');
  });

  it('evolves the caustic web over time with smoothly wobbling cell points', () => {
    new WaterFilter();
    const pattern = shader.caustics.slice(shader.caustics.indexOf('float caustics('), shader.caustics.indexOf('void main('));
    expect(pattern).toContain('float caustics(vec2 p, float t)');
    expect(pattern).toContain('noise2(p * 0.7 + vec2(t * 0.045, -t * 0.03))');
    expect(pattern).toContain('vec2 point = 0.5 + 0.35 * sin(t * (0.22 + 0.3 * seed.yx) + 6.2831853 * seed)');
    expect(shader.caustics).toContain('caustics(cuv + vec2(ct * 0.06, -ct * 0.04), ct)');
    expect(shader.caustics).toContain('+ 23.0, ct * 0.83 + 41.0)');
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
