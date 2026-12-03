import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTextures } from './textures';

vi.mock('pixi.js', () => ({
  Texture: { from: (canvas: unknown) => canvas },
}));

afterEach(() => vi.unstubAllGlobals());

describe('water texture', () => {
  it('paints a varied shallow-teal background without dark blooms', () => {
    const gradients: Array<Array<[number, string]>> = [];
    const context = {
      createRadialGradient: () => {
        const stops: Array<[number, string]> = [];
        gradients.push(stops);
        return { addColorStop: (offset: number, color: string) => stops.push([offset, color]) };
      },
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      fill: vi.fn(),
      ellipse: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: vi.fn(),
    };
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => context }),
    });

    createTextures();

    expect(gradients[2]).toEqual([
      [0, '#2a8c8e'],
      [0.42, '#2a8784'],
      [0.75, '#238089'],
      [1, '#20747e'],
    ]);
    expect(gradients.slice(3).map((stops) => stops[0][1])).toEqual([
      '#419e95', '#367f99', '#309481', '#488d9d', '#2b858b',
    ]);
  });
});
