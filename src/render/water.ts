import { Container, Filter, GlProgram, RenderTexture, Sprite, Texture, UniformGroup } from 'pixi.js';
import type { Renderer } from 'pixi.js';
import type { Camera } from './camera';
import type { QualityPreset } from './quality';
import type { WaterSettings } from './water-settings';

const VERTEX = `
in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
}
`;

const NOISE = `
float hash21(vec2 p) {
  if (uPhone > 0.5) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// Both caustic layers add up to at most 1.4; the 8-bit buffer stores them scaled into 0..1.
const CAUSTIC_RANGE = '1.4';

const CAUSTIC_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec2 uResolution;
uniform vec3 uCamera;
uniform vec4 uEffectTime;
uniform vec3 uCaustics;
uniform float uLowQuality;
uniform float uPhone;
${NOISE}
// t only ever advances smoothly, and every cell point wobbles at its own
// hash-derived rate, so the web keeps morphing without a global loop or jump.
float caustics(vec2 p, float t) {
  p += (vec2(
    noise2(p * 0.7 + vec2(t * 0.045, -t * 0.03)),
    noise2(p * 0.7 + vec2(-t * 0.035, t * 0.04) + 19.0)
  ) - 0.5) * 0.45;
  vec2 cell = floor(p);
  vec2 local = fract(p);
  float nearest = 10.0;
  float nextNearest = 10.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 id = cell + offset;
      vec2 seed = vec2(hash21(id), hash21(id + 37.0));
      vec2 point = 0.5 + 0.35 * sin(t * (0.22 + 0.3 * seed.yx) + 6.2831853 * seed);
      float distanceToPoint = length(offset + point - local);
      nextNearest = min(nextNearest, max(nearest, distanceToPoint));
      nearest = min(nearest, distanceToPoint);
    }
  }
  float edge = nextNearest - nearest;
  return 1.0 - smoothstep(0.01, 0.04, edge);
}

void main(void) {
  vec2 px = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 world = (px - uResolution * 0.5) / uCamera.z + uCamera.xy;
  vec2 cuv = world * (0.008 / uCaustics.y);
  float ct = uEffectTime.y;
  float caustic = caustics(cuv + vec2(ct * 0.06, -ct * 0.04), ct);
  if (uLowQuality < 0.5) {
    caustic += caustics(cuv * 1.37 + vec2(-ct * 0.035, ct * 0.05) + 23.0, ct * 0.83 + 41.0) * 0.4;
  }
  finalColor = vec4(clamp(caustic / ${CAUSTIC_RANGE}, 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

const FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uCausticTexture;
uniform vec4 uInputClamp;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec2 uResolution;

uniform float uTime;
uniform vec4 uEffectTime;
uniform float uSheenTime;
uniform float uRipple;
uniform float uCaustic;
uniform float uBloom;
uniform float uGrain;
uniform vec3 uFlow;
uniform vec3 uCaustics;
uniform vec3 uShafts;
uniform vec3 uMurk;
uniform vec3 uSheen;
uniform float uLowQuality;
uniform float uHighQuality;
uniform float uPhone;
uniform vec4 uRings[8];

${NOISE}
vec3 tap(vec2 uv) {
  return texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw)).rgb;
}

void main(void) {
  vec2 uv = vTextureCoord;
  // Pixi's input is a pooled texture; its UVs cover only the padded filter frame.
  vec2 px = uv * uInputSize.xy + uOutputFrame.xy;
  vec2 screenUv = px / uResolution;
  vec2 texel = uInputSize.zw;
  float t = uTime;
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  vec2 flowPos = px * (0.008 / uFlow.y);
  float flowTime = uEffectTime.x;
  vec2 flow = vec2(
    noise2(flowPos + vec2(flowTime * 0.13, -flowTime * 0.08)),
    noise2(flowPos * 1.41 + vec2(-flowTime * 0.09, flowTime * 0.11) + 17.0)
  ) - 0.5;
  if (uLowQuality < 0.5) {
    flow += (vec2(
      noise2(flowPos * 2.3 + vec2(-flowTime * 0.07, flowTime * 0.16)),
      noise2(flowPos * 1.9 + vec2(flowTime * 0.1, flowTime * 0.06) + 31.0)
    ) - 0.5) * 0.45;
  }
  vec2 disp = flow * 2.0 * uRipple * uFlow.x * texel;
  for (int i = 0; i < 8; i++) {
    if (uLowQuality > 0.5 && i >= 4) break;
    vec4 ripple = uRings[i];
    if (ripple.w <= 0.0) continue;
    vec2 delta = px - ripple.xy;
    float distanceToCenter = length(delta);
    float edge = (distanceToCenter - ripple.z) / 8.0;
    float envelope = max(0.0, 1.0 - abs(edge) * 0.5);
    disp += delta / max(distanceToCenter, 1.0) * sin(edge * 2.0)
      * envelope * ripple.w * 3.0 * texel;
  }

  vec3 scene = tap(uv + disp);

  vec3 bloom = vec3(0.0);
  if (uBloom > 0.001) {
    vec2 o1 = texel * 5.0;
    vec2 o2 = texel * 12.0;
    bloom += tap(uv + disp + vec2(o1.x, 0.0));
    bloom += tap(uv + disp - vec2(o1.x, 0.0));
    bloom += tap(uv + disp + vec2(0.0, o1.y));
    bloom += tap(uv + disp - vec2(0.0, o1.y));
    if (uHighQuality > 0.5) {
      bloom += tap(uv + disp + o2);
      bloom += tap(uv + disp - o2);
      bloom += tap(uv + disp + vec2(o2.x, -o2.y));
      bloom += tap(uv + disp + vec2(-o2.x, o2.y));
      bloom *= 0.125;
    } else {
      bloom *= 0.25;
    }
    float luma = dot(bloom, vec3(0.22, 0.68, 0.1));
    bloom *= smoothstep(0.42, 0.92, luma);
  }

  // Caustics come from their own pass, bilinearly upsampled from the quality-scaled buffer.
  float caustic = texture(uCausticTexture, clamp(screenUv, 0.0, 1.0)).r * ${CAUSTIC_RANGE};
  float depth = clamp(px.y / max(uResolution.y, 1.0), 0.0, 1.0);

  float shaft = 0.0;
  if (uLowQuality < 0.5) {
    vec2 sp = px * (0.0025 / uShafts.y);
    shaft = smoothstep(0.48, 0.8, noise2(vec2(sp.x + sp.y * 0.35, uEffectTime.z * 0.025)));
    shaft *= 1.0 - smoothstep(0.1, 1.1, px.y / max(uResolution.y, 1.0));
  }

  float murk = noise2(px * (0.002 / uMurk.y) + vec2(uEffectTime.w * 0.015, 0.0));
  scene = mix(scene, scene * vec3(0.84, 0.98, 1.06) + vec3(0.012, 0.03, 0.042),
              clamp(uMurk.x * (0.7 + murk * 0.3), 0.0, 1.0));
  scene = mix(scene, vec3(0.137, 0.502, 0.537), clamp(uMurk.x * (0.03 + depth * 0.10) * (0.65 + murk * 0.35), 0.0, 0.8));
  scene += vec3(0.18, 0.38, 0.4) * shaft * 0.12 * uShafts.x;
  vec3 color = scene + bloom * uBloom * 1.35;
  float sheen = noise2(px * (0.003 / uSheen.y) + vec2(uSheenTime * 0.025, -uSheenTime * 0.015));
  color += vec3(0.12, 0.25, 0.23) * smoothstep(0.58, 0.85, sheen) * uSheen.x * 0.16;

  float sunlight = 1.0 - smoothstep(0.0, 1.0, dot(screenUv, vec2(0.8, 0.6)));
  color = mix(color, vec3(0.886, 0.761, 0.478), sunlight * 0.82);
  vec3 causticLight = mix(vec3(0.78, 1.0, 0.91), vec3(1.0, 0.95, 0.72), sunlight);
  color += causticLight * caustic * uCaustic * uCaustics.x * 0.55;

  float grain = fract(sin(dot(gl_FragCoord.xy + vec2(t * 17.0, t * 9.0), vec2(12.9898, 78.233))) * 43758.5453);
  color += (grain - 0.5) * uGrain;

  finalColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

interface WaterUniforms {
  uTime: number;
  uEffectTime: Float32Array;
  uSheenTime: number;
  uRipple: number;
  uCaustic: number;
  uBloom: number;
  uGrain: number;
  uResolution: Float32Array;
  uCamera: Float32Array;
  uFlow: Float32Array;
  uCaustics: Float32Array;
  uShafts: Float32Array;
  uMurk: Float32Array;
  uSheen: Float32Array;
  uLowQuality: number;
  uHighQuality: number;
  uPhone: number;
  uRings: Float32Array;
}

export class WaterFilter {
  readonly filter: Filter;
  private readonly uniforms: WaterUniforms;
  private readonly causticFilter: Filter;
  private readonly causticTexture: RenderTexture;
  private readonly causticLayer = new Container();
  private readonly causticSurface = new Sprite(Texture.WHITE);
  private causticResolution = 1;
  private reducedMotion = false;
  private lastTime: number | null = null;

  get motionScale(): number {
    return this.reducedMotion ? 0.4 : 1;
  }

  constructor() {
    const group = new UniformGroup({
      uTime: { value: 0, type: 'f32' },
      uEffectTime: { value: new Float32Array(4), type: 'vec4<f32>' },
      uSheenTime: { value: 0, type: 'f32' },
      uRipple: { value: 2.2, type: 'f32' },
      uCaustic: { value: 0.5, type: 'f32' },
      uBloom: { value: 0.8, type: 'f32' },
      uGrain: { value: 0.03, type: 'f32' },
      uResolution: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
      uCamera: { value: new Float32Array([0, 0, 1]), type: 'vec3<f32>' },
      uFlow: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uCaustics: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uShafts: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uMurk: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uSheen: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uLowQuality: { value: 0, type: 'f32' },
      uHighQuality: { value: 0, type: 'f32' },
      uPhone: { value: 0, type: 'f32' },
      uRings: { value: new Float32Array(32), type: 'vec4<f32>', size: 8 },
    });
    this.uniforms = group.uniforms as WaterUniforms;
    this.causticTexture = RenderTexture.create({ width: 1, height: 1, resolution: 1, dynamic: true, scaleMode: 'linear' });
    this.causticFilter = new Filter({
      glProgram: GlProgram.from({
        vertex: VERTEX,
        fragment: CAUSTIC_FRAGMENT,
        name: 'primordial-caustics',
        preferredVertexPrecision: 'highp',
        preferredFragmentPrecision: 'highp',
      }),
      resources: { waterUniforms: group },
      resolution: 'inherit',
    });
    this.causticLayer.addChild(this.causticSurface);
    this.causticLayer.filters = [this.causticFilter];
    this.filter = new Filter({
      glProgram: GlProgram.from({
        vertex: VERTEX,
        fragment: FRAGMENT,
        name: 'primordial-water',
        preferredVertexPrecision: 'highp',
        preferredFragmentPrecision: 'highp',
      }),
      resources: { waterUniforms: group, uCausticTexture: this.causticTexture.source },
      padding: 4,
      // Everything under the water (creatures, edges, nutrients) is drawn into this
      // filter's texture, so it must match the screen's pixel density and antialiasing.
      resolution: 'inherit',
      antialias: 'inherit',
    });
  }

  /** The caustic web is the costly part of the water, so it renders at its own, quality-scaled density. */
  setCausticResolution(resolution: number): void {
    this.causticResolution = Math.max(0.25, resolution);
  }

  renderCaustics(renderer: Renderer): void {
    const width = Math.max(1, this.uniforms.uResolution[0]);
    const height = Math.max(1, this.uniforms.uResolution[1]);
    const source = this.causticTexture.source;
    const resolution = this.causticResolution;
    if (
      source.pixelWidth !== Math.round(width * resolution)
      || source.pixelHeight !== Math.round(height * resolution)
      || source.resolution !== resolution
    ) {
      this.causticTexture.resize(width, height, resolution);
    }
    this.causticSurface.width = width;
    this.causticSurface.height = height;
    renderer.render({ container: this.causticLayer, target: this.causticTexture, clear: true });
  }

  set time(value: number) {
    const delta = (this.lastTime === null ? 0 : Math.max(0, value - this.lastTime))
      * (this.reducedMotion ? 0.35 : 1);
    this.lastTime = value;
    const effects = [this.uniforms.uFlow, this.uniforms.uCaustics, this.uniforms.uShafts, this.uniforms.uMurk];
    effects.forEach((effect, index) => {
      this.uniforms.uEffectTime[index] += delta * effect[2];
    });
    this.uniforms.uSheenTime += delta * this.uniforms.uSheen[2];
    this.uniforms.uTime += delta;
  }

  setResolution(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.uniforms.uResolution[0] = safeW;
    this.uniforms.uResolution[1] = safeH;
  }

  setCamera(camera: Camera): void {
    this.uniforms.uCamera.set([camera.x, camera.y, camera.zoom]);
  }

  setPhoneMode(phone: boolean): void {
    this.uniforms.uPhone = phone ? 1 : 0;
  }

  applyPreset(preset: QualityPreset, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    this.uniforms.uLowQuality = preset.name === 'low' ? 1 : 0;
    this.uniforms.uHighQuality = preset.name === 'high' ? 1 : 0;
    this.filter.antialias = preset.name === 'low' ? 'off' : 'inherit';
    const calm = reducedMotion ? 0.4 : 1;
    this.uniforms.uRipple = preset.ripple * calm;
    this.uniforms.uCaustic = preset.caustic * (reducedMotion ? 0.65 : 1);
    this.uniforms.uBloom = preset.bloom;
    this.uniforms.uGrain = preset.grain;
  }

  setRipples(rings: ReadonlyArray<{ x: number; y: number; radius: number; strength: number }>): void {
    this.uniforms.uRings.fill(0);
    for (let i = 0; i < Math.min(rings.length, 8); i++) {
      const ring = rings[i];
      this.uniforms.uRings.set([ring.x, ring.y, ring.radius, ring.strength], i * 4);
    }
  }

  setSettings(settings: WaterSettings): void {
    for (const [uniform, effect] of [
      [this.uniforms.uFlow, settings.flow],
      [this.uniforms.uShafts, settings.shafts],
      [this.uniforms.uMurk, settings.murk],
      [this.uniforms.uSheen, settings.sheen],
    ] as const) {
      uniform.set([effect.strength, effect.scale, effect.speed]);
    }
    this.uniforms.uCaustics.set([settings.caustics.strength * 0.15, settings.caustics.scale * 0.5, settings.caustics.speed]);
  }
}
